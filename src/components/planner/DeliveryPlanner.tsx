"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Notice } from "@/components/Notice";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { Button } from "@/components/motion/button/base";
import { Input } from "@/components/motion/input";
import { fetchJson } from "@/lib/fetchJson";
import type { Assumptions, PlanInputs, PlannerSetup, PlanResult } from "@/lib/planner/schema";
import { PlannerMap } from "./PlannerMap";
import { SensitivityTable } from "./SensitivityTable";

const FIELDS: { key: keyof Assumptions; label: string; unit: string }[] = [
  { key: "speedKmh", label: "Rider speed", unit: "km/h" },
  { key: "handlingMin", label: "Handling per drop", unit: "min" },
  { key: "shiftHours", label: "Shift length", unit: "h" },
  { key: "utilisationPct", label: "Productive time", unit: "%" },
  { key: "wagePerHour", label: "Hourly wage", unit: "£" },
  { key: "costPerKm", label: "Fuel cost per km", unit: "£" },
];
const decimals = (v: string) => v.split(".")[1]?.length ?? 0;
const money = (n: number) => pounds(n.toFixed(2));
type ZoneEdits = Record<string, { orders: string; kmPerDrop: string }>;
const FIELD = { field: "h-9 rounded-lg border-foreground/20", input: "px-2.5 text-right text-sm tabular-nums", label: "px-0 text-xs text-muted-foreground" };
const ROW_FIELD = { ...FIELD, field: "h-7 rounded-md border-foreground/20" };
const pounds = (v: string | null) => (v === null ? "–" : `£${v.replace(/\B(?=(\d{3})+(?=\.))/g, ",")}`);

export function DeliveryPlanner() {
  const [setup, setSetup] = useState<PlannerSetup | null>(null);
  const [assumptions, setAssumptions] = useState<Assumptions | null>(null);
  const [zones, setZones] = useState<ZoneEdits>({});
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ text: string; matches: boolean } | null>(null);
  const planRequest = useRef(0);

  useEffect(() => {
    fetchJson<PlannerSetup>("/api/planner/zones")
      .then((s) => {
        setSetup(s);
        resetTo(s);
      })
      .catch((err: Error) => setError(`Could not load zones: ${err.message}`));
  }, []);

  function resetTo(s: PlannerSetup) {
    setAssumptions(s.assumptions);
    setZones(
      Object.fromEntries(
        s.zones.features.map(({ properties: z }) => [z.code, { orders: z.orders, kmPerDrop: z.kmPerDrop }]),
      ),
    );
  }

  const inputs = useMemo<PlanInputs | null>(() => {
    if (!setup || !assumptions) return null;
    return {
      zones: setup.zones.features.map(({ properties: z }) => ({
        code: z.code,
        name: z.name,
        orders: zones[z.code]?.orders ?? z.orders,
        kmPerDrop: zones[z.code]?.kmPerDrop ?? z.kmPerDrop,
      })),
      assumptions,
    };
  }, [setup, assumptions, zones]);

  // Recalculate shortly after the last change.
  useEffect(() => {
    if (!inputs) return;
    setSaved(null);
    const id = ++planRequest.current;
    const timer = setTimeout(() => {
      fetchJson<PlanResult>("/api/planner/plan", inputs)
        .then((result) => {
          if (id !== planRequest.current) return;
          setPlan(result);
          setError(null);
        })
        .catch((err: Error) => {
          if (id === planRequest.current) setError(err.message);
        });
    }, 200);
    return () => clearTimeout(timer);
  }, [inputs]);

  async function save() {
    if (!inputs) return;
    const id = planRequest.current;
    try {
      const run = await fetchJson<{ id: number }>("/api/planner/runs", inputs);
      const check = await fetchJson<{ reproduced: boolean }>(`/api/planner/runs/${run.id}`);
      if (id !== planRequest.current) return;
      setSaved({
        matches: check.reproduced,
        text: check.reproduced
          ? `Saved as plan ${run.id}. Recalculating from the stored inputs gives the same result.`
          : `Saved as plan ${run.id}, but recalculating it gave a different result.`,
      });
    } catch (err) {
      setError(`Could not save: ${(err as Error).message}`);
    }
  }

  const zone = plan?.zones.find((z) => z.code === selected) ?? null;
  const editZone = (code: string, key: "orders" | "kmPerDrop", value: string) =>
    setZones((prev) => ({ ...prev, [code]: { ...prev[code]!, [key]: value } }));

  return (
    <main className="flex min-h-0 flex-1 flex-col md:flex-row">
      <section className="relative h-[40dvh] shrink-0 md:h-auto md:flex-1 md:shrink" aria-label="Delivery zone map">
        <PlannerMap setup={setup} plan={plan} selected={selected} onSelect={setSelected} />
      </section>

      <aside className="min-h-0 flex-1 space-y-5 overflow-auto border-border-strong bg-background p-4 text-sm md:w-[580px] md:flex-none md:border-l">
        <header>
          <h1 className="text-base font-semibold">Delivery planner, Leeds</h1>
          <p className="text-muted-foreground">Riders and cost for one day. Change any input to recalculate.</p>
        </header>

        {error && <Notice variant="destructive">{error}. Showing the last valid plan.</Notice>}

        {plan && (
          <section aria-label="Totals" className={error ? "opacity-50" : ""}>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Orders", text: plan.totals.orders, show: (n: number) => n.toFixed(decimals(plan.totals.orders)) },
                { label: "Riders", text: String(plan.totals.riders), show: (n: number) => n.toFixed(0) },
                { label: "Daily cost", text: plan.totals.totalCost, show: money },
                { label: "Per delivery", text: plan.totals.costPerDelivery, show: money },
              ].map(({ label, text, show }) => (
                <div key={label} className="rounded-xl border border-border-strong bg-card p-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-lg font-semibold">
                    {text === null ? "–" : <AnimatedNumber value={Number(text)} format={show} duration={0.5} />}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {assumptions && setup && (
          <section>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Assumptions</h2>
              <Button variant="ghost" size="sm" onClick={() => resetTo(setup)}>Reset all</Button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {FIELDS.map((f) => (
                <Input
                  key={f.key}
                  label={`${f.label} (${f.unit})`}
                  inputMode="decimal"
                  classNames={FIELD}
                  value={assumptions[f.key]}
                  onChange={(value) => setAssumptions({ ...assumptions, [f.key]: value })}
                />
              ))}
            </div>
          </section>
        )}

        {plan && inputs && (
          <section className={error ? "opacity-50" : ""}>
            <h2 className="font-semibold">Zones</h2>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full tabular-nums [&_td]:pl-3 [&_th+th]:pl-3 [&_th]:whitespace-nowrap">
                <thead>
                  <tr className="border-b border-border-strong text-right text-xs text-muted-foreground">
                    <th className="py-1 text-left font-medium">Zone</th>
                    <th className="font-medium">Orders</th>
                    <th className="font-medium">km per drop</th>
                    <th className="font-medium">Riders</th>
                    <th className="font-medium">Cost</th>
                    <th className="font-medium">Per delivery</th>
                  </tr>
                </thead>
                <tbody>
                  {inputs.zones.map((z) => {
                    const r = plan.zones.find((p) => p.code === z.code);
                    return (
                      <tr key={z.code} className={`border-b border-border text-right ${selected === z.code ? "bg-foreground/10" : ""}`}>
                        <th scope="row" className="py-1 text-left font-normal">
                          <button type="button" aria-expanded={selected === z.code} onClick={() => setSelected(selected === z.code ? null : z.code)} className="rounded px-1 text-left underline decoration-muted-foreground/50 underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-foreground/60">
                            {z.name}
                          </button>
                        </th>
                        <td><Input aria-label={`Orders in ${z.name}`} inputMode="decimal" className="ml-auto w-18" classNames={ROW_FIELD} value={z.orders} onChange={(value) => editZone(z.code, "orders", value)} /></td>
                        <td><Input aria-label={`Kilometres per drop in ${z.name}`} inputMode="decimal" className="ml-auto w-16" classNames={ROW_FIELD} value={z.kmPerDrop} onChange={(value) => editZone(z.code, "kmPerDrop", value)} /></td>
                        <td>{r?.riders}</td>
                        <td>{r && pounds(r.totalCost)}</td>
                        <td>{r && pounds(r.costPerDelivery)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {zone ? (
              <div className="mt-3 rounded-2xl border border-border-strong bg-card p-4">
                <h3 className="font-medium">How {zone.name} is worked out</h3>
                <ol className="mt-2 space-y-2">
                  {zone.steps.map((s) => (
                    <li key={s.label} className="flex justify-between gap-4">
                      <div>
                        <div>{s.label} <span className="text-muted-foreground">= {s.formula}</span></div>
                        <div className="tabular-nums text-muted-foreground">{s.working}</div>
                      </div>
                      <div className="shrink-0 tabular-nums">{s.value === null ? "–" : s.unit === "GBP" ? `£${s.value}` : `${s.value} ${s.unit}`}</div>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p className="mt-2 text-muted-foreground">Select a zone to see how its result is worked out.</p>
            )}
          </section>
        )}

        {plan && <SensitivityTable plan={plan} />}

        {plan && (
          <div className="flex items-center gap-3">
            <Button className="shrink-0" onClick={() => void save()} disabled={!!error}>Save plan</Button>
            {saved && <Notice variant={saved.matches ? "success" : "warning"}>{saved.text}</Notice>}
          </div>
        )}
      </aside>
    </main>
  );
}
