# Life OS

Life OS is a Personal Life Management System that starts with offline-first habit tracking in a web browser. Its core features are designed to work without an account, backend, or AI connection. Optional AI can add coaching and assisted habit creation.

## Run locally

Use Node.js and npm, then run:

```sh
npm install
npm start
```

Open `http://localhost:8000`. The app uses ES modules, so serve the files over HTTP rather than opening `index.html` directly.

## Checks

```sh
npm test
npx playwright install chromium   # first time only
npm run e2e
npm run check
```

`npm run check` runs the repository integrity, offline asset, import-cycle, architecture-layer, CSS, and state-change checks, followed by the Node test suite. See [Development](docs/development.md) for the full workflow.

## Documentation

Start at [the documentation index](docs/README.md). Product intent, architecture, API notes, development guidance, AI direction, and accepted decisions each have one owner. Runtime behavior is defined by the source code and tests.

## Current AI direction

AI is an optional plugin. The app's core must remain useful without it. The planned default is a cloud model, primarily on free tiers for the foreseeable future. Advanced users can configure their own API key or a local model in Settings. The current local model plan is Qwen 7B; Qwen 35B is not the current plan. See [AI integration](docs/ai.md) for the difference between this direction and the implementation currently in the repository.
