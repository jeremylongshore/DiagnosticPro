import { useState } from "react";
import type { DiyGuide } from "@/services/reports";

const List = ({ title, items }: { title: string; items: string[] }) => (items.length === 0 ? null : (
  <><h3>{title}</h3><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></>
));

/** `job` is null once the owner's results point to a cause the outline was not written for. What the repair involves: an overview, never steps. A dangerous job opens only after its warnings are ticked as read. */
const DiyJob = ({ job, warnings }: Pick<DiyGuide, "warnings"> & { job: DiyGuide["job"] | null }) => {
  const [read, setRead] = useState(false);
  return (
    <section aria-labelledby="h-job">
      <div><h2 id="h-job">What the repair involves</h2><p>This is an overview to help you decide, not instructions. Do the repair only with the service manual for your machine and the right training, or have a shop do it.</p></div>
      <div className="job">
        {warnings.length > 0 && <>
          <ul className="warnings" id="warnings">{warnings.map((warning) => (
            <li key={warning.key}><h3>{warning.title}</h3><p>{warning.text}</p></li>
          ))}</ul>
          {job && <label className="read"><input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} /> I’ve read these warnings. Show me the job.</label>}
        </>}
        {!job && <p>We wrote the repair outline for the cause we first listed. Your results point somewhere else, so we took it out. Use the service manual or a qualified technician for this repair.</p>}
        {job && (read || warnings.length === 0) && (
          <div className="job-stages">
            <h3 className="job-name">{job.name}</h3>
            <p>{job.summary}</p>
            {job.hours && <p>Allow {[...new Set(job.hours)].join(" to ")} hours the first time.</p>}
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
