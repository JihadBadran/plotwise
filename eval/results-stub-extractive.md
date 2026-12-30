# Evaluation results: stub:extractive

Embedder: `local`. 22 questions (15 answerable, 7 unanswerable).

| Metric | Result |
| --- | --- |
| Retrieval hit (expected section in top-k) | 100% (15/15) |
| Correctness (answerable, all required facts present) | 33% (5/15) |
| Citation accuracy (citations pointing at an expected section) | 80% (8/10) |
| Answerable questions with at least one correct citation | 53% (8/15) |
| Correct refusals (unanswerable declined) | 86% (6/7) |
| False refusals (answerable declined) | 33% (5/15) |
| Errors | 0 |
| Citations removed by the grounding check | 0 |

| id | answerable | status | retrieved | correct | citations ok | answer |
| --- | --- | --- | --- | --- | --- | --- |
| a01 | yes | answered | yes | yes | 1/1 | Replace the inlet filter every 6 months, or sooner at sites next to construction work. [P1] |
| a02 | yes | answered | yes | NO | 0/1 | On 14 March 2024 the Kirkstall Road sensor raised a Red PM2.5 alert that was later found to be false. [P5] |
| a03 | yes | not_found | yes | NO | - | The documents do not contain an answer to this question. |
| a04 | yes | answered | yes | yes | 1/1 | An internal backup battery keeps it logging for up to 8 hours during a mains failure. [P1] |
| a05 | yes | answered | yes | NO | 1/1 | On 14 March 2024 the Kirkstall Road sensor raised a Red PM2.5 alert that was later found to be false. [P1] |
| a06 | yes | answered | yes | NO | 0/1 | An Amber alert is raised when the mean exceeds 35 µg/m³. [P3] |
| a07 | yes | not_found | yes | NO | - | The documents do not contain an answer to this question. |
| a08 | yes | answered | yes | yes | 1/1 | Mount the inlet between 2.5 m and 4 m above ground. [P1] |
| a09 | yes | answered | yes | yes | 1/1 | A daily mean is published only when at least 18 of the 24 hourly values are valid. [P1] |
| a10 | yes | answered | yes | NO | 1/1 | Before acknowledging a Red alert, check that neighbouring sensors within 2 km show a similar rise; a single sensor rising alone is treated as a possible fault until a technician confirms it. [P1] |
| a11 | yes | not_found | yes | NO | - | The documents do not contain an answer to this question. |
| a12 | yes | answered | yes | yes | 1/1 | The daily means for 6 and 7 August could not be published because fewer than 18 valid hours were available. [P1] |
| s01 | yes | not_found | yes | NO | - | The documents do not contain an answer to this question. |
| s02 | yes | not_found | yes | NO | - | The documents do not contain an answer to this question. |
| s03 | yes | answered | yes | NO | 1/1 | Area 1 is an area the user drew on the map: 13.15 km², centred near 53.7900° N, 1.5500° W. [P7] |
| u01 | no | not_found | - | yes | - | The documents do not contain an answer to this question. |
| u02 | no | not_found | - | yes | - | The documents do not contain an answer to this question. |
| u03 | no | not_found | - | yes | - | The documents do not contain an answer to this question. |
| u04 | no | not_found | - | yes | - | The documents do not contain an answer to this question. |
| u05 | no | answered | - | NO | 0/1 | On 14 March 2024 the Kirkstall Road sensor raised a Red PM2.5 alert that was later found to be false. [P4] |
| u06 | no | not_found | - | yes | - | The documents do not contain an answer to this question. |
| u07 | no | not_found | - | yes | - | The documents do not contain an answer to this question. |
