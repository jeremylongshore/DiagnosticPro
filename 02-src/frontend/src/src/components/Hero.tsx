import { ArrowRight, Activity, ClipboardList, CirclePlay, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { samples, usd } from "@/data/samples";
import { machineFor } from "@/data/machines";
import IntentPartner from "./IntentPartner";
import MachineExplorer from "./MachineExplorer";
import "../styles/workbench.css";

interface HeroProps {
  equipmentType?: string;
  /** Opens the form. A problem is passed when the customer picked one from the picture. */
  onStart: (reviewOrder: boolean, problem?: string) => void;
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
            <Link to={`/sample/${machine.sample}`} data-umami-event="sample-open"><FileText size={18} aria-hidden /> See a sample report</Link>
            <a href="#walkthrough"><CirclePlay size={18} aria-hidden /> Watch how it works (1:09)</a>
          </div>
          <IntentPartner variant="inline" />
        </div>
        <MachineExplorer machine={machine} onUse={(problem, quote) => onStart(quote, problem)} />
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
