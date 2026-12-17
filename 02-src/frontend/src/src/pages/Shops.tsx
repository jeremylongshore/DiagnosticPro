import { useState } from "react";
import { Printer } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";

const fields = [
  ["Vehicle or equipment", "Year, make, model and current mileage or hours"],
  ["What changed?", "What do you see, hear or feel? Include warning lights or codes."],
  ["When does it happen?", "First noticed, frequency, temperature, speed or load"],
  ["What has already been done?", "Recent service, repairs, checks and results"],
  ["What do you want to understand?", "Questions about an estimate, a test or upcoming maintenance"],
];

export default function Shops() {
  const [notes, setNotes] = useState<string[]>(fields.map(() => ""));
  return <>
    <div className="print:hidden"><Header showPartner={false}/></div>
    <main className="mx-auto max-w-5xl px-5 py-12 print:p-0 print:text-black">
      <div className="grid gap-10 md:grid-cols-[1fr_15rem] print:block">
        <section>
          <p className="text-sm font-medium text-primary print:text-black">DiagnosticPro · Free service intake</p>
          <h1 className="font-display text-4xl font-bold my-4 print:text-2xl">Tell the shop what changed</h1>
          <p className="mb-6 print:hidden">Fill this out before drop-off or print a blank copy. Your answers stay on this page until you leave. Give the printed sheet to your advisor.</p>
          {fields.map(([label, hint], i) => <div className="border-t py-3 break-inside-avoid" key={label}>
            <label htmlFor={`note-${i}`} className="font-semibold">{label}</label>
            <textarea className="mt-2 block w-full rounded-md border bg-background p-3 print:hidden" id={`note-${i}`}
              rows={2} maxLength={500} placeholder={hint} value={notes[i]}
              onChange={e => setNotes(notes.map((value, j) => j === i ? e.target.value : value))}/>
            <p className="hidden print:block min-h-12 whitespace-pre-wrap break-words">{notes[i]}</p>
          </div>)}
          <p className="border-y py-4">Please explain the diagnostic fee, tests and findings. Separate urgent work from routine maintenance and call before starting repairs. This sheet does not authorize work.</p>
          <div className="my-5 flex flex-wrap gap-4 print:hidden">
            <Button data-umami-event="worksheet-print-click" onClick={() => window.print()}><Printer size={18} className="mr-2"/> Print or save PDF</Button>
            <Button variant="outline" onClick={() => setNotes(fields.map(() => ""))}>Clear answers</Button>
          </div>
        </section>
        <aside>
          <div className="border-t-4 border-primary pt-4 print:border-0 print:flex print:items-center print:gap-4">
            <img src="/shop-intake.png" width="148" height="148" className="print:w-24" alt="QR code for the free service intake sheet"/>
            <div><h2 className="text-lg font-semibold">Scan for a fresh sheet</h2>
            <p className="text-sm">diagnosticpro.io/shops</p></div>
          </div>
          <div className="print:hidden">
            <h2 className="mt-10 font-semibold text-lg">Need a second opinion?</h2>
            <p className="mt-2 mb-3">The $4.99 AI report adds likely causes, verification steps and price ranges. Save your sheet first. Report intake starts separately.</p>
            <a data-umami-event="worksheet-report-click" href="/" target="_blank" rel="noopener noreferrer" className="underline text-primary">Explore a paid report</a>
            <h2 className="mt-10 font-semibold text-lg">For service advisors</h2>
            <p className="mt-2 mb-3">Keep a blank copy at the counter. Try five write-ups and count how often you need a follow-up call. Interested in a proposed shop pack?</p>
            <a data-umami-event="shop-pilot-click" className="underline text-primary" href="mailto:support@diagnosticpro.io?subject=Shop%20pilot%20interest">Discuss a shop pilot</a>
          </div>
        </aside>
      </div>
    </main>
    <div className="print:hidden"><Footer/></div>
  </>;
}
