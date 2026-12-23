import * as Tabs from "@radix-ui/react-tabs";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { samples, usd } from "@/data/samples";

export default function SampleReports() {
  return (
    <section id="examples" className="manual">
      <div className="manual-width">
        <h2>See what you get before you pay</h2>
        <p className="case-intro">Three made-up quotes. Three full reports from our AI, the same kind you would get.</p>
        <Tabs.Root defaultValue={samples[0].slug}>
          <Tabs.List aria-label="Sample reports" className="case-tabs">
            {samples.map(({ slug, icon: Icon, label }) => (
              <Tabs.Trigger value={slug} key={slug}><Icon size={20} aria-hidden />{label}</Tabs.Trigger>
            ))}
          </Tabs.List>
          {samples.map(({ slug, machine, story, headline, total, firstTest, art: [left, top] }) => (
            <Tabs.Content key={slug} value={slug} className="case">
              <div className="machine" aria-hidden>
                <img loading="lazy" alt="" src="/assets/equipment.webp" style={{ left, top }} />
              </div>
              <div>
                <p>{machine}. {story}</p>
                <h3>{headline}</h3>
                <p className="hold"><strong>{usd(total)}</strong> on hold until it is tested</p>
                <p><b>First test:</b> {firstTest}</p>
                <Link className="open-sample" to={`/sample/${slug}`} data-umami-event="sample-open">Open the full report <ArrowRight size={18} aria-hidden /></Link>
              </div>
            </Tabs.Content>
          ))}
        </Tabs.Root>
      </div>
    </section>
  );
}
