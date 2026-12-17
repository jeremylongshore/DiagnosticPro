# DiagnosticPro • the repair decision

December 16, 2026 · Product decision record · dpro-wz1

## Existing evidence

The owner reports zero customers. The [September 2025 opportunity memo](../01-docs/market-opportunity-and-value-proposition.md) inferred adoption from broken links. The old cloud master plan repeats a revenue claim. Neither establishes a paid order. Reconcile live Stripe sessions, refunds and internal purchases before making revenue claims. Exclude coupons, demo traffic and staff from customer counts.

The archived MVP brief proposed invoice checks and verified outcomes. The [October customer profile](https://github.com/jeremylongshore/DiagnosticPro/blob/bb5afbd/01-docs/066-ref-customer-avatar-v3.md) suggests multi-car households and small fleets struggle with conflicting verbal quotes. These are audience hypotheses. The archived platform audit also flagged missing history. Its cloud architecture is obsolete. The [video proposal](https://github.com/jeremylongshore/DiagnosticPro/blob/bb5afbd/08-features/ADRs/ADR-003-video-processing-strategy.md) and multimedia schema proposed sound signatures and verified repair records. No validated signature dataset was established by these documents.

## Existing alternatives and proposed positioning

| Alternative | What it already offers | Reason to try DiagnosticPro |
| --- | --- | --- |
| [RepairPal](https://repairpal.com/estimator/starter-replacement-cost) | Parts and labor estimates | Identify which tests would justify the quoted part |
| [CARFAX Car Care](https://support.carfax.com/article/receiving-notifications-for-a-car-that-s-not-mine2/) | Vehicle garage and reminders | Reuse service notes in the next diagnostic question |
| [Naira Autos](https://www.naira.autos/tools/engine-sound-analyzer) | Advertises free sound diagnosis | Combine sound measurements, symptoms and a written estimate in one report |
| General chat assistants | Flexible questions and iterative discussion | Guided intake, consistent case summary and a portable shop conversation |

Lead with a decision the customer already faces. “My shop quoted a repair. What evidence should I ask for before I approve it?” A sample should show one observation, one unresolved question and one line of dialogue. Never promise savings, guaranteed fault detection or a measured probability of correctness.

## In development on this branch

A driver hears an intermittent noise. They describe the conditions, select a recording and review the measurement summary. A free editable-by-copy shop script helps them ask about diagnostic fees. The existing $4.99 PDF adds competing explanations, verification, cost ranges and case-specific questions. An estimate can be attached after the final edit. An unreadable scan needs manual transcription.

A returning owner chooses a named garage entry and checks the mileage and previous repairs. They can update or forget it. A shared shop terminal should leave profiles unsaved. There is no account sync, automatic maintenance history or reminder service.

An advisor can use the shop inquiry at /#shops. The proposed pilot asks one advisor to compare five anonymized intake summaries against their normal notes. Measure missing information, clarification calls, minutes per write-up and willingness to purchase. Keep the technician responsible for verification. Avoid asking for customer records in initial outreach.

## Proposed sales experiments in priority order

1. **First sale.** Send qualified traffic to the quote-review case with a redacted example PDF and a clear $4.99 total. Separate organic, shop referral and internal tests. If the first 100 qualified visits yield no reviews, inspect traffic and intake friction. If ten reviews yield no paid sessions, audit the Stripe handoff and the sample. These are investigation thresholds, not forecasts.
2. **Close the loop.** After report delivery, offer an opt-in “What fixed it?” entry with date, mileage, work performed, cost and whether symptoms returned. Distinguish owner observations from shop documentation. Use a verified sign-in link for cross-device history. Keep marketing permission separate.
3. **Household pack.** Test three reports for $12 only after repeat demand. That is $4 per report against $4.99 individually. Before charging, implement verified ownership, a visible credit balance, idempotent redemption, refunds and credit restoration for failed reports.
4. **Shop pack.** Test ten reports for $35 with one pilot location after evidence of time saved. At full use, $3.50 per report must cover processing fees, inference, storage, support, refunds and acquisition. If contribution is negative, revise the offer before expansion. Avoid automatic renewal during discovery.
5. **Distribution.** Offer a counter card with a shop-specific QR link, a sample intake and the line “Tell us what changed before you drop off your vehicle.” Measure completed reports per referred visit and ask the advisor whether it saved a call. Use a referral code without customer identifiers. Never give a referring shop automatic access to a driver's report.

Proposed initial shop email copy, unsent

> Could your service advisor test five sample write-ups? DiagnosticPro turns a driver’s description, codes and estimate into questions for the visit. I’d like to see which details are still missing and whether it saves a follow-up call. We can use fictional cases. Would a ten-minute walkthrough help?
