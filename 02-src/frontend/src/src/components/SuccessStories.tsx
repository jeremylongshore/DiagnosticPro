import * as Tabs from "@radix-ui/react-tabs";
import { Car, Ship, Fan, Truck } from "lucide-react";
import ProblemSection from "./ProblemSection";

const examples = [
  {
    name: "Automotive", icon: Car, title: "Check engine light · P0420",
    quote: "The shop recommends a catalytic converter for $1,200 or more.",
    check: "The report flags exhaust leaks and oxygen sensor readings to review before replacing the converter.",
    question: "Can you show me the sensor readings and explain how you ruled out an exhaust leak?",
  },
  {
    name: "Marine", icon: Ship, title: "Outboard overheating",
    quote: "The marina recommends replacing the impeller and thermostat.",
    check: "The report starts with the raw-water intake and follows the cooling path to identify where flow may be restricted.",
    question: "Did you find a blockage in the intake, and what did the water flow test show?",
  },
  {
    name: "HVAC", icon: Fan, title: "AC keeps switching off",
    quote: "The technician recommends a new compressor.",
    check: "The report covers airflow across the coils and capacitor performance, two checks that can help explain short cycling.",
    question: "What did you measure at the capacitor, and did you check airflow across the coils?",
  },
  {
    name: "Diesel", icon: Truck, title: "Truck losing power",
    quote: "The dealer recommends a new diesel particulate filter (DPF).",
    check: "The report compares the order of the fault codes with sensor readings and the history of filter regeneration.",
    question: "Which code appeared first, and what prevented the last regeneration from finishing?",
  },
] as const;

export default function SuccessStories() {
  return (
    <section id="examples" className="manual">
      <div className="manual-width">
        <h2>What would you ask the shop?</h2>
        <p className="case-intro">Choose a machine to see an example from a report.</p>
        <Tabs.Root defaultValue="Automotive">
          <Tabs.List aria-label="Sample reports" className="case-tabs">
            {examples.map(({ name, icon: Icon }) => (
              <Tabs.Trigger value={name} key={name}><Icon size={20} aria-hidden />{name}</Tabs.Trigger>
            ))}
          </Tabs.List>
          {examples.map(({ name, title, quote, check, question }, i) => (
            <Tabs.Content key={name} value={name} className="case">
              <div className="machine" aria-hidden>
                <img loading="lazy" alt="" src="/assets/equipment.webp"
                  style={{ left: i % 2 ? "-100%" : 0, top: i > 1 ? "-100%" : 0 }} />
              </div>
              <div>
                <h3>{title}</h3>
                <p>{quote}</p>
                <p>{check}</p>
                <blockquote>“{question}”</blockquote>
                {name !== "Marine" && <ProblemSection equipment={name} />}
              </div>
            </Tabs.Content>
          ))}
        </Tabs.Root>
      </div>
    </section>
  );
}
