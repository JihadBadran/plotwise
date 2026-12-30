"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [
  { href: "/coverage", label: "Bike-share coverage" },
  { href: "/planner", label: "Delivery planner" },
  { href: "/assistant", label: "Air-quality assistant" },
];

export function SiteNav() {
  const path = usePathname();
  return (
    <nav aria-label="Tools" className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 text-sm">
      {PAGES.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={path === p.href ? "page" : undefined}
          className={`whitespace-nowrap border-b-2 px-3 py-2 ${
            path === p.href
              ? "border-blue-600 font-medium text-blue-700"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          {p.label}
        </Link>
      ))}
    </nav>
  );
}
