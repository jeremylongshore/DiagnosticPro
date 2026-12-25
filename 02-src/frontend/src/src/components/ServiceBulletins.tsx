import { day } from "@/components/OfficialRecalls";
import type { ReportContent } from "@/services/reports";

type Bulletins = NonNullable<ReportContent["bulletins"]>;

const KINDS: Record<string, string> = {
  "Warranty Program/Extension": "Warranty program: ask a dealer whether yours is covered",
  "Service Campaign": "Service campaign: ask a dealer whether yours is included",
};

/** What the maker told its dealers about a problem like this one, from NHTSA's files. */
const ServiceBulletins = ({ bulletins: { summary, list } }: { bulletins: Bulletins }) => (
  <section aria-labelledby="h-bulletins">
    <div>
      <h2 id="h-bulletins">Manufacturer service bulletins</h2>
      <p>{summary.replace(/^Service bulletins: (.)/, (_, first: string) => first.toUpperCase())}</p>
    </div>
    {list.length > 0 && (
      <ul className="recalls">{list.map((b) => (
        <li key={b.id}>
          <h3>Bulletin {b.doc}</h3>
          {KINDS[b.type] && <span className="recall-tag">{KINDS[b.type]}</span>}
          <p>{b.summary}</p>
          <p className="recall-source">{day(b.date)}. Listed for {b.models.join(", ")}. <a href={b.url} target="_blank" rel="noreferrer">Read bulletin {b.doc} (PDF)</a></p>
        </li>
      ))}</ul>
    )}
  </section>
);

export default ServiceBulletins;
