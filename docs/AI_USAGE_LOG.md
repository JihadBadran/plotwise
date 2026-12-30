# AI-usage log

Tool: Claude Code, in a cloud session.

## Delegated to the agent

The first version of all three tasks: schemas, sample data and documents, spatial queries, planning engine, retrieval, prompts, API, UI, tests, evaluation set, Docker setup and these documents.

Decided by the candidate: use retrieval in Task 3 and build it first, use Turf.js with the draw-an-area feature, put all three tasks in one app, deploy on GCP, including the main choices in the deployment plan, and the look: beUI components with a black map style based on a reference image.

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
| 3 | "Outline crosses itself" shown while still drawing | Browser test | Warn only once the area is finished |

## Checked independently

- Task 1: coverage share compared with 40,000 random points.
- Task 2: golden numbers calculated separately with exact fractions, outside the engine.
- Task 3: Claude request and error handling tested against a fake local server. This checks the code, not answer quality.

## Reviewed by the candidate

_To be completed by the candidate: what you read, what you questioned and what you changed._
