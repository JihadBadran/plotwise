/**
 * Delivery capacity and cost engine.
 *
 * Pure and deterministic: no I/O, clock, randomness or floating point. Inputs
 * and outputs are decimal strings. Values are rounded once, half up, when they
 * are written to the result; every calculation uses the unrounded value.
 */
import { Decimal } from "decimal.js";
import type { Assumptions, PlanInputs, PlanResult, SensitivityRow, Step, Totals, ZoneInput, ZoneResult } from "./schema";

/** Bump when a formula or rounding rule changes: saved plans record it. */
export const ENGINE_VERSION = "1.0.0";

// A private constructor, so no other code can change our precision or rounding.
const D = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_UP, toExpNeg: -40, toExpPos: 40 });
type Dec = InstanceType<typeof D>;

const money = (v: Dec) => v.toFixed(2);
const show = (v: Dec, dp = 4) => v.toDecimalPlaces(dp).toString();

/** Smallest whole n with n × divisor ≥ dividend, without rounding a quotient. */
function ceilDiv(dividend: Dec, divisor: Dec): Dec {
  const whole = dividend.divToInt(divisor);
  return whole.times(divisor).lt(dividend) ? whole.plus(1) : whole;
}

interface Raw {
  riders: Dec;
  load: Dec;
  wages: Dec;
  distance: Dec;
  total: Dec;
  steps: Step[];
}

function compute(zone: ZoneInput, a: Assumptions): Raw {
  const orders = new D(zone.orders);
  const km = new D(zone.kmPerDrop);
  const speed = new D(a.speedKmh);
  const handling = new D(a.handlingMin);
  const shift = new D(a.shiftHours);
  const utilisation = new D(a.utilisationPct);
  const wage = new D(a.wagePerHour);
  const perKm = new D(a.costPerKm);

  const minutesPerDrop = km.times(60).div(speed).plus(handling);
  const workload = orders.times(minutesPerDrop);
  const capacity = shift.times(60).times(utilisation).div(100);

  // Rider count is a ceiling, where a tiny division error would add a rider.
  // Multiplying both sides by the speed removes the only inexact division.
  const scaledWorkload = orders.times(km.times(60).plus(handling.times(speed)));
  const scaledCapacity = capacity.times(speed);
  const riders = ceilDiv(scaledWorkload, scaledCapacity);
  const load = scaledWorkload.div(scaledCapacity);

  const wages = riders.times(shift).times(wage);
  const distance = orders.times(km).times(perKm);
  const total = wages.plus(distance);

  return {
    riders,
    load,
    wages,
    distance,
    total,
    steps: [
      {
        label: "Minutes per drop",
        formula: "km per drop × 60 ÷ speed + handling",
        working: `${km} × 60 ÷ ${speed} + ${handling}`,
        value: show(minutesPerDrop),
        unit: "min",
      },
      {
        label: "Daily workload",
        formula: "orders × minutes per drop",
        working: `${orders} × ${show(minutesPerDrop)}`,
        value: show(workload),
        unit: "min",
      },
      {
        label: "Capacity per rider",
        formula: "shift × 60 × utilisation ÷ 100",
        working: `${shift} × 60 × ${utilisation} ÷ 100`,
        value: show(capacity),
        unit: "min",
      },
      {
        label: "Riders needed",
        formula: "workload ÷ capacity, rounded up",
        working: `${show(workload)} ÷ ${show(capacity)} = ${show(load)}`,
        value: riders.toString(),
        unit: "riders",
      },
      {
        label: "Wage cost",
        formula: "riders × shift × hourly wage",
        working: `${riders} × ${shift} × ${wage}`,
        value: money(wages),
        unit: "GBP",
      },
      {
        label: "Distance cost",
        formula: "orders × km per drop × cost per km",
        working: `${orders} × ${km} × ${perKm}`,
        value: money(distance),
        unit: "GBP",
      },
      {
        label: "Cost per delivery",
        formula: "(wage cost + distance cost) ÷ orders",
        working: orders.isZero() ? "no orders" : `${show(total)} ÷ ${orders}`,
        value: orders.isZero() ? null : money(total.div(orders)),
        unit: "GBP",
      },
    ],
  };
}

export function planZone(zone: ZoneInput, assumptions: Assumptions): ZoneResult {
  const raw = compute(zone, assumptions);
  const orders = new D(zone.orders);
  return {
    code: zone.code,
    name: zone.name,
    orders: orders.toString(),
    riders: raw.riders.toNumber(),
    exactRiders: raw.load.toFixed(2),
    wageCost: money(raw.wages),
    distanceCost: money(raw.distance),
    totalCost: money(raw.total),
    costPerDelivery: orders.isZero() ? null : money(raw.total.div(orders)),
    steps: raw.steps,
  };
}

/** Totals add unrounded zone values, so they carry no accumulated rounding. */
function totals(zones: ZoneInput[], assumptions: Assumptions): Totals {
  let orders = new D(0);
  let riders = new D(0);
  let load = new D(0);
  let cost = new D(0);
  for (const zone of zones) {
    const raw = compute(zone, assumptions);
    orders = orders.plus(zone.orders);
    riders = riders.plus(raw.riders);
    load = load.plus(raw.load);
    cost = cost.plus(raw.total);
  }
  return {
    orders: orders.toString(),
    riders: riders.toNumber(),
    exactRiders: load.toFixed(2),
    totalCost: money(cost),
    costPerDelivery: orders.isZero() ? null : money(cost.div(orders)),
  };
}

type Inputs = { zones: ZoneInput[]; assumptions: Assumptions };
const scale = (value: string, factor: string) => new D(value).times(factor).toString();
const zoneInput = (key: "orders" | "kmPerDrop") => (i: Inputs, f: string): Inputs => ({
  ...i,
  zones: i.zones.map((z) => ({ ...z, [key]: scale(z[key], f) })),
});
const assumption = (key: keyof Assumptions) => (i: Inputs, f: string): Inputs => ({
  ...i,
  assumptions: { ...i.assumptions, [key]: scale(i.assumptions[key], f) },
});

const LEVERS: { key: string; label: string; apply: (i: Inputs, factor: string) => Inputs }[] = [
  { key: "orders", label: "Order volume", apply: zoneInput("orders") },
  { key: "kmPerDrop", label: "Distance per drop", apply: zoneInput("kmPerDrop") },
  { key: "speedKmh", label: "Rider speed", apply: assumption("speedKmh") },
  { key: "handlingMin", label: "Handling time", apply: assumption("handlingMin") },
  { key: "shiftHours", label: "Shift length", apply: assumption("shiftHours") },
  { key: "utilisationPct", label: "Productive time", apply: assumption("utilisationPct") },
  { key: "wagePerHour", label: "Hourly wage", apply: assumption("wagePerHour") },
  { key: "costPerKm", label: "Fuel cost per km", apply: assumption("costPerKm") },
];

/** One-way sensitivity: each input at −10% and +10%, all others at base. */
export function sensitivity(zones: ZoneInput[], assumptions: Assumptions): SensitivityRow[] {
  const base = { zones, assumptions };
  return LEVERS.map(({ key, label, apply }) => {
    const low = apply(base, "0.9");
    const high = apply(base, "1.1");
    return {
      key,
      label,
      low: totals(low.zones, low.assumptions),
      high: totals(high.zones, high.assumptions),
    };
  });
}

export function buildPlan({ zones, assumptions }: PlanInputs): PlanResult {
  return {
    engineVersion: ENGINE_VERSION,
    zones: zones.map((z) => planZone(z, assumptions)),
    totals: totals(zones, assumptions),
    sensitivity: sensitivity(zones, assumptions),
  };
}
