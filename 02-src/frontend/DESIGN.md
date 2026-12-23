# DiagnosticPro web interface

The customer is deciding whether to approve a repair. The first screen should make the price, the kind of evidence they can bring, and an example of a useful question easy to find. Use the customer's equipment and language throughout the intake.

## Visual system

- Use the warm paper, orange action and ink tokens in `src/src/index.css`. The starter example adds graphite and copper in `src/src/styles/workbench.css`. Keep the darkest band for report contents and the selected equipment.
- Use Inter for the headline, body and controls, Syne for the wordmark and section titles, and monospace for the small diagram labels. Keep the official partner artwork intact.
- At desktop widths, pair the headline with the starter at its native 3:2 ratio. At 900px and below, put the example immediately after the primary action. Keep price and action visible before the illustration on phones.
- The AI-generated starter illustration in `public/assets/starter.webp` interprets the existing fictional $740 quote. It is illustrative. Do not use it as a service diagram. If the crop changes, check all three marker positions. The $490 part and $250 labor are example amounts only.
- The numbered points form one native radio group. Arrow keys and the adjacent buttons change the question. Avoid automatic progression. No part selection changes the customer's submission.
- Keep the intake checklist derived from existing fields. It indicates presence, without promising validation or diagnosis. The homepage and equipment routes share the same form. Load review and payment completion code when those steps open.

## The live report

`components/LiveReport.tsx` and `styles/report.css`. The first phone screen answers three things in order: what to do, which test is next, and how much money is on hold. Orange marks the next action and the held money. Recorded results stay neutral, because a finding such as "Stayed on cylinder 1" is not good or bad. Red is for safety and unsupported quote lines, always with words beside it. The dark route panel is drawn from the report's own tests; do not replace it with a wiring or parts diagram that is not true for that machine. The shop's screen and the printed sheet never show prices, contact details or advice on negotiating.

## Verification

Run the frontend lint, typecheck, Jest, production build and local Playwright suite. Check narrow phone, tablet and desktop layouts, keyboard operation, reduced motion, and the return from review to editing. The local workbench test intercepts submission and stops before payment.

## Below the starter

The intake headings and checklist share the same order. Use the graphite checklist to show progress without repeating contact information. Keep the scanner walkthrough and the equipment examples below the form. Both illustrations are AI-generated and load lazily. The four crops in `public/assets/equipment.webp` follow the tab order from top left to bottom right. The tabs use Radix keyboard navigation and never modify the form.

Separate illustrative costs from the sample recommendation when the symptom differs. The price panel covers one report. Keep proposed packs and the free worksheet outside that panel. The shared footer uses local section links on intake routes to preserve unsent work.

## Sample reports

`data/samples/` holds three full reports. The owners and quotes are made up; the reports are what the production AI wrote, unedited. `/sample/:slug` opens them in the same page customers get, with a sample label on the first screen. Never edit a report's text by hand: generate it again. A technician reviews the repair advice before a new or regenerated sample goes live.

## About, checkout and report delivery

Keep product links, support and legal pages visible in the short footer. Secondary destinations live under the native More links disclosure. About also groups the related sites under a disclosure and keeps the facts table readable without horizontal scrolling.

Review lists the supplied fields and places the order summary alongside them on desktop. Stripe owns the embedded purchase control. Show the actual retrieval state on return, including missing or delayed sessions. Keep a manual download available after automatic delivery. The report design and renderer comparison are recorded in `000-docs/082-AT-DSGN-report-layout.md` at the repository root.
