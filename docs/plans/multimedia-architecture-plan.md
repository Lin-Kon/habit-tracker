---
id: multimedia-and-packs-plan
title: Multimedia Storage & Lazy Content/Intelligence Packs Plan
purpose: Define the scalable offline-first architecture for user multimedia, localized transcripts, sample datasets, and downloadable offline intelligence packs without bloating cold boot or state JSON.
type: working
status: working
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-26
completion_condition: Archive once media-store, pack loader, and Vault-encrypted media UI flows are implemented and verified.
---

# Multimedia Storage & Lazy Content/Intelligence Packs Plan

Builds on [Architecture](../architecture.md), [ADR 0001](../adr/0001-optional-ai-plugin.md), [ADR 0005](../adr/0005-optional-cloud-accounts-and-social-feed.md), [ADR 0008](../adr/0008-modular-package-incubation.md), and [ADR 0009](../adr/0009-evidence-first-living-companion.md).

## Core Rule: Separate Tiny Metadata from Heavy Binary/Content Assets

`state.*` stays strictly tiny, fast, JSON-serializable, and sync-friendly (`store.js` stringifies slices for dirty checks). **Never store raw base64 images, audio clips, transcripts, or model weights inside `state.*` or `sw.js` precache.**

```text
state.* (tiny JSON, synced)                Media Store (OPFS primary / IDB Blob fallback)
───────────────────────────────────        ──────────────────────────────────────────────
palace.rooms[].bgMediaId = "sha256:…"  ──► blobs/{hash}   (WebP / AVIF / Opus-WebM)
locus.photoId            = "sha256:…"  ──► thumbs/{hash}  (256px WebP preview)
friendMsg.audioId        = "sha256:…"  ──► meta/{hash}    (mime, bytes, encrypted, ref)
```

---

## Part A — Content-Addressed Multimedia Engine

### Implemented Foundation (2026-12-26)
- **Domain rules (`js/domain/media-refs.js`):** Pure `createMediaRef()`, `collectMediaRefs(state)`, `computeStorageBreakdown(records)`, and grace-window `planMediaGc()` (24 h default grace so Undo restores deleted items cleanly).
- **Infrastructure adapter (`js/infrastructure/media-store.js`, DB v2):**
  - Content-addressed by `SHA-256` hash (`crypto.subtle.digest`) with **owner-set ref-counting** (`owners` array + `byOwnerKey` `multiEntry` index) so shared blobs are deduplicated on write and deleted via `releaseMediaOwner()` only when the last owner lets go.
  - Dedicated IndexedDB database (`lifeos-media-v1`, schema v2) with `byOwner`, `byKind`, and `byOwnerKey` indexes (**never** `getAll()` full scans like the earlier `chat-audio-store.js` prototype).
  - Pluggable OPFS backend (`registerOpfsBackend`) wired in `js/ui/main.js` via `createOpfsBackend()`.
  - Ref-counted `ObjectURL` lifecycle (`acquireUrl(id)` / `releaseUrl(id)` / `revokeAllUrls()`), automatically cleared on `vault.onLocked()` so decrypted media leaves memory immediately when Vault locks.
  - Per-blob **AES-GCM-256** encryption helpers (`encryptMediaBlob` / `decryptMediaBlob`), downgrade protection inside `putMedia()`, and crash-safe `sealAllPrivateMedia()` / `unsealAllPrivateMedia()` registered onto `vault.registerMediaMigrator()` (plus `vaultOffAsync()` for awaiting media decryption cleanly).
- **Media pipeline (`js/infrastructure/media-pipeline.js`):** `createOpfsBackend()`, `pickSupportedAudioMime()` (Opus/WebM → MP4/AAC iOS Safari fallback), `transcodeImage()` (`createImageBitmap` + Canvas resize, thumbnail, automatic EXIF/GPS strip), and `shouldPauseAmbient()`.
- **Lazy pack engine (`js/domain/pack-manifest.js`, `js/infrastructure/pack-loader.js`):** Pure locale fallback chain (`requested → lang → en`), manifest validator, and `lifeos-packs-v1` CacheStorage loader with SHA-256 integrity verification (strictly outside `sw.js` precache).
- **Unified chat audio adapter (`js/ui/chat/media-audio-adapter.js`, `js/ui/chat.js`):** Injected into `createChatShell({ audioStore })` (keeping `chat/core/` host-app-free). Routes Coach/Friend/Pet voice notes through `getMedia()` (`byOwnerKey` multiEntry index), releases owners safely via `releaseMediaOwner()`, preserves `durationSec`/`label`, enforces fail-closed Vault locking, and encrypts clips with `vault.getVaultKey()` when Vault is enabled.
- **Port & types:** `getMedia()` / `media` adapter (including `releaseMediaOwner`, `sealAllPrivateMedia`, `unsealAllPrivateMedia`) and `vault.getVaultKey()` / `vault.vaultOffAsync()` registered in `js/application/ports.js`; `MediaRef`, `MediaKind`, `MediaRecord`, `MediaGcPlan` defined in `types/domain.d.ts`.
- **Binary media archive (`js/infrastructure/media-archive.js`):** Zero-dependency `LOSM1` length-prefixed container (`exportMediaArchive`, `readMediaArchiveManifest`, `importMediaArchive`) using raw Blob slicing (no base64 inflation), lossless encrypted-blob passthrough (`getRawMediaBlob` / `putRawEncryptedMedia`), strict bounds checks, and SHA-256 verification on import.
- **Unit tests:** `tests/media-and-packs.test.js` covers `media-refs`, `media-store` crypto/hash, owner-set ref-counting, downgrade protection, Vault seal/unseal migration, `media-pipeline` MIME negotiation, `pack-manifest`, `pack-loader` SHA-256 + cache hit, `media-audio-adapter` Vault fail-closed behavior, and `media-archive` `LOSM1` round-trip + tamper rejection.

### Remaining Implementation Phases
1. **Quota meter & idle GC UI:** Display storage usage by slice (`Palace`, `Voice`, `Garden`, `Other`) using `navigator.storage.estimate()` + `computeStorageBreakdown()`; run `planMediaGc()` on idle or manual click.
2. **Migrate `js/domain/sample/` & `js/domain/dialogue/` to lazy packs:** Convert `loadSampleData()` to dynamic import and move locale/transcript JSON into `packs/` served by `pack-loader.js`.
3. **Wire archive & cloud blob sync UI:**
   - JSON export (`exportJson()`) exports tiny `MediaRef` IDs/metadata only.
   - Connect Settings → Backup to `exportMediaArchive()` / `importMediaArchive()` for full local ownership.
   - QR/LAN sync transfers metadata/hashes only; LAN HTTP/WebRTC pulls missing hashes lazily.
   - Opt-in cloud backup uploads content-addressed encrypted blobs (`PUT /blobs/{hash}`) with deduplication.

---

## Part B — Samples, Multi-Locale Transcripts & Offline Intelligence Packs

### Audit Findings (2026-12-26)
- `js/domain/sample/` is already **56.2 KB** across 4 JS files and was statically imported by `js/ui/main.js` even though it has zero startup side effects. (Removed the dead eager import from `main.js`; kept `SAMPLE_BUILDERS` intact for `tools/check-sample.mjs`.)
- `js/domain/dialogue/` is **20.4 KB** across 6 JS files of English-only scripts.
- As **multiple languages, locales (`bn`, `bn-roman`, `en`, `hi`, `ar`), companion transcripts, and offline intelligence models** are added, keeping them inside `js/domain/*.js` + `sw.js` precache would push cold boot into multiple megabytes.

### Target Pack Taxonomy (Stored Outside `sw.js` Precache)

| Pack Category | Example Path / Key | Cache / Store | Loaded When |
|---|---|---|---|
| **Core rules & thin English fallback** | `js/domain/*` | `sw.js` precache (small!) | App boot |
| **Sample datasets** | `packs/samples/{locale}.json` | Dynamic `import()` / `fetch` on click | User clicks "Load sample data" (dev/demo only) |
| **Locale UI strings & templates** | `packs/locales/{lang}.json` | `lifeos-packs-v1` CacheStorage | User selects language/locale |
| **Companion transcripts & vignettes** | `packs/transcripts/{lang}/{persona}.json` | `lifeos-packs-v1` CacheStorage | Mentor/friend/pet unlocked or opened |
| **Offline intelligence / intent packs** | `packs/intel/{lang}/v1.json` | `lifeos-packs-v1` CacheStorage / OPFS | User enables offline companion pack |
| **Static pet / garden visual & audio packs** | `packs/media/{theme}/` | `lifeos-packs-v1` CacheStorage | Theme/pet selected |
| **Local AI model weights** (optional) | WebGPU / Transformers.js / GGUF | OPFS only (never `sw.js`, never IDB) | Explicit user download with size warning |

### Invariants for Future Content Growth
1. **Logic vs. Data split:** `js/domain/` holds **pure interpreters** (dialogue selector, template interpolator, locale fallback chain `requested → lang → en`, rule matcher). Content arrays move into versioned JSON packs under `packs/` (or `assets/packs/`).
2. **Sample coverage stays verified:** When migrating `js/domain/sample/` to lazy JSON/dynamic imports, keep a tiny manifest test (`tools/check-sample.mjs`) so every slice in `DOMAIN_SLICES` / `FEATURE_SLICES` stays covered without statically importing samples into cold boot.
3. **Graceful offline fallback:** Never break core tracking if a locale, transcript, or offline model pack is missing or evicted — fall back cleanly to the minimal built-in English strings.
4. **Explicit download UX:** Show pack byte size, version, SHA-256 integrity hash, and a **Delete pack** button in Settings → Storage.
5. **Reuses existing ADR 0008 direction:** Aligns directly with `PKG-CHAT-002` (*downloadable central and locale intelligence packs when mature*) in `docs/roadmap/catalog/packages.yml`.
