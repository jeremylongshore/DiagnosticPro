import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import ShopSheet from "@/components/ShopSheet";
import { fetchShop, type ShopContent } from "@/services/reports";
import "@/styles/report.css";

/** The page behind the link an owner gives the shop. */
const ShopReport = () => {
  const { reportId = "" } = useParams();
  const key = useLocation().hash.slice(1);
  const [content, setContent] = useState<ShopContent | "off" | null>();
  useEffect(() => { fetchShop(reportId, key).then(setContent); }, [reportId, key]);

  return (
    <div className="live-report shop-page">
      <main className="report-wrap">
        {content === undefined && <p role="status">Opening the tests</p>}
        {content === "off" && <><h1>This link is turned off.</h1><p>Ask the owner for a new one.</p></>}
        {content === null && <><h1>The page could not load.</h1><p>Check your connection, then refresh.</p></>}
        {content && content !== "off" && <>
          <ShopSheet {...content} title="h1" />
          <div className="actions"><button className="btn" onClick={() => window.print()}>Print one page</button></div>
        </>}
      </main>
    </div>
  );
};

export default ShopReport;
