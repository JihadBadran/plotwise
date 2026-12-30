# Task 3 write-up: evaluation of the assistant

The set in `eval/questions.json` has 22 questions: 15 answerable and 7 not. Five of them come with a map selection (a drawn area with four sensors): three can be answered from it, one asks for a figure the selection does not hold, and one refers to "the selected sensors" with nothing selected. The unanswerable ones are near misses on purpose, for example a warranty period for a sensor whose manual never mentions warranty.

## Results

| Metric | Stub model (no API key) | Claude Sonnet 5.6 |
| --- | --- | --- |
| Expected section retrieved or selected | 15/15 | 15/15 |
| Correct answers | 5/15 | 15/15 |
| Citations pointing at an expected section | 8/10 | 24/26 |
| Unanswerable questions declined | 6/7 | 7/7 |
| Answerable questions wrongly declined | 5/15 | 0/15 |

Retrieval finds the right section every time. With the offline hash embedder instead of MiniLM it was 10/12. The stub copies one sentence and cannot reason, so its column is a floor and a check that the pipeline runs, not the expected quality.

The Claude column is a single run with embedder all-MiniLM-L6-v2, saved in `eval/results-anthropic-claude-sonnet-5-6.md` and `eval/results-anthropic-claude-sonnet-5-6.json`. It had no errors, and the grounding check removed no citations.

Answers can also come from a free model through OpenRouter. That path is tested only against mocked replies and has not been run live, so it has no column.

## Map selection as context

The areas drawn on the sensor map, or the search circle, are sent with each question. The page sends only the shapes. The server finds the sensors in them with PostGIS and gives the model one extra passage per area ("Map selection › Area 1"), with one sentence per sensor: code, name, model, status, 24-hour PM2.5 mean and time of the latest reading. These passages are cited and quote-checked like document passages, so a made-up sensor or reading is removed the same way a made-up quote is.

Claude answered all three selection questions correctly, including s02, which needs two readings from the selection (36.7 and 39.5) compared with the Amber limit (35) from the documents. It declined both selection questions that cannot be answered. The stub cannot use the selection at all.

Limits: each question still stands alone, with no follow-up. The selection gives PM2.5 only. At most five areas are sent. The model does the comparison of numbers itself, and the quote check proves the readings are real, not that the comparison is right.

## Known failure cases

- **Right topic, wrong sentence (stub):** a02 and a06 ask about Red alerts and get a different alert sentence. The citation is genuine but does not answer the question.
- **Missed refusal (stub):** u05 asks who the duty officer was on 14 March 2024. The stub returns the incident summary for that date.
- **Claude on the same questions:** it got a02, a06 and u05 right. No wrong answer or missed refusal showed up in this set.
- **Citations outside the expected list (Claude):** both are in a12, which also cited the incident's "Summary" and the "How flags affect published data" section of data-quality-flags. Both support the answer. The expected list names only two sections, so this is a limit of the scoring, not a wrong source.
- **Limit of the grounding check:** it proves a quote is in the cited passage, not that the quote supports the claim. The stub failures above pass it. A second model call that judges support would be the next step.

## Limits of the evaluation

Correctness is a keyword check, so an answer with the right number and wrong reasoning would pass. The questions and documents were written together, which favours retrieval. Twenty-two questions are too few to separate small differences between versions. A score of 15/15 on 22 questions written alongside the documents is not evidence of quality on real questions.

## With more time

A support-judging step, a minimum retrieval score for refusing early, questions written by someone who has not seen the documents, and streamed answers.
