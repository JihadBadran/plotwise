import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Floating panel over the map. Nearly opaque: the roads behind it are bright. */
export function MapPanel({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className={cn(
        "absolute left-3 top-3 max-h-[calc(100%-1.5rem)] w-72 overflow-auto rounded-2xl border border-border-strong bg-background/90 p-4 text-sm shadow-2xl backdrop-blur-md",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

export function LegendItem({ colour, label }: { colour: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-block size-2.5 rounded-full" style={{ background: colour }} />
      {label}
    </span>
  );
}
