---
id: native-wrapper-tauri-plan
title: Cross-Platform Mobile & Desktop Wrapper Strategy (Tauri v2)
purpose: Evaluate native wrapper options for Life OS, define a zero-fork Tauri v2 architecture that keeps the static PWA primary, capture feature/UX upgrades and release workflows, and plan an optional native TinyASR / GGUF dictation backend.
type: working
status: draft
owner: engineering
audience: [developer, agent]
authoritative_for: []
source_of_truth: false
created: 2027-01-01
completion_condition: Promote to working when native distribution is triggered; distill into docs/history/decisions.md and docs/history/timeline.md after first signed release.
---

# Cross-Platform Mobile & Desktop Wrapper Strategy (Tauri v2)

> **Lifecycle:** Deferred strategic plan (`docs/plans/`, `draft`).
> **Trigger:** Activate only after the web PWA and TinyASR offline dictation (`ACCESS-005`) pass manual desktop and mobile Chrome/Android verification, and when native store distribution, background reminders, or faster multi-threaded offline ASR are prioritized.

## Strategy Re-Evaluation

Life OS is a **zero-build, static vanilla HTML/CSS/JS PWA** backed by IndexedDB, Cache API, Service Workers, and a pure `domain` → `application` → `infrastructure` → `ui` architecture. Re-evaluating the native wrapper decision against those constraints yields four clear conclusions:

1. **Do not rewrite or fork the frontend.** The static web app remains the single source of truth deployed on GitHub Pages. A native wrapper points `frontendDist` directly at the staged static files (`node tools/stage.mjs`) without bundling frameworks.
2. **Treat native wrapping as an additive shell, not a migration.** Browser-only users continue getting instant, zero-install updates via GitHub Pages and `sw.js`. Native-only capabilities (multi-threaded Rust ASR, background downloads, OS notifications, local filesystem backup, system tray) sit behind a single runtime capability check (`Boolean(window.__TAURI__)` or `Boolean(window.__TAURI_INTERNALS__)` in Tauri v2).
3. **Reuse the existing dictation seam.** `js/ui/kit/voice-input.js` (`createDualDictationController`) and `js/ui/chat/core/chat-audio.js` (`createSpeechDictation({ lang, engine })`, wired via `createDictationEngine` in `js/ui/chat.js`) already decouple UI from the speech engine. A native Rust backend drops behind that exact interface—using Tauri commands for faster multi-threaded inference and background downloads—without touching `js/domain/`, `js/application/`, or `js/ui/chat/core/`.
4. **Delay native ASR until WASM proves insufficient.** Shipping Tauri v2 first with the existing TinyASR WASM + Cache API layer validates packaging, storage persistence, and WebView behavior immediately with minimal C/Rust build complexity.

## Options Comparison

| Option | Platforms | Approx. installer size | Offline TinyASR / GGUF fit | Maintenance & trade-offs |
|---|---|---|---|---|
| **Tauri v2** *(recommended)* | Windows, macOS, Linux, Android, iOS | ~5–15 MB | **Best:** Rust backend links `libtinyasr.a` or `AtomicChat/TinyASR-Bengali-GGUF` natively with multi-threading and zero WASM memory cap | One repo/shell for desktop + mobile; requires Rust toolchain and Android/Xcode SDKs; minor OS WebView differences |
| **Capacitor** | Android, iOS | ~10–25 MB | Good via custom Kotlin/Swift plugins | Maturest mobile plugin ecosystem (notifications, biometrics); still requires a separate desktop wrapper |
| **Electron** | Windows, macOS, Linux | ~100–150 MB | Easy via Node addons / sidecar binary | Heavy bundle and RAM footprint; desktop-only; poor fit for Life OS's lightweight offline-first ethos |
| **PWA only** *(current baseline)* | All modern browsers | ~3.6 MB cached | Single-threaded WASM (~32–36 MB pack, ~120 MB peak RAM) | Zero app-store fees or signing overhead; subject to mobile browser storage eviction and OS background-notification limits |

## Target Architecture (Zero-Fork Tauri v2 Shell)

```text
Life OS repo (unchanged static PWA)
├── index.html, styles/, js/, manifest.webmanifest, sw.js
│   └── js/infrastructure/tinyasr-*.js  (default WebAssembly engine)
│   └── capability check: if native bridge exists → use Tauri invoke()
│   └── sw.js registration gated off when running inside Tauri
└── src-tauri/  (optional wrapper, excluded from sw.js & web checks)
    ├── tauri.conf.json  (frontendDist points to staged web assets)
    ├── capabilities/    (least-privilege IPC permissions per window)
    └── src/
        ├── main.rs / lib.rs
        └── asr.rs       (Phase 3: optional libtinyasr.a / GGUF + cpal capture)
```

### Key Architectural Guardrails
- **Disable `sw.js` inside Tauri:** Tauri already serves assets locally from disk (`tauri://localhost` / `http://tauri.localhost`). Registering a Service Worker inside the native WebView can serve stale bundles across app updates; gate SW registration off when `Boolean(window.__TAURI_INTERNALS__)` is true.
- **Keep `sw.js` and `tools/check-size.mjs` clean:** Never precache `src-tauri/`, native binaries, or model weights. Keep `src-tauri/` outside `js/` so `tools/check-layers.mjs` and ESLint stay unaffected.
- **Keep `js/ui/chat/core/` host-import-free ([Decision #8](../history/decisions.md)):** Native ASR stays in the Life OS host adapter (`js/ui/kit/voice-input.js` → `js/ui/chat.js`).
- **Handle origin isolation (PWA → Native migration):** GitHub Pages IndexedDB and the native WebView's IndexedDB are separate origins, so first launch in Tauri will start empty. Show a calm first-run import prompt reusing `DATA-002` JSON restore or `@lin-kon/qr-data-share` QR transfer.
- **WebView mic permission glue & `cpal` option:** On Windows WebView2 and Android WebView, `getUserMedia` requires explicit native permission-request forwarding (`on_permission_request` / WebView2 permission callback). In Phase 3, capturing 16 kHz PCM directly in Rust (`cpal`) bypasses WebView `AudioWorklet` and sample-rate quirks completely.
- **Single-source CSP & capabilities:** Mirror `index.html`'s CSP inside `tauri.conf.json` (keeping `'wasm-unsafe-eval'` while WASM fallback is active, allowlisting only pinned model origins) and define least-privilege `capabilities/` per window (main window vs. quick-capture mini window).

## Planned Feature & UX Improvements

### Native-Only Feature Upgrades
- **Global quick-capture hotkey + mini window (desktop):** Pair the existing `Ctrl+K` palette and `data-quick-voice` flow with an OS-wide shortcut (e.g., `Ctrl+Shift+L`) that opens a lightweight always-on-top capture bar without switching windows.
- **OS-scheduled notifications with actions:** Replace best-effort web notifications with native local reminders honoring `state.settings.quietHours` and rollover boundary, with *Done* / *Snooze 15m* / *Skip* action buttons.
- **Biometric unlock for `view-lock`:** Support Face ID / Touch ID / Android Biometric / Windows Hello as an optional 1-tap alternative to the passcode for private reflections.
- **Resumable background downloads on disk (TinyASR):** Stream `.tzf.gz` downloads in Rust with HTTP Range resume, direct-to-disk decompression, and SHA-256 verification—avoiding holding ~36 MB compressed + unpacked in WebView RAM and preventing browser cache eviction.
- **Share target & manifest shortcut parity:** Map `manifest.webmanifest`'s `share_target` (`share_title`, `share_text`, `share_url`) and `shortcuts` (`?view=day&action=checkin`, `?view=day&focus=1`) to Android `SEND` intents, iOS Share Sheet / deep links, and desktop single-instance links.
- **Silent rolling local backups:** Write automatic daily JSON snapshots to a user-chosen folder (Documents, OneDrive, iCloud, or Syncthing) without prompting a Save dialog each time.

### UX Improvements
- **Live partial transcripts & subtle mic feedback:** Multi-threaded native `libtinyasr.a` makes streaming interim text responsive enough to show calm live dictation preview plus a minimal level indicator right beside the mic button.
- **Android hardware back-button & haptic parity:** Wire the back button to the overlay stack (close dialog → close chat drawer → navigate back, instead of exiting abruptly) and add light haptic ticks for habit check-off, timer completion, and voice start/stop.
- **Desktop window polish:** Persist window size/position, match the native titlebar theme to `styles/tokens.css` (light/dark/HUD), and minimize to tray so active Pomodoro / focus timers stay alive.
- **Mobile memory & battery discipline:** Throttle idle animations when backgrounded and auto-unload the native ASR model from RAM after 2–3 minutes of idle time so backgrounded sessions aren't killed by Android/iOS memory pressure.

## Release & Update Workflow (GitHub Pages vs. Native)

**Pushing to Git and GitHub Pages does not automatically update installed Tauri apps.** Native apps bundle a snapshot of `frontendDist` inside the installer so they stay reliably offline-first.

| Channel | How updates ship | Offline guarantee | Notes |
|---|---|---|---|
| **Web PWA (GitHub Pages)** | Automatic on every push via `sw.js` | Good (until browser evicts cache) | Primary channel for fast iteration and everyday testing |
| **Desktop (Windows / macOS / Linux)** | Tag push (e.g., `v1.1.0`) → GitHub Actions builds signed installers + `latest.json` on GitHub Releases → Tauri `updater` plugin prompts/installs on launch | Full (assets live on disk) | Feels automatic with zero store-review wait |
| **Android (sideloaded APK)** | Tag push → GitHub Actions publishes signed APK to GitHub Releases → in-app "Update available" link | Full | No store fees; user taps to install updates |
| **Google Play / App Store** | Milestone releases submitted through standard store review | Full | Avoid loading remote GitHub Pages URLs in the WebView (breaks guaranteed offline boot, risks JS/Rust API mismatch, and can violate store guidelines) |

**Recommended solo-dev cadence:** Keep the PWA for instant, every-push updates and cut signed Tauri builds on milestone releases (e.g., `v1.1`, `v1.2`) via GitHub Actions.

## Phased Rollout

### Phase 0 — Prerequisites & PWA Validation (Current)
- Complete manual verification of `ACCESS-005` on desktop Chrome and mobile Chrome/Android (Bangla & English offline dictation, Settings pack download/cancel/delete, `tinylid` auto-detect row).
- Pin verified SHA-256 checksums in `js/infrastructure/tinyasr-manifest.js`.
- Resolve the remaining `node tools/check-size.mjs` items (`styles/components.css` line cap and `SW_PRECACHE_BYTE_BUDGET` headroom).

### Phase 1 — Desktop Wrapper (Windows first, then macOS/Linux)
- Scaffold `src-tauri/` with `tauri.conf.json` pointing `frontendDist` to staged static assets (`node tools/stage.mjs`).
- Gate `sw.js` registration off when running inside Tauri; add first-run PWA-to-native backup/QR import prompt.
- Verify IndexedDB, Cache API (`lifeos-asr-v1`), Web Speech API / TinyASR WASM, WebView2 mic forwarding, CSP, and export/import.
- Add desktop polish (window persistence, tray minimize, global quick-capture hotkey, signed auto-updater via GitHub Releases).

### Phase 2 — Mobile Wrapper (Android first, then iOS)
- Enable Tauri v2 mobile targets (`tauri android init` / `tauri ios init`).
- Audit mic permission prompts (`RECORD_AUDIO` on Android, `NSMicrophoneUsageDescription` on iOS), safe-area insets, hardware back-button stack, haptics, and share-target/deep-link parity.
- Test offline Bangla dictation in airplane mode on low/mid-range Android devices.

### Phase 3 — Optional Native ASR Backend (`libtinyasr.a` / GGUF)
- Add a Rust `asr.rs` module exposing Tauri commands mirroring `tinyasr-worker.js` (`init`, `start`, `audio`, `stop`, `dispose`), plus resumable Range background downloads and direct `cpal` 16 kHz capture.
- Evaluate **`libtinyasr.a`** (Apache-2.0, multi-threaded C API) vs. **`AtomicChat/TinyASR-Bengali-GGUF`** for latency, accuracy, and memory footprint on target devices.
- Wire a thin `tinyasr-native.js` adapter into `createDualDictationController` / `createDictationEngine` when `window.__TAURI_INTERNALS__` is present, keeping WASM as fallback and auto-unloading idle models on mobile.

## Key Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **OS WebView quirks (WebView2, WKWebView, Android WebView)** | Run Phase 0 checks in real browsers first; keep `DecompressionStream` and `AudioWorklet` fallbacks tested; use `cpal` in Phase 3 if needed. |
| **Stale assets from `sw.js` inside native shell** | Gate `sw.js` registration off inside Tauri so disk-served assets always match the installed binary. |
| **Origin isolation (empty first launch)** | Offer a calm first-run restore prompt using existing `DATA-002` JSON backup or `@lin-kon/qr-data-share` QR transfer. |
| **App store signing & maintenance overhead** | Keep GitHub Pages PWA as the primary zero-friction channel; cut native milestone builds via GitHub Actions. |
| **Storage eviction / migration** | Store downloaded model packs in Tauri's app-data directory in Phase 3 instead of browser Cache API; keep silent rolling backups available. |
| **Native mic & background constraints** | Request permissions lazily on tap (never on boot), unload idle ASR models on mobile, and keep typing effortless when denied. |
| **License compliance** | Pin upstream commits/revisions and preserve Apache-2.0 notices for TinyASR and model weights in `NOTICE` / Settings About. |
