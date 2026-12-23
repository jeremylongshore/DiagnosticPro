import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import LiveReport from "@/components/LiveReport";
import { loadSample } from "@/data/samples";
import NotFound from "./NotFound";

/** A sample opens in the same page a customer gets. */
const SampleReport = () => {
  const { slug = "" } = useParams();
  const [sample, setSample] = useState<Awaited<ReturnType<typeof loadSample>>>();
  useEffect(() => { loadSample(slug).then(setSample); }, [slug]);
  if (sample === null) return <NotFound />;
  return sample ? <LiveReport key={slug} id={`sample-${slug}`} {...sample} /> : <p role="status" className="p-12">Opening the sample</p>;
};

export default SampleReport;
