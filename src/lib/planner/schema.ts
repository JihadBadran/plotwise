import { Decimal } from "decimal.js";
import { z } from "zod";
import { featureCollection, LineStringSchema, PointSchema, PolygonSchema } from "../geojson";

/**
 * A decimal string within a range. Strings, because JSON numbers become binary
 * floats and 0.1 would no longer be exactly 0.1.
 */
const decimal = (label: string, min: string, max: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,7}(\.\d{1,4})?$/, `${label} must be a plain number with up to 4 decimal places`)
    .refine((v) => {
      // Also runs when the pattern failed, so guard the parse.
      if (!/^\d+(\.\d+)?$/.test(v)) return true;
      const d = new Decimal(v);
      return d.gte(min) && d.lte(max);
    }, `${label} must be between ${min} and ${max}`);

export const AssumptionsSchema = z.object({
  speedKmh: decimal("Rider speed", "3", "60"),
  handlingMin: decimal("Handling time", "0", "60"),
  shiftHours: decimal("Shift length", "1", "12"),
  // Capped at 90 so the +10% sensitivity run stays below 100%.
  utilisationPct: decimal("Productive time", "20", "90"),
  wagePerHour: decimal("Hourly wage", "0", "100"),
  costPerKm: decimal("Fuel cost per km", "0", "10"),
});
export type Assumptions = z.infer<typeof AssumptionsSchema>;

const ZoneInputSchema = z.object({
  code: z.string().min(1).max(20),
  name: z.string().min(1).max(80),
  orders: decimal("Orders", "0", "100000"),
  kmPerDrop: decimal("Distance per drop", "0.01", "50"),
});
export type ZoneInput = z.infer<typeof ZoneInputSchema>;

export const PlanInputsSchema = z.object({
  zones: z
    .array(ZoneInputSchema)
    .min(1)
    .max(200)
    .refine((zs) => new Set(zs.map((x) => x.code)).size === zs.length, "zone codes must be unique"),
  assumptions: AssumptionsSchema,
});
export type PlanInputs = z.infer<typeof PlanInputsSchema>;

const StepSchema = z.object({
  label: z.string(),
  formula: z.string(),
  working: z.string(),
  value: z.string().nullable(),
  unit: z.string(),
});
export type Step = z.infer<typeof StepSchema>;

const TotalsSchema = z.object({
  orders: z.string(),
  riders: z.number().int().nonnegative(),
  exactRiders: z.string(),
  totalCost: z.string(),
  costPerDelivery: z.string().nullable(), // null when there are no orders
});
export type Totals = z.infer<typeof TotalsSchema>;

const ZoneResultSchema = TotalsSchema.extend({
  code: z.string(),
  name: z.string(),
  wageCost: z.string(),
  distanceCost: z.string(),
  steps: z.array(StepSchema),
});
export type ZoneResult = z.infer<typeof ZoneResultSchema>;

const SensitivityRowSchema = z.object({
  key: z.string(),
  label: z.string(),
  low: TotalsSchema,
  high: TotalsSchema,
});
export type SensitivityRow = z.infer<typeof SensitivityRowSchema>;

export const PlanResultSchema = z.object({
  engineVersion: z.string(),
  zones: z.array(ZoneResultSchema),
  totals: TotalsSchema,
  sensitivity: z.array(SensitivityRowSchema),
});
export type PlanResult = z.infer<typeof PlanResultSchema>;

export const PlannerSetupSchema = z.object({
  zones: featureCollection(
    PolygonSchema,
    z.object({ code: z.string(), name: z.string(), orders: z.string(), kmPerDrop: z.string(), areaKm2: z.number() }),
  ),
  orders: featureCollection(PointSchema, z.object({ zone: z.string().nullable() })),
  depot: z.object({ name: z.string(), geometry: PointSchema }),
  assumptions: AssumptionsSchema,
  unassignedOrders: z.number().int(),
});
export type PlannerSetup = z.infer<typeof PlannerSetupSchema>;

export const DepotOrdersQuerySchema = z.object({ radius_m: z.coerce.number().min(100).max(20_000) });
export const DepotOrdersSchema = z.object({
  radiusM: z.number(),
  count: z.number().int(),
  total: z.number().int(),
});

export const RoutesQuerySchema = z.object({ max_orders: z.coerce.number().int().min(1).max(100) });
export const RoutesSchema = z.object({
  maxOrders: z.number().int(),
  orders: z.number().int(),
  km: z.number(),
  separateKm: z.number(), // one trip per order, for comparison
  trips: featureCollection(
    LineStringSchema,
    z.object({ trip: z.number().int(), orders: z.number().int(), km: z.number() }),
  ),
});
export type Routes = z.infer<typeof RoutesSchema>;

export const SavedRunSchema = z.object({ id: z.number().int() });
export const RunIdSchema = z.coerce.number().int().positive().max(2_147_483_647);
export const RunCheckSchema = z.object({
  id: z.number().int(),
  engineVersion: z.string(),
  inputs: PlanInputsSchema,
  result: PlanResultSchema,
  reproduced: z.boolean(),
});
