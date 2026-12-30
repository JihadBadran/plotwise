import type { Metadata } from "next";
import { SiteNav } from "@/components/SiteNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Plotwise orientation tasks",
  description: "Bike-share coverage, delivery planning and an air-quality assistant.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="flex h-dvh flex-col bg-background text-foreground antialiased">
        <SiteNav />
        {children}
      </body>
    </html>
  );
}
