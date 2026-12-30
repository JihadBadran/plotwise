import type { FeatureCollection, Point, Polygon } from "geojson";
import { describe, expect, it } from "vitest";
import { areaKm2, countInside, coveredShare, isSelfCrossing, lineBounds, nearest, searchCircle } from "@/lib/geo";
import { WithinRequestSchema } from "@/lib/sensors/schema";

const poly = (...ring: [number, number][]): Polygon => ({ type: "Polygon", coordinates: [ring] });
const SQUARE = poly([0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1], [0, 0]);
const BOWTIE = poly([0, 0], [0.1, 0.1], [0.1, 0], [0, 0.1], [0, 0]);
const points = (...cs: [number, number][]): FeatureCollection<Point> => ({
  type: "FeatureCollection",
  features: cs.map((coordinates) => ({
    type: "Feature",
    properties: {},
    geometry: { type: "Point", coordinates },
  })),
});

describe("study-area geometry", () => {
  it("measures area in km², not degrees", () => {
    // 0.1° at the equator is about 11.1 km a side.
    expect(areaKm2(SQUARE)).toBeGreaterThan(122);
    expect(areaKm2(SQUARE)).toBeLessThan(125);
  });
  it("bounds a line as west, south, east, north", () => {
    expect(lineBounds({ type: "LineString", coordinates: [[1, 5], [-2, 7], [3, 4]] })).toEqual([-2, 4, 3, 7]);
  });
  it("counts only points inside", () => {
    expect(countInside(points([0.05, 0.05], [0.2, 0.05], [0.01, 0.09]), SQUARE)).toBe(2);
  });
  it("detects an outline that crosses itself", () => {
    expect(isSelfCrossing(SQUARE)).toBe(false);
    expect(isSelfCrossing(BOWTIE)).toBe(true);
  });
  it("does not treat a repeated corner as a crossing", () => {
    expect(isSelfCrossing(poly([0, 0], [0.1, 0], [0.1, 0.1], [0.1, 0.1], [0, 0]))).toBe(false);
    expect(isSelfCrossing(poly([0, 0], [0.1, 0], [0.1, 0], [0, 0]))).toBe(false);
  });
  it("draws the search circle at the right size", () => {
    expect(areaKm2(searchCircle(-1.55, 53.8, 2000).geometry)).toBeCloseTo(Math.PI * 4, 0);
  });
});

describe("coverage feedback", () => {
  const strip = (x0: number, x1: number) => ({
    type: "MultiPolygon" as const,
    coordinates: [[[[x0, -1], [x1, -1], [x1, 1], [x0, 1], [x0, -1]]]],
  });
  it("measures the covered share", () => {
    expect(coveredShare(SQUARE, strip(0, 0.025))).toBeCloseTo(0.25, 3);
    expect(coveredShare(SQUARE, strip(-1, 1))).toBeCloseTo(1, 6);
    expect(coveredShare(SQUARE, strip(5, 6))).toBe(0);
  });
  it("finds the nearest point and its distance in metres", () => {
    const hit = nearest(0, 0, points([1, 1], [0.01, 0], [0, 0.02]))!;
    expect(hit.feature.geometry.coordinates).toEqual([0.01, 0]);
    expect(hit.metres).toBeGreaterThan(1105);
    expect(hit.metres).toBeLessThan(1120);
    expect(nearest(0, 0, points())).toBeNull();
  });
});

describe("WithinRequestSchema", () => {
  const ok = (area: unknown) => WithinRequestSchema.safeParse({ area }).success;
  it("accepts a closed ring", () => expect(ok(SQUARE)).toBe(true));
  it("rejects open, short, out-of-range and non-polygon input", () => {
    expect(ok(poly([0, 0], [1, 0], [1, 1], [0, 1]))).toBe(false);
    expect(ok(poly([0, 0], [1, 0], [0, 0]))).toBe(false);
    expect(ok(poly([0, 0], [181, 0], [1, 1], [0, 0]))).toBe(false);
    expect(ok({ type: "Point", coordinates: [0, 0] })).toBe(false);
  });
});
