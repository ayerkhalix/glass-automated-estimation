import type { Metadata } from "next";
import { companyName } from "@/domain/model";
import "@fontsource-variable/manrope";
import "@fontsource-variable/montserrat";
import "@fontsource/allura/latin-400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: `${companyName} · Fabrication Studio`,
  description: "Project drafting, material estimation, stock cutting plans and quotations for aluminum and glass fabrication.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
