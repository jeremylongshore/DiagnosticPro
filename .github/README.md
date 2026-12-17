# GitHub Configuration for DiagnosticPro

[Get a $4.99 diagnostic report](https://diagnosticpro.io/) ·
[Print a free shop worksheet](https://diagnosticpro.io/shops/) ·
[Read the full project guide](../README.md) · [Changelog](../CHANGELOG.md)

Describe a problem, record a sound or attach a repair estimate. DiagnosticPro
turns those details into a PDF with likely causes, verification steps, cost
estimates and questions for your service advisor. My garage saves equipment
profiles in the current browser.

[![Intent Solutions: Claude Partner Network Select Services Partner](https://raw.githubusercontent.com/intent-solutions-io/.github/b82af5d3e7951d85e39ea9e65cc24ee8278722a7/assets/brand/claude-select-partner.svg)](https://intentsolutions.io/)

Intent Solutions is a Claude Partner Network Select Services Partner.

## Workflows

- [CI](workflows/ci.yml) checks frontend lint, types, tests and builds,
  runs the backend suite with coverage, and exercises the local browser
  flows in Playwright. The live journey runs separately on a schedule or
  by manual dispatch.
- [Deploy](workflows/deploy.yml) builds and deploys the site to the
  self-hosted VPS on pushes to `main`. Caddy serves the frontend and
  routes API requests to the Docker Compose backend.

See the [local setup](../README.md#development-setup),
[quality gates](../README.md#quality-gates) and
[deployment checks](../README.md#deployment) for commands.
Read the [security policy](../SECURITY.md) before reporting a vulnerability.
