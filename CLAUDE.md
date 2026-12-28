# CLAUDE.md

This file provides guidance for coding agents working in the DiagnosticPro
repository. The public setup and product overview live in [README.md](README.md);
this file records implementation and operational facts that agents need.

## Task tracking

Use `bd` for all task tracking. Run `bd prime` at the start of a session, then
create or claim a bead before changing files:

```bash
bd ready
bd create --title="..." --description="..." --type=task --priority=2
bd update <id> --claim
bd close <id> --reason="..."
bd dolt push
```

This installation does not provide a `bd sync` command; use `bd dolt push` for
the beads remote. Do not use markdown TODO lists or TodoWrite-style tracking.

## What this repository is

DiagnosticPro is a customer-facing equipment diagnostic application. The
current production path is:

```text
React/Vite form
  -> Express API
  -> SQLite pending submission
  -> Stripe Checkout ($4.99)
  -> verified Stripe webhook
  -> configurable OpenAI-compatible LLM
  -> validated 15-section analysis
  -> PDF on local persistent storage
  -> browser polling and download/view URL
```

The active deployment is self-hosted on the Intent Solutions VPS behind Caddy.
The main path does not use Firebase, Firestore, Google Cloud Storage, Cloud
Run, or Vertex AI. References to those systems in older changelog entries are
historical migration context, not current runtime dependencies.

The report prompt targets roughly 2,000–2,500 words in 15 sections. The model
defaults to `gpt-4o`, but `LLM_API_KEY`, `LLM_BASE_URL`, and `LLM_MODEL` are
environment-driven. The current frontend's primary paid path is Stripe;
Whop OAuth, membership, and webhook routes remain in the backend for a later or
separate membership surface.

## Runtime and package boundaries

- Frontend: Node 20 in CI, pnpm 10, React 18, TypeScript, Vite, Jest, and
  Playwright. Vite's development server is configured for port `8080`.
- Backend: Node `>=22` by package contract; CI and the production Docker image
  use Node 24. It is an Express service with better-sqlite3, Stripe, Multer,
  PDFKit, and the OpenAI-compatible client.
- Production backend: port `8080` inside Docker, published only as
  `127.0.0.1:8089`; Caddy is the public entry point.
- Storage: SQLite, generated reports, and private evidence uploads are on
  persistent Docker volumes. Evidence is not served as public static content.

## Commands

Run frontend commands from `02-src/frontend/`:

```bash
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm run build
pnpm run lint
npx tsc --noEmit
pnpm exec prettier --check "src/**/*.{ts,tsx,js,jsx,json,css,md}"
pnpm run test:e2e
```

`pnpm run test:e2e` expects a built `dist/`; run `pnpm run build` first when
working outside CI. Use `PLAYWRIGHT_PORT` to isolate local preview runs from
other projects.

The production build also renders the existing React About component into
`dist/about/index.html`, including its FAQ schema and shared route metadata.
This makes the page readable without JavaScript while retaining the normal
client app; no production SSR server or duplicate content source is introduced.

Live customer journeys are separate and require an explicit deployed target:

```bash
PLAYWRIGHT_BASE_URL=https://test.diagnosticpro.io pnpm run test:live:test
```

Run backend commands from `02-src/backend/services/backend/`:

```bash
npm ci
npm start
npm run dev
npx jest --coverage
node --check index.js
```

Single tests:

```bash
# backend (from 02-src/backend/services/backend/), tests live in __tests__/
npx jest __tests__/routes.payments.test.js
npx jest -t "partial test name"
# frontend (from 02-src/frontend/)
pnpm test -- path/to/file.test.tsx
pnpm exec playwright test --project=chromium e2e/<spec>.ts
```

Playwright has two projects in `playwright.config.ts`: `chromium` (`e2e/`,
local preview of `dist/`) and `live-journey` (`e2e-live/`, a deployed URL).
Always pass `--project=chromium` locally so a bare run never hits a live site.

The root Makefile contains convenience targets, but several still assume a
root-level `package.json`; the directory-specific commands above are the
reliable equivalents.

## Local configuration

Copy the root template and export it before starting the backend. The backend
does not load `.env` automatically:

```bash
cp .env.example .env
cd 02-src/backend/services/backend
set -a
. ../../../../.env
set +a
mkdir -p .data/reports .data/uploads
NODE_ENV=development \
PORT=8081 \
DB_PATH="$PWD/.data/diagnosticpro.db" \
REPORTS_DIR="$PWD/.data/reports" \
EVIDENCE_UPLOADS_DIR="$PWD/.data/uploads" \
npm run dev
```

For a frontend dev server calling that backend, use
`VITE_API_BASE=http://localhost:8081`. For a production-style build served by
Caddy, leave the API base empty so requests remain same-origin.

Required provider settings depend on the path under test:

- `LLM_API_KEY`, `LLM_BASE_URL`, and `LLM_MODEL` for real analysis;
- `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, and
  `STRIPE_WEBHOOK_SECRET` for Stripe Checkout and webhook handling;
- `WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET`, `WHOP_APP_ID`, and
  `WHOP_PRODUCT_ID` for the retained Whop routes; and
- `EVIDENCE_UPLOADS_DIR`, `EVIDENCE_ORPHAN_TTL_HOURS`, `DB_PATH`, and
  `REPORTS_DIR` for self-hosted storage.

Never commit `.env` or plaintext credentials. Production secrets are provided
by the deployment boundary from the tracked SOPS-encrypted `.env.sops`.

## Docker and production deployment

`docker-compose.yml` defines two services from the same backend image:

- `backend` on `127.0.0.1:8089` with the production data volume;
- `backend-test` on `127.0.0.1:8093` with a separate test data volume and
  optional `.env.test`.

The image is built from Node 24 and includes the native build toolchain plus
the PDF/document tools used at runtime. The normal local parity check is:

```bash
docker compose up -d --build
docker compose ps
curl http://127.0.0.1:8089/healthz
docker compose logs -f backend
docker compose down
```

Pushing to `main` runs `.github/workflows/deploy.yml`. Its pre-deploy gate
builds the frontend and checks backend syntax. The reusable VPS workflow then
updates the checkout, runs the Docker deployment, builds the frontend, and
syncs `dist/` to the Caddy static root. Post-deploy checks verify production
health and test-surface revision/evidence-route parity. Deployment authority
and host-specific secrets live in the Intent Solutions `intent-os/ops/`
runbooks; do not recreate that authority in this repository.

## Frontend routes and source layout

The actual frontend source root is `02-src/frontend/src/src/`; the nested path
is intentional because both Vite and Jest alias `@` to it.

| Route                                   | Purpose                                              |
| --------------------------------------- | ---------------------------------------------------- |
| `/`                                     | Landing page and diagnostic form/review/success flow |
| `/equipment/:equipmentSlug`             | Equipment-specific landing page                      |
| `/success`, `/payment-success`          | Post-payment report polling and download             |
| `/report/:reportId`                     | Live report, or its status while it is being written |
| `/sample/:slug`                         | Full sample report on a made-up quote (not indexed)  |
| `/auth/callback`                        | Retained Whop OAuth callback                         |
| `/terms`, `/privacy`, `/acceptable-use` | Legal pages                                          |

## Backend API and data contracts

Core routes in `02-src/backend/services/backend/index.js`:

| Method   | Path                                  | Contract                                                                   |
| -------- | ------------------------------------- | -------------------------------------------------------------------------- |
| `GET`    | `/healthz`                            | Returns `status`, service version, and build `gitSha`                      |
| `POST`   | `/saveSubmission`                     | Saves a pending submission and returns `submissionId` plus `evidenceToken` |
| `POST`   | `/api/first-look`                     | Free recalls and code meanings; stores nothing, 12 a minute, 60 a day      |
| `POST`   | `/evidence/:submissionId`             | Adds one private JPEG, PNG, or WebP photo                                  |
| `POST`   | `/evidence/:submissionId/document`    | Adds and parses one document                                               |
| `POST`   | `/evidence/:submissionId/quote/read`  | Reads the attached work orders' line items before payment, when asked      |
| `POST`   | `/evidence/:submissionId/quote`       | Keeps the line items the customer confirmed                                |
| `GET`    | `/evidence/:submissionId`             | Lists evidence metadata with `x-evidence-token`                            |
| `DELETE` | `/evidence/:submissionId/:evidenceId` | Deletes pending evidence                                                   |
| `POST`   | `/createCheckoutSession`              | Creates the $4.99 Stripe Checkout session                                  |
| `POST`   | `/stripeWebhookForward`               | Verifies Stripe events and queues paid analysis                            |
| `POST`   | `/analyzeDiagnostic`                  | Queues or re-triggers analysis                                             |
| `POST`   | `/analysisStatus`                     | Returns analysis status                                                    |
| `GET`    | `/reports/content`                    | The report as data for the live page; needs `x-report-key`                 |
| `POST`   | `/reports/shop-link`                  | Owner turns the shop's link on or off; needs `x-report-key`                |
| `GET`    | `/reports/shop`                       | Machine and tests only, for the shop; needs `x-shop-key`                   |
| `GET`    | `/reports/signed-url`                 | Trades `x-report-key` for one-hour PDF URLs when ready                     |
| `POST`   | `/reports/update`                     | Re-ranks causes from a test result; private key, three per order           |
| `GET`    | `/reports/download/:submissionId`     | Streams a local PDF; needs a signed URL                                    |
| `GET`    | `/view/:submissionId`                 | Shows the PDF inline; needs a signed URL                                   |
| `POST`   | `/api/auth/whop-exchange`             | Retained Whop OAuth exchange                                               |
| `GET`    | `/api/auth/whop-verify`               | Retained Whop membership verification                                      |
| `POST`   | `/api/webhooks/whop`                  | Retained Whop webhook handler                                              |
| `POST`   | `/api/whop/analyze`                   | Retained member analysis path                                              |

Evidence limits are three photos at 2 MiB each and five documents at 10 MiB
each. Documents are parsed before prompt construction; extracted text is
bounded. Scanned PDFs can be retained with `needs_ocr` status but are not
treated as understood evidence. A photo of a work order goes through the document
route, waits as `uploaded`, and is transcribed after payment (`transcribe` in
`evidence/vision.js`); if it cannot be read, the prompt tells the report to say
so. The customer can also have it read before payment (`quoteLines.js`); that costs
about a cent a page, so `quoteReadLimiters` caps it per visitor and site-wide, and
the text is kept so payment does not read it again. Confirmed lines are
`payload.quoteLines`; what we read is `payload.quoteRead`. `priceBasis.js` marks every
price the customer did not give us as "est." after the AI replies, and
`withOneConfidence` (`reportBrief.js`) makes section 1 repeat the ranked list's top
percentage. The report prompt gets
the lines only when they differ from the page (`forReport`), because repeating
them did not help the report. `savePlan` always gets them and judges exactly those.
The evidence token is scoped to a submission,
hashed at rest, and mutations are rejected after payment.

`/saveSubmission` answers 503 `REPORTS_PAUSED` while the AI account is out of credit or
locked out (`aiCheck.js`), so no pay button appears. A timeout or rate limit does not
pause orders. `scripts/order-alerts.js` tells the owner once a day.

A report opens only with its key (`reportLinks.js`). `/checkout/session` returns
the key for a paid session, and customers keep it as `/report/<id>#<key>`. For a
lost link run `node scripts/report-link.js <id>` in the container; `--replace`
closes the old one.

The free first look has two halves. `firstLook.ts` in the browser holds the
safety and test rules, so a limit or outage never hides a warning. `firstLook.js`
on the server answers recalls and code titles (`codeTitles.json`, from OBDex,
CC0, kept only where a second list agrees) and truck SPN names (`spnNames.json`, our
wording, kept only where documents from two makers agree). `*.json` is git-ignored, so
add new data files with `git add -f`. No AI call is involved.

Order emails (`emails.js`) are rows in `emails`, written in the same transaction
as the payment, the finished report or the refund, then sent over SMTP and
retried for a day. They start only when `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`
and `MAIL_FROM` are set in the server's `.env` (`.env.test` for the test site).

The SQLite schema and migrations are in `db.js`. Do not reintroduce Firestore
or GCS fields into the main flow without an explicit migration decision.

## Backend analysis pipeline

`index.js` is a single large module holding routes and the pipeline. All paid
paths (Stripe webhook, `/analyzeDiagnostic`, Whop analyze) call `queueReport`,
which writes a `report_jobs` row. The worker in `jobs.js` leases a job, runs
`processAnalysis(job, payload)`, renews the lease while it works, and retries
twice more on failure. Boot reclaims jobs a stopped server left running. The
submission stays `processing` between tries. After the last one it becomes
`refunding` when Stripe charged for it (`failed` when nothing was charged).
`refunds.js` then sends a full Stripe refund from the `refunds` table, retries
until it lands, and sets `refunded`. Both states are closed: no route restarts
them. Each attempt:

1. mark the submission `processing` and upsert the `analyses` row (upsert, not
   `INSERT OR REPLACE` — replacing wiped attribution columns such as `model`
   and `paid_via`);
2. optional vision pass over uploaded photos (`evidence/vision.js`), which
   degrades to a text-only report instead of throwing;
3. official recalls (`officialRecords.js`): `lookUp` reads `/data/recalls.db`, a
   daily copy of NHTSA's file (`RECALLS_DB_PATH`, `scripts/update-recalls.js`),
   and a short AI call marks which recalls describe the reported failure. Kept in
   `analyses.records`. The report prompt never sees recalls: in blind comparisons
   they made the diagnosis worse (`tests/prompt-eval/RESULTS.md`, Appendix E).
   This step never fails a report; what was not checked is "not verified".
   Service bulletins (`serviceBulletins.js`) work the same way from
   `/data/bulletins.db`, a weekly copy (`BULLETINS_DB_PATH`,
   `scripts/update-bulletins.js`, about two minutes and 115 MB): full-text search
   picks the closest 60, the AI marks real matches, and NHTSA's API gives each
   one's document address. No document, no citation;
4. prompt build: `promptV3.js` (`V3B_SYSTEM`/`V3B_USER_TEMPLATE`) plus
   `getEquipmentPromptContext` and parsed document/photo evidence from
   `evidence/promptEvidence.js`;
5. `callLLM` → `createChatCompletionAdaptive` (OpenAI-compatible client); an
   empty, cut-off or incomplete reply (`missingSections` in
   `reportSections.js`) fails the attempt. Good text is saved before the PDF
   step and reused by later attempts;
6. `savePlan` → `reportPlan.js`: a second short AI call turns the finished
   report into checked data in `analyses.plan` (decision, causes, tests, quote
   lines, message to the shop). Amounts must come from the customer and
   percentages from the report, or they are dropped. If it fails, `plan` stays
   null and the report is still delivered;
7. `generatePDFReport` → `reportPdfProduction.js`, which prefers the
   whiteglove engine (`reportWhiteglove.js`, markdown → pandoc + xelatex) and
   falls back to PDFKit when those tools are missing — so a local PDF can look
   different from production unless pandoc/xelatex are installed.

`index.js` exports the Express `app` (plus `callLLM`, `parseFullAnalysis`,
`generatePDFReport`) and only starts listening and
initializes the Stripe client under `require.main`. Route tests use supertest
against the imported app; contracts that need a live Stripe client spawn
`index.js` as a child process with a preloaded fake module
(`__tests__/helpers/stripe-preload.js`).

## CI and testing

`.github/workflows/ci.yml` is the authoritative CI definition:

- `frontend-test`: pnpm 10 + Node 20, frontend tests, production build, and
  advisory audit-harness run;
- `backend-test`: Node 24, npm install, Poppler, Jest coverage, and PDF loader
  smoke check;
- `e2e`: local backend boot, frontend build, and Playwright browser tests; and
- `live-journey`: manual or scheduled deployed-site journeys, with payment
  steps gated behind an explicitly configured Stripe test surface.

Do not describe the live journey as a local unit test. It can create real
submissions and must use the test target and test credentials.

## Funnel

Visitors and the `form-start` event are in Umami. Everything after that is counted
from the database, without our own test orders. `ai_cost` is what the AI cost per
order and per step, from the token counts each call returned (`aiUsage.js`; add a
price there when `LLM_MODEL` changes). It includes our own test orders:
`docker exec diagnosticpro-backend node scripts/customer-ops.js 30`.

## Security invariants

- Stripe and Whop webhook signatures must be verified in production.
- Caddy is the only public path to the backend; the Compose mapping binds to
  loopback.
- Keep `app.set('trust proxy', 1)` aligned with the single Caddy hop. Do not
  change it to `true` without a reviewed proxy topology change.
- Preserve the general, submission, analysis, and evidence rate limiters.
- Keep evidence outside static serving, validate file signatures, enforce size
  limits, hash stored bytes, and preserve the orphan sweeper.
- Do not log secrets, raw evidence tokens, payment credentials, or private file
  contents.
- Keep plaintext secrets out of commits and use `SECURITY.md` for reporting.

## Key paths

| What                     | Path                                                               |
| ------------------------ | ------------------------------------------------------------------ |
| Frontend source          | `02-src/frontend/src/src/`                                         |
| Frontend package/config  | `02-src/frontend/package.json`, `vite.config.ts`, `jest.config.js` |
| Backend entry            | `02-src/backend/services/backend/index.js`                         |
| Backend package          | `02-src/backend/services/backend/package.json`                     |
| SQLite schema            | `02-src/backend/services/backend/db.js`                            |
| Evidence handlers        | `02-src/backend/services/backend/evidence/`                        |
| Production PDF generator | `02-src/backend/services/backend/reportPdfProduction.js`           |
| Secret adapter           | `02-src/backend/services/backend/config/secrets.js`                |
| Compose services         | `docker-compose.yml`                                               |
| CI/deploy                | `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`         |
| Environment template     | `.env.example`                                                     |
| Public docs              | `README.md`, `01-docs/`, `docs/`                                   |

<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:7510c1e2 -->

## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` for workflow context.

### Quick Reference

```bash
bd ready
bd show <id>
bd update <id> --claim
bd close <id>
bd dolt push
```

### Rules

- Use `bd` for all task tracking; do not use TodoWrite, TaskCreate, or markdown TODO lists.
- Create or claim a bead before changing files.
- Use `bd remember` for durable project knowledge instead of MEMORY.md files.

## Session completion

Before ending work:

1. File beads for remaining work.
2. Run relevant quality gates.
3. Close completed beads and inspect `git status`.
4. Run `git pull --rebase`, `bd dolt push`, `git push`, and verify the branch is up to date.
5. Preserve unrelated user stashes and changes; do not reset or clean them destructively.
<!-- END BEADS INTEGRATION -->
