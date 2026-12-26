---
id: getting-started-guide
title: Getting Started with Life OS
purpose: Help new users start tracking habits offline, back up or sync their data, and optionally connect an AI provider.
type: how-to
status: active
owner: product
audience: [user]
authoritative_for: [user-getting-started]
source_of_truth: true
---

# Getting started with Life OS

Life OS is an offline-first browser app. Your habits, goals, timers, and reflections stay on your device by default—no account, server, or AI connection is required.

## 1. Open and use Life OS offline

- Open the hosted Life OS web app in a modern browser, or run it locally over HTTP (see [Development](../development.md) if running from source).
- Install it to your home screen or desktop as a Progressive Web App (PWA) for offline access. A service worker caches the app shell so core tracking works without an internet connection.
- Start small: create one or two habits or log partial effort. Small logged efforts count, and you can adjust schedules, rest days, and intensity anytime in **Settings**.

## 2. Protect your data with backups & sync

Because data lives in your browser's local storage (IndexedDB with a storage fallback), clearing site data will remove it unless you back it up.

- **Local backup / restore:** Export a JSON backup regularly from **Settings** and keep it somewhere safe. You can import that file later on the same or another browser.
- **Device-to-device sync:** Pair devices directly using QR sharing or local LAN sync—no central server required.
- **Optional vault lock:** Protect private notes behind a passphrase lock in **Settings**. While locked, private vault notes stay excluded from sync and exports.
- **Optional cloud account:** If you want encrypted multi-device backup or community features, you can opt in to a cloud account in **Settings**. Leaving it off keeps Life OS completely local.

## 3. Optional AI setup

Core habit tracking, timers, goals, and coaching fallbacks work with AI turned off. If you want AI-assisted coaching or habit suggestions:

1. Open **Settings → AI**.
2. Choose a mode:
   - **Cloud Proxy:** Enter a configured proxy URL (no default proxy URL is bundled).
   - **BYOK (Bring Your Own Key):** Advanced option using your own provider API key.
   - **Local AI Server:** Advanced option pointing to an OpenAI-compatible local server.
3. Run the connection test before relying on it.

See [AI integration](../ai.md) for current provider details, privacy notes, and model-agnostic configuration rules.

## Next steps

- Read [Product vision](../product.md) for the long-term direction and principles.
- Browse [Features](../features.md) for the full map of the five Life OS systems.
