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

> **Windows PowerShell note:** If script execution policy blocks `npm` (`npm.ps1 cannot be loaded`), run `npm.cmd <script>` or invoke scripts directly with `node tools/<script>.mjs`.

## Run checks

```sh
npm test
npx playwright install chromium   # first time only
npm run e2e
npm run check
```

- `npm test` runs `node --test tests/*.test.js`.
- `npm run e2e` runs the Playwright suite (`npm run e2e:failed` re-runs only last-failed specs; `npm run e2e:css-baseline` runs `tests/e2e/css-baseline.spec.js`).
- `npm run check` (`node tools/check.mjs`) runs the full static, documentation (`tools/check-docs.mjs`), vendored-file, service worker, import-cycle, layer, CSS, JS, and Node test suite (`npm run check:docs` runs docs-only mode; `npm run check:verbose` prints verbose output; `npm run check:all` runs `npm run check && npm run e2e`).
- `npm run typecheck` runs TypeScript checking via `tsconfig.domain.json`.
- `npm run lint` runs ESLint across the repository.
- `npm run check:css` runs `tools/check-css.mjs` and `tools/check-css-audit.mjs --summary`; `npm run test:css` runs `tests/css-audit.test.js`; `npm run css:audit` (`:full`, `:json`) reports CSS audit details.
- `npm run css:build` (`node tools/build-css.mjs`) rebuilds `styles/app.css`; localhost loads source stylesheets while hosted deployments load the bundle.
- `npm run build` rebuilds both `styles/app.css` and `sw.js`.
- `npm run stage` creates `_site/`, which is generated output and excluded from source linting.
- `npm run sw` (`node tools/build-sw.mjs`) regenerates `sw.js` from `tools/sw.template.js` after adding or removing app assets.
- `npm run context:build`, `context:watch`, and `context:app` run the context bundler under `tools/context-bundler/`.

## Service worker & caching

- **Cache versioning (`tools/build-sw.mjs`):** `VERSION` is generated as `lifeos-v<pkg.version>-<sha256_8>`, hashing `package.json`'s `version` plus every shell file's path and contents. Rebuilding after any HTML, JS, or CSS edit produces a new cache key so `activate` automatically purges old caches (a 1-line `VERSION` diff in `sw.js` on rebuild is expected).
- **Fetch strategies (`tools/sw.template.js`):**
  - `navigate` (`index.html`) and code assets (`.js`, `.mjs`, `.css`) use `networkFirst()`: online requests fetch fresh code, `5xx`/non-`ok` responses and offline failures fall back to cache (or `./index.html` for navigations).
  - Other same-origin static assets (icons, manifest, media) use stale-while-revalidate.
- **When to adjust:** If weak/slow mobile connections ("lie-fi") cause sluggish reloads, add a timeout race inside `networkFirst()` or switch `.js`/`.css` back to stale-while-revalidate paired with an in-app update/reload banner. During local editing, enable **DevTools → Application → Service Workers → Update on reload** so unbuilt module edits aren't masked by cached assets.


## Repository tools (`tools/`)

`package.json` is authoritative for exact script definitions. Key scripts under `tools/` include:

| Area | Scripts / Tools | Purpose |
|---|---|---|
| **Quality gate** | `check.mjs`, `check-vendor.mjs`, `check-sw.mjs`, `check-cycles.mjs`, `check-layers.mjs`, `check-imports.mjs`, `check-css.mjs`, `check-css-audit.mjs`, `check-eol.mjs`, `check-js.mjs`, `check-html.mjs`, `check-sample.mjs`, `check-reporter.mjs`, `tap-failures.mjs`, `js-utils.mjs` | Unified static analysis, EOL/sample/CSS audits, layer enforcement, and Node test runner (`npm run check`) |
| **Docs & roadmap** | `check-docs.mjs`, `audit-roadmap.mjs` | Validate docs/links/catalogs (`npm run docs:check`, `docs:sync`, `docs:json`) and audit roadmap evidence (`npm run audit:code`) |
| **Build & serve** | `serve.mjs`, `build-css.mjs`, `build-sw.mjs`, `sw.template.js`, `stage.mjs`, `sync-vendor.mjs` | Local dev server (`npm start`), CSS bundle (`npm run css:build`), service worker build (`npm run sw`), Pages staging (`npm run stage`), vendor sync (`npm run sync:vendor`) |
| **AI & context** | `context-bundler/`, `switch-ai.ps1`, `shell-list.mjs`, `compare/` | Context bundling (`npm run context:build`, `context:watch`, `context:app`), local AI switching, and comparison utilities |

GitHub Actions also stages the production assets, runs checks and browser tests, and deploys the static site on the configured `main` branch workflow. See `.github/workflows/pages.yml` for the actual release conditions.

## Working conventions

- Follow the layer mapping in `tools/check-layers.mjs`; the automated checker defines the enforced boundaries.
- Keep domain rules independent of browser APIs so they can be imported in Node.
- Use existing application commands and `commit()` for state changes where applicable. Check existing input behavior before changing save or redraw timing.
- Follow stylesheet responsibilities and constraints in `tools/check-css.mjs`; it is the enforced source for the current CSS rules.
- `tools/check-html.mjs` runs warning-only checks for long lines, complex HTML-producing renderers, and unsafe `innerHTML`/dynamic HTML interpolation. The long-line threshold is temporarily set to **500 characters** while remaining hotspots are reduced; lower it progressively (e.g., `500 -> 300 -> 200`) in the future.
- Update tests and documentation with behavior changes. Do not use an AI review or backlog note as evidence that a change is implemented.

## Documentation updates

Update the one document that owns the changed subject. Add an ADR only for a durable decision and link it from the relevant owner document. Put actionable work in GitHub issues rather than a separate prose backlog. Keep this guide limited to durable setup and contribution steps.

The documentation checker is `tools/check-docs.mjs` (wired into `npm run check` and available directly via `npm run docs:check`, `npm run docs:sync`, and `npm run docs:json`) to validate managed Markdown metadata and links, validate the feature registry, and sync generated summary tables.
