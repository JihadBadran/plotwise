---
title: Alert Thresholds and Notification Policy
type: policy
---

## PM2.5 thresholds

PM2.5 alerts use the rolling 24-hour mean at each sensor. An Amber alert is raised when the mean exceeds 35 µg/m³. A Red alert is raised when it exceeds 55 µg/m³. Alerts clear automatically once the mean has stayed below the threshold for 3 consecutive hours.

## PM10 thresholds

PM10 alerts also use the rolling 24-hour mean. Amber is raised above 50 µg/m³ and Red above 100 µg/m³.

## NO2 thresholds

NO2 alerts use the 1-hour mean. Amber is raised above 200 µg/m³ and Red above 400 µg/m³. Only AQ-350 sensors report NO2.

## Who is notified

An Amber alert sends an email to the duty officer. A Red alert pages the duty officer and emails the regional public health contact. If a Red alert is not acknowledged within 30 minutes it escalates to the network manager.

## Data excluded from alerts

Readings carrying the HUMIDITY, WARMUP or MAINTENANCE flag are excluded from alert means. A sensor needs at least 75 % valid readings in the averaging window for an alert to be evaluated; below that the sensor shows as "insufficient data" instead of a colour.
