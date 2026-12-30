# Deployment plan (GCP)

A small staff tool with low, bursty traffic. Everything runs in `europe-west2` (London), close to the sensors in West Yorkshire, with separate staging and production projects. Nothing here has been deployed or measured yet.

| Component | Choice | Why |
| --- | --- | --- |
| Compute | Cloud Run, min 1 instance, 2 GB memory to start | Runs the existing container. A warm instance avoids reloading the embedding model. |
| Database | Cloud SQL for PostgreSQL 16 | Supports PostGIS and pgvector, so no separate vector database. |
| Migrations, ingestion | Cloud Run job before each release | They run at app start today, which is unsafe with several instances. Sample seeding is left out. |
| Storage | Private, versioned GCS bucket | Keeps source documents outside the image. |
| Secrets | Secret Manager, one service account per service | No keys in code or image; least-privilege access. |
| Images | Artifact Registry, same region | Fast pulls and vulnerability scanning. The embedding model is baked in, so start-up does not depend on Hugging Face. |
| Entry point | HTTPS load balancer with Identity-Aware Proxy | TLS, and only signed-in staff can reach the app. |

## Network

- **Database:** private IP only, reached by Direct VPC egress from a dedicated `/24` subnet. Only port 5432 is allowed.
- **Outbound:** only private ranges go through the VPC. Claude API calls leave directly, so no Cloud NAT is needed.
- **Inbound:** Cloud Run accepts traffic only from the load balancer, and its default URL is disabled.
- **Connections:** the app opens up to 10 per instance, so max instances × 10 must stay below the database limit.

## CI/CD

GitHub Actions signs in with Workload Identity Federation, so no GCP keys are stored.

1. **Pull request:** type check, unit tests, build, and migrations against a PostGIS + pgvector container.
2. **Merge:** build the image once, run the migration job, deploy to staging and run the RAG evaluation. Stop if refusals or citation accuracy fall below the last release.
3. **Production:** manual approval, same image, 10% of traffic, then 100%. Rollback means switching to the previous revision, so migrations stay backwards compatible.

## Monitoring and backups

- **Alerts:** uptime, errors, p95 latency, database connections, and Claude spend.
- **Answer quality:** refusal rate and citations removed by the grounding check. A jump in either is an early sign of a problem.
- **Backups:** daily, plus point-in-time recovery, with a restore test every quarter. Embeddings can be rebuilt from the bucket.
- **If the Claude API is down:** the app still returns the retrieved passages, and the map is unaffected.

## Speed

Database trips within the region should take around a millisecond; the Claude call will probably take seconds. Streaming answers, a warm instance and caching repeat questions will therefore help users more than network tuning.

## Add at production scale

- **Regional high availability** for Cloud SQL, once downtime costs more than the second instance.
- **Cloud Armor** rate limiting on `/api/ask`, since each call costs money. Until then, a low instance cap and a budget alert limit the exposure.
- **Cloud CDN** only if the app is opened to the public: it cannot be combined with Identity-Aware Proxy on the same backend.
