"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SPRING_LAYOUT } from "@/lib/ease";
import { cn } from "@/lib/utils";

const PAGES = [
  { href: "/coverage", label: "Bike-share coverage" },
  { href: "/planner", label: "Delivery planner" },
  { href: "/assistant", label: "Air-quality assistant" },
];

/** Styled like beUI's pill tabs, but real links because each tool is a page. */
export function SiteNav() {
  const path = usePathname();
  const reduce = useReducedMotion();
  return (
    <nav aria-label="Tools" className="flex shrink-0 gap-1 overflow-x-auto border-b border-border-strong bg-background px-3 py-2 text-sm">
      {PAGES.map((p) => {
        const active = path === p.href;
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative isolate whitespace-nowrap rounded-full px-3.5 py-1.5 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-foreground/60",
              active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId="site-nav"
                aria-hidden="true"
                className="absolute inset-0 -z-10 rounded-full bg-primary"
                transition={reduce ? { duration: 0 } : SPRING_LAYOUT}
              />
            )}
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}
