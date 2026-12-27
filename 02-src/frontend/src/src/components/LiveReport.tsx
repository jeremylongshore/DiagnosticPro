import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { downloadReport, setShopLink, shopLink, type DiyGuide, type ReportContent, type ReportPlan, type ReportTest, type ReportUpdate, type ReportUpdates, type TestResult as Result } from "@/services/reports";
import UpdateForm from "@/components/UpdateForm";
import DiyJob from "@/components/DiyJob";
import OfficialRecalls, { RecallWarning } from "@/components/OfficialRecalls";
import ServiceBulletins from "@/components/ServiceBulletins";
import ShopSheet from "@/components/ShopSheet";
import "@/styles/report.css";

type Results = Record<string, Result>;

const VERDICTS = { supported: "Supported", ask: "Ask for proof", not_supported: "Not supported" };
const SECTIONS: [string, string][] = [
  ["primaryDiagnosis", "Primary diagnosis"], ["differentialDiagnosis", "What else it could be"],
  ["diagnosticVerification", "How to verify it"], ["shopInterrogation", "Questions for your shop"],
  ["conversationScripting", "How to have the conversation"], ["costBreakdown", "Cost breakdown"],
  ["ripoffDetection", "Reviewing the quote"], ["authorizationGuide", "What to authorize"],
  ["technicalEducation", "How the system works"], ["oemPartsStrategy", "Parts"],
  ["negotiationTactics", "Negotiating"], ["likelyCausesRanked", "Likely causes, ranked"],
  ["recommendations", "Recommendations"], ["sourceVerification", "Sources to check"],
  ["nextStepsSummary", "Next steps"],
];

// Written for a shop's customer, or about work that needs hands on the machine, so a
// do-it-yourself report keeps them together at the end.
const SHOP_ONLY = ["diagnosticVerification", "recommendations", "nextStepsSummary", "shopInterrogation", "conversationScripting", "costBreakdown", "ripoffDetection", "authorizationGuide", "negotiationTactics"];
const LEVELS = { good_first_job: "A good first job", needs_experience: "Needs some experience", use_a_professional: "Better left to a professional" };

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: n % 1 ? 2 : 0 });
const plain = (line: string) => line.replace(/[*#`]/g, "").replace(/^\s*[-•]\s+/, "").trim();

/** What the owner entered stays in this browser, one entry per report. */
function useResults(id: string, tests: ReportTest[], updates: ReportUpdate[]) {
  const key = `dp-results-${id}`;
  const [entered, setResults] = useState<Results>(() => {
    try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch { return {}; }
  });
  const record = (name: string, result?: Result) => setResults((prev) => {
    const next = { ...prev };
    if (result) next[name] = result; else delete next[name];
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private browsing: kept until the page closes */ }
    return next;
  });
  // Results sent with an update come back on any device.
  const results: Results = {};
  for (const { test, outcome } of updates) if (outcome !== "other" && tests[test]) results[tests[test].name] = outcome;
  Object.assign(results, entered);
  const latest = updates[updates.length - 1];
  const advised = latest?.next === null || latest === undefined ? undefined : tests[latest.next];
  if (latest?.effect === "settled") return { results, record, next: undefined };
  const next = advised && !results[advised.name] ? advised : tests.find((t) => !results[t.name]);
  return { results, record, next };
}

/** The private key sits after the # in the address, so a normal in-page link would replace it and close the report. */
function followInPage(event: MouseEvent<HTMLElement>) {
  const target = (event.target as Element).closest?.('a[href^="#"]')?.getAttribute("href");
  const place = target && document.getElementById(target.slice(1));
  if (!place) return;
  event.preventDefault();
  place.scrollIntoView();
  if (!place.hasAttribute("tabindex")) place.tabIndex = -1;
  place.focus({ preventScroll: true });
}

/** "was 34%", when the results moved it. */
const wasBefore = (first: ReportPlan["causes"], now: ReportPlan["causes"][number]) => {
  const was = first.find((c) => c.name === now.name)?.confidence;
  return was === undefined || was === null || was === now.confidence ? "" : `was ${was}%`;
};

const resultLabel = (test: ReportTest, result?: Result) => (result ? test[result].label : "Not done");

function Route({ tests, results, next, handsOn, settled }: { tests: ReportTest[]; results: Results; next?: ReportTest; handsOn: boolean; settled: boolean }) {
  return (
    <nav className="route" aria-label="Tests in order">
      <p className="route-title">{settled ? "Your results settle it" : !next ? "All tests recorded" : handsOn ? "Hands-on tests before parts" : "Tests before parts"}</p>
      <ol>
        {tests.map((test, i) => {
          const result = results[test.name];
          return (
            <li key={test.name} data-result={result} data-next={test === next || undefined}>
              <a href={`#test-${i + 1}`}>
                <span className="pin" aria-hidden="true">{result ? <Check /> : i + 1}</span>
                <span><b>{test.name}</b><small>{test === next ? (handsOn ? "Next hands-on test" : "Do this next") : resultLabel(test, result)}</small></span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function TestCard({ test, videos, n, result, isNext, record, children }: { test: ReportTest; videos?: string; n: number; result?: Result; isNext: boolean; record: (name: string, r?: Result) => void; children?: ReactNode }) {
  return (
    <fieldset className="test" id={`test-${n}`} data-next={isNext || undefined}>
      <legend>{n}. {test.name}</legend>
      <p>{test.why}</p>
      {videos ? <a className="video" href={videos} target="_blank" rel="noopener noreferrer">Search YouTube for this test</a> : <p>{test.how}</p>}
      <div className="choices">
        {([undefined, "pass", "fail"] as const).map((value) => (
          <label key={value ?? "none"}>
            <input type="radio" name={`test-${n}`} checked={result === value} onChange={() => record(test.name, value)} />
            <span>{resultLabel(test, value)}</span>
          </label>
        ))}
      </div>
      <p className="means" role="status">{result && <><b>{test[result].label}.</b> {test[result].means}</>}</p>
      {children}
    </fieldset>
  );
}

const EFFECTS: Record<ReportUpdate["effect"], string> = {
  settled: "Your results point to", narrowed: "Most likely after your results", no_change: "Still most likely", none_fit: "Your results don’t fit the causes we listed",
};

/** What the newest result changed, and what to do about it. */
function Answer({ update, diy }: { update: ReportUpdate; diy: boolean }) {
  return (
    <div className="answer">
      <p className="why">{update.changed}</p>
      {update.effect === "settled" && (diy && !update.sameCause
        ? <p>This is still an AI reading of what you entered. We wrote the repair outline for a different cause, so don’t use it for this one.</p>
        : diy
        ? <p>This is still an AI reading of what you entered. <a href="#h-job">See what the repair involves</a> before you buy parts.</p>
        : <p>This is still an AI reading of what you entered. Ask the shop to show you the result before you approve the repair.</p>)}
      {update.effect === "none_fit" && <p>Show these results to a qualified technician before you pay for parts.</p>}
    </div>
  );
}

function SafeCheck({ check, n }: { check: DiyGuide["checks"][number]; n: number }) {
  return (
    <div className="test safe-check" id={`check-${n}`}>
      <h3>{n}. {check.name}</h3>
      <p className="rule"><b>{check.title}.</b> {check.rule}</p>
      <ul>{check.how.map((line) => <li key={line}>{line}</li>)}</ul>
      <p><b>What it tells you:</b> {check.tells}</p>
    </div>
  );
}

function SectionBody({ content }: { content: string | string[] }) {
  const lines = (Array.isArray(content) ? content : content.split("\n")).map(plain).filter(Boolean);
  return <ul>{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>;
}

/** `startHref` marks a sample: nothing to download or share, and a way to start a real report. */
const LiveReport = ({ id, reportKey = "", report, startHref }: { id: string; reportKey?: string; report: ReportContent; startHref?: string }) => {
  const { plan, brief, sections, machine, problem } = report;
  const guide = plan ? report.guide : null;
  const tests: ReportTest[] = (plan?.tests ?? []).map((test, i) => ({ ...test, ...guide?.tests[i] }));
  const written = SECTIONS.filter(([key]) => sections[key]);
  const [updates, setUpdates] = useState(report.updates ?? null);
  const history = updates?.list ?? [];
  const update = history[history.length - 1];
  const { results, record, next } = useResults(id, tests, history);
  const causes = update?.causes ?? plan?.causes ?? [];
  const jobFits = !update || update.sameCause;
  const top = useRef<HTMLHeadingElement>(null);
  const showAnswer = (answer: ReportUpdates) => {
    setUpdates(answer);
    window.scrollTo(0, 0);
    top.current?.focus({ preventScroll: true });
  };
  const [message, setMessage] = useState(plan?.message ?? "");
  const [note, setNote] = useState("");
  const [shopKey, setShopKey] = useState(report.shopKey);
  const counter = useRef<HTMLDialogElement>(null);

  useEffect(() => { document.title = `${machine} | DiagnosticPro ${startHref ? "sample " : ""}report`; }, [machine, startHref]);

  const copy = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); setNote(done); }
    catch { setNote("Your browser blocked copying. Select the text and copy it by hand."); }
  };
  const download = () => downloadReport(id, reportKey).then(() => setNote(""), (e: Error) => setNote(e.message));
  const shareWithShop = async () => {
    try {
      const key = shopKey ?? await setShopLink(id, reportKey, true);
      setShopKey(key);
      if (key) await copy(shopLink(id, key), "Shop link copied.");
    } catch (e) { setNote((e as Error).message); }
  };
  const closeShopLink = () => setShopLink(id, reportKey, false)
    .then(() => { setShopKey(null); setNote("The shop link is off."); }, (e: Error) => setNote(e.message));
  const safety = plan ? plan.safety : brief.safety;
  const money = plan?.money;
  const overlap = causes.reduce((sum, cause) => sum + (cause.confidence ?? 0), 0) > 100;
  const latest = tests.filter((t) => results[t.name]).pop();
  const latestResult = latest && latest[results[latest.name]];

  return (
    <div className="live-report" onClick={followInPage}>
      <header className="report-wrap report-bar">
        <a className="report-brand" href="/">Diagnostic<span>Pro</span></a>
        {startHref ? <a href={startHref}>Start my report</a> : <a href="#save">Save or print</a>}
      </header>
      <main className="report-wrap">
        {startHref && <p className="sample-note"><b>Sample report.</b> We made up the owner and the {guide ? "problem" : "quote"}. Our AI wrote the report from them.</p>}
        <div className={plan ? "report-hero" : undefined}>
          <div>
            <p className="report-machine">{machine}</p>
            {update ? <h1 ref={top} tabIndex={-1}><small>{EFFECTS[update.effect]}</small> {update.effect === "none_fit" ? "Something else may be wrong" : causes[0].name}</h1>
              : guide && plan ? <h1 ref={top} tabIndex={-1}><small>Likely cause</small> {plan.causes[0]?.name ?? brief.cause}</h1>
              : <h1 ref={top} tabIndex={-1}>{plan ? plan.headline : brief.cause}</h1>}
            {update && <Answer update={update} diy={Boolean(guide)} />}
            {guide && jobFits && <p className="why"><b>Can you do this yourself? {LEVELS[guide.level]}.</b> {guide.levelWhy}</p>}
            {!update && (latestResult || !guide) && <p className="why">{latestResult ? <><b>{latest.name}: {latestResult.label}.</b> {latestResult.means}</> : plan ? plan.why : `${brief.confidence}. ${brief.next}`}</p>}
            {plan && update?.effect !== "settled" && (
              <p className="next-test">{guide && !latest && !update
                ? <><b>Start here:</b> <a href="#check-1">{guide.checks[0].name}</a></>
                : next
                ? <><b>Next test:</b> <a href={`#test-${tests.indexOf(next) + 1}`}>{next.name}</a></>
                : <b>Every test has a result. Check what they mean below before you {guide ? "buy parts" : "approve"}.</b>}</p>
            )}
            {money && !guide && !update && (
              <div className="money">
                <div className="money-bar" aria-hidden="true">
                  {money.supported > 0 && <i className="ok" style={{ flexGrow: money.supported }} />}
                  {money.hold > 0 && <i className="hold" style={{ flexGrow: money.hold }} />}
                </div>
                <dl>
                  <div><dt>Supported so far</dt><dd>{usd(money.supported)}</dd></div>
                  <div><dt>Hold for now</dt><dd>{usd(money.hold)}</dd></div>
                </dl>
              </div>
            )}
            {safety && <p className="safety"><b>Safety.</b> {safety}</p>}
            {report.recalls && <RecallWarning recalls={report.recalls} />}
            <div className="actions">
              {plan && !guide && <button className="btn main" onClick={() => counter.current?.showModal()}>Show the shop</button>}
              {!startHref && <button className={plan && !guide ? "btn" : "btn main"} onClick={download}>Download PDF</button>}
            </div>
          </div>
          {plan && <Route tests={tests} results={results} next={next} handsOn={Boolean(guide)} settled={update?.effect === "settled"} />}
        </div>

        {plan && <>
          {guide && (
            <section aria-labelledby="h-checks">
              <div><h2 id="h-checks">Safe checks you can do now</h2><p>You don’t touch or run the machine for any of these. They narrow it down, but they can’t show that it is safe to use.</p><p><b>If you see damage, a leak, smoke or a warning light, stop using the machine until someone qualified has looked at it.</b></p></div>
              <div>{guide.checks.map((check, i) => <SafeCheck key={check.name} check={check} n={i + 1} />)}</div>
            </section>
          )}

          <section aria-labelledby="h-tests">
            <div><h2 id="h-tests">{guide ? "Tests to settle it before you buy parts" : "What to test first"}</h2><p>{guide ? "These need hands on the machine. Use the service manual for the steps and the safety precautions, or have a shop do them. Then record the result. The video links open a YouTube search. We have not checked the videos." : "Ask the shop to do these in order. Record what they tell you."}</p>{updates && <p><b>{updates.left === 0 ? "You have used all three updates." : `You have ${updates.left} ${updates.left === 1 ? "update" : "updates"} left.`}</b> {updates.left > 0 && "Send us a result and we rank the causes again. Anything you don’t send stays on this device."}</p>}{guide && guide.warnings.length > 0 && <p><a href="#warnings">Read the dangers first</a></p>}</div>
            <div>{tests.map((test, i) => (
              <TestCard key={test.name} test={test} videos={guide?.tests[i]?.videos} n={i + 1} result={results[test.name]} isNext={test === next} record={record}>
                {history.filter((u) => u.test === i).map((u) => <p className="sent" key={u.at}><b>Sent: {u.label}.</b> {u.reading && `“${u.reading}”`}</p>)}
                {updates && updates.left > 0 && !startHref && (
                  <UpdateForm key={results[test.name] ?? "other"} id={id} reportKey={reportKey} test={i} result={results[test.name]} label={resultLabel(test, results[test.name])} left={updates.left} onDone={showAnswer} />
                )}
              </TestCard>
            ))}</div>
          </section>

          <section aria-labelledby="h-causes">
            <div><h2 id="h-causes">What it could be</h2><p>Most likely first{update && ", ranked again after your results"}. The percentages are AI estimates, not measurements.{overlap && " More than one can be true, so they can add up to more than 100%."}</p></div>
            <ol className="causes">{causes.map((cause) => (
              <li key={cause.name}>
                <h3>{cause.name}</h3>
                {cause.confidence !== null && <span className="odds">{cause.confidence}%{update && <small> {wasBefore(plan.causes, cause)}</small>}</span>}
                {cause.confidence !== null && <i aria-hidden="true"><b style={{ width: `${Math.min(cause.confidence, 100)}%` }} /></i>}
                <p>{cause.why}</p>
              </li>
            ))}</ol>
          </section>

          {guide && <DiyJob job={jobFits ? guide.job : null} warnings={guide.warnings} />}

          {!guide && plan.quote.length > 0 && (
            <section aria-labelledby="h-quote">
              <div><h2 id="h-quote">Your shop’s quote</h2><p>Each item, and what to ask before you say yes.{update && " We wrote this before your results."}</p></div>
              <ul className="quote">{plan.quote.map((line, i) => (
                <li key={i}>
                  <h3>{line.item}</h3>
                  <span className="amount">{line.amount === null ? "No price given" : usd(line.amount)}</span>
                  <span className="verdict" data-verdict={line.verdict}>{VERDICTS[line.verdict]}</span>
                  <p>{line.ask}</p>
                </li>
              ))}</ul>
            </section>
          )}

          {!guide && <section aria-labelledby="h-say">
            <div><h2 id="h-say">What to tell the shop</h2><p>Read it on a call or paste it into a text. Change anything you like.{update && " We wrote this before your results."}</p></div>
            <div>
              <textarea aria-labelledby="h-say" value={message} rows={10} onChange={(e) => setMessage(e.target.value)} />
              <button className="btn main" onClick={() => copy(message, "Message copied.")}>Copy message</button>
            </div>
          </section>}
        </>}

        {report.recalls && <OfficialRecalls recalls={report.recalls} />}
        {report.bulletins?.summary && <ServiceBulletins bulletins={report.bulletins} />}

        <section aria-labelledby="h-full">
          <div><h2 id="h-full">The full report</h2>{problem && <p>{startHref ? "The owner told us" : "You told us"}: {problem}</p>}{update && <p>This and the PDF stay as we first wrote them.</p>}</div>
          <div>
            {written.filter(([key]) => !guide || !SHOP_ONLY.includes(key)).map(([key, title]) => (
              <details key={key}><summary>{title}</summary><SectionBody content={sections[key]} /></details>
            ))}
            {guide && plan && <details className="shop-group"><summary>If you take it to a shop</summary>
              <h3>What to tell the shop</h3>
              <SectionBody content={plan.message} />
              <button className="btn" onClick={() => copy(plan.message, "Message copied.")}>Copy message</button>
              {written.filter(([key]) => SHOP_ONLY.includes(key)).map(([key, title]) => (
                <div key={key}><h3>{title}</h3><SectionBody content={sections[key]} /></div>
              ))}
            </details>}
          </div>
        </section>

        {startHref ? (
          <section aria-labelledby="h-start">
            <div><h2 id="h-start">{guide ? "Working on your own machine?" : "Have a quote of your own?"}</h2><p>Tell us what the machine is doing{guide ? "" : " and what the shop wants to replace"}. One report costs $4.99.</p></div>
            <div className="actions"><a className="btn main" href={startHref}>Start my report</a><a className="btn" href="/#examples">See the other samples</a></div>
          </section>
        ) : <section id="save" aria-labelledby="h-save">
          <div><h2 id="h-save">Save or print</h2><p>Your own link opens everything here, prices included, so keep it to yourself. The shop link shows only the tests. You can turn it off at any time.</p></div>
          <div className="actions">
            {plan && <button className={guide ? "btn" : "btn main"} onClick={shareWithShop}>Copy shop link</button>}
            {plan && shopKey && <button className="btn" onClick={closeShopLink}>Turn off shop link</button>}
            {plan && <button className="btn" onClick={() => window.print()}>Print the shop sheet</button>}
            <button className="btn" onClick={() => copy(window.location.href, "Private link copied.")}>Copy my private link</button>
            <button className="btn" onClick={download}>Download PDF</button>
          </div>
        </section>}
        <p className="note" role="status">{note}</p>
        <footer>This is {guide ? "AI guidance" : "an AI second opinion"} based on what you told us. Nobody has inspected the machine. {guide ? "No technician has checked this. Use the service manual for any hands-on work." : "Have a qualified technician confirm the cause."}{!startHref && ` Order ${id}`}</footer>
      </main>

      {plan && (
        <dialog ref={counter} aria-labelledby="h-counter">
          <div className="counter">
            <div className="counter-top"><span>{machine}</span><button className="btn" onClick={() => counter.current?.close()}>Close</button></div>
            <h2 id="h-counter">Please run these tests before quoting parts.</h2>
            <ol>{tests.map((test) => (
              <li key={test.name}><b>{test.name}</b><span data-done={Boolean(results[test.name]) || undefined}>{resultLabel(test, results[test.name])}</span></li>
            ))}</ol>
            <p>Please write down the readings.</p>
          </div>
        </dialog>
      )}

      {plan && (
        <ShopSheet machine={machine} tests={tests.map((test) => ({ ...test, result: resultLabel(test, results[test.name]) }))} />
      )}
    </div>
  );
};

export default LiveReport;
