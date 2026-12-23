import { useState } from "react";
import { ArrowRight, Activity, ClipboardList, CirclePlay, FileText, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { samples, usd } from "@/data/samples";
import IntentPartner from "./IntentPartner";
import "../styles/workbench.css";

const checks = [
  { name: "Solenoid", x: 36, y: 20, question: "A click alone doesn’t confirm a bad starter. Ask for a battery load test and a cable voltage drop test." },
  { name: "Motor", x: 80, y: 35, question: "If a shop quotes $490 for the starter, which part and warranty does that cover?" },
  { name: "Drive gear", x: 16, y: 75, question: "If labor is $250, how many hours does that cover? Will the diagnostic fee count toward the repair?" },
];

function StarterExample() {
  const [index, setIndex] = useState(0);
  const check = checks[index];
  return (
    <figure className="starter">
      <div className="starter-art">
        <picture>
          <source media="(max-width: 767px)" srcSet="/assets/starter-900.webp" />
          {/* React 18 passes only the lowercase name through. */}
          <img src="/assets/starter.webp" {...{ fetchpriority: "high" }} width="1536" height="1024"
            alt="Exploded illustration of a starter motor" />
        </picture>
        <fieldset>
          <legend className="sr-only">Explore a starting problem</legend>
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
          <strong className="instrument-label">Example · Clicks but won’t start</strong>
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

export default function Hero({ onStart }: { onStart: (reviewOrder: boolean) => void }) {
  return (
    <section className="workbench">
      <div className="bench-layout">
        <div className="bench-copy">
          <p className="instrument-label">Cars, trucks, boats, HVAC &amp; more</p>
          <h1><span>Diagnose a problem</span>{" "}or get a second opinion.</h1>
          <div className="bench-paths">
            <button type="button" data-umami-event="start-click" onClick={() => onStart(false)}>
              <Activity aria-hidden />
              <span><strong>Describe a problem</strong>Start with a symptom, sound or trouble code. See likely causes and what to check first.</span>
              <ArrowRight aria-hidden />
            </button>
            <button type="button" data-umami-event="work-order-click" onClick={() => onStart(true)}>
              <ClipboardList aria-hidden />
              <span><strong>Review a work order</strong>Check your shop’s estimate, recommended repairs and costs before you approve the work.</span>
              <ArrowRight aria-hidden />
            </button>
          </div>
          <div className="bench-actions">
            <strong>$4.99 per AI report</strong>
            <Link to="/sample/semi" data-umami-event="sample-open"><FileText size={18} aria-hidden /> See a sample report</Link>
            <a href="#walkthrough"><CirclePlay size={18} aria-hidden /> Watch how it works (1:09)</a>
          </div>
          <IntentPartner variant="inline" />
        </div>
        <StarterExample />
      </div>
      <nav className="report-strip" aria-label="Sample reports">
        <div>
          <strong>Read a full sample report</strong>
          {samples.map(({ slug, icon: Icon, label, total, job }) => (
            <Link key={slug} to={`/sample/${slug}`} data-umami-event="sample-open">
              <Icon size={20} aria-hidden />
              <span>{label}<small>{usd(total)} {job}</small></span>
            </Link>
          ))}
        </div>
      </nav>
    </section>
  );
}
