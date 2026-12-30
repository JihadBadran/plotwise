"use client";

import { useState } from "react";
import { AssistantPanel } from "@/components/AssistantPanel";
import { SensorMap, type MapSelection } from "@/components/SensorMap";

/** The map and the assistant side by side. The map's selection goes with each question. */
export function AssistantWorkspace() {
  const [selection, setSelection] = useState<MapSelection | null>(null);
  return (
    <main className="flex min-h-0 flex-1 flex-col md:flex-row">
      <section className="relative h-[45dvh] md:h-auto md:flex-1" aria-label="Sensor map">
        <SensorMap onSelection={setSelection} />
      </section>
      <aside className="flex min-h-0 flex-1 flex-col border-border-strong bg-background md:w-[440px] md:flex-none md:border-l">
        <AssistantPanel selection={selection} />
      </aside>
    </main>
  );
}
