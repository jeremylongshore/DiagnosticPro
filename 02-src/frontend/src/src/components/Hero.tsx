import { ArrowRight, ClipboardList, CirclePlay, FileText, Wrench } from "lucide-react";
import { Link } from "react-router-dom";
import { diySample, samples, usd } from "@/data/samples";
import { machineFor } from "@/data/machines";
import type { Focus } from "@/lib/draft";
import IntentPartner from "./IntentPartner";
import MachineExplorer from "./MachineExplorer";
import "../styles/workbench.css";

interface HeroProps {
  equipmentType?: string;
  /** Opens the form. A problem is passed when the customer picked one from the picture. */
  onStart: (focus: Focus, problem?: string) => void;
}

export default function Hero({ equipmentType, onStart }: HeroProps) {
  const machine = machineFor(equipmentType);
  return (
    <section className="workbench">
      <div className="bench-layout">
        <div className="bench-copy">
          <p className="instrument-label">{machine.kinds}</p>
          <h1><span>{machine.headline[0]}</span> {machine.headline[1]}</h1>
          <div className="bench-paths">
            <button type="button" data-umami-event="diy-click" onClick={() => onStart("diy")}>
              <Wrench aria-hidden />
              <span><strong>I’m fixing it myself</strong>Find out what’s wrong before you buy parts. Get safe checks to do now and an overview of the repair.</span>
              <ArrowRight aria-hidden />
            </button>
            <button type="button" data-umami-event="work-order-click" onClick={() => onStart("work_order")}>
              <ClipboardList aria-hidden />
              <span><strong>Check my shop’s quote</strong>Find out whether the repair is justified before you approve the work.</span>
              <ArrowRight aria-hidden />
            </button>
          </div>
          <button type="button" className="bench-other" data-umami-event="start-click" onClick={() => onStart("diagnosis")}>Just tell me what’s wrong</button>
          <div className="bench-actions">
            <strong>$4.99 per AI report</strong>
            <Link to={`/sample/${machine.sample}`} data-umami-event="sample-open"><FileText size={18} aria-hidden /> See a sample report</Link>
            <a href="#walkthrough"><CirclePlay size={18} aria-hidden /> Watch how it works (1:09)</a>
          </div>
          <IntentPartner variant="inline" />
        </div>
        <MachineExplorer machine={machine} onUse={(problem, quote) => onStart(quote ? "work_order" : "diagnosis", problem)} />
      </div>
      <nav className="report-strip" aria-label="Sample reports">
        <div>
          <strong>Read a full sample report</strong>
          <Link to={`/sample/${diySample.slug}`} data-umami-event="sample-open">
            <Wrench size={20} aria-hidden />
            <span>Fixing it myself<small>Car that shakes at idle</small></span>
          </Link>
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
