import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildPlan, planZone, sensitivity } from "@/lib/planner/engine";
import { AssumptionsSchema, PlanInputsSchema, PlanResultSchema, type Assumptions, type ZoneInput } from "@/lib/planner/schema";

const BASE: Assumptions = {
  speedKmh: "15",
  handlingMin: "4",
  shiftHours: "8",
  utilisationPct: "80",
  wagePerHour: "12.60",
  costPerKm: "0.18",
};
const zone = (orders: string, kmPerDrop: string, code = "Z"): ZoneInput => ({ code, name: code, orders, kmPerDrop });

// Expected values were worked out separately with exact fractions, not copied
// from the engine. If one changes, a formula or rounding rule has changed.
const GOLDEN = [zone("120", "2.5", "A"), zone("75", "1.8", "B"), zone("0", "3", "C")];

describe("golden case", () => {
  const plan = buildPlan({ zones: GOLDEN, assumptions: BASE });

  it("matches the fixed zone results", () => {
    expect(plan.zones.map(({ steps: _steps, name: _name, ...z }) => z)).toEqual([
      { code: "A", orders: "120", riders: 5, exactRiders: "4.38", wageCost: "504.00", distanceCost: "54.00", totalCost: "558.00", costPerDelivery: "4.65" },
      { code: "B", orders: "75", riders: 3, exactRiders: "2.19", wageCost: "302.40", distanceCost: "24.30", totalCost: "326.70", costPerDelivery: "4.36" },
      { code: "C", orders: "0", riders: 0, exactRiders: "0.00", wageCost: "0.00", distanceCost: "0.00", totalCost: "0.00", costPerDelivery: null },
    ]);
  });

  it("matches the fixed totals", () => {
    expect(plan.totals).toEqual({ orders: "195", riders: 8, exactRiders: "6.56", totalCost: "884.70", costPerDelivery: "4.54" });
  });

  it.each([
    // key, −10%: riders, exact, cost, per delivery; then +10%
    ["orders", 6, "5.91", "675.27", "3.85", 8, "7.22", "892.53", "4.16"],
    ["kmPerDrop", 8, "6.11", "876.87", "4.50", 8, "7.02", "892.53", "4.58"],
    ["speedKmh", 8, "7.07", "884.70", "4.54", 8, "6.15", "884.70", "4.54"],
    ["handlingMin", 8, "6.36", "884.70", "4.54", 8, "6.77", "884.70", "4.54"],
    ["shiftHours", 8, "7.29", "804.06", "4.12", 6, "5.97", "743.58", "3.81"],
    ["utilisationPct", 8, "7.29", "884.70", "4.54", 6, "5.97", "683.10", "3.50"],
    ["wagePerHour", 8, "6.56", "804.06", "4.12", 8, "6.56", "965.34", "4.95"],
    ["costPerKm", 8, "6.56", "876.87", "4.50", 8, "6.56", "892.53", "4.58"],
  ])("matches the fixed sensitivity for %s", (key, lr, le, lc, lp, hr, he, hc, hp) => {
    const row = plan.sensitivity.find((r) => r.key === key)!;
    expect(row.low).toMatchObject({ riders: lr, exactRiders: le, totalCost: lc, costPerDelivery: lp });
    expect(row.high).toMatchObject({ riders: hr, exactRiders: he, totalCost: hc, costPerDelivery: hp });
  });

  it("produces output that satisfies the API schema", () => {
    expect(PlanResultSchema.safeParse(plan).success).toBe(true);
  });
});

describe("rider rounding boundary", () => {
  // 1 km at 60 km/h + 5 min = 6 min per drop; 10 h at 50% = 300 min per rider,
  // so exactly 50 drops fill one rider.
  const a: Assumptions = { ...BASE, speedKmh: "60", handlingMin: "5", shiftHours: "10", utilisationPct: "50" };
  it.each([
    ["49", 1],
    ["50", 1],
    ["50.0001", 2],
    ["51", 2],
    ["100", 2],
    ["101", 3],
  ])("%s orders need %i rider(s)", (orders, riders) => {
    expect(planZone(zone(orders, "1"), a).riders).toBe(riders);
  });

  it("does not add a rider when the division does not terminate", () => {
    // 1 km at 7 km/h + 0 min = 60/7 min. 56 drops = exactly 480 min = one rider.
    const b: Assumptions = { ...BASE, speedKmh: "7", handlingMin: "0", shiftHours: "10", utilisationPct: "80" };
    expect(planZone(zone("56", "1"), b).riders).toBe(1);
    expect(planZone(zone("57", "1"), b).riders).toBe(2);
  });
});

describe("money rounding", () => {
  const flat: Assumptions = { ...BASE, wagePerHour: "0" };
  it("rounds half up at the penny", () => {
    // 1 order × 1 km × cost per km
    expect(planZone(zone("1", "1"), { ...flat, costPerKm: "1.005" }).totalCost).toBe("1.01"); // floats give 1.00
    expect(planZone(zone("1", "1"), { ...flat, costPerKm: "1.0049" }).totalCost).toBe("1.00");
    expect(planZone(zone("1", "1"), { ...flat, costPerKm: "2.675" }).totalCost).toBe("2.68"); // floats give 2.67
  });
  it("sums unrounded zone costs, not rounded ones", () => {
    const zones = ["A", "B", "C"].map((c) => zone("1", "1", c));
    const plan = buildPlan({ zones, assumptions: { ...flat, costPerKm: "0.004" } });
    expect(plan.zones.map((z) => z.totalCost)).toEqual(["0.00", "0.00", "0.00"]);
    expect(plan.totals.totalCost).toBe("0.01"); // 0.012
  });
});

describe("edge cases", () => {
  it("handles a plan with no orders at all", () => {
    const plan = buildPlan({ zones: [zone("0", "2")], assumptions: BASE });
    expect(plan.totals).toEqual({ orders: "0", riders: 0, exactRiders: "0.00", totalCost: "0.00", costPerDelivery: null });
    expect(plan.sensitivity.every((r) => r.low.costPerDelivery === null)).toBe(true);
  });
  it("still sends one rider to a very small zone", () => {
    const z = planZone(zone("1", "0.01"), BASE);
    expect(z.riders).toBe(1);
    expect(z.exactRiders).toBe("0.01");
    expect(z.totalCost).toBe("100.80"); // a full shift; distance is £0.0018
  });
});

describe("determinism", () => {
  it("returns identical output and does not modify its input", () => {
    const inputs = { zones: GOLDEN, assumptions: BASE };
    const before = JSON.stringify(inputs);
    expect(JSON.stringify(buildPlan(inputs))).toBe(JSON.stringify(buildPlan(structuredClone(inputs))));
    expect(JSON.stringify(inputs)).toBe(before);
  });
  it("gives the same totals in any zone order", () => {
    const reversed = buildPlan({ zones: [...GOLDEN].reverse(), assumptions: BASE });
    expect(reversed.totals).toEqual(buildPlan({ zones: GOLDEN, assumptions: BASE }).totals);
  });
  it("imports nothing but the decimal library and types", () => {
    const source = readFileSync("src/lib/planner/engine.ts", "utf8");
    const imports = [...source.matchAll(/^import (type )?.* from "(.+)";$/gm)];
    expect(imports.filter((m) => !m[1]).map((m) => m[2])).toEqual(["decimal.js"]);
    expect(source).not.toMatch(/Date|Math\.|process\.|fetch\(/);
  });
});

describe("sensitivity", () => {
  it("changes one input at a time and leaves the base untouched", () => {
    const rows = sensitivity(GOLDEN, BASE);
    expect(rows).toHaveLength(8);
    const wage = rows.find((r) => r.key === "wagePerHour")!;
    const direct = buildPlan({ zones: GOLDEN, assumptions: { ...BASE, wagePerHour: "13.86" } });
    expect(wage.high).toEqual(direct.totals);
  });
});

describe("input validation", () => {
  const ok = (patch: Partial<Record<keyof Assumptions, unknown>>) => AssumptionsSchema.safeParse({ ...BASE, ...patch }).success;
  it("accepts values at the limits", () => {
    expect(ok({ speedKmh: "3" })).toBe(true);
    expect(ok({ speedKmh: "60" })).toBe(true);
    expect(ok({ utilisationPct: "90" })).toBe(true);
  });
  it.each([["0"], ["2.9999"], ["60.0001"], ["-5"], ["1e3"], ["abc"], [""], [15]])("rejects speed %j", (speedKmh) => {
    expect(ok({ speedKmh })).toBe(false);
  });
  it("rejects duplicate zone codes", () => {
    expect(PlanInputsSchema.safeParse({ zones: [zone("1", "1"), zone("2", "1")], assumptions: BASE }).success).toBe(false);
  });
});
