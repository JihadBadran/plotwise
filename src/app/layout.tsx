import type { Metadata } from "next";
import { SiteNav } from "@/components/SiteNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Plotwise orientation tasks",
  description: "Bike-share coverage, delivery planning and an air-quality assistant.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex h-dvh flex-col bg-slate-50 text-slate-900 antialiased">
        <SiteNav />
        {children}
      </body>
    </html>
  );
}
