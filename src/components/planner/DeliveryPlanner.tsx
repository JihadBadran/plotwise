"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
type ZoneEdits = Record<string, { orders: string; kmPerDrop: string }>;
const inputClass = "w-20 rounded border border-slate-300 px-2 py-1 text-right tabular-nums focus:border-blue-600 focus:outline-none";
const pounds = (v: string | null) => (v === null ? "–" : `£${v.replace(/\B(?=(\d{3})+(?=\.))/g, ",")}`);

export function DeliveryPlanner() {
  const [setup, setSetup] = useState<PlannerSetup | null>(null);
  const [assumptions, setAssumptions] = useState<Assumptions | null>(null);
  const [zones, setZones] = useState<ZoneEdits>({});
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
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
      setSaved(
        check.reproduced
          ? `Saved as plan ${run.id}. Recalculating from the stored inputs gives the same result.`
          : `Saved as plan ${run.id}, but recalculating it gave a different result.`,
      );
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

      <aside className="min-h-0 flex-1 space-y-5 overflow-auto border-slate-200 bg-white p-4 text-sm md:w-[580px] md:flex-none md:border-l">
        <header>
          <h1 className="text-base font-semibold">Delivery planner, Leeds</h1>
          <p className="text-slate-600">Riders and cost for one day. Change any input to recalculate.</p>
        </header>

        {error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-red-800">{error}. Showing the last valid plan.</p>}

        {plan && (
          <section aria-label="Totals" className={error ? "opacity-50" : ""}>
            <dl className="grid grid-cols-4 gap-2">
              {[
                ["Orders", plan.totals.orders],
                ["Riders", String(plan.totals.riders)],
                ["Daily cost", pounds(plan.totals.totalCost)],
                ["Per delivery", pounds(plan.totals.costPerDelivery)],
              ].map(([label, value]) => (
                <div key={label} className="rounded border border-slate-200 p-2">
                  <dt className="text-xs text-slate-600">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {assumptions && setup && (
          <section>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Assumptions</h2>
              <button type="button" onClick={() => resetTo(setup)} className="text-blue-700 hover:underline">Reset all</button>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <label key={f.key} className="flex items-center justify-between gap-2">
                  <span>{f.label} <span className="text-slate-500">({f.unit})</span></span>
                  <input
                    inputMode="decimal"
                    className={inputClass}
                    value={assumptions[f.key]}
                    onChange={(e) => setAssumptions({ ...assumptions, [f.key]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          </section>
        )}

        {plan && inputs && (
          <section className={error ? "opacity-50" : ""}>
            <h2 className="font-semibold">Zones</h2>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full tabular-nums">
                <thead>
                  <tr className="border-b border-slate-300 text-right text-xs text-slate-600">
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
                      <tr key={z.code} className={`border-b border-slate-100 text-right ${selected === z.code ? "bg-blue-50" : ""}`}>
                        <th scope="row" className="py-1 text-left font-normal">
                          <button type="button" aria-expanded={selected === z.code} onClick={() => setSelected(selected === z.code ? null : z.code)} className="text-left text-blue-700 hover:underline">
                            {z.name}
                          </button>
                        </th>
                        <td><input aria-label={`Orders in ${z.name}`} inputMode="decimal" className={`${inputClass} !w-16`} value={z.orders} onChange={(e) => editZone(z.code, "orders", e.target.value)} /></td>
                        <td><input aria-label={`Kilometres per drop in ${z.name}`} inputMode="decimal" className={`${inputClass} !w-14`} value={z.kmPerDrop} onChange={(e) => editZone(z.code, "kmPerDrop", e.target.value)} /></td>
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
              <div className="mt-3 rounded border border-slate-200 p-3">
                <h3 className="font-medium">How {zone.name} is worked out</h3>
                <ol className="mt-2 space-y-2">
                  {zone.steps.map((s) => (
                    <li key={s.label} className="flex justify-between gap-4">
                      <div>
                        <div>{s.label} <span className="text-slate-500">= {s.formula}</span></div>
                        <div className="tabular-nums text-slate-600">{s.working}</div>
                      </div>
                      <div className="shrink-0 tabular-nums">{s.value === null ? "–" : s.unit === "GBP" ? `£${s.value}` : `${s.value} ${s.unit}`}</div>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p className="mt-2 text-slate-600">Select a zone to see how its result is worked out.</p>
            )}
          </section>
        )}

        {plan && <SensitivityTable plan={plan} />}

        {plan && (
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => void save()} disabled={!!error} className="shrink-0 rounded bg-blue-600 px-3 py-2 font-medium text-white disabled:opacity-50">Save plan</button>
            {saved && <p role="status">{saved}</p>}
          </div>
        )}
      </aside>
    </main>
  );
}
