import { useEffect, useRef, useState } from "react";
import { ArrowDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { Machine } from "@/data/machines";

// The starter cut into pieces, drawn back to front. `move` is where each piece
// sits when the machine is closed up. Only the starter has artwork for this.
const pieces = [
  { move: "-17%, 9.5%", outline: "81% 11%, 87% 2%, 100% 2%, 100% 46%, 89.5% 46%, 91% 34%, 89.7% 25%, 86% 17%" },
  { move: "-6%, 6%", outline: "63% 12%, 82% 3%, 84% 10%, 80% 14%, 66% 20%, 63% 19%" },
  { move: "3%, -8%", outline: "30% 84%, 46% 74%, 64% 60%, 70% 61%, 69% 71%, 50% 82%, 34% 93%" },
  { move: "-1%, .6%", outline: "38% 36%, 44% 32%, 60% 32%, 64% 38%, 64.5% 52%, 61% 62%, 50% 70%, 43% 69%" },
  { move: "-11%, 6.8%", outline: "57% 24%, 60% 20.5%, 80% 13%, 86% 17%, 89.7% 25%, 91% 34%, 89.5% 46%, 72% 63%, 64% 62%, 64.5% 52%, 64% 38%, 58% 33%" },
  { move: "8%, -5%", outline: "0% 60%, 14% 35%, 25% 49%, 31% 40%, 36% 36%, 41% 40%, 44.5% 50%, 45% 70%, 42% 77%, 32% 80%, 32% 100%, 0% 100%" },
  { move: "5%, 7%", outline: "17% 0%, 62% 0%, 62% 20%, 52% 27%, 37% 36%, 30.5% 41%, 29.5% 49%, 23% 49%, 23% 36%, 17% 34%" },
];

interface Props {
  machine: Machine;
  onUse: (problem: string, quote: boolean) => void;
}

export default function MachineExplorer({ machine, onUse }: Props) {
  const { parts, image, phoneImage, size: [width, height] } = machine;
  const [index, setIndex] = useState<number>();
  const [playing, setPlaying] = useState(false);
  const art = useRef<HTMLDivElement>(null);
  const part = index === undefined ? undefined : parts[index];

  // Comes apart once, when most of it is on screen. The finished picture is
  // there first, so nothing waits for this and nothing is lost without it.
  useEffect(() => {
    if (!phoneImage || !("IntersectionObserver" in window)
      || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let gone = false;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      const cutout = new Image();
      cutout.src = "/assets/starter-parts.webp";
      const shadow = new Image();
      shadow.src = "/assets/starter-shadow.webp";
      Promise.all([cutout.decode(), shadow.decode()]).then(() => { if (!gone) setPlaying(true); }, () => { /* the picture stays still */ });
    }, { threshold: .6 });
    seen.observe(art.current!);
    return () => { gone = true; seen.disconnect(); };
  }, [phoneImage]);

  const choose = (next: number) => { setPlaying(false); setIndex(next); };
  const step = (by: number) => choose(index === undefined ? (by > 0 ? 0 : parts.length - 1) : (index + by + parts.length) % parts.length);

  return (
    <figure className="explorer">
      <div ref={art} className="explorer-art" data-state={playing ? "moving" : part ? "picked" : undefined}
        style={{ aspectRatio: `${width} / ${height}` }}>
        <picture>
          {phoneImage && <source media="(max-width: 767px)" srcSet={phoneImage} />}
          {/* React 18 passes only the lowercase name through. */}
          <img src={image} {...{ fetchpriority: "high" }} width={width} height={height} alt={machine.alt} />
        </picture>
        {part && (
          <picture key={part.name} aria-hidden>
            {phoneImage && <source media="(max-width: 767px)" srcSet={phoneImage} />}
            <img className="lifted" src={image} alt="" style={{ clipPath: `polygon(${part.outline})` }} />
          </picture>
        )}
        {playing && <img className="shade" src="/assets/starter-shadow.webp" alt="" aria-hidden />}
        {playing && pieces.map(({ move, outline }, i) => (
          <img key={move} className="piece" src="/assets/starter-parts.webp" alt="" aria-hidden
            style={{ clipPath: `polygon(${outline})`, "--closed": `translate(${move})` } as React.CSSProperties}
            onAnimationEnd={i ? undefined : () => setPlaying(false)} />
        ))}
        <fieldset>
          <legend className="sr-only">Pick a part to see what to ask</legend>
          {parts.map(({ name, x, y }, i) => (
            <label key={name} style={{ left: `${x}%`, top: `${y}%` }} data-umami-event="part-pick">
              <input className="sr-only" type="radio" name="machine-part" aria-label={name}
                checked={index === i} onChange={() => choose(i)} />
              <span aria-hidden="true">{i + 1}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <figcaption>
        <div className="explorer-head">
          <strong>{part ? part.name : "Tap the part you’re worried about"}</strong>
          <div>
            <button type="button" aria-label="Previous part" onClick={() => step(-1)}><ChevronLeft size={18} /></button>
            <button type="button" aria-label="Next part" onClick={() => step(1)}><ChevronRight size={18} /></button>
          </div>
        </div>
        <div className="explorer-note">
          <p aria-live="polite" aria-atomic="true">
            {part ? <><b>“{part.problem}”</b> {part.ask}</> : "See a common complaint, and what to ask the shop before you pay."}
          </p>
          {part && (
            <button type="button" className="use-problem" data-umami-event="part-use" onClick={() => onUse(part.problem, !!part.quote)}>
              That’s my problem <ArrowDown size={16} aria-hidden />
            </button>
          )}
        </div>
      </figcaption>
    </figure>
  );
}
