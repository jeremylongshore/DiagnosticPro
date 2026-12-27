# Changelog

All notable changes to DiagnosticPro will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security

- Reports open only with a random private link, which can be replaced. PDF
  addresses expire after an hour. The unused `/getDownloadUrl` route is gone.
- Report text is always typeset as plain text, the PDF renderer runs without
  the server's environment, and it stops after two minutes. If it fails, the
  simpler PDF is delivered instead.
- Analysis starts only for paid or member submissions.

### Added

- Every price in a report says what it is based on. A price from the customer's quote
  or details is left as it is; any other is marked “est.” as our AI's estimate, and
  the cost section explains the mark. An optional shop labor rate is used for the
  labor costs.
- Reports for road vehicles list up to three manufacturer service bulletins that
  describe the reported problem, each linked to its document at NHTSA. They come
  from a weekly copy of NHTSA's files. A bulletin whose document cannot be opened
  is not cited, and a bulletin number the AI wrote that came from neither the
  files nor the customer is removed.
- Customers can have the items read off a photographed or attached work order
  before they pay, correct them, or type them in. The report then judges each item
  they confirmed, up to 40, with discounts as negative prices. A price that is not
  printed on the page is left blank, and the screen says when the prices do not add
  up to the total or there is no total to check. Tables are read row by row, so
  prices stay with their items on tilted, torn or handwritten pages. Reading
  happens only when asked, and is limited per visitor and for the whole site.
- A free first look appears in the form before any name or payment: safety
  warnings, official recalls, what trouble codes mean and one test to ask for.
  Lookups are limited per visitor. Safety warnings are worked out in the browser,
  so neither the limit nor an outage hides them.
- Recalls are found for the names people use for Volvo and International trucks,
  Thor motorhomes, Harley-Davidsons, "C-Class" and "3 Series".
- Reports list the official recalls for road vehicles, each linked to its NHTSA
  record, from a daily copy of NHTSA's file. A recall that describes the reported
  failure, or tells owners not to drive, is shown beside the decision. When nothing
  could be checked, the report says "not verified" and why. A recall number the
  AI wrote that is not in the file is removed.
- A VIN is checked for typing mistakes and against the make and year entered.
  Only the part that describes the model is sent to NHTSA, never the serial number.
- The front-page starter comes apart once and its parts can be picked: each shows
  a common complaint and what to ask the shop, and can start the form. The
  marine, semi and HVAC pages have their own machine, headline and sample.
- A preview of the report fills in beside the form while the customer types. The
  parts our AI writes stay blank until payment.

- The car repair question guide answers 40 owner questions with public references, checks to discuss with a shop and related questions.

- Three full sample reports (semi, outboard, home AC) open from the front page
  before payment. They replace the short written examples.
- Public pages show at once and stay on screen while the app loads. Fonts come
  from our own site, phones get a smaller hero picture, and a page that loses
  its connection while loading tries again before showing an error.
- Every report says whether the machine should stay in use until it is repaired.
  Real limits show in the safety box; harmless faults do not raise a warning.
- Owners can give the shop its own link, which shows only the tests, and turn it
  off at any time.
- The report opens as a live page: the decision, the next test, money on hold,
  quote lines, a message for the shop and a one-page sheet to print.
- Each new report is also stored as checked data: the decision, tests with their
  outcomes, quote lines and a message for the shop.
- The funnel can be read from form start to download, leaving out our own tests.
- Customers get an email with their private report link when they pay and when
  the report is ready, and an email if the order is refunded.
- A work order or estimate can be photographed. It is transcribed after payment,
  and the report says so when a photo could not be read.
- "Other" asks for the actual make, model, or setting.
- The unfinished form survives a refresh, in that browser tab only.

### Changed

- The refund promise appears beside the pay button, and Privacy, Terms and About
  now match it and describe what is sent to the AI provider.
- "Share with Mechanic", which sent the owner's private link, is replaced by a
  shop screen and printed sheet without prices or contact details.
- Phone photos of any size are shrunk before the size check, and attachments
  upload as soon as they are chosen. Payment waits until uploads finish, and a
  failed upload says why and can be retried.
- Paid reports are queued in SQLite. A report that was running when the server
  stopped is picked up again at the next start, and each one gets three tries.
- A report is delivered only when the AI reply is complete and has all 15
  sections. The text is saved before the PDF is made, so a failed PDF does not
  need a second AI call.
- PDFs are typeset without blocking other requests.
- `POST /analyzeDiagnostic` answers as soon as the report is queued.
- If all three tries fail, the payment is refunded in full automatically. The
  refund is recorded with the failure and retried until Stripe accepts it.
  The order then closes: it cannot be run or paid for again.
- Payments with no order, an unknown order, or a second payment for the same
  order are recorded, and `scripts/order-alerts.js` lists every order that
  needs the owner: failed, stalled, refund stuck, or payment unmatched.
- The waiting page and the report page say when a report failed and that the
  money is on its way back. Before, a failure looked like a slow report.

### Fixed

- The free first look names the part or reading behind 112 common truck codes (SPN
  numbers). A name is used only where documents from at least two makers agree.
- Payment is paused while the AI account is out of credit or locked out, because no
  report can be written then. The owner is alerted once a day until it is fixed.
- An email address that cannot receive the report link is refused before payment.
  Form problems now show beside the field instead of in a browser pop-up.
- A report states one confidence figure for its top cause. Page one and the first
  section could show different percentages, including in two public samples.
- A page whose first files are lost, as when a phone changes network, reloads
  itself once and then offers a button instead of staying stuck.
- Truck codes at the most severe level tell the owner to stop, not to limit use.
  A tripped AC breaker stays off until electrical faults are ruled out, and
  tests done with the power off come first.
- Reports no longer suggest yearly flushing for saltwater outboards, call any
  leakage reading a failed compressor, or cut a safety warning short.
- Reports no longer print web addresses the AI wrote from memory. They name the
  site and say the sources have not been checked.
- Two tries at the same report can no longer overwrite each other's PDF, and an
  empty PDF counts as a failed try.
- Numbered lists inside a report section no longer cut that section short.
- Page one of the report shows the top ranked cause with the confidence stated
  for that cause. The safety note has its own heading instead of appearing as
  the likely cause.

### Deployed 2026-12-17

#### Added

- Record, preview or discard up to 20 seconds of sound, or choose an audio
  file. The browser sends a measurement summary with the diagnostic form
  and keeps the recording local.
- Save named equipment profiles in **My garage** on the same browser.
  Reuse mileage, hours and repair notes on later visits.
- Prepare a [free printable shop worksheet](https://diagnosticpro.io/shops/)
  and share its blank form by QR code. The homepage also includes a fictional
  quote review, and the review screen offers a copyable shop conversation starter.
- Added a read-only [support report](000-docs/081-DR-REFF-customer-operations.md)
  for submission counts, payment records and cases awaiting reports.
- Added shop and fleet inquiry links and click tracking. Checkout still
  sells one report for $4.99.

#### Changed

- Guided prompts help customers describe noises, shop quotes and maintenance
  questions. Report instructions now distinguish quoted work from verified
  findings and explain the limits of sound measurements.
- Review shows the submission before payment. Editing keeps the form and
  sound summary. Photos and documents must be attached again after edits.

#### Fixed

- Equipment-specific answers now reach analysis. An omitted model is
  submitted as unknown, and customers must select an equipment type.
- The Stripe Buy Button receives the submission ID when it renders.
- Documents no longer count against the photo limit.
- Direct visits to the worksheet now receive pre-rendered HTML, fixing
  the production 404 for counter QR scans.

Changes shipped in [#60](https://github.com/jeremylongshore/DiagnosticPro/pull/60),
[#61](https://github.com/jeremylongshore/DiagnosticPro/pull/61) and
[#62](https://github.com/jeremylongshore/DiagnosticPro/pull/62).

### Earlier changes since 2.2.0

- Moved production to a self-hosted VPS running Caddy, Docker Compose,
  Express and SQLite. Reports and private uploads use persistent storage.
  Analysis uses an OpenAI-compatible provider.
- Added submission-scoped access for photos and work orders. Text extraction
  supports PDF, DOCX, TXT, CSV and JSON. Scanned PDFs still need OCR.
- Added frontend lint and type checks to CI.

See the [README](README.md) for current setup and deployment instructions.
Earlier releases below describe the infrastructure in use at the time.

## [2.2.0] - 2026-03-27

### Added
- **Whop Membership Integration** - Hybrid monetization with $4.99 one-time + $29/mo PRO membership
  - OAuth PKCE authentication flow
  - Member verification and free diagnostic access
  - Webhook handling for membership status changes
- **Playwright E2E Test Suite** - 12 end-to-end tests covering critical user flows
- **Gemini PR Review Workflow** - Automated code review via GitHub Actions
- **GitHub Sponsors Funding** - Added funding.yml with GitHub Sponsors + Buy Me a Coffee
- **CODE_OF_CONDUCT.md** - Contributor Covenant v2.1 for community standards

### Fixed
- **PDF Ghost Pages** - Eliminated pdfkit auto-pagination creating 104 pages instead of 18
- **Security Audit** - Webhook signature verification, rate limiting, dead code removal
- **Markdown Heading Parser** - Handle `##` headings from Gemini 2.5 Flash responses
- **Gemini Model Upgrade** - Replaced deprecated `gemini-2.0-flash-exp` with `gemini-2.5-flash`
- **Payment API Key Handling** - Read Stripe key from env vars instead of hardcoded placeholder
- **Firebase Deployment** - Added missing env vars and Node 20 requirement for CLI
- **CI Pipeline** - Resolved pre-existing test failures, aligned Jest config with v2.1.0

### Changed
- **Firebase Hosting Deploy** - Added to CI/CD workflow for automatic frontend deployment

## [2.1.0] - 2026-02-25

### Added
- **Universal Equipment Support** - Expanded from automotive-only to 15 equipment categories:
  - Cars & SUVs, Gas Trucks, Diesel Trucks, Semi Trucks, Motorcycles, ATVs/UTVs
  - RVs, Marine/Boats, Farm & Ag, Compact Equipment, Lawn & Garden
  - Power Tools, HVAC, Golf Carts, Electronics
- **Equipment-Specific Form Fields** - Dynamic form rendering based on equipment type with type-specific fields, symptoms, and identifiers
- **Equipment-Specific AI Prompts** - Custom diagnostic context for each equipment type (replaces hardcoded Ford F-150 framing)
- **Expanded Error Code Extraction** - Support for J1939 SPN/FMI (semi trucks), manufacturer codes, and blink/flash codes
- **Equipment Landing Pages** - SEO-friendly routes at `/equipment/:slug` for each equipment type
- **Share with Mechanic** - One-click report sharing via Web Share API with clipboard fallback
- **Report Persistence** - localStorage saves last 10 report links for easy access
- **Google Secret Manager Integration** - Production secrets management with Workload Identity Federation
- **HUSTLE Light Theme** - Professional clean UI theme

### Fixed
- **Critical: Ford F-150 Hardcoding** - AI prompt no longer assumes all submissions are Ford F-150 crank/no-start cases
- **Section 15 Mismatch** - PDF generator now correctly uses `nextStepsSummary` matching prompt and parser
- **PDF Array Rendering** - `cleanSectionContent()` now preserves bullet list formatting
- **Stale Form Fields** - Equipment type changes now reset all dynamic fields
- **Async PDF Generation** - Added missing async/await to PDF generation promise

### Changed
- **Marketing Integrity Cleanup** - Removed fabricated statistics and fake testimonials
  - Replaced $600B/73%/3.2x stats with honest comparison scenarios
  - Replaced fake testimonials with illustrative report examples
  - Removed aerospace category and "cellphones to spaceships" claims
- **2-Step Form Flow** - Simplified initial form with collapsible detailed information section
- **Honest Value Proposition** - Hero section now accurately describes the $4.99 AI diagnostic service
- **Manufacturer Data** - Expanded to 1,400+ lines covering all 15 equipment categories

### Removed
- ~1,800 lines of dead code across frontend, backend, and functions
- Aerospace equipment category (not a realistic use case)
- Fabricated social proof ("trusted by repair shops nationwide")

### Security
- Implemented Google Secret Manager for production credentials
- Workload Identity Federation for secure GCP authentication
- Repository prepared for public release with secrets audit

## [2.0.0] - 2025-10-20

### 🎯 Major PDF Generation Overhaul

This release completely rebuilds the PDF generation system to fix critical issues affecting every customer report.

### Added
- **Root Cause Analysis Section** - Added as 15th critical section in diagnostic framework
- **PDF Validation System** - Comprehensive validation before customer delivery
  - Section presence validation
  - Content quality checks
  - Blank page detection
  - Excessive whitespace removal
- **Typography Manager** - Professional document formatting
  - Proper bullet point indentation with hanging text
  - Orphan/widow control
  - Controlled pagination
- **Diagnostic Report Contract** - Formal specification for AI responses

### Fixed
- **Critical: 2:1 Page Ratio Bug** - Reports were generating 36 pages instead of 12
  - Root cause: PDFKit auto-pagination was creating 2 blank pages per content page
  - Solution: Disabled auto-pagination with `continued: false` on all text calls
- **Missing Root Cause Analysis** - Section was not being generated or included
- **Typography Issues** - Improper bullet formatting and text wrapping
- **Excessive Blank Pages** - Eliminated 24 blank pages at end of reports

### Changed
- PDF generator moved from `reportPdf.js` to `reportPdfProduction.js`
- Implemented controlled page creation with `autoFirstPage: false`
- Reduced average PDF size from 36 pages to 12-15 pages

## Archived photo upload experiment - 2025-10-14

**Branch**: `feature/photo-upload-identity-system`
**Status**: ⏸️ PAUSED - Infrastructure deployed, code rolled back
**Date**: 2025-10-14

## ⚠️ ROLLBACK SUMMARY

This release was developed (~5,000 lines of code) but **ROLLED BACK** due to undefined payment flow. All code preserved on feature branch. Infrastructure deployed to production but unused (costs $0).

### Infrastructure DEPLOYED (ACTIVE but unused)
- ✅ **GCS Buckets**: `gs://diagnostic-pro-prod-uploads`, `gs://dp-derived` with CORS
- ✅ **Pub/Sub**: Topics `dp-upload-events`, `dp-analysis`, `dp-analysis-dlq` + subscriptions
- ✅ **BigQuery**: 7 new tables in `diagnostic-pro-prod.diagnosticpro_prod`:
  - `customer_identity` - Deterministic SHA256-based customer IDs
  - `vehicle_identity` - VIN normalization and vehicle tracking
  - `submissions` - Enhanced diagnostics with identity graph
  - `assets` - Photo/document uploads (receipt, workorder, equipment)
  - `analyses` - Gemini Vision API results with JSON extraction
  - `symptoms` - Structured ML training data
  - `equipment_nft` - Future blockchain integration

### Backend Code (NOT DEPLOYED - on branch)
- ❌ `/upload-url` endpoint - Signed URL generation for direct GCS uploads
- ❌ Enhanced `/saveSubmission` - Identity tracking (customerId, vehicleId)
- ❌ `utils/identity.js` - Deterministic ID generation (SHA256 hashing)
- ❌ Cloud Functions:
  - `storage-handler` - Image normalization (JPEG, EXIF strip, resize, thumbnail)
  - `analysis-worker` - Gemini Vision API integration

### Frontend Code (NOT DEPLOYED - on branch)
- ❌ `PhotoUpload.tsx` - React component with camera capture + compression
- ❌ `photo-upload-vanilla.js` - Framework-free vanilla JS alternative
- ❌ Client-side compression: 2MB limit, 4096px max dimension

### Documentation Added
- `061-ref-opeyemi-devops-system-analysis.md` - DevOps architecture
- `062-ref-complete-implementation-guide.md` - Full specifications
- `063-log-implementation-ready-handoff.md` - Handoff docs
- `064-log-missing-code-implementation-complete.md` - Code completion
- `065-rpt-ultrathink-verification-report.md` - Verification (corrected)
- `066-anl-subagent-deployment-strategy.md` - Agent mapping (23/79)
- `067-log-photo-upload-rollback.md` - Complete rollback documentation
- `068-sum-deployment-status.md` - Quick status summary

### Security Features Implemented (not deployed)
- Magic byte validation (file-type library, not extensions)
- 15MB file size limit, 4096px max dimension
- EXIF metadata stripping for privacy
- Signed URLs with 10-minute expiry (PUT-only)
- Public Access Prevention on all GCS buckets
- CORS restricted to diagnosticpro.io + localhost

### Rollback Details
- **Date**: 2025-10-14T15:25:00Z
- **Rolled Back From**: Cloud Run revision `00043-rb8`
- **Rolled Back To**: Cloud Run revision `00041-pxk` (stable)
- **Reason**: Payment flow undefined - when/how do customers pay for photos?
- **Customer Impact**: NONE - website functioning normally
- **Data Loss**: NONE - no production data affected

### Pending Decisions (BLOCKER)
1. **Payment Model**: Pay before upload? After upload? Tiered pricing? Free enhancement?
2. **Pricing**: Keep $4.99 or increase to $9.99/$14.99 with photos?
3. **UI/UX**: When does photo upload appear in customer flow?
4. **AI Costs**: Does Gemini Vision justify price increase?

### Total Code Written
- 27 files changed
- 10,524 insertions
- ~5,000 lines of production code
- ~5,500 lines of documentation

### To Resume This Feature
```bash
git checkout feature/photo-upload-identity-system
# Review 067-log-photo-upload-rollback.md
# Decide payment model
# Deploy to dev/staging first
```

---

# Release v1.1.0

**Release Date**: 2025-09-30
**Release Type**: Minor Release - PDF Enhancements & Infrastructure

## 🎯 Summary

This release includes major PDF format improvements, comprehensive infrastructure enhancements, and security upgrades that significantly improve the DiagnosticPro platform.

## 📄 NEW: Enhanced PDF Report Format

### ✨ Visual Improvements
- **Emoji Section Headers**: Each of the 14 sections now has distinctive emoji headers for better readability
- **IBM Plex Mono Font**: Professional monospaced font for technical content and code sections
- **Improved Layout**: Better spacing, typography, and visual hierarchy
- **Section Organization**: Clearer separation between diagnostic sections

### 🎯 Updated 14-Section Framework
- 🎯 **PRIMARY DIAGNOSIS** - Root cause with confidence percentage
- 🔍 **DIFFERENTIAL DIAGNOSIS** - Alternative causes ranked by likelihood
- ✅ **DIAGNOSTIC VERIFICATION** - Exact tests shops must perform
- ❓ **SHOP INTERROGATION** - 5 technical questions to expose incompetence
- 🗣️ **CONVERSATION SCRIPTING** - Word-for-word customer coaching
- 💸 **COST BREAKDOWN** - Fair pricing vs overcharge identification
- 🚩 **RIPOFF DETECTION** - Scam identification and protection
- ⚖️ **AUTHORIZATION GUIDE** - Approve/reject/second opinion recommendations
- 🔧 **TECHNICAL EDUCATION** - System operation and failure mechanisms
- 📦 **OEM PARTS STRATEGY** - Specific part numbers and sourcing
- 💬 **NEGOTIATION TACTICS** - Professional negotiation strategies
- 🔬 **LIKELY CAUSES** - Ranked confidence percentages
- 📊 **RECOMMENDATIONS** - Immediate actions and maintenance
- 🔗 **SOURCE VERIFICATION** - Authoritative links and TSB references

### 🛠️ Backend PDF Improvements
- **Error Handling**: Enhanced error handling in `reportPdf.js`
- **Module Support**: Added `.mjs` ES module compatibility
- **Font Management**: Improved font loading and fallback systems
- **Performance**: Optimized PDF generation speed and memory usage

## 🔒 Security & Infrastructure

### ✅ Repository Governance
- **CODEOWNERS**: Added comprehensive code review governance
- **Security Policy**: Added `SECURITY.md` with vulnerability reporting
- **Branch Protection**: Maintained security controls on main branch

### 🛠️ CI/CD Pipeline
- **GitHub Actions**: Implemented automated testing workflow
- **Quality Gates**: Code quality and security scanning
- **Development Standards**: Standardized development procedures

### 📚 Documentation Enhancements
- **Contributing Guide**: Comprehensive `CONTRIBUTING.md`
- **DevOps Setup**: Added deployment and maintenance procedures
- **Market Analysis**: Business opportunity documentation

## 🔧 Technical Improvements

### 🚀 Development Tools
- **Setup Scripts**: Automated bootstrap and verification scripts
- **Firebase Config**: Enhanced hosting and performance settings
- **Module Compatibility**: Better ES6+ and CommonJS support

### 📱 Infrastructure Updates
- **Cloud Run**: Improved backend configuration
- **Firebase**: Enhanced hosting and storage settings
- **API Gateway**: Maintained secure public endpoints

## 🔄 Migration & Compatibility

- ✅ All PDF reports now use enhanced format automatically
- ✅ Backwards compatible - no breaking changes
- ✅ Existing customer data preserved
- ✅ All 14 diagnostic sections maintained

## 📊 Release Metrics

| Improvement Type | Count |
|-----------------|-------|
| PDF Format Enhancements | 8 |
| Infrastructure Additions | 11 |
| Security Improvements | 4 |
| Documentation Updates | 6 |
| Backend Optimizations | 3 |

---

# Release v1.0.0

**Release Date**: 2025-09-30
**Release Type**: Major Release - AI Diagnostic Platform
**Total Improvements**: 25+ major features

## 🎯 Summary

This is the inaugural release of DiagnosticPro AI diagnostic platform featuring a proprietary 14-section analysis framework. The platform provides comprehensive equipment diagnostics with advanced AI analysis, customer conversation coaching, and professional report generation.

## 🔒 Security Features
- Secure Cloud Run backend with IAM authentication
- Firebase security rules for data protection
- Stripe payment integration with webhook validation
- Signed URL generation for secure file access
- Secret Manager integration for sensitive data

## 📚 Core Platform Features
- React 18 + TypeScript frontend with professional UI
- Firebase Hosting with custom domain (diagnosticpro.io)
- Firestore database with real-time capabilities
- Google Cloud Run scalable backend infrastructure
- Vertex AI Gemini 2.5 Flash integration

## 🧠 Proprietary AI Framework
- **14-Section Diagnostic Analysis**: Comprehensive analysis structure
- **Conversation Scripting**: Word-for-word customer coaching
- **Shop Interrogation**: Technical questions to expose incompetence
- **Ripoff Detection**: Scam identification and protection
- **Negotiation Tactics**: Professional negotiation strategies
- **Source Verification**: Authoritative links and TSB references
- **OEM Parts Strategy**: Specific part numbers and sourcing
- **Cost Breakdown**: Fair pricing analysis and overcharge detection

## 🏗️ Infrastructure
- Google Cloud Platform production deployment
- Cloud Storage with uniform bucket-level access
- API Gateway for secure public endpoints
- Firestore collections: diagnosticSubmissions, orders, emailLogs
- Professional PDF generation with PDFKit
- Email delivery system for report distribution

## 💻 Code Quality
- TypeScript strict mode with comprehensive type safety
- ESLint and Prettier for code consistency
- Component-based architecture with shadcn/ui
- Comprehensive error handling and logging
- Structured API responses with request tracing

## 👥 Customer Experience
- $4.99 affordable diagnostic pricing
- Professional PDF reports (2000+ words)
- Instant download after payment
- Mobile-optimized responsive design
- Comprehensive equipment coverage

## 📊 Technical Specifications

| Component | Technology | Status |
|-----------|------------|--------|
| Frontend | React 18 + TypeScript + Vite | ✅ Production |
| Backend | Node.js + Express + Cloud Run | ✅ Production |
| Database | Firestore + BigQuery | ✅ Production |
| AI Engine | Vertex AI Gemini 2.5 Flash | ✅ Production |
| Storage | Firebase Cloud Storage | ✅ Production |
| Payments | Stripe Checkout + Webhooks | ✅ Production |
| Domain | diagnosticpro.io | ✅ Production |

## 🔄 Migration Guide

This is the initial release - no migration required.

Key setup requirements:
- Google Cloud Platform project: diagnostic-pro-prod
- Firebase project configuration
- Stripe payment setup
- Domain configuration for diagnosticpro.io

## 👏 Contributors

- Complete platform architecture and development
- Proprietary AI framework design and implementation
- Production infrastructure deployment
- Security and compliance implementation

## 📝 Documentation

- Complete CLAUDE.md with platform architecture
- Comprehensive deployment documentation (116+ docs)
- API documentation and integration guides
- Security and compliance documentation

## 🚀 Production Deployment

**Live Platform**: https://diagnosticpro.io
**Backend API**: Cloud Run (private, API Gateway protected)
**Status**: ✅ FULLY OPERATIONAL

### Key Metrics
- End-to-end success rate: >95% target
- Response time: <30 seconds for AI analysis
- PDF generation: <5 seconds
- Customer satisfaction: >4.5/5 target

## Original 2025 roadmap (historical)

- File upload for diagnostic photos/videos
- Multi-equipment support expansion
- Advanced analytics and reporting
- Mobile app development
- API partnerships with repair shops
