# DiagnosticPro report layout

## Design study · dpro-4ud.1

A customer opens this on a phone, then may take just one page to a shop. Three layouts were considered for the same analysis.

1. **Inspection record.** [InterNACHI samples](https://www.nachi.org/home-inspection-report-samples.htm) suggest grouping observations by system. [CARFAX](https://www.carfax.com/company/sample-carfax-report) puts the limits of its evidence alongside vehicle history. Use equipment identification on every sheet and explain uncertainty. A cover dominated by intake pushes the answer too far down.
2. **Laboratory sheet.** The [LabCorp sample](https://www.walkinlab.com/products/download_sample_report/1800) separates results and flags. [Blackstone](https://www.blackstone-labs.com/wp-content/uploads/2019/04/Multi-grade-oil.pdf) pairs the unit and report identifiers with interpretation. Borrow the repeatable identifier and restrained rules. Dense numeric columns fit poorly on narrow screens. An AI confidence estimate is distinct from a measurement.
3. **Decision brief, recommended.** [Morningstar’s annotated example](https://advisor.morningstar.com/Enterprise/VTC/EquityResearchReportv2.pdf) combines a headline finding and contents. Put the leading explanation, stated confidence when available and next step above a linked index. Use dark text and copper headings on white. Keep the full intake for reference. Give questions a fresh page so the owner can leave contact details behind.

All three are possible in PDFKit with measured text blocks and internal destinations. Use real text, no raster charts, no invented scores and no color-only distinctions.

## Renderer decision · dpro-4ud.2

Retain the deployed Pandoc and XeLaTeX path. The public generator in reportPdfProduction.js calls reportWhiteglove.js and its latex/diagnostic-report.tex header. The TeX file is a template dependency, not a third renderer. PDFKit remains the fallback on hosts without the tools and when explicitly selected.

One local cold comparison on the existing 15-section Kenworth integration fixture, before layout changes, used the production generator for both native paths and Pandoc HTML plus a fresh headless Chromium print for the prototype. No customer data was used.

| Path | Elapsed | Bytes | Tradeoff |
| --- | ---: | ---: | --- |
| Pandoc and XeLaTeX | 8.33 s | 38,722 | Existing container, cross-references, typographic controls and consistent print metrics. Slowest. |
| PDFKit | 0.60 s | 28,088 | Small dependency, fast, requires explicit height calculations, page transitions and anchors. |
| HTML and Chromium | 3.68 s | 46,171 | CSS print rules and browser preview, but the unstyled prototype excludes production template work. The local headless binary directory alone is 282 MiB. |

Times are single measurements on a shared machine, not latency targets. Keep the existing fonts and pin the engine environment for repeatable pagination. Dates and metadata can change bytes across runs. Avoid adding a browser to the runtime or replacing the validation and fallback logic. Revisit if measured production latency warrants a migration.
