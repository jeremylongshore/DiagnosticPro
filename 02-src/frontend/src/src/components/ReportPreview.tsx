import type { FormData } from "./DiagnosticForm";
import type { Focus } from "@/lib/draft";

interface Props {
  data: FormData;
  equipment?: string;
  focus: Focus;
  className: string;
}

/**
 * The top of the customer's report, filled in from what they typed. The parts
 * our AI writes stay blank: a preview must never look like a finding.
 */
export default function ReportPreview({ data, equipment, focus, className }: Props) {
  const reviewOrder = focus === "work_order";
  const diy = focus === "diy";
  const known = (value: string) => (value && value !== "other" ? value : "");
  const machine = [data.year, known(data.make), known(data.model)].filter(Boolean).join(" ");
  const shop = reviewOrder ? data.shopRecommendation.trim() : "";
  const problem = data.problemDescription.trim() || data.symptoms.join(", ");
  const quote = Number(data.shopQuoteAmount);
  const facts = [
    ["Machine", machine || equipment, "Pick your equipment"],
    ...(reviewOrder ? [["Shop wants", shop, "What the shop recommended"]] : []),
    [reviewOrder ? "You asked" : "Problem", problem, "What’s going wrong"],
    ...(reviewOrder || quote > 0 ? [["Quote", quote > 0 ? quote.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: quote % 1 ? 2 : 0 }) : "", "The shop’s price"]] : []),
    ...(data.errorCodes.trim() ? [["Codes", data.errorCodes.trim(), ""]] : []),
  ];
  return (
    <section className={`report-preview ${className}`} aria-label="Preview of your report">
      <h3>{reviewOrder ? "Is this repair justified?" : diy ? "What’s wrong, and how to test it yourself" : "What’s wrong, and what to test first"}</h3>
      <dl>
        {facts.map(([label, value, hint]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd key={value ? "filled" : "blank"} data-blank={value ? undefined : ""}>{value || hint}</dd>
          </div>
        ))}
      </dl>
      <p>Our AI writes these after you pay:</p>
      <ul>
        <li>{reviewOrder ? "Approve it, or hold off" : "The most likely causes"}</li>
        <li>{diy ? "Safe checks to do now, without touching the machine" : "Every test to ask for, in order"}</li>
        <li>{diy ? "An overview of the repair: tools, parts, time and dangers" : "What to tell the shop"}</li>
      </ul>
    </section>
  );
}
