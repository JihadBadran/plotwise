---
title: AQ-200 Particulate Sensor Manual
type: manual
---

## Overview

The AQ-200 is an optical particulate sensor used at roadside and urban background sites. It reports PM2.5 and PM10 mass concentration in micrograms per cubic metre. It does not measure gases; sites that need nitrogen dioxide readings use the AQ-350 instead.

## Operating conditions

The AQ-200 is rated for ambient temperatures from -20 °C to 50 °C and relative humidity up to 95 % non-condensing. Above 85 % relative humidity the optical chamber over-reads PM2.5, so readings taken above that level are stored with the HUMIDITY flag and excluded from alert calculations.

## Power and connectivity

The unit runs from a 12 V DC supply and draws about 2.5 W. An internal backup battery keeps it logging for up to 8 hours during a mains failure. Data is sent over the cellular modem every 5 minutes. If the connection drops, the sensor buffers up to 14 days of readings locally and uploads them when the link returns.

## Routine maintenance

Clean the inlet mesh every 3 months using a dry soft brush. Replace the inlet filter every 6 months, or sooner at sites next to construction work. Replace the sampling fan every 24 months. Do not use compressed air on the optical chamber; it damages the laser diode alignment.

## Status light

A steady green light means normal operation. Flashing amber means the unit is buffering data because it has no connection. Steady red means a hardware fault: record the fault code shown on the service display and open a ticket with the instrument team.
