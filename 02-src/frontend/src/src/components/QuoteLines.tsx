import { useRef, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readQuote, saveQuote, type ShopQuote } from "@/services/evidence";

const MAX_LINES = 40;

interface Row { id: number; item: string; amount: string }
interface QuoteLinesProps { submissionId: string; evidenceToken: string; hasWorkOrder: boolean }

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const typed = (value: number | null) => (value === null ? "" : value.toFixed(2));

/** Dollars from what was typed, below zero for a discount; null when blank, NaN when it is not a price. */
function parseAmount(value: string): number | null {
  const plain = value.replace(/[$,\s]/g, "");
  if (!plain) return null;
  return /^-?(\d+\.?\d{0,2}|\.\d{1,2})$/.test(plain) && Number(plain) !== 0 ? Number(plain) : NaN;
}

/** Phone number pads have no minus key, so a discount gets the full keyboard. */
const isDiscount = (row: Row) => row.amount.startsWith("-") || /discount|coupon|credit|rebate/i.test(row.item);

/**
 * Whether the lines add up to the total. A blank price can explain a sum that is
 * too low, never one that is too high. In real paperwork every misread price
 * showed up here.
 */
function sumNote(rows: Row[], total: string): string {
  const amounts = rows.filter((row) => row.item.trim()).map((row) => parseAmount(row.amount));
  const quoted = parseAmount(total);
  if (!amounts.some(Boolean) || amounts.some(Number.isNaN)) return "";
  const blanks = amounts.filter((amount) => amount === null).length;
  const sum = Math.round(amounts.reduce<number>((all, amount) => all + (amount ?? 0), 0) * 100) / 100;
  if (!quoted) return `These items add up to ${money(sum)}. We have no total to check that against, so compare each price with your quote.`;
  if (blanks && sum < quoted) return `The prices so far add up to ${money(sum)} of ${money(quoted)}. ${blanks === 1 ? "One item has" : `${blanks} items have`} no price.`;
  return sum === quoted ? `These items add up to the total, ${money(sum)}.`
    : `These items add up to ${money(sum)}, but the total is ${money(quoted)}. Check for a missed item, a wrong price or a discount.`;
}

export const QuoteLines = ({ submissionId, evidenceToken, hasWorkOrder }: QuoteLinesProps) => {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState("");
  const [state, setState] = useState<"idle" | "reading" | "saving" | "saved">("idle");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const nextId = useRef(1);
  const list = useRef<HTMLFieldSetElement>(null);

  const row = (item = "", amount: number | null = null): Row => ({ id: nextId.current++, item, amount: typed(amount) });
  const show = (quote: ShopQuote | null) => {
    setRows(quote ? quote.lines.map((line) => row(line.item, line.amount)) : [row()]);
    setTotal(typed(quote?.total ?? null));
    setTimeout(() => list.current?.focus(), 0);
  };
  const changed = () => { setState("idle"); setError(""); };
  const edit = (id: number, change: Partial<Row>) => {
    setRows((all) => all && all.map((r) => (r.id === id ? { ...r, ...change } : r)));
    changed();
  };

  async function read() {
    setState("reading");
    setError("");
    setNote("");
    try {
      const { quote, unread } = await readQuote(submissionId, evidenceToken);
      if (!quote) setNote("We couldn’t find any items on that page. Type them in below, or attach a clearer photo.");
      else if (unread) setNote(`We couldn’t read ${unread === 1 ? "one page" : `${unread} pages`}. Add anything that’s missing.`);
      show(quote);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We could not read the items. Type them in, or try again.");
    }
    setState("idle");
  }

  async function confirm() {
    const lines = (rows || []).map((r) => ({ item: r.item.trim(), amount: parseAmount(r.amount) }));
    if (lines.some((line) => Number.isNaN(line.amount)) || Number.isNaN(parseAmount(total))) {
      return setError("One of the prices isn’t a number. Use a price like 149.95, or leave it blank.");
    }
    if (lines.some((line) => !line.item && line.amount !== null)) return setError("One price has no item. Say what it’s for, or remove it.");
    const named = lines.filter((line) => line.item);
    if (!named.length) return setError("Add at least one item first.");
    setState("saving");
    setError("");
    try {
      await saveQuote(submissionId, { lines: named, total: parseAmount(total) }, evidenceToken);
      setState("saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "We could not save the items. Try again.");
      setState("idle");
    }
  }

  const busy = state === "reading" || state === "saving";
  const bad = (value: string) => Number.isNaN(parseAmount(value));

  return (
    <div className="quote-lines" data-testid="quote-lines">
      <h4>Check each item on the quote</h4>
      {!rows && (
        <p>
          Your report judges every item you confirm: supported, ask for proof, or not supported.
          {hasWorkOrder && " We can read them off your page. That sends the page to our AI provider now, before you pay."}
        </p>
      )}
      <div className="actions">
        {hasWorkOrder && (
          <Button type="button" variant={rows ? "outline" : "default"} className="min-h-11" disabled={busy} onClick={read}>
            {state === "reading" && <Loader2 className="h-4 w-4 mr-2 animate-spin motion-reduce:animate-none" aria-hidden />}
            {state === "reading" ? "Reading the items" : rows ? "Read the page again" : "Read the items for me"}
          </Button>
        )}
        {!rows && <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => show(null)}>Type them in</Button>}
      </div>
      {note && <p role="status">{note}</p>}

      {rows && (
        <fieldset ref={list} tabIndex={-1} disabled={busy}>
          <legend>Fix anything that doesn’t match your quote.</legend>
          <div className="heads" aria-hidden><span>Item</span><span>Price</span></div>
          <ol>
            {rows.map((r, i) => (
              <li key={r.id}>
                <textarea aria-label={`Item ${i + 1}`} value={r.item} rows={1} maxLength={100} placeholder="Brake pads"
                  onChange={(event) => edit(r.id, { item: event.target.value })} />
                <input aria-label={`Price of item ${i + 1}`} value={r.amount} inputMode={isDiscount(r) ? "text" : "decimal"} placeholder="0.00" aria-invalid={bad(r.amount)}
                  onChange={(event) => edit(r.id, { amount: event.target.value })} />
                <button type="button" aria-label={`Remove item ${i + 1}`}
                  onClick={() => { setRows(rows.filter((other) => other.id !== r.id)); changed(); list.current?.focus(); }}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ol>
          <Button type="button" variant="ghost" className="min-h-11" disabled={rows.length >= MAX_LINES}
            onClick={() => { setRows([...rows, row()]); changed(); }}>
            <Plus className="h-4 w-4 mr-2" aria-hidden /> Add an item
          </Button>
          <label className="total">
            <span>Total on the quote</span>
            <input value={total} inputMode="decimal" placeholder="0.00" aria-invalid={bad(total)}
              onChange={(event) => { setTotal(event.target.value); changed(); }} />
          </label>
          <p className="sum" aria-live="polite">{sumNote(rows, total)}</p>
          <Button type="button" className="min-h-11" onClick={confirm} disabled={state === "saved"}>
            {state === "saving" ? "Saving" : state === "saved" ? "Items confirmed" : "These match my quote"}
          </Button>
          <p role="status">
            {state === "saved" ? "Your report will judge each of these items." : "Confirm the items before you pay, so your report uses them."}
          </p>
        </fieldset>
      )}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  );
};

export default QuoteLines;
