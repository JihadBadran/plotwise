# Evaluation results: anthropic:claude-sonnet-5-6

Embedder: `local`. 22 questions (15 answerable, 7 unanswerable).

| Metric | Result |
| --- | --- |
| Retrieval hit (expected section in top-k) | 100% (15/15) |
| Correctness (answerable, all required facts present) | 100% (15/15) |
| Citation accuracy (citations pointing at an expected section) | 92% (24/26) |
| Answerable questions with at least one correct citation | 100% (15/15) |
| Correct refusals (unanswerable declined) | 100% (7/7) |
| False refusals (answerable declined) | 0% (0/15) |
| Errors | 0 |
| Citations removed by the grounding check | 0 |

| id | answerable | status | retrieved | correct | citations ok | answer |
| --- | --- | --- | --- | --- | --- | --- |
| a01 | yes | answered | yes | yes | 1/1 | Replace the AQ-200 inlet filter every 6 months, or sooner at sites next to construction work [P1]. |
| a02 | yes | answered | yes | yes | 2/2 | A Red PM2.5 alert is raised when the rolling 24-hour mean at a sensor exceeds 55 µg/m³ [P1]. |
| a03 | yes | answered | yes | yes | 2/2 | The AQ-350's electrochemical gas cells need 48 hours to stabilise after power-on [P2]. Readings taken in that period are flagged WARMUP and must not be used for alerts or published statistics [P2]. |
| a04 | yes | answered | yes | yes | 1/1 | The AQ-200's internal backup battery keeps it logging for up to 8 hours during a mains failure [P1]. |
| a05 | yes | answered | yes | yes | 1/1 | Dense fog pushed relative humidity to 97 %, and a fault in firmware version 2.3.1 stopped the HUMIDITY flag being applied, so the inflated readings were included in the 24-hour mean [P5]. |
| a06 | yes | answered | yes | yes | 2/2 | A Red alert pages the duty officer and emails the regional public health contact [P1]. If it is not acknowledged within 30 minutes, it escalates to the network manager [P1]. |
| a07 | yes | answered | yes | yes | 1/1 | In the particulate span check, the sensor passes if its hourly PM2.5 values are within ±15 % of the reference monitor across the 72-hour co-location period [P1]. |
| a08 | yes | answered | yes | yes | 1/1 | Mount the sensor inlet between 2.5 m and 4 m above ground [P1]. |
| a09 | yes | answered | yes | yes | 1/1 | A daily mean is published only when at least 18 of the 24 hourly values are valid [P1]. |
| a10 | yes | answered | yes | yes | 3/3 | A Red alert must be acknowledged within 30 minutes [P1], otherwise it escalates to the network manager [P2]. Before acknowledging it, check that neighbouring sensors within 2 km show a similar rise [P1]. |
| a11 | yes | answered | yes | yes | 1/1 | No, the AQ-350 has no internal battery, so a mains failure stops logging immediately [P4]. |
| a12 | yes | answered | yes | yes | 3/5 | The daily means for 6 and 7 August 2024 could not be published because fewer than 18 valid hours were available [P1], the minimum needed out of 24 hourly values [P3]. The site lost mains power for 31 hours, with no data recorded in that period [P4], and after power returned a further 48 hours of gas readings were flagged WARMUP [P1], which are excluded from published daily means [P2]. |
| s01 | yes | answered | yes | yes | 1/1 | LDS-007 Hunslet Road is the only selected sensor with maintenance status [P7]. |
| s02 | yes | answered | yes | yes | 3/3 | Two selected sensors are above the Amber level of 35 µg/m³ [P1]: LDS-005 Armley Gyratory at 36.7 µg/m³ and LDS-007 Hunslet Road at 39.5 µg/m³, though LDS-007 is in maintenance status [P7]. |
| s03 | yes | answered | yes | yes | 1/1 | The area you drew (Area 1) contains 4 sensors: LDS-001, LDS-004, LDS-005 and LDS-007 [P7]. |
| u01 | no | not_found | - | yes | - | The documents cover the AQ-350's measurements, operating conditions and warm-up, but do not state its warranty period. |
| u02 | no | not_found | - | yes | - | The documents do not state an alert threshold for sulphur dioxide; the thresholds they give are for PM2.5, PM10 and NO2. |
| u03 | no | not_found | - | yes | - | The documents do not cover an AQ-500. They give backup battery information only for other sensors, which should not be assumed to apply to it. |
| u04 | no | not_found | - | yes | - | The documents say to replace the AQ-200 inlet filter every 6 months, or sooner at sites next to construction work, but do not state what a replacement filter costs. |
| u05 | no | not_found | - | yes | - | The documents do not name the duty officer on 14 March 2024; they cover duty officer hours and the false Red alert that day, but not who was on duty. |
| u06 | no | not_found | - | yes | - | The map selection gives only 24-hour mean PM2.5 figures and reading times for the selected sensors, not any NO2 readings. |
| u07 | no | not_found | - | yes | - | Nothing is selected on the map, so I can't tell which sensors are under maintenance. Select an area on the map and ask again. |
