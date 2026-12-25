/* chat-audio-store.js: zero-dependency IndexedDB store for small recorded voice note clips.
   Gracefully degrades to no-op in non-browser / restricted environments. */

const DB_NAME = "cchat-audio-v1";
const STORE_NAME = "clips";
const MAX_CLIPS_PER_TARGET = 20;

function openDb() {
    if (typeof indexedDB === "undefined") { return Promise.resolve(null); }
    return new Promise(resolve => {
        try {
            const req = indexedDB.open(DB_NAME, 1);
            req.addEventListener("upgradeneeded", () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: "id" });
                }
            });
            req.addEventListener("success", () => resolve(req.result));
            req.addEventListener("error", () => resolve(null));
        } catch {
            resolve(null);
        }
    });
}

export function createAudioStore() {
    async function saveClip(targetKey, clip) {
        const db = await openDb();
        if (!db || !clip?.blob) { return null; }
        const id = `${targetKey}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
        const record = {
            id,
            targetKey,
            blob: clip.blob,
            mimeType: clip.mimeType || "audio/webm",
            durationSec: Number(clip.durationSec) || 1,
            label: clip.label || "Voice message",
            createdAt: clip.createdAt || new Date().toISOString(),
        };
        return new Promise(resolve => {
            try {
                const tx = db.transaction(STORE_NAME, "readwrite");
                tx.objectStore(STORE_NAME).put(record);
                tx.addEventListener("complete", () => { db.close(); resolve(record); });
                tx.addEventListener("error", () => { db.close(); resolve(null); });
            } catch {
                db.close();
                resolve(null);
            }
        });
    }

    async function loadClips(targetKey) {
        const db = await openDb();
        if (!db) { return []; }
        return new Promise(resolve => {
            try {
                const tx = db.transaction(STORE_NAME, "readonly");
                const req = tx.objectStore(STORE_NAME).getAll();
                req.addEventListener("success", () => {
                    db.close();
                    const all = (req.result || [])
                        .filter(r => r.targetKey === targetKey)
                        .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0))
                        .slice(-MAX_CLIPS_PER_TARGET);
                    resolve(all);
                });
                req.addEventListener("error", () => { db.close(); resolve([]); });
            } catch {
                db.close();
                resolve([]);
            }
        });
    }

    async function clearTarget(targetKey) {
        const db = await openDb();
        if (!db) { return; }
        return new Promise(resolve => {
            try {
                const tx = db.transaction(STORE_NAME, "readwrite");
                const store = tx.objectStore(STORE_NAME);
                const req = store.getAllKeys();
                req.addEventListener("success", () => {
                    for (const key of (req.result || [])) {
                        if (String(key).startsWith(`${targetKey}:`)) { store.delete(key); }
                    }
                });
                tx.addEventListener("complete", () => { db.close(); resolve(); });
                tx.addEventListener("error", () => { db.close(); resolve(); });
            } catch {
                db.close();
                resolve();
            }
        });
    }

    return { saveClip, loadClips, clearTarget };
}
