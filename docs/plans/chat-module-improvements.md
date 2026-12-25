---
id: chat-module-improvements-plan
title: Chat Module Improvements Plan
purpose: Harden js/ui/chat/core/ and styles/chat.css with modular views, full test coverage, audio permission controls, and standalone GitHub package readiness.
type: working
status: working
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-25
completion_condition: chat-shell.js split under 450 lines, full unit & E2E coverage for core chat flows, and audio clip persistence decided/implemented.
---

# Chat Module Improvements Plan

Working plan for hardening `js/ui/chat/core/` and `styles/chat.css` so the module stays fast, maintainable, and ready to extract as a standalone GitHub package (`@lin-kon/companion-chat`).

## Phase 1 — Foundations & Safety (In Progress)
- [x] Move all `.cchat-*` rules into `styles/chat.css` and register in `tools/build-css.mjs` / `tools/check-css.mjs`.
- [x] Add `index.html` local stylesheet sync check in `tools/check-css.mjs` so missing stylesheets cannot regress.
- [x] Move in-dialog toast and confirmation inside `<dialog class="cchat-dlg">` top layer.
- [x] Add live **Microphone permission** check & request option inside **Chat settings**.
- [x] Move **Clear conversation** out of every thread header into per-conversation settings.
- [x] Extract `ICONS` into `js/ui/chat/core/chat-icons.js`.
- [x] Add unit tests for `createChatSettings()`, `pickBestVoice()`, `stripForSpeech()`, and `formatDuration()`.

## Phase 2 — Shell Modularization (Complete)
- [x] Extract `renderHomeView()` & `renderConnectView()` into `js/ui/chat/core/chat-view-home.js`.
- [x] Extract `renderSettingsView()` into `js/ui/chat/core/chat-view-settings.js`.
- [x] Extract `renderThreadView()` & message row rendering into `js/ui/chat/core/chat-view-thread.js`.
- [x] Reduce `js/ui/chat/core/chat-shell.js` from 1,459 lines down to a lean coordinator (~495 lines).

## Phase 3 — Incremental Updates & Persistence (Complete)
- [x] Replace full `renderDialog()` re-renders on audio/TTS toggle with targeted `syncPlaybackUI()` updates.
- [x] Persist user voice notes in IndexedDB via `js/ui/chat/core/chat-audio-store.js`.
- [x] Add Playwright E2E coverage for Chats Home → Thread → Settings → Back and filter chips in `tests/e2e/ai-chat.spec.js`.
