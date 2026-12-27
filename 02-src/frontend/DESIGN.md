# DiagnosticPro web interface

The customer is deciding whether to approve a repair. The first screen should make the price, the kind of evidence they can bring, and an example of a useful question easy to find. Use the customer's equipment and language throughout the intake.

## Visual system

- Use the warm paper, orange action and ink tokens in `src/src/index.css`. The machine adds graphite and copper in `src/src/styles/workbench.css`. Keep the darkest band for report contents and the selected equipment.
- Use Inter for the headline, body and controls, Syne for the wordmark and section titles, and monospace for the small diagram labels. Keep the official partner artwork intact.
- At desktop widths, pair the headline with the machine. At 900px and below, put the machine after the two actions. Keep price and action visible before the illustration on phones.
- `data/machines.ts` gives the marine, semi and HVAC pages their own machine, headline and sample; every other page uses the starter. The pictures are AI-generated illustrations, not service diagrams. If one changes, check every marker and `outline`.
- The numbered points form one native radio group. Picking a part keeps its colour, fades the rest, and shows a common complaint with the first thing to ask the shop. “That’s my problem” puts the complaint in the form. Picking alone never does, because a paid report must not start from a symptom the customer did not confirm. It never replaces the customer's own words.
- The starter closes up and comes apart once, when most of it is on screen. The finished picture is there first, so the motion delays nothing. `starter-parts.webp` and `starter-shadow.webp` load only for this. With reduced motion nothing moves. The other machines have no cutaway artwork, so they do not come apart.
- `ReportPreview` fills in beside the form (above the Review button on phones) with what the customer typed. The parts our AI writes stay blank. Never show an example finding there.
- `FirstLook` sits directly under the problem and again on the review page. Order: safety (red), one test, codes, recalls. It is free, so it never teases a hidden answer, and it says plainly when something was not checked.
- Keep the phone checklist derived from existing fields. It indicates presence, without promising validation or diagnosis. The homepage and equipment routes share the same form. Load review and payment completion code when those steps open.

## The live report

`components/LiveReport.tsx` and `styles/report.css`. The first phone screen answers three things in order: what to do, which test is next, and how much money is on hold. Orange marks the next action and the held money. Recorded results stay neutral, because a finding such as "Stayed on cylinder 1" is not good or bad. Red is for safety and unsupported quote lines, always with words beside it. The dark route panel is drawn from the report's own tests; do not replace it with a wiring or parts diagram that is not true for that machine. Recalls come after the shop message, then manufacturer service bulletins: at most three, each with its own document link, in the same list style. A warranty program or service campaign carries a tag telling the owner to ask a dealer. The shop's screen and the printed sheet never show prices, contact details or advice on negotiating.

### Do-it-yourself reports

The first phone screen answers whether the owner can do the job and which safe check to start with. The order is safe checks, hands-on tests, what it could be, then the repair overview. A safe check never asks the owner to touch, open or run the machine, and each prints our own rule for its kind. Hands-on tests say what they show, never how to do them. A dangerous job stays closed until its warnings are ticked as read. Shop sections and the report's own test instructions fold under "If you take it to a shop". Do not add repair steps: trial guides with steps kept containing unsafe ones (`tests/prompt-eval/RESULTS.md`, Appendix H).

## Verification

Run the frontend lint, typecheck, Jest, production build and local Playwright suite. Check narrow phone, tablet and desktop layouts, keyboard operation, reduced motion, and the return from review to editing. The local workbench test intercepts submission and stops before payment.

## Below the starter

The intake headings and phone checklist share the same order. Keep the scanner walkthrough and the equipment examples below the form. Both illustrations are AI-generated and load lazily. The four crops in `public/assets/equipment.webp` follow the tab order from top left to bottom right. The tabs use Radix keyboard navigation and never modify the form.

Separate illustrative costs from the sample recommendation when the symptom differs. The price panel covers one report. Keep proposed packs and the free worksheet outside that panel. The shared footer uses local section links on intake routes to preserve unsent work.

### After a test result

An owner can send a test result and get the causes ranked again, three times per order. The new top cause becomes the headline, with what changed under it. The held-money bar goes, and the quote and shop message say they were written before the results. The full report and the PDF never change. "Settled" still tells the owner that an AI read what they entered. In a do-it-yourself report the repair outline and "Can you do this yourself?" belong to the first cause, so both go when another cause is on top. The danger warnings stay.

## Sample reports

`data/samples/` holds three quote reports and one do-it-yourself report. The owners, quotes and problems are made up; the reports are what the production AI wrote, unedited. `/sample/:slug` opens them in the same page customers get, with a sample label on the first screen. Never edit a report's text by hand: generate it again. Check the repair advice against published service information before a new sample goes live, and never say a technician reviewed it unless one did.

## About, checkout and report delivery

Keep product links, support and legal pages visible in the short footer. Secondary destinations live under the native More links disclosure. About also groups the related sites under a disclosure and keeps the facts table readable without horizontal scrolling.

Review lists the supplied fields and places the order summary alongside them on desktop. Stripe owns the embedded purchase control. Show the actual retrieval state on return, including missing or delayed sessions. Keep a manual download available after automatic delivery. The report design and renderer comparison are recorded in `000-docs/082-AT-DSGN-report-layout.md` at the repository root.
