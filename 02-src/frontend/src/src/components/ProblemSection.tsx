// Illustrative ranges, checked 2026-10-25 against public cost guides:
// misfire chain: RepairPal ignition coil $227-$335 and fuel injector $751-$971 per job;
// AC compressor: HomeAdvisor/Angi $800-$2,800 (average about $1,200), capacitor parts
// $8-$60 and contactor parts $15-$120 (PickHVAC); DPF alone: $3,000-$5,000 (fleet and
// owner reports), a full aftertreatment system can exceed $10,000, so the row names the DPF.
const comparisons = {
  Automotive: {
    repair: "Rough idle or misfire",
    price: "$1,400+",
    parts: "Replacing plugs, coils and injectors",
    check: "Ask which cylinder is misfiring and whether the shop checked for a vacuum leak. Some leak repairs use less than $50 in parts.",
  },
  HVAC: {
    repair: "AC not cooling",
    price: "$800–$2,800",
    parts: "Replacing the compressor",
    check: "Ask about airflow, the capacitor and the contactor. Some electrical fixes use less than $100 in parts.",
  },
  Diesel: {
    repair: "Reduced engine power",
    price: "$3,000–$5,000",
    parts: "Replacing the diesel particulate filter",
    check: "Ask the shop to verify the sensor readings, regeneration history and order of fault codes before replacing the filter.",
  },
};

export default function ProblemSection({ equipment }: { equipment: keyof typeof comparisons }) {
  const { repair, price, parts, check } = comparisons[equipment];
  return (
    <details className="cost-note">
      <summary>{equipment === "Automotive" ? "Separate cost example" : "Cost example"} · {repair}</summary>
      <p>{parts} <strong>{price}</strong></p>
      <p>{check}</p>
      <small>Illustrative costs only. Parts and labor vary by machine and shop.</small>
    </details>
  );
}
