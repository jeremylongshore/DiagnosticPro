import { useRef, useState } from "react";
import { Play } from "lucide-react";

const steps = [
  ["Choose how to start", "Fix it yourself, check a shop’s quote or just find out what’s wrong. Describe the symptoms and add a sound or code if you have one."],
  ["Review and pay $4.99", "Check your details and attach any photos or work orders. Pay once through Stripe. There’s no subscription."],
  ["Plan your next step", "See what could explain the symptoms and which tests can narrow it down. Do the tests yourself or ask your shop to run them. Bring the PDF to a technician if you need help."],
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
          <button type="button" onClick={start} aria-label="Play video: DiagnosticPro walkthrough, 1 minute 9 seconds">
            <Play size={20} aria-hidden fill="currentColor" /> Play video
          </button>
        )}
      </div>
      <figcaption>
        Already have a quote? Watch a driver use DiagnosticPro for a second opinion on a $4,800 truck repair.
        {" "}<a href="/walkthrough/tour.mp4" download="DiagnosticPro.mp4">Download video</a>
      </figcaption>
    </figure>
  );
}
