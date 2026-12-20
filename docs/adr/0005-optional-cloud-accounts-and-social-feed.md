---
id: adr-0005-optional-cloud-accounts-and-social-feed
title: ADR 0005 — Offline-First Zero-Server Root with Opt-In Cloud Accounts and Public Habit Feed
purpose: Record the accepted product and architectural decision keeping Life OS offline-first and zero-server by default while adding strictly opt-in cloud accounts, encrypted sync, free-will family/friend circles, and a public habit feed from Settings.
type: adr
status: active
owner: product
audience: [developer, agent, maintainer]
authoritative_for: [decision-optional-cloud-accounts]
source_of_truth: true
decision_status: accepted
---

# ADR 0005: Offline-first zero-server root with opt-in cloud accounts and public habit feed

* **Status:** Accepted product direction (implementation)
* **Date:** 2026-12-20
* **Decision owner:** Product owner
* **Builds on:** [ADR 0001](0001-optional-ai-plugin.md), [ADR 0002](0002-adaptive-behavioral-conditioning.md), [ADR 0003](0003-life-os-expansion.md), and [ADR 0004](0004-state-v7-and-dispatcher.md)

## Context

Life OS operates as a browser-native, zero-server personal life management app with local IndexedDB persistence and peer-to-peer QR/LAN sync (`PLAT-002`). While keeping the core local-first and zero-server for privacy and reliability, users who want automatic multi-device cloud continuity, non-coercive family/friend guidance circles, or community inspiration need an optional path to create an account, back up encrypted state across devices, and publish or browse public habits in a community feed.

## Decision

1. **Offline-first, zero-server root invariant:** Life OS remains 100% functional offline with zero backend dependency by default. Users never encounter login walls, forced registration, telemetry requirements, or degraded core tracking when offline or signed out.
2. **Separation of local persona profile and cloud account:**
   * **Local persona profile (`state.profile`):** Stores customizable personal context (name, age bracket, role, tone, mentor identity, and optional profile details) locally on-device for guidance personalization—usable completely offline without an account.
   * **Opt-in cloud account (`ACCT-001`):** Enabled explicitly in **Settings** solely as a cloud transport layer for encrypted backup/restore, multi-device continuity, public habit feeds, and optional circle connections. Signing out or disabling the toggle leaves local data intact on the device.
   * **Session cleanup on full local wipe (`data/clearAll`):** Clearing all local app data must also clear any persisted cloud session token so reloading the browser cannot silently re-attach a prior cloud account to a freshly wiped profile.
3. **End-to-end encrypted cloud sync & privacy boundaries:**
   * Opted-in cloud backup (`PLAT-005`) encrypts user snapshots client-side before upload and excludes vault-locked reflections/secrets (`VAULT-001`) unless explicitly configured.
   * Restoring an encrypted cloud snapshot captures a pre-restore undo snapshot (`ui.snap`) before overwriting local slices so users can immediately revert an accidental restore.
   * Users retain granular slice-level data-sharing controls (`AI-006`) over what leaves the device for cloud sync or cloud AI.
4. **Opt-in public habit sharing & community feed:**
   * Signed-in users may explicitly publish selected habits, streaks, or reusable habit templates publicly or to chosen circles (`SOC-001`) with per-habit visibility toggles. Private reflections, mood logs, and vault notes are never eligible for public feed publication.
   * Archiving or deleting a habit marked `public` automatically unpublishes it from the community feed so orphaned listings cannot persist after the habit leaves active tracking.
   * Signed-in users may browse a community habit feed and clone public habit templates into their local plan (`SOC-002`).
5. **Non-coercive family & friend guidance circles (free-will invariant):**
   * Users may invite friends or family members (e.g., child, cousin, sibling, accountability partner) or pre-fill a starter invite with a name, relationship label, and optional notes (`SOC-003`). When the recipient sets up or claims their profile, all persona fields remain fully customizable by them.
   * **Strict agency & free will:** Guidance circles support encouragement, progress check-ins (only for habits the user chooses to share), and optional habit/goal suggestions. Life OS must **never** implement parental locks, forced task assignment, remote habit overrides, or punitive enforcement—the individual user always holds final approval over their own habits and profile.
6. **Infrastructure adapter isolation & client scale:**
   * All authentication, encrypted cloud sync, circle invite, and feed transport logic must live behind `js/infrastructure/` adapters registered with `js/application/` via ports/callbacks, preserving browser-free `js/domain/` modules and `tools/check-layers.mjs` boundaries.
   * Peer QR/LAN sync (`PLAT-002`) keeps `state.account` and `state.circles` strictly device-local while preserving per-habit `visibility` (`private`, `partners`, `public`) across a user's synced devices.
   * Multi-year single-user logs and feed/report views use indexed queries and lazy-loaded UI modules (`TECH-003`) so client performance remains fast as history and feed volume grow.

## Consequences

* Revisits [ADR 0002](0002-adaptive-behavioral-conditioning.md) and [ADR 0003](0003-life-os-expansion.md) by expanding optional social capabilities beyond peer auto-discovery (`ENGAGE-011`) to include opt-in cloud accounts, free-will guidance circles, and public habit feeds, while preserving the local-first default.
* [Product](../product.md), [Architecture](../architecture.md), [Documentation hub](../README.md), and `docs/roadmap/catalog/*.yml` (`ACCT-001`, `PLAT-005`, `TECH-003`, `AI-006`, `SOC-001`, `SOC-002`, `SOC-003`) are updated to reflect this direction. 

## Revisit when

A specific cloud auth/storage backend or federation protocol is selected for implementation, or moderation/rate-limit rules for public habit feeds are finalized.
