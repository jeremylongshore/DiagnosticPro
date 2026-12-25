import type { Recall, ReportContent } from "@/services/reports";

type Recalls = NonNullable<ReportContent["recalls"]>;

const SHOWN = 3;
export const CHECK_VIN = "https://www.nhtsa.gov/recalls";
export const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const warning = (recall: Recall) => (recall.doNotDrive ? "Do not drive until repaired" : recall.parkOutside ? "Park outside until repaired" : "");

/** Beside the decision: NHTSA's own warnings, and a recall that may make the repair free. */
export function RecallWarning({ recalls: { list, related } }: { recalls: Recalls }) {
  const urgent = list.filter(warning);
  return (
    <>
      {urgent.length > 0 && (
        <p className="safety"><b>Recall warning.</b> NHTSA says some of these vehicles should {urgent.some((r) => r.doNotDrive) ? "not be driven" : "be parked outside"} until
          a recall is repaired. <a href={CHECK_VIN} target="_blank" rel="noreferrer">Check your VIN today</a>, then <a href="#h-recalls">see the recall below</a>.</p>
      )}
      {related.length > 0 && (
        <p className="recall-note"><b>This may be a free repair.</b> <a href="#h-recalls">A safety recall</a> on some of these vehicles describes a failure like yours. Have a dealer check your VIN before you approve anything.</p>
      )}
    </>
  );
}

export function Item({ recall, related }: { recall: Recall; related: boolean }) {
  const tag = warning(recall) || (related ? "May relate to your problem" : "");
  return (
    <li>
      <h3>{recall.component}</h3>
      {tag && <span className="recall-tag" data-urgent={Boolean(warning(recall)) || undefined}>{tag}</span>}
      <p>{recall.summary}</p>
      {recall.remedy && <p><b>The fix:</b> {recall.remedy}</p>}
      <p className="recall-source">{day(recall.date)}. Listed for {recall.models.join(", ")}. <a href={recall.url} target="_blank" rel="noreferrer">NHTSA recall {recall.id}</a></p>
    </li>
  );
}

const OfficialRecalls = ({ recalls: { summary, vin, related, list } }: { recalls: Recalls }) => {
  const rank = (r: Recall) => (warning(r) ? 2 : 0) + (related.includes(r.id) ? 1 : 0);
  const sorted = [...list].sort((a, b) => rank(b) - rank(a));
  // Every warning and related recall is in view; the rest open on request.
  const first = Math.max(SHOWN, sorted.filter((r) => rank(r) > 0).length);
  const items = (some: Recall[]) => <ul className="recalls">{some.map((r) => <Item key={r.id} recall={r} related={related.includes(r.id)} />)}</ul>;
  return (
    <section aria-labelledby="h-recalls">
      <div>
        <h2 id="h-recalls">Official recalls</h2>
        <p>{summary.replace(/^Recalls: (.)/, (_, first: string) => first.toUpperCase())}</p>
        {vin && <p>{vin}</p>}
      </div>
      <div>
        {list.length > 0 ? items(sorted.slice(0, first)) : <a className="btn" href={CHECK_VIN} target="_blank" rel="noreferrer">Open NHTSA’s recall search</a>}
        {sorted.length > first && <details><summary>{sorted.length - first} more recalls</summary>{items(sorted.slice(first))}</details>}
      </div>
    </section>
  );
};

export default OfficialRecalls;
