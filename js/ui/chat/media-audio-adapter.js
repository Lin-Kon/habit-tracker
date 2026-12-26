/* media-audio-adapter.js: Host adapter bridging chat/core/'s `audioStore` interface
   onto the unified, content-addressed `media-store` (OPFS/IDB + Vault AES-GCM-256).
   Keeps js/ui/chat/core/ completely free of host-app imports. */

import { getMedia, getVault } from "#application/ports.js";

const OWNER_SLICE = "chatAudio";
const MAX_CLIPS_PER_TARGET = 20;

export function createMediaAudioStore() {
    async function saveClip(targetKey, clip) {
        if (!clip?.blob) { return null; }
        const vault = getVault();
        const encrypt = Boolean(vault?.vaultOn?.());
        if (encrypt && vault?.vaultLocked?.()) {
            return null;
        }
        const cryptoKey = encrypt ? (vault?.getVaultKey?.() || null) : null;
        if (encrypt && !cryptoKey) {
            return null;
        }
        const media = getMedia();
        const rec = await media.putMedia(clip.blob, {
            kind: "audio",
            mime: clip.mimeType || clip.blob.type || "audio/webm",
            ownerSlice: OWNER_SLICE,
            ownerId: String(targetKey || ""),
            label: clip.label || "Voice message",
            durationSec: Number(clip.durationSec) || 1,
            createdAt: clip.createdAt || new Date().toISOString(),
        }, { encrypt, cryptoKey });
        if (!rec) { return null; }
        return {
            id: rec.id,
            targetKey,
            blob: clip.blob,
            mimeType: rec.mime,
            durationSec: rec.durationSec || Number(clip.durationSec) || 1,
            label: rec.label || clip.label || "Voice message",
            createdAt: rec.createdAt,
            encrypted: Boolean(rec.encrypted),
        };
    }

    async function loadClips(targetKey) {
        const media = getMedia();
        const vault = getVault();
        const cryptoKey = vault?.isVaultUnlocked?.() ? (vault?.getVaultKey?.() || null) : null;
        const rows = await media.listMediaByOwner(OWNER_SLICE, String(targetKey || ""));
        if (!Array.isArray(rows) || !rows.length) { return []; }
        const recent = rows
            .slice()
            .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0))
            .slice(-MAX_CLIPS_PER_TARGET);
        const out = [];
        for (const rec of recent) {
            const loaded = await media.getMediaBlob(rec.id, { cryptoKey });
            if (!loaded || loaded.locked || !loaded.blob) { continue; }
            out.push({
                id: rec.id,
                targetKey,
                blob: loaded.blob,
                mimeType: rec.mime || loaded.blob.type || "audio/webm",
                durationSec: Number(rec.durationSec) || 1,
                label: rec.label || "Voice message",
                createdAt: rec.createdAt,
                encrypted: Boolean(rec.encrypted),
            });
        }
        return out;
    }

    async function clearTarget(targetKey) {
        const media = getMedia();
        const ownerId = String(targetKey || "");
        const rows = await media.listMediaByOwner(OWNER_SLICE, ownerId);
        for (const rec of (rows || [])) {
            if (typeof media.releaseMediaOwner === "function") {
                await media.releaseMediaOwner(rec.id, OWNER_SLICE, ownerId);
            } else {
                await media.deleteMedia(rec.id);
            }
        }
    }

    return { saveClip, loadClips, clearTarget };
}
