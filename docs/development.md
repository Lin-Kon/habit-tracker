---
id: development-guide
title: Development
purpose: Explain how to set up Life OS, run its checks, and follow contribution conventions.
type: how-to
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [development-guide]
source_of_truth: true
---

# Development

## Requirements

Install a current Node.js and npm release compatible with the repository. The package uses native ES modules. Playwright is a development dependency; its Chromium browser must also be installed for browser tests.

## Start the app

```sh
npm install
npm start
```

Open `http://localhost:8000`. The app needs to be served over HTTP; opening `index.html` from the filesystem does not support its module loading.

## Run checks

```sh
npm test
npx playwright install chromium   # first time only
npm run e2e
npm run check
```

- `npm test` runs `node --test tests/*.test.js`.
- `npm run e2e` runs the Playwright suite.
- `npm run check` runs vendored-file, service worker, import-cycle, layer, CSS, and state-change checks, followed by the Node test suite.
- `npm run sw` regenerates the service worker file list after adding or removing app assets.

GitHub Actions also stages the production assets, runs checks and browser tests, and deploys the static site on the configured `main` branch workflow. See `.github/workflows/pages.yml` for the actual release conditions.

## Working conventions

- Follow the layer mapping in `tools/check-layers.mjs`; the automated checker defines the enforced boundaries.
- Keep domain rules independent of browser APIs so they can be imported in Node.
- Use existing application commands and `commit()` for state changes where applicable. Check existing input behavior before changing save or redraw timing.
- Follow stylesheet responsibilities and constraints in `tools/check-css.mjs`; it is the enforced source for the current CSS rules.
- Update tests and documentation with behavior changes. Do not use an AI review or backlog note as evidence that a change is implemented.

## Documentation updates

Update the one document that owns the changed subject. Add an ADR only for a durable decision and link it from the relevant owner document. Put actionable work in GitHub issues rather than a separate prose backlog. Keep this guide limited to durable setup and contribution steps.

The documentation checker is `tools/check-docs.mjs`. Run `node tools/check-docs.mjs` from the repository root to validate managed Markdown metadata and links, validate the feature registry, and print its progress summary. In the target repository, this script must be included in `npm run check` and CI.
