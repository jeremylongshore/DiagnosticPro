# Repository Guidelines

## Project Structure & Module Organization

DiagnosticPro is a self-hosted equipment diagnostic application using React, Express, SQLite, Stripe, and an OpenAI-compatible model.

- `02-src/frontend/`: React 18, TypeScript, Vite, Tailwind, and shadcn/ui. Application code lives in `src/src/`; browser assets live in `public/`.
- `02-src/backend/services/backend/`: Express API (`index.js`), SQLite schema (`db.js`), evidence handling, and PDF generation.
- `01-docs/`, `000-docs/`, and `docs/`: project documentation. `05-scripts/`, `06-infrastructure/`, and `.github/workflows/` contain automation, infrastructure, and CI.

## Build, Test, and Development Commands

From `02-src/frontend/` (Node 20, pnpm 10):

- `pnpm install --frozen-lockfile` installs dependencies.
- `pnpm dev` starts Vite on port 8080.
- `pnpm run lint`, `pnpm run typecheck`, and `pnpm test` validate changes.
- `pnpm run build` produces the production bundle and prerendered pages.

From `02-src/backend/services/backend/` (Node 24 in CI):

- `npm ci` installs dependencies; `npm run dev` starts the API.
- `npx jest --coverage` runs backend tests with coverage enforcement.

See `CLAUDE.md` for local environment setup and Docker commands. Use package-level commands because several root Makefile targets assume a root package manifest.

## Coding Style & Naming Conventions

Use two-space indentation, TypeScript for frontend changes, PascalCase React components, camelCase functions, and `use`-prefixed hooks. Follow existing CommonJS patterns in backend JavaScript. Reuse shared UI components and follow ESLint and Prettier conventions.

## Testing Guidelines

Frontend Jest and React Testing Library tests use `*.test.tsx`, `*.test.ts`, or `__tests__/`. Backend Jest and Supertest tests live in `__tests__/`, with a 60% global line coverage floor. After building, run `pnpm exec playwright test --project=chromium` for local browser tests. Use the configured test deployment and test credentials for live journeys.

## Commit & Pull Request Guidelines

Use focused branches and conventional commits such as `fix(mobile): correct header spacing`. Describe changes and validation in PRs, link related issues, and include screenshots for visual changes. Merging to `main` triggers deployment.

## Agent Workflow & Security

Run `bd prime`, create or claim beads before editing, and track follow-ups in Beads. Use `bd remember` for persistent knowledge. Validate changes, close completed beads, commit, rebase, run `bd dolt push` and `git push`, and verify remote status. Preserve unrelated changes. Use `.env.example` and keep plaintext secrets out of Git.
