import { Fan, Ship, Truck } from "lucide-react";
import type { ReportContent } from "@/services/reports";

// The owners and quotes are made up. Each report is what our production AI
// wrote for them, unedited. These lines repeat the reports so the front page
// does not have to load them; index.test.ts keeps the two in step.
export const samples = [
  {
    slug: "semi", icon: Truck, label: "Semi", job: "DPF quote", total: 6850, hold: 6850,
    machine: "2018 Freightliner Cascadia", art: ["-100%", "-100%"],
    story: "It loses power on long grades and the soot light keeps coming back. The shop wants to replace the diesel particulate filter (DPF).",
    headline: "Don't approve the DPF replacement yet.", firstTest: "Inspect DPF pressure tubes and ports",
    startHref: "/equipment/semi-trucks#diagnostic-form",
    load: () => import("./semi.json"),
  },
  {
    slug: "outboard", icon: Ship, label: "Outboard", job: "powerhead quote", total: 9780, hold: 9350,
    machine: "2015 Yamaha F150", art: ["-100%", 0],
    story: "The overheat alarm sounds after five minutes at cruising speed. The shop wants to replace the powerhead.",
    headline: "Approve cooling checks, not the powerhead yet.", firstTest: "Inspect water pump and intake screens",
    startHref: "/equipment/marine#diagnostic-form",
    load: () => import("./outboard.json"),
  },
  {
    slug: "hvac", icon: Fan, label: "Home AC", job: "compressor quote", total: 3200, hold: 3200,
    machine: "2015 Trane XR15 (Central AC)", art: [0, "-100%"],
    story: "The outdoor unit struggles to start, then trips its breaker. The company says the compressor is bad.",
    headline: "Don't approve the compressor yet.", firstTest: "Compressor winding resistance check",
    startHref: "/equipment/hvac#diagnostic-form",
    load: () => import("./hvac.json"),
  },
] as const;

/** The report for someone doing their own repair. It has no quote, so it is not one of the quote examples. */
export const diySample = { slug: "diy", startHref: "/", load: () => import("./diy.json") } as const;

export const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

export const loadSample = async (slug: string) => {
  const sample = [...samples, diySample].find((s) => s.slug === slug);
  return sample ? { report: (await sample.load()).default as unknown as ReportContent, startHref: sample.startHref } : null;
};
