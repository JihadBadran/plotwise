import type { PlanResult, Totals } from "@/lib/planner/schema";

/** Difference in pence between two exact money strings. */
const pence = (v: string) => Number(v.replace(".", ""));

function Change({ base, value }: { base: Totals; value: Totals }) {
  const riders = value.riders - base.riders;
  const cost =
    value.costPerDelivery !== null && base.costPerDelivery !== null
      ? pence(value.costPerDelivery) - pence(base.costPerDelivery)
      : null;
  const signed = (n: number, text: string) => (n === 0 ? "no change" : `${n > 0 ? "+" : "−"}${text}`);
  return (
    <>
      <td className="pl-3">
        {value.riders} <span className="text-xs text-muted-foreground">({value.exactRiders})</span>
        <div className="text-xs text-muted-foreground">{signed(riders, String(Math.abs(riders)))}</div>
      </td>
      <td className="pl-3">
        {value.costPerDelivery === null ? "–" : `£${value.costPerDelivery}`}
        <div className="text-xs text-muted-foreground">
          {cost === null ? "" : signed(cost, `£${(Math.abs(cost) / 100).toFixed(2)}`)}
        </div>
      </td>
    </>
  );
}

export function SensitivityTable({ plan }: { plan: PlanResult }) {
  const { totals } = plan;
  return (
    <section>
      <h2 className="font-semibold">Sensitivity: one input at a time, ±10%</h2>
      <p className="text-muted-foreground">
        Base: {totals.riders} riders ({totals.exactRiders} before rounding up in each zone)
        {totals.costPerDelivery !== null && `, £${totals.costPerDelivery} per delivery`}. Riders are
        whole people, so a small change can do nothing or add a full shift.
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full tabular-nums">
          <thead className="text-xs text-muted-foreground">
            <tr className="text-right">
              <th rowSpan={2} className="text-left align-bottom font-medium">Input</th>
              <th colSpan={2} className="font-medium">Input −10%</th>
              <th colSpan={2} className="font-medium">Input +10%</th>
            </tr>
            <tr className="border-b border-border-strong text-right">
              <th className="font-medium">Riders</th>
              <th className="font-medium">Per delivery</th>
              <th className="font-medium">Riders</th>
              <th className="font-medium">Per delivery</th>
            </tr>
          </thead>
          <tbody>
            {plan.sensitivity.map((row) => (
              <tr key={row.key} className="border-b border-border text-right align-top">
                <th scope="row" className="py-1 text-left font-normal">{row.label}</th>
                <Change base={totals} value={row.low} />
                <Change base={totals} value={row.high} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
