import { ArrowRight, Check, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";

const included = [
  "Likely causes ranked by your symptoms and codes",
  "Estimated parts and labor costs",
  "Tests to discuss before replacing parts",
  "Questions for a technician and an optional quote review",
];

export default function Pricing() {
  return (
    <section id="pricing" className="manual">
      <div className="manual-width">
        <div className="estimate">
          <div>
            <h2>One diagnostic report</h2>
            <p className="price">$4.99</p>
            <p>Choose a diagnosis or a work order review. Pay once. No subscription.</p>
            <Button variant="hero" size="lg" onClick={() => document.getElementById("diagnostic-form")?.scrollIntoView()}>
              Start a report - $4.99 <ArrowRight aria-hidden />
            </Button>
          </div>
          <div>
            <h3>Inside your 15-section PDF</h3>
            <ul>
              {included.map(item => <li key={item}><Check size={20} aria-hidden />{item}</li>)}
            </ul>
          </div>
        </div>
        <aside id="shops">
          <ClipboardList size={36} aria-hidden />
          <div>
            <h3>Run a shop or manage a fleet?</h3>
            <p>Give drivers a worksheet to describe symptoms before drop-off. Report packs are proposed. Registering interest is free.</p>
          </div>
          <div>
            <a href="/shops/">Free printable intake sheet</a>
            <a data-umami-event="pack-inquiry-click" className="text-primary underline" href="mailto:support@diagnosticpro.io?subject=DiagnosticPro%20report%20pack%20interest&amp;body=Shop%20or%20fleet%20name%3A%0AMonthly%20reports%3A%0ABiggest%20intake%20problem%3A">Ask about report packs</a>
          </div>
        </aside>
      </div>
    </section>
  );
}
