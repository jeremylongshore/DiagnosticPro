import { useState } from "react";
import { ArrowRight, CirclePlay, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import IntentPartner from "./IntentPartner";
import "../styles/workbench.css";

const checks = [
  { name: "Solenoid", x: 36, y: 20, question: "The starter clicks. What did the battery load and cable voltage drop tests show?" },
  { name: "Motor", x: 80, y: 35, question: "The part costs $490. Which starter does that cover, and what warranty comes with it?" },
  { name: "Drive gear", x: 16, y: 75, question: "How many hours does the $250 labor charge cover? Will the diagnostic fee count toward the repair?" },
];

function StarterExample() {
  const [index, setIndex] = useState(0);
  const check = checks[index];
  return (
    <figure className="starter">
      <div className="starter-art">
        <img src="/assets/starter.webp" width="1536" height="1024" alt="Exploded illustration of a starter motor" />
        <fieldset>
          <legend className="sr-only">Explore the starter quote</legend>
          {checks.map(({ name, x, y }, i) => (
            <label key={name} style={{ left: x + "%", top: y + "%" }} data-umami-event="sample-click">
              <input className="sr-only" type="radio" name="starter-check" aria-label={name}
                checked={index === i} onChange={() => setIndex(i)} />
              <span aria-hidden="true">0{i + 1}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <figcaption>
        <div className="flex items-center justify-between">
          <strong className="instrument-label">Sample quote · $740 starter</strong>
          <div className="flex">
            {[-1, 1].map(direction => (
              <button key={direction} type="button" aria-label={direction < 0 ? "Previous question" : "Next question"}
                data-umami-event="sample-click"
                onClick={() => setIndex(i => (i + direction + checks.length) % checks.length)}>
                {direction < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
              </button>
            ))}
          </div>
        </div>
        <p aria-live="polite" aria-atomic="true"><b>0{index + 1} / {check.name}</b> {check.question}</p>
      </figcaption>
    </figure>
  );
}

export default function Hero() {
  return (
    <section className="workbench">
      <div className="bench-layout">
        <div className="bench-copy">
          <p className="instrument-label">Cars, trucks, boats, HVAC &amp; more</p>
          <h1><span>Know What&apos;s Wrong</span>{" "}<span>Before You Authorize Repairs</span></h1>
          <p className="bench-lead">A second opinion on your repair, for $4.99. Share a noise, a trouble code or a shop quote. Get an AI report with likely causes, repair costs and questions for your mechanic.</p>
          <div className="bench-actions">
            <Button variant="hero" size="lg" data-umami-event="start-click"
              onClick={() => { window.location.hash = "#diagnostic-form-flash"; }}>
              Start Diagnosis - $4.99 <ArrowRight aria-hidden />
            </Button>
            <a href="#walkthrough"><CirclePlay size={18} aria-hidden /> Watch how it works (1:09)</a>
          </div>
          <IntentPartner variant="inline" />
        </div>
        <StarterExample />
      </div>
      <div className="report-strip">
        <div>
          <strong>Inside your PDF</strong>
          <span>15 sections</span>
          <span>Likely causes and confidence</span>
          <span>Cost estimates</span>
          <span>Questions to ask</span>
          <a href="/shops/" target="_blank" rel="noopener noreferrer">Free shop worksheet <ArrowRight size={16} aria-hidden /></a>
        </div>
      </div>
    </section>
  );
}
