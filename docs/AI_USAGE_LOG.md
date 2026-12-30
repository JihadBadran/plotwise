# AI-usage log

Tool: Claude Code, in a cloud session. The project review and delivery routes were done in a later local session.

## Delegated to the agent

The first version of all three tasks: schemas, sample data and documents, spatial queries, planning engine, retrieval, prompts, API, UI, tests, evaluation set, Docker setup and these documents.

Decided by the candidate: use retrieval in Task 3 and build it first, use Turf.js with the draw-an-area feature, put all three tasks in one app, deploy on GCP, including the main choices in the deployment plan, and the look: beUI components with a black map style based on a reference image.

Added later: a [project review](REVIEW.md), and delivery routes for Task 2 (method, API, map display, tests and write-up). The candidate asked for a simple optimisation. The agent recommended Clarke-Wright savings followed by 2-opt and packing trips into shifts. The candidate chose Clarke-Wright alone, and had the map changed after finding all the routes at once too messy. The limit of 20 orders per trip is the agent's placeholder. The candidate also set Sonnet as the most expensive model allowed for answers, so the Task 3 default moved from Claude Opus 5.6 to Claude Sonnet 5.6. The candidate then asked for a free model for now, so OpenRouter was added as a second provider. The candidate then asked for everything to be proven and fixed, with Opus planning and Sonnet implementing, and nothing committed. The fixes: trip stepping and map fit, a route cache, clearer model errors and a Claude timeout, a slow-wait message and visible error notes, retry after a failed embedding model load, removal of deleted documents on ingest, a local-only database port, port 3003 in the Dockerfile and README, an icon, and ignoring the editor folder.

Added after that: the candidate noticed that drawn areas were not given to the assistant, and asked for the selected sensors and drawn areas as context, for several areas at once, and for a way to delete an area. The agent built this directly: the map now keeps up to five areas, and the selection is sent with each question as extra passages that are cited and quote-checked. The candidate also dropped the plan to try a free OpenRouter model.

## Libraries considered for Task 3

The candidate suggested both. The agent looked into them and recommended against each, and the candidate kept the existing code.

| Library | Finding | Outcome |
| --- | --- | --- |
| LlamaIndex.TS | Its repository says it is deprecated and no longer maintained. The Python version would need a second service. | Not used |
| RagLeap (`@ragleap/rag` 0.2.0) | Read the package source, did not run it. Its hybrid search is close to ours, but it splits text by word count with no built-in section field, lists every passage sent as a citation, and does not use Zod. First released in October 2026. | Not used |

With nine documents, one SQL query and a short pipeline are easier to test and explain.

## Found and corrected while testing

| Task | Problem | How it showed up | Fix |
| --- | --- | --- | --- |
| All | Map data never drew: MapLibre 6 could not find its worker under Next.js | Browser test (type check and build both passed) | Set the worker URL explicitly |
| All | Map had zero height: MapLibre's CSS overrode the layout class | Screenshot | Size the container explicitly |
| All | TypeScript 7 broke the Next.js 15 build | Build failure | Pin TypeScript 5 |
| All | Database image relied on an apt mirror, then on a newer glibc | Building and loading the extension | Copy pgvector from its Bookworm image |
| All | PostGIS image has no Apple silicon build | Inspecting the image manifest | Set the platform in compose |
| 1 | The drawing tool's fill hid the coverage gaps | Screenshot | Make the fill almost clear |
| 1 | Area shown did not equal covered plus gaps | Comparing the panel's figures | Show the PostGIS area once it arrives |
| 1 | Coverage estimate blinked off when a corner was placed | Browser test | Ignore repeated points in the crossing check; add a test |
| 2 | Daily cost was cut off on phones | Screenshot | Two columns on narrow screens |
| 2 | Trips on opposite sides of the depot were joined for no saving, because of floating-point noise | New unit test | Ignore savings under a millimetre |
| 2 | All 38 routes at once hid the map | Candidate's feedback | Show one trip at a time |
| All | The API key was put in `.env.example`, a tracked file, instead of `.env` | The planning agent found it, and also displayed the file in its own log | Key moved to `.env` without being displayed. It was never committed and never in an image. Replacing it was recommended |
| 3 | The stub gave wrong answers to suggested questions | Evaluation | Run Claude Sonnet 5.6 |
| 3 | "Outline crosses itself" shown while still drawing | Browser test | Warn only once the area is finished |

## Checked independently

- Task 1: coverage share compared with 40,000 random points.
- Task 2: golden numbers calculated separately with exact fractions, outside the engine.
- Task 3: Claude request and error handling tested against a fake local server. This checks the code, not answer quality.
- Task 3: evaluation run on Claude Sonnet 5.6 by the main session, 17 calls plus one test question.
- Task 2: trip buttons checked in a headless browser, including wrapping past the last trip and the map moving to the trip.
- Task 3: drawing two areas, deleting the first, adding another and asking a question, in a headless browser. The request held both areas and the answer cited both. The evaluation was rerun on 22 questions, five of them with a map selection.

## Reviewed by the candidate

**Read**

- Reviewed migrations, algorithms for engine for simple calculations, ui presentation, archetecture and how it is optimized.

**Questioned**

- How is the delivery plan made as an example?
- Were the review and the choices documented? They were not, so they were added.

**Changed**

- Asked for a simple optimisation, and chose Clarke-Wright savings alone, as using or-tools is an overkill for now.
- Found the map messy with every route drawn, so it now shows one trip at a time.
- 
