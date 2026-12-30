# Plotwise orientation tasks

One app covering all three tasks, sharing a database, map code and Docker setup.

| Task | Page | Write-up |
| --- | --- | --- |
| 1. Bike-Share Coverage Explorer | `/coverage` | [task-1-writeup.md](docs/task-1-writeup.md) |
| 2. Delivery-Zone Capacity and Cost Planner | `/planner` | [task-2-writeup.md](docs/task-2-writeup.md) |
| 3. Air-Quality Sensor Assistant | `/assistant` | [task-3-writeup.md](docs/task-3-writeup.md), [deployment plan](docs/DEPLOYMENT.md) |

Also: [AI-usage log](docs/AI_USAGE_LOG.md), [project review](docs/REVIEW.md). Stack: TypeScript, Next.js (App Router), React, Tailwind, PostgreSQL with PostGIS and pgvector, MapLibre GL JS, Turf.js, Zod, [beUI](https://beui.dev) components.

## Run it

```sh
cp .env.example .env     # optional: add ANTHROPIC_API_KEY (Claude) or OPENROUTER_API_KEY (free model) for Task 3
docker compose up --build
```

Open http://localhost:3003. On start the app runs the migrations, loads the sample data and ingests the documents. The first start downloads the embedding model from Hugging Face. If ports are taken, set `APP_PORT` or `DB_PORT`.

Tests need no database or network: `npm ci && npm test`.

For local development: `docker compose up -d db`, then `npm ci`, `npm run setup`, `npm run dev`.

## Structure

| Path | Contents |
| --- | --- |
| `db/migrations` | versioned SQL, applied in order by `scripts/migrate.ts` |
| `scripts/seed`, `data` | sample data |
| `src/lib/*/repo.ts` | all database access: raw, parameterised SQL, no ORM |
| `src/lib/*/schema.ts` | Zod schemas for every request and response |
| `src/app/api` | route handlers |
| `src/components` | UI; `components/map` is shared by the three pages, including the dark map style in `darkStyle.ts` |
| `src/components/motion`, `src/components/agents` | beUI components, copied in as source (MIT, `licenses/beui.txt`) |

Coordinates are stored as `geometry` in SRID 4326. Anything measured in metres is cast to `geography`; containment stays in `geometry`. Each has a matching GiST index.

## Task 1: coverage explorer

`stations` holds 742 London cycle hire stations (id, name, area, docks, point).

| Endpoint | Query |
| --- | --- |
| `GET /api/stations` | all stations as GeoJSON |
| `GET /api/stations/nearby?lng&lat&radius_m` | `ST_DWithin`, nearest first |
| `GET /api/stations/buffers?radius_m` | `ST_Union` of `ST_Buffer` around every station |
| `POST /api/coverage` | `ST_Intersects` for stations inside the area; `ST_Intersection` and `ST_Difference` with the buffers for the covered part and the gaps |

Turf.js shows the area, covered share and nearest station instantly. PostGIS replaces the estimate when drawing ends.

Query plan for stations within 500 m of Trafalgar Square, using the index on `geom::geography`:

```
Bitmap Heap Scan on stations  (cost=4.37..188.92 rows=1 width=19) (actual time=0.028..0.049 rows=11 loops=1)
  Filter: st_dwithin((geom)::geography, '<point>'::geography, '500'::double precision, true)
  Rows Removed by Filter: 4
  Heap Blocks: exact=5
  ->  Bitmap Index Scan on stations_geog_gix  (cost=0.00..4.37 rows=14 width=0) (actual time=0.021..0.021 rows=15 loops=1)
        Index Cond: ((geom)::geography && _st_expand('<point>'::geography, '500'::double precision))
Planning Time: 0.081 ms
Execution Time: 0.062 ms
```

## Task 2: delivery planner

`delivery_zones` (polygons, km per drop), `delivery_orders` (points), `depots`, `planning_assumptions` and `plan_runs` (saved inputs and results). Orders are assigned to zones with `ST_Intersects`; an order on a shared edge goes to the first zone by code, so it is counted once. `ST_DWithin` finds orders near the depot.

For each zone:

| Result | Formula |
| --- | --- |
| Minutes per drop | km per drop × 60 ÷ speed + handling |
| Workload | orders × minutes per drop |
| Capacity per rider | shift hours × 60 × productive time ÷ 100 |
| Riders | workload ÷ capacity, rounded up |
| Wage cost | riders × shift hours × hourly wage |
| Distance cost | orders × km per drop × cost per km |
| Cost per delivery | (wage cost + distance cost) ÷ orders; none when there are no orders |

Money is rounded half up to the penny, once, in the result. Totals add unrounded values. The engine is `src/lib/planner/engine.ts`; its tests are in `tests/engine.test.ts` (`npx vitest run tests/engine.test.ts`).

`GET /api/planner/routes?max_orders` joins the sample orders into trips from the depot with the Clarke-Wright savings method (`src/lib/planner/routes.ts`). The map shows one trip at a time. Distances are straight lines, and the routes do not feed the cost plan.

`POST /api/planner/runs` saves a plan. `GET /api/planner/runs/:id` recalculates it from its stored inputs and reports whether the result is identical.

## Task 3: air-quality assistant

How an answer is produced:

1. **Ingest** (`scripts/ingest.ts`): each `##` section of a document becomes one chunk, stored with its document and section. Long sections split on paragraph boundaries.
2. **Retrieve** (`src/lib/rag/retrieve.ts`): full-text search and pgvector similarity run in one SQL statement and are merged with reciprocal rank fusion. The top 6 passages are kept.
3. **Prompt** (`src/lib/rag/prompt.ts`): passages are ordered best first and labelled `P1`..`P6` with document and section. Four few-shot examples cover a direct answer, a combined answer, a refusal and a partial answer. They use river gauges, so no example fact can leak into an air-quality answer.
4. **Generate** (`src/lib/rag/llm.ts`): Claude returns JSON constrained to a schema.
5. **Validate and ground** (`src/lib/rag/answer.ts`): the JSON is checked with Zod. Each citation must name a retrieved passage and quote text that is really in it, otherwise it is removed. An answer with no surviving citation becomes "not in the documents".

**Map selection:** on the sensor map you can search near a point or draw up to five areas, reshape them and delete each one. What is selected is sent with every question. The page sends only the shapes; the server looks up the sensors in them (`src/lib/rag/selection.ts`) and adds one passage per area, such as `Map selection › Area 1`, after the document passages. Those passages are cited and quote-checked like the rest, so you can ask "which of the selected sensors are above the Amber level?".

**Why hybrid retrieval:** the documents are full of exact tokens (AQ-350, WARMUP, 55 µg/m³) that keyword search finds reliably, while people phrase questions loosely, which embeddings handle better. Embeddings run in-process (all-MiniLM-L6-v2), so retrieval needs no API key.

`sensors` and `readings` hold the network, `documents` and `chunks` the text with its `tsvector` and `vector(384)`. `GET /api/sensors/nearby` uses `ST_DWithin` and `POST /api/sensors/within` uses `ST_Intersects`.

With only `OPENROUTER_API_KEY` set, a free model on OpenRouter answers instead of Claude. Free models have daily limits, and their hosts may keep or train on what is sent, so use them only with the invented sample documents.

Without an API key, answers come from a simple extractive stub; retrieval, prompting, validation and grounding are the same code. The UI shows which model answered.

Run the evaluation (22 short Claude calls when a key is set):

```sh
docker compose exec app npm run eval
docker compose cp app:/app/eval/. ./eval/     # copy the results out
```

## Data

- **Stations:** Transport for London cycle hire points, from the CC0-licensed [spData](https://github.com/Nowosad/spData) package. A past snapshot, not live data. Powered by TfL Open Data.
- **Everything else** (zones, orders, costs, sensors, readings, documents) is invented. Place names are real; the numbers are not.
- **Map tiles:** OpenFreeMap, © OpenStreetMap contributors.
