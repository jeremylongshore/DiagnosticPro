import { useState } from "react";
import type { DiyGuide } from "@/services/reports";

const List = ({ title, items }: { title: string; items: string[] }) => (items.length === 0 ? null : (
  <><h3>{title}</h3><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></>
));

/** The repair outline. When the job is dangerous it opens only after the warnings are ticked as read. */
const DiyJob = ({ job, warnings }: Pick<DiyGuide, "job" | "warnings">) => {
  const [read, setRead] = useState(false);
  return (
    <section aria-labelledby="h-job">
      <div><h2 id="h-job">The repair, if the tests point to it</h2><p>These are the main stages. Get the exact steps and figures from the service manual for your machine.</p></div>
      <div className="job">
        {warnings.length > 0 && <>
          <ul className="warnings" id="warnings">{warnings.map((warning) => (
            <li key={warning.key}><h3>{warning.title}</h3><p>{warning.text}</p></li>
          ))}</ul>
          <label className="read"><input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} /> I’ve read these warnings. Show me the repair.</label>
        </>}
        {(read || warnings.length === 0) && (
          <div className="job-stages">
            <h3 className="job-name">{job.name}</h3>
            {job.hours && <p>Allow {[...new Set(job.hours)].join(" to ")} hours the first time.</p>}
            <ol>{job.stages.map((stage) => <li key={stage}>{stage}</li>)}</ol>
            <List title="Tools" items={job.tools} />
            <List title="Parts to match before you buy" items={job.parts} />
            <List title="Look up in the service manual first" items={job.lookUp} />
            <a className="video" href={job.videos} target="_blank" rel="noopener noreferrer">Search YouTube for this repair</a>
          </div>
        )}
      </div>
    </section>
  );
};

export default DiyJob;
