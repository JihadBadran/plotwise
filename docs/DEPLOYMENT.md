# Deployment plan (GCP)

A small internal tool with low, bursty traffic: managed services, one region (`europe-west2`), separate staging and production projects, all defined in Terraform.

**Compute: Cloud Run.** The existing container, 1 vCPU and 2 GiB (the embedding model runs in-process), concurrency 20, 1 to 5 instances. One warm instance avoids a cold model load. The model is baked into the image, so start-up does not depend on Hugging Face. Compute Engine would add patching work for no gain. Access is through Identity-Aware Proxy, limited to staff accounts.

**Migrations and ingestion: Cloud Run Jobs.** Locally the app does this on start. In production two instances could race, so the setup command moves to a job that runs once per release. Sample seeding is disabled.

**Database: Cloud SQL for PostgreSQL 16.** Supports PostGIS and pgvector. Private IP only, reached through Direct VPC egress. High availability in production. The app role can only read and write rows; a separate role owns the schema. Pool size is capped so that 5 instances × 10 connections stays under the limit.

**Object storage: GCS.** Source documents live in a versioned, private bucket. An upload triggers the ingestion job through Eventarc. Ingestion already skips unchanged files by hash.

**Secrets: Secret Manager.** The Claude API key and database password are mounted at runtime and never stored in the image or repository. Each service has its own service account with access to only its own secrets.

**CI/CD: GitHub Actions.**
1. Pull request: type check, unit tests, build, then migrations and API checks against a PostGIS + pgvector container.
2. Merge: build once, scan, push to Artifact Registry, run migrations and deploy to staging, then run the evaluation there. Block the release if correct refusals or citation accuracy fall below the last release.
3. Production: manual approval, same image, shift 10% of traffic, then 100%. Rollback is a switch to the previous revision, so migrations must stay backwards compatible.

GitHub signs in with Workload Identity Federation, so there are no long-lived keys.

**Monitoring.** Structured logs, an uptime check, and alerts on 5xx rate, p95 latency, database CPU, storage and connections. For the assistant: share of not-found answers, removed citations, model errors and token spend. A jump in removed citations is the early sign of a quality problem. Questions may contain staff information, so logs keep them for 30 days only.

**Backups.** Daily automated backups kept 30 days, with point-in-time recovery for 7 days. Target: lose at most 5 minutes of data and be back within 1 hour. Test a restore every quarter. Documents and embeddings can also be rebuilt from the bucket.

**If the Claude API is down,** the app still returns the retrieved passages with a clear message, and the map is unaffected.

**Main costs:** Cloud SQL with high availability, then the always-on Cloud Run instance. Model cost scales with questions asked; set a monthly budget alert.
