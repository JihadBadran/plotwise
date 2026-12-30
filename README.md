# Air-Quality Sensor Assistant (Orientation Task 3)

Ask questions about a sensor network in plain language and get answers that cite the team's documents, next to a map of the sensors. Next.js (App Router), React, Tailwind, PostgreSQL + PostGIS + pgvector, MapLibre, Turf.js and Claude.

Also here: [evaluation write-up](docs/WRITEUP.md), [deployment plan](docs/DEPLOYMENT.md), [AI-usage log](docs/AI_USAGE_LOG.md).

## Run it

```sh
cp .env.example .env     # optional: add ANTHROPIC_API_KEY to use Claude
docker compose up --build
```

Open http://localhost:3000. On start the app migrates, seeds 30 sensors and ingests the 9 documents; restarts skip unchanged documents. The first start downloads the embedding model from Hugging Face. If ports are taken, set `APP_PORT` or `DB_PORT`.

Without an API key, answers come from a simple extractive stub. Retrieval, prompt construction, validation and grounding are the same code either way. The UI shows which model answered.

## Run the evaluation and tests

```sh
docker compose exec app npm run eval                 # inside the stack
docker compose cp app:/app/eval/. ./eval/            # copy the results out

npm ci && npm test                                   # unit tests: no database or network
```

The evaluation writes `eval/results-<model>.md` and `.json`. With a key set it makes 17 short Claude calls.

For local development: `docker compose up -d db`, then `npm ci`, `npm run setup`, `npm run dev`.

## How an answer is produced

1. **Ingest** (`scripts/ingest.ts`): each `##` section of a document becomes one chunk, stored with its document and section. Long sections split on paragraph boundaries.
2. **Retrieve** (`src/lib/rag/retrieve.ts`): full-text search and pgvector similarity run in one SQL statement and are merged with reciprocal rank fusion. The top 6 passages are kept.
3. **Prompt** (`src/lib/rag/prompt.ts`): passages are ordered best first and labelled `P1`..`P6` with document and section. Four few-shot examples cover a direct answer, a combined answer, a refusal and a partial answer. They use river gauges, so no example fact can leak into an air-quality answer.
4. **Generate** (`src/lib/rag/llm.ts`): Claude returns JSON constrained to a schema.
5. **Validate and ground** (`src/lib/rag/answer.ts`): the JSON is checked with Zod. Each citation must name a retrieved passage and quote text that is really in it, otherwise it is removed. An answer with no surviving citation becomes "not in the documents".

**Why hybrid retrieval:** the documents are full of exact tokens (AQ-350, WARMUP, 55 µg/m³) that keyword search finds reliably, while people phrase questions loosely, which embeddings handle better. Embeddings run in-process (all-MiniLM-L6-v2), so retrieval needs no API key.

## Data model and spatial queries

`sensors` (point, SRID 4326) → `readings` (hourly PM2.5, PM10, NO2); `documents` → `chunks` (text, `tsvector`, `vector(384)`). Migrations are in `db/migrations`, and all access is raw parameterised SQL.

| Endpoint | Query |
| --- | --- |
| `GET /api/sensors` | all sensors as GeoJSON with their latest 24-hour PM2.5 mean |
| `GET /api/sensors/nearby?lng&lat&radius_m` | `ST_DWithin` on `geography`, so the radius is in metres, not degrees |
| `POST /api/sensors/within` | `ST_Intersects` on `geometry`; containment needs no distance |
| `POST /api/ask` | the pipeline above |

terra-draw handles drawing and editing the area. Turf.js gives the live area and sensor count, and PostGIS gives the final list. Requests and responses are validated with Zod.

The radius search uses the expression index on `geom::geography`:

```
Index Scan using sensors_geog_gix on sensors s (actual time=13.566..13.647 rows=7 loops=1)
  Index Cond: ((geom)::geography && _st_expand('…'::geography, '3000'::double precision))
  Filter: st_dwithin((geom)::geography, '…'::geography, '3000'::double precision, true)
Planning Time: 4.128 ms
Execution Time: 13.687 ms
```

Sensor sites, readings and documents are invented sample data. Place names are real, but the readings are not measurements. Map tiles: OpenFreeMap, © OpenStreetMap contributors.
