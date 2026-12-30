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

## Delivery routes

The map also shows how the 735 sample orders could be grouped into trips from the depot. The method is Clarke-Wright savings, in `src/lib/planner/routes.ts`:

1. Give every order its own trip: depot, order, depot.
2. For each pair of orders, work out what joining their trips saves: `d(depot, A) + d(depot, B) − d(A, B)`.
3. Take the largest saving first. Join two trips when both orders are at an end of their trip and the joined trip fits the limit on orders.

| Most orders per trip | Trips | Straight-line distance |
| --- | --- | --- |
| 1 (starting point) | 735 | 4,830 km |
| 10 | 74 | 617 km |
| 20 (default) | 38 | 393 km |
| 40 | 19 | 275 km |

**Choices**

- **Clarke-Wright, not OR-Tools.** It is short, needs no new dependency and can be explained step by step. OR-Tools could find shorter routes and handle time windows, at the price of a heavier dependency.
- **No route polishing (2-opt) and no packing of trips into shifts.** Left out to keep the first version simple. The routes are good, not proven shortest.
- **One trip at a time on the map.** All 38 together, meeting at the depot, were unreadable.
- **Worked out once.** Routes are calculated once per trip size and kept until the app restarts.
- **Map follows the trip.** Pressing previous or next moves the map to that trip.
- **Repeatable.** Ties are broken by order index. Unlike the cost engine, distances use floating point, so savings under a millimetre are ignored as noise.

**Assumptions and limits**

- 20 orders per trip is a placeholder, not a figure from the business.
- Every trip returns to the depot to reload, including the last one of the day. A trip is one load, not one rider.
- Distances are straight lines, so road distances will be longer.
- Shift length is not checked.
- Routes use the sample order locations. Editing order counts in the table does not change them.
- Routes do not feed the rider or cost figures.

## Limits of the cost plan

Each zone is staffed separately. Sharing riders between neighbours could need closer to 23 than 25. Orders are treated as spread evenly over the shift, with no peaks. A ±10% run can give a fractional order count, which is read as a daily average.
