# AI-usage log: Task 3

Tool: Claude Code, in a cloud session.

## Delegated to the agent

Everything in this first version: schema, sample data and documents, retrieval, prompts, grounding check, API, map UI, tests, evaluation set, Docker setup and these documents.

Decided by the candidate: build the RAG task first, and use Turf.js for the draw-an-area feature.

## Found and corrected while testing

| Problem | How it showed up | Fix |
| --- | --- | --- |
| Map data never drew: MapLibre 6 could not find its worker under Next.js | Browser test (type check and build both passed) | Set the worker URL explicitly |
| Map had zero height: MapLibre's CSS overrode the layout class | Screenshot | Size the container explicitly |
| TypeScript 7 broke the Next.js 15 build | Build failure | Pin TypeScript 5 |
| Database image relied on an apt mirror | Image build failure | Copy pgvector from its official image |
| Copied pgvector needed a newer glibc than the PostGIS image | Loading the extension in the built image | Use the Bookworm variant |
| PostGIS image has no Apple silicon build | Inspecting the image manifest | Set the platform in compose |
| "Outline crosses itself" shown while still drawing | Browser test | Warn only once the area is finished |

## Reviewed by the candidate

_To be completed by the candidate: what you read, what you questioned and what you changed._
