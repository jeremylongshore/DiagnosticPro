import { useRef, useState } from "react";
import { Play } from "lucide-react";

const steps = [
  ["Describe the problem", "Choose your equipment and tell us what changed. Add trouble codes, a sound clip or a shop quote if you have one."],
  ["Review and pay $4.99", "Check your details and attach any photos or work orders. Pay once through Stripe. There’s no subscription."],
  ["Take the PDF to your shop", "Compare likely causes and estimated costs. Use the questions in your report to find out which tests support the repair."],
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="manual">
      <div className="manual-width process">
        <div>
          <h2>How it works</h2>
          <ol>
            {steps.map(([title, text], i) => (
              <li key={title}>
                <span aria-hidden>0{i + 1}</span>
                <div><h3>{title}</h3><p>{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <Walkthrough />
      </div>
    </section>
  );
}

function Walkthrough() {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  function start() {
    const player = video.current;
    if (!player) return;
    setStarted(true);
    player.focus();
    void player.play().catch(() => player.focus());
  }

  return (
    <figure id="walkthrough">
      <div className="tour-player">
        <video ref={video} aria-label="How to use DiagnosticPro" playsInline
          controls={started} preload="none" poster="/walkthrough/cover.webp"
          width="1280" height="720" tabIndex={started ? 0 : -1}>
          <source src="/walkthrough/tour.mp4" type="video/mp4" />
          <source src="/walkthrough/tour.webm" type="video/webm" />
          <track default kind="captions" srcLang="en" label="English" src="/walkthrough/tour.vtt" />
        </video>
        {!started && (
          <button type="button" onClick={start} aria-label="Play DiagnosticPro walkthrough, 1 minute 9 seconds">
            <Play size={20} aria-hidden fill="currentColor" /> Play video
          </button>
        )}
      </div>
      <figcaption>
        Follow a sample $4,800 truck repair quote from the first symptom to the PDF report.
        {" "}<a href="/walkthrough/tour.mp4" download="DiagnosticPro.mp4">Download video</a>
      </figcaption>
    </figure>
  );
}
