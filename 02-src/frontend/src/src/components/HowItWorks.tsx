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
        <figure>
          <img loading="lazy" src="/assets/scanner.webp" width="1122" height="748" alt="Handheld automotive code reader with a diagnostic plug" />
          <figcaption>Have a trouble code? Choose “Add Details for Better Results” and enter it in Error Codes.</figcaption>
        </figure>
      </div>
    </section>
  );
}
