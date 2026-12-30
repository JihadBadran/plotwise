---
title: Data Quality Flags
type: reference
---

## Flag list

Each reading can carry one or more flags. HUMIDITY: relative humidity was above 85 % on an optical sensor. WARMUP: an electrochemical cell was within its 48 hour stabilisation period. MAINTENANCE: a technician had the sensor in maintenance mode. SPIKE: the value jumped by more than 5 times the previous hour's mean. OFFLINE_GAP: the reading was uploaded late from the local buffer.

## How flags affect published data

HUMIDITY, WARMUP and MAINTENANCE readings are excluded from alerts and from published daily means. SPIKE readings are kept but reviewed by an analyst within 2 working days. OFFLINE_GAP readings are valid data and are treated normally.

## Data completeness

A daily mean is published only when at least 18 of the 24 hourly values are valid. A monthly mean needs at least 75 % valid days.

## Retention

Raw 5-minute readings are kept for 2 years. Hourly and daily aggregates are kept for 10 years.
