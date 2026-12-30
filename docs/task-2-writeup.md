# Task 2 write-up: delivery planner

## Deterministic and testable

- **Pure functions.** `engine.ts` has no database, clock, randomness or network. A test checks that it imports only the decimal library.
- **Exact decimals.** Inputs travel as strings from the database to the engine, so they never become binary floats. `1.005` rounds to `1.01`, where floats give `1.00`.
- **Exact rider counts.** Riders are rounded up, so a tiny division error could add a person. The engine compares whole products instead of a rounded quotient. One test covers a speed of 7 km/h, where the division never ends.
- **One rounding step.** Values are rounded half up when written to the result. Totals add the unrounded values.
- **Independent golden case.** Its expected numbers were calculated separately with exact fractions, including all 16 sensitivity runs.
- **Reproducible.** A saved plan stores its inputs, result and engine version, and can be recalculated and compared.

## Reading the sensitivity table

Each row moves one input by 10% and keeps the rest at base. Riders are whole people, so results move in steps. The figure in brackets is the need before rounding up, and shows how close the next step is.

With the sample data the base is 25 riders and £3.77 per delivery:

- **10% faster riders** save nothing: the need falls from 22.14 to 20.82, but no zone drops a rider. **10% slower** adds two.
- **10% fewer orders raise** the cost per delivery to £4.00, because only one rider is saved while the rest are spread over fewer orders.
- **Hourly wage** moves the cost by £0.34 either way, **fuel** by £0.03.

So the wage and spare capacity matter far more than fuel. The table changes one input at a time and does not show combined effects.

## Limits

Each zone is staffed separately. Sharing riders between neighbours could need closer to 23 than 25. Orders are treated as spread evenly over the shift, with no peaks. A ±10% run can give a fractional order count, which is read as a daily average.
