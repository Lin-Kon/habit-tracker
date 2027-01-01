---
id: native-wrapper-tauri-plan
title: Cross-Platform Mobile & Desktop Wrapper Strategy (Tauri v2)
purpose: Define a decade-scale, zero-fork Tauri v2 "forever shell" architecture that keeps the static PWA primary, isolates OS primitives behind a single platform port, plans storage and security graduation, and sequences Windows-first then Android-first rollout.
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
> **Trigger:** Activate only after the web PWA and TinyASR offline dictation (`ACCESS-005`) pass manual desktop and mobile Chrome/Android verification, and when native capture surfaces, silent folder sync/backup, OS keychain security, or background reminders are prioritized.

## Strategy Re-Evaluation

Life OS is a **zero-build, static vanilla HTML/CSS/JS PWA** backed by IndexedDB, Cache API, Service Workers, and a pure `domain` → `application` → `infrastructure` → `ui` architecture wired through `js/application/ports.js`. Evaluating Tauri v2 as a **decade-scale personal OS foundation** (not a one-time app wrapper) yields six conclusions:

1. **Separate the "Forever Shell" from the App Layer.** Treat `src-tauri/` as a stable, rarely changing OS runtime (updated a few times a year) that exposes versioned, generic primitives. Keep 95% of life-domain features evolving rapidly in pure HTML/CSS/JS on top of it.
2. **Do not rewrite or fork the frontend.** The static web app remains the single source of truth deployed on GitHub Pages. A native wrapper points `frontendDist` directly at the staged static files (`node tools/stage.mjs`) without bundling frameworks.
3. **Route every OS capability through one platform port.** Never scatter `window.__TAURI_INTERNALS__` checks across views or feature modules. Add a single `platform` port to `js/application/ports.js` (`registerInfra({ ..., platform })` / `getPlatform()`) so `domain/`, `application/`, and `ui/` never import or mention Tauri.
4. **Prioritize capture-first OS surfaces over native AI speed.** Cutting thought-to-log friction under 2 seconds (desktop global hotkey + mini capture bar, Android Share Sheet, actionable notifications) delivers more daily value for a Life OS than native C/Rust inference speed.
5. **Commit to one native target at a time.** Maintaining signed builds and WebView edge cases across 5 OSes simultaneously is a solo-dev velocity trap. Ship **Windows desktop** first, keep every other platform on the PWA until it earns daily use, and add **Android** second.
6. **Plan scale-driven graduation instead of premature migration.** Stay on IndexedDB and WASM TinyASR today, while keeping explicit upgrade seams (already present in `getStore()`, `getMedia()`, and `getVault()` in `ports.js`) for SQLite + FTS5, disk-backed media blobs, and native `libtinyasr.a` / GGUF once real data volume or latency hits a wall.

## Options Comparison

| Option | Platforms | Approx. installer size | Offline TinyASR / GGUF fit | Maintenance & trade-offs |
|---|---|---|---|---|
| **Tauri v2** *(recommended)* | Windows first, Android second (macOS/Linux/iOS later) | ~5–15 MB | **Best:** Rust backend can later link `libtinyasr.a` or `AtomicChat/TinyASR-Bengali-GGUF` natively with multi-threading and zero WASM memory cap | One repo/shell for desktop + mobile; requires Rust toolchain and Android/Xcode SDKs; minor OS WebView differences |
| **Capacitor** | Android, iOS | ~10–25 MB | Good via custom Kotlin/Swift plugins | Maturest mobile plugin ecosystem (notifications, biometrics); still requires a separate desktop wrapper |
| **Electron** | Windows, macOS, Linux | ~100–150 MB | Easy via Node addons / sidecar binary | Heavy bundle and RAM footprint; desktop-only; poor fit for Life OS's lightweight offline-first ethos |
| **PWA only** *(current baseline)* | All modern browsers | ~3.6 MB cached | Single-threaded WASM (~32–36 MB pack, ~120 MB peak RAM) | Zero app-store fees or signing overhead; subject to mobile browser storage eviction and OS background-notification limits |

## Target Architecture ("Forever Shell" + Single Platform Port)

```text
Life OS repo (unchanged static PWA)
├── index.html, styles/, js/, manifest.webmanifest, sw.js
│   ├── js/application/ports.js          (adds single `platform` port alongside `store`, `vault`, `media`)
│   ├── js/infrastructure/platform-*.js  (web/PWA default adapter vs. Tauri v2 adapter)
│   └── js/infrastructure/tinyasr-*.js   (default WebAssembly engine; native adapter later)
└── src-tauri/  ("Forever Shell" — changes a few times a year, excluded from sw.js & web checks)
    ├── tauri.conf.json  (frontendDist points to staged web assets)
    ├── capabilities/    (least-privilege IPC permissions per window)
    └── src/
        ├── main.rs / lib.rs
        ├── primitives/  (versioned v1 commands: fs, keychain, notify, hotkey, biometric, download)
        └── asr.rs       (Phase 3, scale-driven: optional libtinyasr.a / GGUF + cpal capture)
```

### Core Architectural Guardrails

- **Single platform port (`getPlatform()`):** Extend `js/application/ports.js` with a minimal `platform` adapter registered once at startup in `js/ui/main.js` (matching the existing `registerInfra()` DI pattern alongside `store`, `vault`, `sync`, `ai`, `media`, etc.). Only `js/infrastructure/platform-tauri.js` (and the composition root detecting the host) may touch `window.__TAURI_INTERNALS__`; `domain/`, `application/`, and `ui/` stay host-agnostic.
- **Versioned primitive IPC contract (prevent version drift):** Keep Rust commands razor-thin, versioned, and generic—only OS primitives (`fs`, `keychain`, `notify`, `hotkey`, `biometric`, `download`, and later `asr`). Never add domain-specific commands (e.g., habit/journal/reflection commands) in Rust; fast-moving product logic stays in JS so older installed binaries keep working cleanly across iterations.
- **Disable `sw.js` inside Tauri (registration ordering matters):** Tauri already serves assets locally from disk (`tauri://localhost` / `http://tauri.localhost`). Registering a Service Worker inside the native WebView risks serving stale bundles across app updates; call `registerInfra({ ..., platform })` in `js/ui/main.js` **before** the `sw.js` registration check, then gate SW registration off via `getPlatform().isNative`.
- **Keep `sw.js`, `tools/check-size.mjs`, and `tools/check-layers.mjs` clean:** Never precache `src-tauri/`, native binaries, or model weights. Keep `src-tauri/` outside `js/` so layer checks and ESLint remain unaffected, and add a targeted rule in `tools/check-layers.mjs` (or ESLint) blocking `__TAURI__` / `__TAURI_INTERNALS__` in `domain/`, `application/`, and `ui/`.
- **Keep `js/ui/chat/core/` host-import-free ([Decision #8](../history/decisions.md)):** Native ASR plugs into the Life OS host adapter (`js/ui/kit/voice-input.js` → `js/ui/chat.js`), never `js/ui/chat/core/`.
- **Handle origin isolation (PWA → Native migration):** GitHub Pages IndexedDB and the native WebView's IndexedDB are separate origins, so first launch in Tauri starts empty. Show a calm first-run import prompt reusing `DATA-002` JSON restore or `@lin-kon/qr-data-share` QR transfer.
- **WebView mic permission glue & `cpal` escape hatch:** On Windows WebView2 and Android WebView, `getUserMedia` requires explicit native permission-request forwarding (`on_permission_request` / WebView2 permission callback). If WebView audio quirks arise, `cpal` 16 kHz PCM capture in Phase 3 bypasses `AudioWorklet` completely.
- **Single-source CSP & capabilities:** Mirror `index.html`'s CSP inside `tauri.conf.json` (keeping `'wasm-unsafe-eval'` while WASM fallback is active, allowlisting only pinned model origins) and define least-privilege `capabilities/` per window (main window vs. quick-capture mini window).

### Storage Graduation & Data Longevity

- **Stay on IndexedDB today, with an explicit exit ramp:** Keep `getStore()` and `getMedia()` in `js/application/ports.js` as the sole persistence seams.
- **Phase 3 graduation trigger:** When serialized state JSON exceeds **~25–50 MB**, or startup/full-text search slows noticeably from years of journals, reflections, Palace photos, voice notes, Knowledge Bank attachments, and logs, introduce a SQLite + FTS5 store adapter and disk-backed media blob adapter behind `getStore()` / `getMedia()`—without rewriting `domain/` or `ui/`.
- **Permanent exit guarantee:** Commit to a human-readable, versioned archive format (**JSON + `media/` folder**, building on existing `DATA-002` export and `exportMediaArchive()` / `importMediaArchive()` in `ports.js`). Treat native backup restore as a first-class, tested workflow so Life OS is never locked into either a browser or a native wrapper.

### Security & Privacy Foundation

- **OS Keychain for secrets:** Store vault/backup encryption keys and lock credentials in native OS keychains (**Windows Credential Manager**, **macOS Keychain**, **Android Keystore**, **iOS Keychain**) through the `keychain` primitive—never relying solely on WebView storage for decades of private reflections, mood, promises, relationships, and journals.
- **Biometric unlock for `view-lock`:** Support Windows Hello, Android Biometric, Face ID, and Touch ID as an optional 1-tap alternative to the passcode, wired through the `biometric` primitive while keeping passcode recovery intact.

## Planned Feature & UX Priorities

### High-Leverage Native Foundations (Ship Before Native AI)
- **Global quick-capture hotkey + mini window (Windows first):** Pair the existing `Ctrl+K` palette and `data-quick-voice` flow with an OS-wide shortcut (e.g., `Ctrl+Shift+L`) that opens a lightweight always-on-top capture bar for `<2s` thought-to-log capture.
- **Zero-server cross-device sync via user-owned folders:** Point silent rolling backups directly at a user-chosen folder synced by **Syncthing, OneDrive, iCloud, or Dropbox**, paired with `@lin-kon/qr-data-share` for local device handoff—avoiding building a cloud backend early.
- **OS-scheduled notifications with actions:** Replace best-effort web notifications with native local reminders honoring `state.settings.quietHours` and rollover boundary, with *Done* / *Snooze 15m* / *Skip* action buttons.
- **Share target & manifest shortcut parity (Android second):** Map `manifest.webmanifest`'s `share_target` (`share_title`, `share_text`, `share_url`) and `shortcuts` (`?view=day&action=checkin`, `?view=day&focus=1`) to Android `SEND` intents and deep links.
- **Desktop window & tray polish:** Persist window size/position, match the native titlebar theme to `styles/tokens.css` (light/dark/HUD), and minimize to tray so active Pomodoro / focus timers stay alive.

### Later / Scale-Driven Upgrades
- **Resumable background downloads on disk (TinyASR):** Stream `.tzf.gz` downloads in Rust with HTTP Range resume, direct-to-disk decompression, and SHA-256 verification to avoid holding ~36 MB compressed + unpacked in WebView RAM and prevent cache eviction.
- **Live partial transcripts & subtle mic feedback:** Multi-threaded native `libtinyasr.a` makes streaming interim text responsive enough to show calm live dictation preview plus a minimal level indicator beside the mic button.
- **Android hardware back-button & haptic parity:** Wire the back button to the overlay stack (close dialog → close chat drawer → navigate back) and add light haptic ticks for habit check-off, timer completion, and voice start/stop.
- **Mobile memory & battery discipline:** Throttle idle animations when backgrounded and auto-unload any native ASR model from RAM after 2–3 minutes of idle time.

## Release & Update Workflow (GitHub Pages vs. Native)

**Can desktop & mobile apps auto-update when pushing to Git?** Partially—installed native apps bundle a snapshot of `frontendDist` for guaranteed offline boot, so a plain `git push` to GitHub Pages does not change them on its own. With GitHub Actions publishing signed builds to GitHub Releases:

- **Desktop (Windows/macOS/Linux): Yes.** Tauri v2's `updater` plugin can automatically check `latest.json` on launch, download the signed update, and install/restart with no store review. You *can* trigger builds on every push to `main`, though tag/milestone releases (e.g., `v1.1.0`) are recommended so you don't spam installers on every small commit.
- **Mobile (Android/iOS): Not silently.** Tauri's `updater` plugin is desktop-only. A sideloaded Android APK can check GitHub Releases for a newer version, download it, and open the installer—but Android requires a **user tap to confirm** installing it. Store builds (Google Play / App Store) auto-update only through the store after review.

| Channel | How updates ship | Offline guarantee | Notes |
|---|---|---|---|
| **Web PWA (GitHub Pages)** | Automatic on every push via `sw.js` | Good (until browser evicts cache) | Primary channel for fast iteration and non-primary OSes |
| **Windows Desktop (Tauri v2)** | Tag push (e.g., `v1.1.0`) → GitHub Actions builds signed installer + `latest.json` on GitHub Releases → Tauri `updater` plugin auto-updates on launch | Full (assets live on disk) | First native milestone; feels automatic with zero store-review wait |
| **Android (Tauri v2, sideloaded APK)** | Tag push → GitHub Actions publishes signed APK to GitHub Releases → in-app update check downloads APK and opens installer (tap to confirm) | Full | Second native milestone; no store fees, no silent self-install |
| **macOS / Linux / iOS** | Stay on PWA until Windows & Android earn daily use | Good (PWA) | Avoids 5-OS signing and WebView overhead during rapid growth |

**Recommended solo-dev cadence (PWA + Dev vs. Prod native channels):**
- **PWA (GitHub Pages):** Primary loop for instant, push-by-push web testing.
- **Dev native channel (optional, no manual version bumps):** Trigger on push to `main` (with `concurrency: cancel-in-progress: true` so rapid pushes only build the latest commit), nightly schedule, or manual workflow dispatch. Have CI inject a monotonically increasing build version at build time only—`0.1.0-dev.${{ github.run_number }}` for Tauri's strict-SemVer desktop `updater` and `github.run_number` as Android `versionCode`—publishing to a rolling `dev-latest` GitHub Release.
- **Prod native channel:** Once stable, trigger signed builds only on explicit version tags (e.g., `v1.0.0`, `v1.1.0`) updating the stable `latest.json` feed.
- Never load remote GitHub Pages URLs inside the native WebView (breaks guaranteed offline boot, risks JS/Rust API mismatch, and can violate store guidelines).

## Recommended Lean Sequence

### Phase 0 — Now (PWA-First)
- Complete manual verification of `ACCESS-005` on desktop Chrome and mobile Chrome/Android (Bangla & English offline dictation, Settings pack download/cancel/delete, `tinylid` auto-detect row).
- Pin verified SHA-256 checksums in `js/infrastructure/tinyasr-manifest.js`.
- Resolve the remaining `node tools/check-size.mjs` items (`styles/components.css` line cap and `SW_PRECACHE_BYTE_BUDGET` headroom).
- Sketch the minimal `platform` port contract in `js/application/ports.js` (no native code yet).

### Phase 1 — First Native Milestone (Windows Desktop Tauri v2 Only)
- Scaffold `src-tauri/` with `tauri.conf.json` pointing `frontendDist` to staged static assets (`node tools/stage.mjs`) and versioned v1 primitives (`fs`, `keychain`, `notify`, `hotkey`, `biometric`).
- Register `platform` before SW registration in `js/ui/main.js`, disable `sw.js` via `getPlatform().isNative`, and add a `__TAURI__` / `__TAURI_INTERNALS__` check in `tools/check-layers.mjs` (or ESLint) for `domain/`, `application/`, and `ui/`.
- Add a calm first-run PWA-to-native import prompt (`DATA-002` JSON or `@lin-kon/qr-data-share`).
- Wire **Windows Credential Manager** keychain storage for vault/backup keys and optional Windows Hello biometric unlock for `view-lock`.
- Ship silent rolling backup/sync to a user-chosen folder (Syncthing/OneDrive/Dropbox), tray timers, global quick-capture hotkey + mini bar, and signed auto-updater via GitHub Releases.
- Verify backup-and-restore end-to-end as a first-class workflow. Keep all other platforms on the PWA until Windows earns daily use.

### Phase 2 — Second Native Milestone (Android Tauri v2)
- Enable Tauri v2 Android target (`tauri android init`).
- Add Android Keystore integration, biometrics, Share Sheet (`SEND` intents), hardware back-button overlay stack, haptics, and safe-area insets.
- Test offline Bangla dictation in airplane mode on low/mid-range Android devices.
- Defer macOS, Linux, and iOS native shells until demand justifies maintaining them.

### Phase 3 — Scale-Driven Only (Native ASR & SQLite + FTS5)
- **Storage graduation:** Introduce SQLite + FTS5 + disk-backed media blobs behind `getStore()` / `getMedia()` only when state JSON approaches ~25–50 MB or startup/search lags noticeably; keep JSON + `media/` archive as the permanent portable format.
- **Native ASR:** Add `asr.rs` (`libtinyasr.a` vs. `AtomicChat/TinyASR-Bengali-GGUF` + direct `cpal` 16 kHz capture + resumable Range downloads) only when WASM latency or RAM actually hits a wall, keeping WASM as fallback and auto-unloading idle models on mobile.

## Key Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **Scattered `__TAURI__` host checks** | Route through a single `platform` port in `js/application/ports.js`; enforce with a `tools/check-layers.mjs` (or ESLint) rule forbidding direct Tauri references in `domain/`, `application/`, and `ui/`. |
| **IPC version drift during rapid iteration** | Keep `src-tauri/` limited to versioned, generic OS primitives (`fs`, `keychain`, `notify`, `hotkey`, `biometric`, `download`, `asr`). |
| **Solo-dev multi-OS drag** | Ship Windows first, keep other OSes on PWA, add Android second, defer macOS/Linux/iOS until earned. |
| **Decade-scale WebView storage limits** | Track JSON size/search latency; graduate to SQLite + FTS5 + disk media behind `ports.js` at ~25–50 MB while preserving JSON + `media/` export/restore. |
| **WebView secret exposure** | Move vault/backup keys to native OS keychains (Windows Credential Manager, Android Keystore, etc.) and pair with biometrics for `view-lock`. |
| **Stale assets from `sw.js` inside native shell** | Register `platform` before SW registration in `js/ui/main.js` and gate `sw.js` off via `getPlatform().isNative` so disk-served assets match the installed binary. |
| **Storage eviction / migration** | Store downloaded model packs in Tauri's app-data directory in Phase 3 instead of browser Cache API; keep silent rolling backups available. |
| **Origin isolation (empty first launch)** | Offer a calm first-run restore prompt using `DATA-002` JSON backup or `@lin-kon/qr-data-share` QR transfer. |
| **OS WebView audio quirks** | Run Phase 0 checks in real browsers first; use `cpal` 16 kHz capture in Phase 3 if needed. |
| **Native mic & background constraints** | Request permissions lazily on tap (never on boot), unload idle ASR models on mobile, and keep typing effortless when denied. |
| **License compliance** | Pin upstream commits/revisions and preserve Apache-2.0 notices for TinyASR and model weights in `NOTICE` / Settings About. |
