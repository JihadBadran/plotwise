# Project review, 30 December 2026

Reviewed by Claude Code at the candidate's request, with the app running in Docker on port 3003. All seven findings below were fixed later the same day; how each was checked is in the table.

## Checked

- Type check passed, and so did all 69 unit tests (78 after the delivery routes were added, 102 now).
- All three pages and their maps load in a browser. Map clicks work on the coverage and sensor maps.
- The read endpoints, coverage analysis, plan calculation and assistant respond. The invalid coordinates, missing parameters and self-crossing area that were tried return a clear 400.

Drawing, adding and deleting areas on the sensor map was checked in a browser later, with the map selection work.

Not checked: drawing an area on the coverage and planner maps, saving a plan, and a live answer from the free OpenRouter model.

## Findings

| # | Finding | Where | Suggested fix | Basis | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Without an API key the stub answers, and it gets two of the four suggested questions wrong. The evaluation has not been run with Claude. | `src/lib/rag/llm.ts`, `eval/` | Set `ANTHROPIC_API_KEY` and run `npm run eval` | Seen running | Fixed: evaluation run on Claude Sonnet 5.6, 15/15 correct and 7/7 declined on the current 22 questions |
| 2 | The move from port 3000 to 3003 is unfinished: two places still say 3000. | `README.md` ("Run it"), `Dockerfile` (`EXPOSE`) | Update both, or go back to 3000 and set `APP_PORT` locally | Seen in the files | Fixed: `Dockerfile` and `README.md` say 3003 |
| 3 | A document deleted from `corpus/` stays in the database and can still be cited. | `scripts/ingest.ts` | Delete documents whose file is gone | Read in the code, not reproduced | Fixed: checked with a dummy row |
| 4 | If the embedding model fails to load once, every question fails until a restart, because the failed attempt is kept. | `src/lib/rag/embed.ts` | Clear the stored promise on failure | Read in the code, not reproduced | Fixed: unit test |
| 5 | Postgres is published on all network interfaces with a known password. | `docker-compose.yml` | Publish on `127.0.0.1` only | Seen running | Fixed: compose shows `127.0.0.1:5432` |
| 6 | There is no favicon, so each page logs a 404. | `src/app` | Add an icon | Seen running | Fixed: `icon.svg` is served; `/favicon.ico` itself still returns 404 |
| 7 | The editor folder `.openidea/` is not ignored by git. | `.gitignore` | Ignore it | Seen in git status | Fixed |

Exit code 137 on the app container is not a crash. It was force-killed when the stack was stopped, at the same moment the database shut down normally.

## Open questions

- Will the assistant use Claude, and who provides the key? Answered: yes, Claude Sonnet 5.6 by default, with the candidate's key.
- Is 3003 the permanent port? Treated as permanent, not confirmed.
- How many orders can a rider carry per trip? The routes use 20 as a placeholder.
- Do riders return to the depot after their last delivery?
- Should port 3003 be limited to this machine? With a key set, anyone on the local network can spend it.

## Remaining limits

- The free OpenRouter model has never been run live.
- Delivery routes do not feed the rider or cost figures, and ignore edited order counts.
- Distances are straight lines, and shift length is not checked.
- 20 orders per trip is a placeholder.
- The Claude timeout and the empty-corpus error in ingest have not been exercised.
