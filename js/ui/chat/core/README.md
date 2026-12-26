# Companion Chat Core (Standalone Package Ready)

Everything inside `js/ui/chat/core/` has **zero dependencies on Life OS** (`#domain/*`, `#application/*`, `#ui/kit/*`, or host globals).

## Included Modules

- **`chat-core.js`** — Public barrel export (the package `main` / `exports` entry point).
- **`chat-audio.js`** — Zero-dependency audio helpers: `MediaRecorder` voice note recording, text-to-speech playback (`speakMessage`), synthesized pet sounds, and optional Web Speech API speech-to-text dictation (`canDictate`, `createSpeechDictation`).
- **`chat-registry.js`** — Provider registry factory (`createChatRegistry()`) + default singleton helpers (`registerChatProvider`, `unregisterChatProvider`, `getChatProvider`, `listChatTargets`).
- **`chat-markdown.js`** — Zero-dependency, XSS-safe lightweight markdown renderer (`esc`, `formatReply`) supporting fenced code blocks, headings, bold/italic/strikethrough, ordered/unordered lists, blockquotes, and safe links.
- **`chat-shell.js`** — Accessible, responsive `<dialog>` shell factory (`createChatShell(options)`) with modern messaging navigation:
  - **Chat Home inbox (`openHome()`)** — Conversation list sorted by recent activity, live search, last-message previews (including unsent draft previews), timestamps, status dots, and role pills.
  - **New / Connect picker** — Triggered from the **+ New** button to open any participant or run host-injected `getConnectActions()` hooks (e.g., connect AI server, add friend, invite person).
  - **Unified Thread view (`openThread(kind, id)`)** — Clean header with Back (`←`) navigation to the inbox (no cramped horizontal tab strip). **Every participant shares identical chat features:** timestamps, message grouping (`solo`, `start`, `mid`, `end`), optional inline `mediaHtml`, Copy feedback, optional Retry/Regenerate, smart auto-scroll with floating **Latest** jump pill, per-target draft persistence, `requestAnimationFrame`-throttled streaming, and auto-growing composer dock.

## Extracting to a Standalone GitHub Package

1. Copy `js/ui/chat/core/*` into a new repo (e.g., `src/` in `@lin-kon/companion-chat`) along with the `.cchat-*` stylesheets (`styles/chat.css`, `styles/chat-thread.css`, `styles/chat-composer.css`).
2. Add a `package.json`:
   ```json
   {
     "name": "@lin-kon/companion-chat",
     "version": "1.0.0",
     "type": "module",
     "exports": {
       ".": "./src/chat-core.js",
       "./styles.css": "./styles/chat.css"
     }
   }
   ```
3. Provide your host theme CSS tokens (`--bg`, `--card`, `--ink`, `--mute`, `--line`, `--moss`, `--on`, `--emerald`, `--amber`, `--danger`, `--r-md`, `--r-lg`, `--shadow-soft`, `--shadow-lift`).
4. Instantiate in your app:
   ```js
   import { createChatShell, createChatRegistry } from "@lin-kon/companion-chat";

   const registry = createChatRegistry();
   registry.register({ /* your participant provider */ });

   const chat = createChatShell({
       registry,
       onNotify: msg => console.log(msg),
       confirmClear: async msg => confirm(msg),
       getConnectActions: () => [
           { emoji: "➕", title: "Connect new contact", subtitle: "Invite a friend or configure AI", onSelect: () => {} }
       ],
   });
   chat.openHome(); // or chat.open("coach")
   ```
