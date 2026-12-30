/**
 * Delivery routes by the Clarke-Wright savings method.
 *
 *  1. Start with one trip per order: depot → order → depot.
 *  2. Joining the trips of orders i and j removes one drive back to the depot
 *     and one out again, and adds the drive between them. That saves
 *     d(depot, i) + d(depot, j) − d(i, j).
 *  3. Go through all pairs, largest saving first. Join two trips when both
 *     orders are at an end of their trip and the joined trip fits one load.
 *
 * Pure and deterministic. Distances are straight lines, not roads.
 */
export type Position = [number, number]; // lon, lat

export interface Trip {
  stops: number[]; // indexes into the orders, in visiting order
  metres: number; // including the drive from and back to the depot
}

const EARTH_RADIUS_M = 6_371_008.8;
// Below a millimetre a "saving" is only floating-point noise.
const MIN_SAVING_M = 0.001;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle (haversine) distance. */
export function metresBetween([lon1, lat1]: Position, [lon2, lat2]: Position): number {
  const h =
    Math.sin(radians(lat2 - lat1) / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function planTrips(depot: Position, orders: Position[], maxOrdersPerTrip: number): Trip[] {
  const toDepot = orders.map((o) => metresBetween(depot, o));

  const savings: { i: number; j: number; saved: number }[] = [];
  for (let i = 0; i < orders.length; i++) {
    for (let j = i + 1; j < orders.length; j++) {
      const saved = toDepot[i]! + toDepot[j]! - metresBetween(orders[i]!, orders[j]!);
      if (saved > MIN_SAVING_M) savings.push({ i, j, saved });
    }
  }
  // Ties are broken by order index, so equal inputs always give equal trips.
  savings.sort((a, b) => b.saved - a.saved || a.i - b.i || a.j - b.j);

  // tripOf[i] is the trip that order i is on; joined trips share one array.
  const tripOf = orders.map((_, i) => [i]);
  for (const { i, j } of savings) {
    const a = tripOf[i]!;
    const b = tripOf[j]!;
    if (a === b || a.length + b.length > maxOrdersPerTrip) continue;
    const iAtEnd = a[0] === i || a.at(-1) === i;
    const jAtEnd = b[0] === j || b.at(-1) === j;
    if (!iAtEnd || !jAtEnd) continue;

    // Turn the trips so that i is last in one and j is first in the other.
    if (a.at(-1) !== i) a.reverse();
    if (b[0] !== j) b.reverse();
    a.push(...b);
    for (const stop of b) tripOf[stop] = a;
  }

  return [...new Set(tripOf)].map((stops) => {
    let metres = toDepot[stops[0]!]! + toDepot[stops.at(-1)!]!;
    for (let n = 1; n < stops.length; n++) metres += metresBetween(orders[stops[n - 1]!]!, orders[stops[n]!]!);
    return { stops, metres };
  });
}

/** The trip `by` steps away, wrapping at both ends. */
export function stepIndex(index: number, by: number, count: number): number {
  // % keeps the sign in JavaScript, so add count before the second %.
  return count === 0 ? 0 : (((index + by) % count) + count) % count;
}
