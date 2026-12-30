# Deployment plan (GCP)

A small staff tool with low, bursty traffic. Everything runs in `europe-west2` (London), close to the sensors in West Yorkshire. Nothing here has been deployed yet. Prices are rough list prices from December 2026 and must be checked in the pricing calculator.

The plan has two stages. Stage 1 is what we launch with: one always-on instance, about $55 a month for production and staging together. Stage 2 is what we add when there is real load, and it says what triggers each addition. We do not build stage 2 early.

## Stage 1: launch

| Component | Choice | Why |
| --- | --- | --- |
| Compute | Cloud Run, 1 vCPU, 1 GB, min 1 and max 3 instances | Runs the existing container. The app measured 294 MB with the embedding model loaded, so 1 GB is enough. One warm instance avoids reloading the model. |
| Database | Cloud SQL for PostgreSQL 16, `db-g1-small`, 10 GB SSD | Supports PostGIS and pgvector, so no separate vector database. Shared-core has no SLA, which is acceptable for a staff tool. |
| Sign-in | Identity-Aware Proxy switched on directly on the Cloud Run service | Only staff in one Google group can reach the app. No load balancer is needed, which saves about $18 a month and most of the network setup. |
| Documents | Private, versioned Cloud Storage bucket | The source of truth for what the assistant may cite. Staff can add or fix a document without a release. |
| Ingestion | Cloud Run job that syncs the bucket into the database, every 15 minutes and on demand | Same image as the app, so both use the same embedding model. See "Documents" below. |
| Migrations | A second command on the same job image, run before each release | They run at app start today, which is unsafe with more than one instance. Sample seeding is left out of production. |
| Secrets | Secret Manager: database URL and Anthropic key | No keys in code or image. One service account for the app, one for the jobs. Only the jobs can read the bucket. |
| Images | Artifact Registry, same region | The embedding model is baked into the image, so start-up does not depend on Hugging Face. |

Staging is a second project with the same setup, scaled to zero and on `db-f1-micro`.

```mermaid
flowchart LR
  staff([Staff browser]) -->|HTTPS| iap[Identity-Aware Proxy<br/>sign-in]
  iap --> app[Cloud Run service<br/>Next.js app + embedding model]
  app -->|private IP| db[(Cloud SQL PostgreSQL<br/>PostGIS + pgvector)]
  app -->|question + passages| claude[Claude API]
  editors([Document editors]) -->|upload .md| bucket[(Cloud Storage bucket<br/>versioned)]
  sched[Cloud Scheduler<br/>every 15 min] --> ingest[Cloud Run job: sync documents]
  bucket --> ingest --> db
  gha[GitHub Actions] -->|image| reg[Artifact Registry]
  reg --> app & ingest & migrate[Cloud Run job: migrations]
  migrate --> db
  secrets[Secret Manager] -.-> app & ingest & migrate
  app & ingest -.-> logs[Logging + Monitoring<br/>alerts, budget]
```

### Sign-in: two options

- **Identity-Aware Proxy with Google accounts (the plan above).** Right when every user is staff with a company Google account. There is no sign-in code in the app, and access is one Google group.
- **Identity Platform.** Right when some users have no company Google account: partners, councils or customers who sign in with email and password, Microsoft or SAML. It gives us user accounts we manage. It is free for email and social sign-in at this size.

Identity Platform can be used in two ways. Behind Identity-Aware Proxy, the app still needs no sign-in code, but this is expected to need the load balancer from stage 2 and must be confirmed. Inside the app, we add a sign-in page and check the token on every request, which is a code change of a few days and makes the app responsible for access.

The choice depends on who the users are, so it is open. If it is staff only, stay with the first option. Either way the app should read the signed-in user from one place, so that the per-user rate limit and logs do not care which option is used.

### Network

- **Database:** private IP only, reached from Cloud Run by Direct VPC egress. Only port 5432 is allowed.
- **Outbound:** only private ranges go through the VPC. Claude API calls leave directly, so no Cloud NAT is needed.
- **Inbound:** the `run.app` address, protected by Identity-Aware Proxy on every path.
- **Connections:** the app opens up to 10 per instance and `db-g1-small` allows about 50. Three instances use 30, which leaves room for the job and for us.

### Documents: from file to answer

1. **Upload.** Staff in a small "document editors" group put Markdown files in the bucket, with the console or `gcloud storage cp`. Nobody else can write there, and the app cannot read it at all.
2. **Sync.** The ingestion job lists the bucket and compares each file's hash with the database. Unchanged files are skipped, changed ones are re-chunked and re-embedded, and files that are gone are removed. The script already works this way against a folder; it only needs to read from the bucket.
3. **Store.** Each document is replaced inside one transaction, so a question never sees half a document. Text, keyword index and vectors all live in PostgreSQL, so there is nothing else to keep in step.
4. **Retrieve.** The app embeds the question itself and runs one SQL query that combines keyword and vector search. It never touches the bucket, so the bucket being slow or down does not affect answers.
5. **Cite.** Each document row keeps its bucket path and object version, so a citation can always be traced to the exact file it came from.

Safeguards:

- **Undo:** object versioning and 30 days of soft delete. Restoring a file and waiting for the next sync brings it back.
- **Bulk delete guard:** the job stops if the bucket is empty or if a run would remove more than half the documents. An emptied bucket must not silently empty the assistant.
- **Bad file:** a file that cannot be parsed is skipped and reported, and the last good version stays in use. The job ends as failed, which raises an alert.
- **One at a time:** job parallelism is 1, so two syncs never overlap.
- **Same model on both sides:** the job and the app are the same image. Each chunk records which model embedded it, so a model change re-embeds everything on the next sync. Do that release at a quiet time, since search is weaker until it finishes.

Size: nine documents make 40 chunks today. The vector index and this job are fine into the tens of thousands of chunks, far beyond what staff will upload by hand.

Staging has its own bucket holding the sample documents from the repository. The evaluation questions are written for those, so the release check runs against staging. Local development keeps reading the `corpus/` folder.

### Changes the code needs first

These are small, and the plan does not work without them.

1. **Bake the model into the image.** Today it is downloaded at first use into a Docker volume, which Cloud Run does not have.
2. **Split start-up.** The container should only start the server. Migrations and ingestion move to their own commands for the jobs.
3. **Read documents from the bucket** when a bucket name is set, and from the folder otherwise. Add the bulk delete guard, skip-and-report for bad files, and store the object version.
4. **Add `/api/health`** that checks the database, for Cloud Run's start-up and liveness probes.
5. **Slim the image.** It is 2.1 GB and runs as root. A two-step build without development packages, running as a normal user, makes releases faster and safer.
6. **Log one line per answer:** status, citations removed, tokens used and time taken. The monitoring below depends on it.

### Releases

GitHub Actions signs in with Workload Identity Federation, so no GCP keys are stored.

1. **Pull request:** type check, unit tests, build, and migrations against a PostGIS + pgvector container.
2. **Merge:** build the image once, run migrations and a sync, deploy to staging and run the evaluation (22 short Claude calls). Stop if correct answers or refusals fall below fixed limits.
3. **Production:** manual approval, same image. Deploy the new revision with no traffic, open it on its own address, then move all traffic.

Rollback means switching to the previous revision, so each migration must work with the previous version of the code.

### Monitoring and backups

- **Alerts:** 5xx rate, p95 latency, instance restarts, database connections and disk. Uptime checks cannot pass the sign-in page, so the health probe and the error rate cover that.
- **Cost:** a GCP budget alert, and a monthly spend limit set in the Claude console. That limit is the real protection against a runaway bill.
- **Ingestion:** alert when a sync fails, and when no sync has succeeded for an hour. Each run logs how many documents were added, changed, skipped and removed.
- **Answer quality:** refusal rate and citations removed by the grounding check, from the log line above. A jump in either is an early sign of a problem.
- **Backups:** daily with 7 days of point-in-time recovery. Do one restore before launch and write down the steps. The bucket is versioned, and the chunks and vectors can be rebuilt from it with one sync.
- **If the Claude API is down:** the app still returns the retrieved passages, and the maps are unaffected.

### Monthly cost

| Item | Production | Staging |
| --- | --- | --- |
| Cloud Run | about $13 (one idle instance) | under $1 |
| Cloud SQL with storage and backups | about $30 | about $10 |
| Bucket, scheduled sync, registry, secrets, logs | about $2 | under $1 |

Claude is on top: roughly one cent per question on Sonnet 5.6.

## Stage 2: under load

Cloud Run already spreads requests over its instances, so going from one instance to several needs no load balancer. What changes is that anything kept in one instance's memory stops being shared. Today that is only the delivery route cache, which is safe because every instance works out the same routes.

| Add | When | Why |
| --- | --- | --- |
| More instances | CPU stays above 60%, or p95 latency rises | Raise max instances. Embedding a question uses the CPU, so this is the first limit we expect to hit. |
| Key-value store (Memorystore for Valkey, smallest size, about $35 a month) | As soon as we regularly run more than one instance | Shared state that every instance must agree on. See below. |
| Sync on upload | Staff find 15 minutes too slow | An upload event starts the job at once. It needs a small workflow in between, so it waits until someone asks. |
| PDF and Word files | Staff have documents they cannot paste as Markdown | A conversion step in the job. Tables and scans are where quality is lost, so test it on real files first. |
| Upload page with preview | Editors are not comfortable with the console | Shows how a document was split before it goes live. |
| Bigger database or connection pooling | Connections pass 70% of the limit | Each new instance takes 10 connections. Move to a dedicated-core instance, which also brings an SLA. |
| Load balancer with Cloud Armor | The app gets a custom domain or outside users | Rate limiting and filtering at the edge. Sign-in then moves from the service to the load balancer, since it cannot be on both. |
| Regional high availability for Cloud SQL | Downtime costs more than the second instance | Automatic failover. |

### What goes in the key-value store

- **Answer cache:** the same question with the same map selection returns the stored answer. Keys include a version that every sync with changes increases, so new documents never serve old answers. This saves the most money and time.
- **Rate limit per user** on `/api/ask`, using the signed-in email. A limit kept in memory would be multiplied by the number of instances.
- **Delivery routes,** so each instance does not work them out again.

Rules for it: reached over the same private network, every key has an expiry, and the app keeps working without it. If the store is down, the app answers without the cache and applies no rate limit. Nothing is stored there that cannot be rebuilt, and saved plans stay in PostgreSQL.

To make that step small, stage 1 puts the route cache behind one small cache module. Stage 2 then changes that module, not its callers.

## Left out on purpose

- **Kubernetes, multiple regions, read replicas:** no need at this size.
- **Cloud CDN:** the pages are private.
- **Streaming answers:** better for users, and a code change, not a deployment one.
