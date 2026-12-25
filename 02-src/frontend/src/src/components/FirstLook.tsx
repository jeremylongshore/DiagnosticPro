import { useEffect, useState } from "react";
import { fetchFirstLook, type FirstLookResult } from "@/services/reports";
import { hasProblem, ROAD, safetyWarnings, testToAskFor } from "@/lib/firstLook";
import { CHECK_VIN, Item, warning } from "./OfficialRecalls";
import type { FormData } from "./DiagnosticForm";

const CODE = /\b[PU][0-3][0-9A-F]{3}\b|\bSPN\s*[:#]?\s*\d{1,6}\b(?:[\s,/:-]*FMI\s*[:#]?\s*\d{1,2}\b)?/gi;
const known = (value: string) => (value && value !== "other" ? value.trim() : "");

/** What to look up, or null while there is too little. Only codes leave the description. */
function lookup(data: FormData) {
  const road = ROAD.includes(data.equipmentType);
  const [make, model, year, vin] = [known(data.make), known(data.model), data.year, data.serialNumber.trim()];
  const machine = road ? (make && model && year) || vin.length === 17 : Boolean(data.equipmentType && make);
  const found = (data.problemDescription.match(CODE) || []).join(" ");
  const codes = data.errorCodes.trim();
  if (!machine && !found && codes.length < 5) return null;
  return JSON.stringify({ equipmentType: data.equipmentType, make, model, year, serialNumber: road && vin.length === 17 ? vin : "", errorCodes: codes, problem: found });
}

/** Free, before any payment: warnings, recalls, code meanings and one test. */
export default function FirstLook({ data }: { data: FormData }) {
  const query = lookup(data);
  const [answer, setAnswer] = useState<{ query: string; result: FirstLookResult | "limit" | null }>();

  useEffect(() => {
    if (!query) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      const result = await fetchFirstLook(JSON.parse(query), abort.signal);
      if (!abort.signal.aborted) setAnswer({ query, result });
    }, 900);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [query]);

  const current = query && answer?.query === query ? answer : undefined;
  const result = current?.result;
  const looked = result && result !== "limit" ? result : null;
  const list = looked?.recalls.list ?? [];
  const urgent = list.filter(warning);
  const problem = hasProblem(data);
  const warnings = problem ? safetyWarnings(data) : [];

  return (
    <section className="first-look" aria-labelledby="first-look-title">
      <h3 id="first-look-title">Your free first look</h3>
      {!query && !problem && <p className="text-muted-foreground">Fill in your machine and the problem. Safety warnings, official recalls, code meanings and one test to ask for appear here, free.</p>}
      <div aria-live="polite">
        {(warnings.length > 0 || urgent.length > 0) && (
          <div className="warnings">
            <h4>Safety first</h4>
            {urgent.length > 0 && (
              <p>NHTSA says some of these vehicles should {urgent.some((r) => r.doNotDrive) ? "not be driven" : "be parked outside"} until a recall is repaired. <a href={CHECK_VIN} target="_blank" rel="noreferrer">Check your VIN today</a>.</p>
            )}
            {warnings.map((text) => <p key={text}>{text}</p>)}
          </div>
        )}
        {problem && <div><h4>One test to ask for</h4><p>{testToAskFor(data)}</p></div>}
        {looked && looked.codes.length > 0 && (
          <div>
            <h4>What your codes mean</h4>
            <dl>{looked.codes.map(({ code, meaning }) => <div key={code}><dt>{code}</dt><dd>{meaning}</dd></div>)}</dl>
            <p className="text-sm text-muted-foreground">A code says what the computer noticed. It doesn’t prove which part failed.</p>
          </div>
        )}
        {query && !current && <p className="text-muted-foreground">Checking official records…</p>}
        {looked && (
          <div>
            <h4>Official recalls</h4>
            <p>{looked.recalls.summary.replace(/^Recalls: (.)/, (_, first: string) => first.toUpperCase())}</p>
            {looked.recalls.vin && <p>{looked.recalls.vin}</p>}
          </div>
        )}
        {current && !looked && (
          <p>{result === "limit" ? "You’ve used today’s free lookups." : "We couldn’t check official records just now."} Check your VIN at <a href={CHECK_VIN} target="_blank" rel="noreferrer">nhtsa.gov/recalls</a>.</p>
        )}
      </div>
      {list.length > 0 && (
        <details>
          <summary>See {list.length === 1 ? "the recall" : `all ${list.length} recalls`}</summary>
          <ul className="recalls">{list.map((recall) => <Item key={recall.id} recall={recall} related={false} />)}</ul>
        </details>
      )}
    </section>
  );
}
