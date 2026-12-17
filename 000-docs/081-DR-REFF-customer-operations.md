# Intake, sound and customer support

December 16, 2026 · In development · dpro-wz1

## Support workflow

From the backend directory in an authorized environment with DB_PATH pointing to the existing SQLite file, run `node scripts/customer-ops.js 30`. It opens read-only and reports a rolling cohort by submission creation date. The default queue includes up to 100 recent paid records still awaiting a ready report. A recent processing order can be healthy. Check elapsed time, retries and provider errors before intervening. Never collect another payment to fix a failed order.

For one support request, set SUPPORT_EMAIL to the email supplied through the private support channel, run the same command and unset the variable. The case list changes to matching submissions in that window. Totals remain cohort-wide. Confirm ownership independently before sharing any report. Keep output private. Never use pending submissions as a marketing list.

A live positive order has a live Stripe session prefix, paid timestamp and recorded positive amount. The webhook has a fallback amount when Stripe omits the total. These counts can include owner tests, refunds and abandoned edits in the broader submission denominator. Repeat email counts group normalized intake addresses within the window. They cannot identify unique customers. Ready means generated, without proof of download. Reconcile receipts and delivery separately.

## Evidence decisions and verification cases

| Case | Expected behavior and reason |
| --- | --- |
| Sound file | Browser decodes to 16 kHz and samples the first channel in 50 ms windows. Three frequencies per octave approximate relative energy. A loud interval starts when the window level rises above 60% of peak. These counts cannot identify rotating speed or a failed part. |
| Silent, unsupported or oversized clip | Explain the problem and leave the text path usable. The 5 MB check precedes decoding. The duration check follows decoding, so very long compressed audio can still strain mobile memory. |
| Review | A short text summary goes into the customer evidence block. The server receives no recording or file name. Supported browsers offer a 20-second microphone capture with playback before choosing Use recording. Switching away discards active capture. File upload works without microphone access. Client measurements are untrusted. Verify report wording against synthetic tones and real labeled cases before making accuracy claims. |
| Equipment details | Only fields from the selected configuration enter the summary. Review displays the same labels that go to analysis. Missing model is explicitly unknown. |
| Edit | Preserve form and sound summary in memory. A new submission gets a new evidence token. Reattach photos and documents. Each has its own quota. |
| Garage | Save explicitly by nickname. Profile fields exclude VIN, contact fields, sound and report access. Previous repairs is free text and may contain sensitive information. Forget removes the browser entry only. |
| Checkout | The Stripe element receives the submission ID at render. Browser tests stub save and block Stripe. A separate payment-mode test is needed to verify webhook fulfillment. |

## Proposed pilot measurement

The /shops worksheet is separate from paid intake. Print a blank copy, scan its QR code on another device and confirm the destination is /shops/?source=counter. It carries no answers. Close the page after use on a shared computer. The browser or printer may retain copies.

In development, the existing analytics script can count start-click, sample-click, review-click, worksheet-print-click, worksheet-report-click, pack-inquiry-click and shop-pilot-click. Each measures a click only. A blocked script loses the event. A print dialog can be canceled, and mail links can open without sending. Compare counts with actual inbound pilot replies and the paid cohort before expanding distribution. Event tags contain no contact, recording or repair details.
