# Task 3 write-up: evaluation of the assistant

The set in `eval/questions.json` has 17 questions: 12 answerable and 5 not. The unanswerable ones are near misses on purpose, for example a warranty period for a sensor whose manual never mentions warranty.

## Results

| Metric | Stub model (no API key) | Claude |
| --- | --- | --- |
| Expected section retrieved in top 6 | 12/12 | not run yet |
| Correct answers | 5/12 | not run yet |
| Citations pointing at an expected section | 7/9 | not run yet |
| Unanswerable questions declined | 4/5 | not run yet |
| Answerable questions wrongly declined | 3/12 | not run yet |

Retrieval finds the right section every time. With the offline hash embedder instead of MiniLM it was 10/12. The stub copies one sentence and cannot reason, so its column is a floor and a check that the pipeline runs, not the expected quality.

## Known failure cases

- **Right topic, wrong sentence (stub):** a02 and a06 ask about Red alerts and get a different alert sentence. The citation is genuine but does not answer the question.
- **Missed refusal (stub):** u05 asks who the duty officer was on 14 March 2024. The stub returns the incident summary for that date.
- **Limit of the grounding check:** it proves a quote is in the cited passage, not that the quote supports the claim. The stub failures above pass it. A second model call that judges support would be the next step.

## Limits of the evaluation

Correctness is a keyword check, so an answer with the right number and wrong reasoning would pass. The questions and documents were written together, which favours retrieval. Seventeen questions are too few to separate small differences between versions.

## With more time

A support-judging step, a minimum retrieval score for refusing early, questions written by someone who has not seen the documents, and streamed answers.
