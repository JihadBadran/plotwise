import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Air-Quality Sensor Assistant",
  description: "Grounded answers about the sensor network, alongside a map of the sensors.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
