---
id: offline-voice-tinyasr-plan
title: Offline Voice Dictation with TinyASR (Keeping Web Speech API)
purpose: Plan the opt-in, on-device TinyASR WebAssembly dictation layer alongside the existing Web Speech API fallback, respecting Life OS layer boundaries, service-worker precache budgets, and Bangla/English language selection.
type: working
status: working
owner: engineering
audience: [developer, agent]
authoritative_for: []
source_of_truth: false
created: 2027-01-01
completion_condition: Remove and distill into docs/history/timeline.md after ACCESS-005 is implemented and verified.
---

# Offline Voice Dictation with TinyASR (Keeping Web Speech API)

> **Lifecycle:** One-time working plan (`docs/plans/`). Tracked under `core-platform.yml` (`ACCESS-005`, `planned` pending manual device verification and GitHub issue/archival) and builds on the shipped Web Speech API dictation (`ACCESS-003`). Code for Phases 1–4 is implemented; manual device testing, pinned SHA-256 checksums, and two size-ratchet cleanups remain before marking `implemented` and archiving.

## Goal & Non-Negotiable Principles

Add **100% offline, zero-API, CPU-only voice-to-log dictation** (starting with Bangla `bn` and English `en`) using Telegram's **TinyASR** (Apache-2.0, quantized INT4 WebAssembly) **without removing** the existing built-in Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`).

1. **Additive, never destructive:** Built-in Web Speech API remains the zero-download default and fallback. TinyASR activates only after the user explicitly downloads a language pack.
2. **Language-agnostic & DRY (defaulting to `en` and `bn`):** No UI, command, or engine code should hardcode `bn`/`en` branches. A single catalog (`VOICE_LANGUAGE_CATALOG` in `js/domain/voice-prefs.js`) drives BCP-47 tags, pill labels, aria labels, cycling, and TinyASR pack metadata. `en` and `bn` are enabled by default (`DEFAULT_ENABLED_VOICE_LANGS = ["en", "bn"]`), while users can enable additional languages (`hi`, `ur`, `ar`, etc.) or add custom codes in one place.
3. **Explicit language selection before recording:** TinyASR runs **one language per recognition session** and does not mix languages within a single utterance. Relying on auto-detection caused Bangla errors during testing; therefore, a compact 1-tap language pill cycling through `enabledLangs` must be **visible beside the mic button before tapping**, not hidden until after recording starts.
4. **Protect install-time precache budget:** `SW_PRECACHE_BYTE_BUDGET` in `tools/check-size.mjs` is `3_800_000` bytes (~3.62 MiB uncompressed, already ~3.56 MiB used). TinyASR WASM and `.tzf.gz` model packs (~34.2 MiB for Bangla) **must never** be added to `sw.js` precache.
5. **Preserve layer boundaries (`tools/check-layers.mjs`):** `domain` (0) → `application` (1) → `infrastructure` (2) → `ui` (3).
6. **Preserve package incubation (`Decision #8`):** `js/ui/chat/core/chat-audio.js` must remain free of host-app imports (`#domain/*`, `#infrastructure/*`, `#ui/*`).
7. **Zero cross-origin isolation regressions:** Use **single-threaded WASM** (`tinyasr-relaxed.wasm` with fallback to `tinyasr.wasm`) rather than multi-threaded WASM, avoiding `SharedArrayBuffer` and strict COOP/COEP headers that break static hosting (GitHub Pages) and some mobile browsers.

## Current Baseline (Verified in Repo)

- **`js/ui/kit/voice-input.js`:** Uses `window.SpeechRecognition || window.webkitSpeechRecognition`. Blocks offline execution (`if (navigator.onLine === false)`), and previously auto-called `bindVoiceInput()` with **no `getLocale` callback** (leaving `dataset.voiceBound = "1"` so later wiring would no-op).
- **`js/ui/views/view-home.js` (`data-quick-voice`):** Constructs `new Ctor()` directly instead of going through `voice-input.js`, previously hardcoding `rec.lang = navigator.language || "en-US"`. Must share the same resolved `state.settings.voice` language.
- **`js/ui/chat/core/chat-audio.js`:** Standalone `createSpeechDictation({ lang, onResult, onError, onEnd, win })` using `SpeechRecognition` inside the incubating `@lin-kon/companion-chat` core. `chat-shell.js` currently omits `lang` when calling it.
- **`index.html` CSP:** `script-src` lacked `'wasm-unsafe-eval'` (required for WASM compilation in browser/worker) and `worker-src 'self'` was implicit via `default-src`.
- **`docs/features.md` (`ACCESS-003`):** Dictation writes editable text directly into Knowledge Bank summaries/notes, Today reflection/period-plan notes, and the Companion Chat composer, staying distinct from `MediaRecorder` voice notes.

## Re-Evaluated Risks, UX & Decisions

| Risk / Question | Re-Evaluation & Mitigation |
|---|---|
| **Why Bangla had errors when unselected** | TinyASR loads one monolingual pack per session. Always show a calm, borderless 1-tap `EN` / `বাং` pill **beside** the mic button *before* recording starts (persisted to `state.settings.voice.lang`, defaulting from `palacePrefs.localeStyle` / browser locale). Toggling updates visible pills in place without re-rendering and losing typed textarea drafts. |
| **Hidden vs. visible language pill UX** | Earlier draft proposed showing the pill only when active/expanded. That fails both engines because both Web Speech (`rec.lang`) and TinyASR (`start { lang }`) require the language **before** `start()`. Keeping a compact `.btn-ghost` pill (`EN` / `বাং`) beside the mic button avoids accidental wrong-language recordings with minimal visual noise. |
| **Bangla–English code-switching** | All small offline models struggle with mixed sentences (e.g., English habit names inside Bangla notes) and regional dialects. Document this honestly in Settings UI and keep the 1-tap `EN`/`বাং` toggle visible so users can switch quickly. |
| **License compliance** | TinyASR and its models were relicensed from GPL-3.0 to **Apache-2.0** on 2026-12-29. Pull strictly from `dkaraush/tinyasr` (GitHub) and `TelegramMessenger/TinyASR` (Hugging Face), and verify the license file on the pinned commit/revision before vendoring. |
| **Service worker & storage accounting** | Store downloaded packs in a dedicated Cache API bucket (`lifeos-asr-v1`, with IndexedDB fallback) after native `DecompressionStream("gzip")` unpacking. Register the bucket in storage reporting (`js/application/media-commands.js` / `getMediaStorageReport`) so users can inspect size and delete packs in Settings. |
| **Browser compatibility & memory** | Probe Relaxed SIMD via `WebAssembly.validate()` and fall back to baseline `tinyasr.wasm`. Run inference inside a dedicated Web Worker with an `AudioWorklet` resampling to 16 kHz mono PCM `Float32Array` (`[-1.0, 1.0]`). Surface clear RAM/storage hints (~34 MiB download, ~120 MB peak runtime memory) before download. |
| **Offline-first privacy & CSP** | Add `'wasm-unsafe-eval'` to `script-src` and explicit `worker-src 'self'` in `index.html` (Phase 1). Download models only from a pinned, allowlisted host (or self-hosted release mirror) on explicit user click—never automatically on startup. Once cached, zero network requests occur during dictation. |
| **Should we replace Web Speech API?** | **No.** Web Speech API costs 0 bytes on initial install and handles instant online testing. TinyASR is layered behind a single engine preference: `auto` (use TinyASR if a pack for the selected language is cached, else Web Speech), `tinyasr`, or `webspeech`. |
| **Voice capture vs. field dictation** | Keep `data-quick-voice` in `view-home.js` aligned with the same `state.settings.voice.lang` preference so Bangla/English toggling applies consistently to both quick capture and inline note dictation. |

## Target Architecture (4 Small Modules)

### 1. Preferences & Pure Logic (`js/domain/voice-prefs.js` + `application`)
- Extend `state.settings.voice` (with backward-compatible defaults; no destructive migration):
  - `engine`: `"auto" | "webspeech" | "tinyasr"` (default `"auto"`)
  - `lang`: `null | "en" | "bn" | "auto"` (`null` derives from `palacePrefs.localeStyle` / browser locale)
  - `autoDetectInstalled`: boolean (optional `tinylid` ~4 MiB pack)
- Pure, Node-testable helpers in `js/domain/voice-prefs.js`: `defaultVoiceLangFromSettings`, `normalizeVoiceSettings`, `voiceLangToBcp47`, `toggleVoiceLang`, `voiceLangLabel`, `voiceLangAriaLabel`, `resolveVoiceEngine`.
- Command in `js/application/settings-commands.js`: `setVoicePref(key, value)` (mirroring `setPalacePref`).

### 2. Lazy Pack Manager (`js/infrastructure/tinyasr-store.js`)
- Dedicated Cache API store `lifeos-asr-v1` (with IndexedDB fallback).
- Manifest of pinned, checksum-verified assets:
  - `tinyasr-relaxed.wasm` + `tinyasr.wasm` fallback
  - `silero_vad.onnx` (~1.85 MiB)
  - Language packs: `bn` (~34.2 MiB `.tzf.gz`), `en` (~30–32 MiB `.tzf.gz`)
  - Optional: `tinylid` (~3.7–4 MiB)
- API: `listInstalledPacks()`, `downloadPack(lang, { onProgress, signal })`, `deletePack(lang)`, `getPackBytes(lang)`, `estimateTotalBytes()`.
- Stream-decompress `.tzf.gz` with `DecompressionStream("gzip")` and abort cleanly on cancel/network failure without leaving partial corrupt entries.
- Wire bucket size into storage diagnostics (`classifyStorageBucket` / `getMediaStorageReport`).

### 3. Audio Capture & WASM Worker (`js/infrastructure/tinyasr-worker.js` + `tinyasr-client.js`)
- `AudioWorklet` (with `ScriptProcessorNode` fallback only if needed) captures mic input and resamples to **16 kHz mono PCM `Float32Array`** in `[-1.0, 1.0]`.
- Dedicated Web Worker wraps TinyASR's single-threaded WASM C-API exports (`tinyasr_load`, `tinyasr_file_new`, `tinyasr_file_push`, `tinyasr_file_finish`, `tinyasr_file_next`).
- Supports clean lifecycle messages: `init`, `start { lang }`, `audio`, `stop`, `dispose`, returning `partial`/`final` text and structured errors (`mic-denied`, `pack-missing`, `wasm-unsupported`, `out-of-memory`).
- Lazy-loads only when the user taps Dictate—never on app boot.

### 4. Thin UI Integration (`js/ui/kit/voice-input.js` + `view-home.js` + Settings + Chat)
- **`voice-input.js`:**
  - Keep `voiceButton()` returning `""` when unsupported, and keep `[data-voice-target]` delegation intact.
  - Render a compact `.voice-ctl` wrapper containing the always-visible pre-record `EN` / `বাং` ghost pill (`[data-voice-lang-toggle]`) beside the mic button.
  - Expose `configureVoiceInput({ getLang, onLangToggle })` so `main.js` wires `state.settings.voice` and `setVoicePref` cleanly without hitting the `voiceBound` early return.
  - Bypass the `navigator.onLine === false` guard **only** when the selected TinyASR pack is cached locally (Phase 3).
  - If TinyASR fails to load, fall back calmly to Web Speech API (if online and supported) or show a non-blocking `toast()` so typing remains effortless.
- **`view-home.js` (`data-quick-voice`):**
  - Read `voiceLangToBcp47(...)` from `state.settings.voice` instead of hardcoding `navigator.language`.
- **Chat core (`js/ui/chat/core/chat-audio.js`):**
  - Keep zero host-app imports by adding an optional injected `engine` parameter to `createSpeechDictation({ lang, engine, onResult, onError, onEnd })`.
  - Pass `lang` and the optional TinyASR-backed engine from `chat-shell.js` without coupling `chat/core/` to Life OS.
- **Settings (`js/ui/views/view-settings.js`):**
  - Compact **Voice Dictation** card: Engine selector (`Auto`, `Built-in`, `Offline TinyASR`), default language (`English`, `বাংলা`), and download/delete buttons with progress bar and disk-size readout for `Bangla (34 MB)`, `English (31 MB)`, and optional `Auto-detect (4 MB)`.

## Phased Rollout

1. **Phase 1 — Language toggle, CSP & prefs on Web Speech API (implemented):**
   - Added `js/domain/voice-prefs.js`, `state.settings.voice`, and `setVoicePref()` in `settings-commands.js`.
   - Added `'wasm-unsafe-eval'` to `script-src` and `worker-src 'self'` in `index.html`.
   - Added visible `EN`/`বাং` pill (`[data-voice-lang-toggle]`) and `configureVoiceInput()` in `voice-input.js`, wired in `main.js`, and aligned `data-quick-voice` in `view-home.js`.
   - Added Node unit tests (`tests/voice-prefs.test.js`, `tests/voice-input.test.js`). Fixed JSDoc narrowing in `voice-prefs.js` (`0/0` TS errors).
2. **Phase 2 — Lazy TinyASR store & WASM worker (implemented; SHA-256 pinning pending):**
   - Implemented `tinyasr-manifest.js`, `tinyasr-store.js`, `tinyasr-worker.js`, and `tinyasr-client.js` with Node unit tests (`tests/tinyasr-store.test.js`, `tests/tinyasr-client.test.js`).
   - Excluded all four lazy `tinyasr-*.js` modules from `tools/shell-list.mjs` (`RUNTIME_ONLY_JS`) to protect `SW_PRECACHE_BYTE_BUDGET`.
   - Pending: verify and pin SHA-256 checksums for upstream WASM binaries and `bn`/`en`/`silero_vad.onnx` packs (currently `sha256: null`).
3. **Phase 3 — Settings UI, `voice-input.js`, & Chat injection (implemented; manual verification pending):**
   - Added `js/ui/views/settings-voice.js` mounted in `view-settings.js`, dual-engine routing (`createDualDictationController`) in `voice-input.js`, and injected `lang` + engine into `chat-shell.js` → `createSpeechDictation` while keeping `js/ui/chat/core/` host-import-free.
   - Pending: manual testing on desktop & mobile Chrome/Android (including offline airplane mode), `npm run e2e`, and resolving `styles/components.css` (`1111/1094` lines) plus `SW_PRECACHE_BYTE_BUDGET` (`3721.9/3710.9 KiB`).
4. **Phase 4 — Optional polish (store/UI implemented; native wrapper planned):**
   - Added optional `tinylid` (~4 MB) pack helpers (`isLidInstalled`, `getLidBytes`, `downloadLidPack`, `deleteLidPack`) and Settings UI row (awaiting `tinylid_detect` in vendored WASM).
   - Cross-platform native wrapper and `AtomicChat/TinyASR-Bengali-GGUF` evaluation moved to [native-wrapper-tauri-plan.md](native-wrapper-tauri-plan.md).

## Acceptance Criteria

- Initial app load size and `sw.js` precache remain unchanged (within `SW_PRECACHE_BYTE_BUDGET`).
- With no TinyASR packs installed, dictation behaves identically to `ACCESS-003` with the added `EN`/`বাং` selector (zero regressions).
- With the Bangla (`bn`) pack installed and device offline (airplane mode), tapping Dictate transcribes spoken Bangla into Today reflections, Knowledge Bank notes, and Coach Chat without errors.
- Users can inspect pack size, switch between `bn` and `en`, switch engines (`Auto` / `Built-in` / `TinyASR`), and delete packs cleanly from Settings.
- `npm run check` (layers, cycles, size, CSS, docs, Node unit tests) passes; `js/ui/chat/core/` remains host-import-free.

## Alternatives Considered

- **OpenAI Whisper (base/tiny/small):** Rejected for default offline Bangla—base Whisper models scored >100% WER on FLEURS due to minimal Bangla training data (~1.3h). Fine-tuned `whisper-small-bn-ctc-fast` (~205 MB) is too large for a mobile PWA download.
- **AI4Bharat IndicConformer (Sherpa-ONNX):** ~188 MB INT8—excellent for native Android/iOS/React Native apps, but ~5.5× heavier than TinyASR for a browser download.
- **Vosk (`small-streaming-bn`):** ~50 MB with 17.9–32.9% self-reported WER—larger and less accurate on FLEURS than TinyASR (`14.4% WER / 4.6% CER`).
