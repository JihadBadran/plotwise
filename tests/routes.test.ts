import { describe, expect, it } from "vitest";
import { metresBetween, planTrips, stepIndex, type Position } from "@/lib/planner/routes";

const DEPOT: Position = [0, 0];

// A fixed, uneven scatter around the depot.
const SCATTER: Position[] = Array.from({ length: 60 }, (_, i) => [
  Math.sin(i * 12.9898) * 0.05,
  Math.sin(i * 78.233) * 0.05,
]);

describe("planTrips", () => {
  it("measures distance in metres", () => {
    // One degree of latitude is about 111.2 km.
    expect(metresBetween([0, 0], [0, 1])).toBeCloseTo(111_195, 0);
  });

  it("joins neighbours and keeps opposite sides of the depot apart", () => {
    // Two orders east, two west. Joining east with west saves nothing.
    const trips = planTrips(DEPOT, [[0.01, 0], [-0.01, 0], [0.02, 0], [-0.02, 0]], 10);
    expect(trips.map((t) => [...t.stops].sort())).toEqual([[0, 2], [1, 3]]);
    // Each trip goes out to 0.02 degrees and back.
    for (const t of trips) expect(t.metres).toBeCloseTo(2 * metresBetween(DEPOT, [0.02, 0]), 6);
  });

  it("visits a line of orders in sequence, whatever order they are listed in", () => {
    const [trip] = planTrips(DEPOT, [[0.03, 0.01], [0.01, 0.01], [0.04, 0.01], [0.02, 0.01]], 10);
    const stops = trip!.stops[0] === 1 ? trip!.stops : [...trip!.stops].reverse();
    expect(stops).toEqual([1, 3, 0, 2]);
  });

  it.each([1, 7, 20, 100])("delivers every order once with at most %i per trip", (max) => {
    const trips = planTrips(DEPOT, SCATTER, max);
    expect(trips.flatMap((t) => t.stops).sort((a, b) => a - b)).toEqual(SCATTER.map((_, i) => i));
    expect(Math.max(...trips.map((t) => t.stops.length))).toBeLessThanOrEqual(max);
  });

  it("is shorter than separate trips, and repeatable", () => {
    const total = (max: number) => planTrips(DEPOT, SCATTER, max).reduce((sum, t) => sum + t.metres, 0);
    expect(total(20)).toBeLessThan(total(1));
    expect(planTrips(DEPOT, SCATTER, 20)).toEqual(planTrips(DEPOT, SCATTER, 20));
  });

  it("handles no orders", () => {
    expect(planTrips(DEPOT, [], 20)).toEqual([]);
  });
});

describe("stepIndex", () => {
  it("steps and wraps in both directions", () => {
    expect(stepIndex(1, 1, 5)).toBe(2);
    expect(stepIndex(4, 1, 5)).toBe(0);
    expect(stepIndex(0, -1, 5)).toBe(4);
  });
  it("returns 0 when there are no trips", () => {
    expect(stepIndex(0, 1, 0)).toBe(0);
  });
});
