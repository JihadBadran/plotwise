import { AssistantPanel } from "@/components/AssistantPanel";
import { SensorMap } from "@/components/SensorMap";

export default function Page() {
  return (
    <main className="flex min-h-0 flex-1 flex-col md:flex-row">
      <section className="relative h-[45dvh] md:h-auto md:flex-1" aria-label="Sensor map">
        <SensorMap />
      </section>
      <aside className="flex min-h-0 flex-1 flex-col border-border-strong bg-background md:w-[440px] md:flex-none md:border-l">
        <AssistantPanel />
      </aside>
    </main>
  );
}
