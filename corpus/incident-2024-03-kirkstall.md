---
title: Incident Note 2024-03 Kirkstall Road False Red Alert
type: incident
---

## Summary

On 14 March 2024 the Kirkstall Road sensor raised a Red PM2.5 alert that was later found to be false. The public health contact was emailed before the error was caught.

## Cause

Dense fog pushed relative humidity to 97 %. A firmware fault in version 2.3.1 stopped the HUMIDITY flag being applied, so the inflated readings were included in the 24-hour mean.

## Actions taken

The alert was withdrawn after 50 minutes. All AQ-200 units were updated to firmware 2.3.2 by 22 March 2024. The affected readings were re-flagged and the daily mean was republished.

## Lessons

Firmware updates are now tested against a humidity chamber before release. The duty officer checks the weather feed before confirming any Red alert raised during fog.
