import { STATE_VERSION, ui } from "#domain/state.js";
import { migrateState } from "#domain/core.js";

export const KEY = "habit-tracker-v1";
/* store.js: saves app data in IndexedDB using per-slice rows so small commits do not rewrite
   years of untouched logs and reflections. Reads legacy single-row ("state") and localStorage
   entries automatically on first run without deleting the old backup. */
export const DB_NAME = "lifeos", DB_STORE = "kv", DB_ROW = "state";
export const MANIFEST_ROW = "state:__manifest", SLICE_PREFIX = "state:";
export const STORE_CHANNEL_NAME = "lifeos-store";
const STORE_LOCK_NAME = "lifeos-idb-write";
export let storeDB = null, storeChain = Promise.resolve(), storeMode = "idb", storeErr = "";
const lastSliceJson = new Map();
let lastKnownRev = 0;
let pendingWrites = 0;
const tabId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const externalWriteListeners = [];
const conflictListeners = [];
let storeChannel = null;

function ensureStoreChannel() {
    if (storeChannel || typeof BroadcastChannel !== "function") { return storeChannel; }
    try {
        storeChannel = new BroadcastChannel(STORE_CHANNEL_NAME);
        // Allow Node.js test processes to exit cleanly without manual channel teardown.
        if (typeof storeChannel.unref === "function") { storeChannel.unref(); }
        storeChannel.onmessage = ev => {
            const msg = ev && ev.data;
            if (!msg || msg.sender === tabId || msg.type !== "store-write") { return; }
            for (const fn of externalWriteListeners) {
                try { fn(msg); } catch { /* listener errors must not break storage */ }
            }
        };
    } catch {
        storeChannel = null;
    }
    return storeChannel;
}

/** Close the cross-tab BroadcastChannel if open (mainly for test teardown). */
export function closeStoreChannel() {
    if (storeChannel) {
        try { storeChannel.close(); } catch { /* ignore */ }
        storeChannel = null;
    }
}

function broadcastWrite(changedKeys, removedKeys) {
    const ch = ensureStoreChannel();
    if (!ch) { return; }
    try {
        ch.postMessage({ type: "store-write", sender: tabId, at: Date.now(), changed: changedKeys, removed: removedKeys });
    } catch { /* ignore closed/unsupported channel */ }
}

/** Subscribe to writes committed by another browser tab. Returns an unsubscribe function. */
export function onExternalStoreWrite(fn) {
    if (typeof fn !== "function") { return () => {}; }
    ensureStoreChannel();
    externalWriteListeners.push(fn);
    return () => {
        const idx = externalWriteListeners.indexOf(fn);
        if (idx >= 0) { externalWriteListeners.splice(idx, 1); }
    };
}

/** Subscribe to concurrent cross-tab write conflicts detected during save. */
export function onStoreConflict(fn) {
    if (typeof fn !== "function") { return () => {}; }
    conflictListeners.push(fn);
    return () => {
        const idx = conflictListeners.indexOf(fn);
        if (idx >= 0) { conflictListeners.splice(idx, 1); }
    };
}

/** True when one or more queued IndexedDB/localStorage writes are still in flight. */
export function hasPendingWrites() {
    return pendingWrites > 0;
}

/** Current monotonic manifest revision known to this tab. */
export function getStoreRev() {
    return lastKnownRev;
}

/** Wait for all queued IndexedDB/localStorage writes to settle. */
export function flushStore() {
    return storeChain;
}

function withWriteLock(fn) {
    const locks = typeof navigator !== "undefined" ? navigator.locks : null;
    if (locks && typeof locks.request === "function") {
        return locks.request(STORE_LOCK_NAME, fn);
    }
    return fn();
}

export function openStoreDB() {
    if (storeDB)
        {return storeDB;}
    storeDB = new Promise((res, rej) => {
        if (!self.indexedDB)
            {return rej(new Error("IndexedDB is not available"));}
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(DB_STORE);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error || new Error("IndexedDB open failed"));
        r.onblocked = () => rej(new Error("IndexedDB is blocked"));
    });
    storeDB.catch(() => { storeDB = null; });
    return storeDB;
}
export function idbRequest(mode, fn) {
    return openStoreDB().then(db => new Promise((res, rej) => {
        const t = db.transaction(DB_STORE, mode), st = t.objectStore(DB_STORE);
        let out = null;
        const q = fn(st);
        if (q)
            {q.onsuccess = () => { out = q.result; };}
        t.oncomplete = () => res(out);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error("transaction aborted"));
    }));
}
export const kvGet = k => idbRequest("readonly", st => st.get(k));
export const kvPut = (k, v) => idbRequest("readwrite", st => { st.put(v, k); return null; });
export const idbRead = () => kvGet(DB_ROW);
export const idbWrite = obj => kvPut(DB_ROW, obj);

function snapshotSlices(state) {
    const out = new Map();
    if (!state || typeof state !== "object") { return out; }
    for (const k of Object.keys(state)) {
        if (k === "v") { continue; }
        out.set(k, JSON.stringify(state[k]));
    }
    return out;
}

export async function idbReadSlices() {
    const manifest = await kvGet(MANIFEST_ROW);
    if (!manifest || !Array.isArray(manifest.keys)) { return null; }
    const db = await openStoreDB();
    return new Promise((res, rej) => {
        const t = db.transaction(DB_STORE, "readonly"), st = t.objectStore(DB_STORE);
        const rebuilt = { v: manifest.v || STATE_VERSION };
        for (const k of manifest.keys) {
            const q = st.get(SLICE_PREFIX + k);
            q.onsuccess = () => {
                if (q.result !== undefined) { rebuilt[k] = q.result; }
            };
        }
        t.oncomplete = () => {
            lastKnownRev = Number(manifest.rev) || 0;
            lastSliceJson.clear();
            for (const [k, json] of snapshotSlices(rebuilt)) {
                lastSliceJson.set(k, json);
            }
            res(rebuilt);
        };
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error("transaction aborted"));
    });
}

/**
 * Read only the specified slice keys plus manifest revision in a single readonly transaction.
 * Used for non-destructive cross-tab reconciliation without reloading unchanged multi-year slices.
 */
export async function idbReadChangedSlices(keys = []) {
    const cleanKeys = [...new Set((Array.isArray(keys) ? keys : []).filter(k => typeof k === "string" && k && k !== "v"))];
    const db = await openStoreDB();
    return new Promise((res, rej) => {
        const t = db.transaction(DB_STORE, "readonly"), st = t.objectStore(DB_STORE);
        const slices = {};
        let remoteRev = lastKnownRev;
        const mq = st.get(MANIFEST_ROW);
        mq.onsuccess = () => {
            if (mq.result && typeof mq.result === "object") {
                remoteRev = Math.max(remoteRev, Number(mq.result.rev) || 0);
            }
        };
        for (const k of cleanKeys) {
            const q = st.get(SLICE_PREFIX + k);
            q.onsuccess = () => {
                if (q.result !== undefined) { slices[k] = q.result; }
            };
        }
        t.oncomplete = () => {
            lastKnownRev = remoteRev;
            for (const k of cleanKeys) {
                if (Object.hasOwn(slices, k)) {
                    lastSliceJson.set(k, JSON.stringify(slices[k]));
                } else {
                    lastSliceJson.delete(k);
                }
            }
            res({ rev: remoteRev, slices });
        };
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error("transaction aborted"));
    });
}

export async function idbWriteSlices(state) {
    const nextMap = snapshotSlices(state);
    const changed = [];
    for (const [k, json] of nextMap) {
        if (lastSliceJson.get(k) !== json) { changed.push(k); }
    }
    const removed = [];
    for (const k of lastSliceJson.keys()) {
        if (!nextMap.has(k)) { removed.push(k); }
    }
    if (!changed.length && !removed.length && lastSliceJson.size > 0) {
        return { wrote: false, rev: lastKnownRev, conflict: null };
    }
    return withWriteLock(async () => {
        const db = await openStoreDB();
        const prevRev = lastKnownRev;
        let nextRev = prevRev + 1;
        let conflict = null;
        await new Promise((res, rej) => {
            const t = db.transaction(DB_STORE, "readwrite"), st = t.objectStore(DB_STORE);
            const mq = st.get(MANIFEST_ROW);
            mq.onsuccess = () => {
                const remote = mq.result && typeof mq.result === "object" ? mq.result : null;
                const remoteRev = Number(remote?.rev) || 0;
                const remoteKeys = Array.isArray(remote?.keys) ? remote.keys : [];
                const remoteChanged = Array.isArray(remote?.lastChanged) ? remote.lastChanged : [];
                if (remote && remote.writer && remote.writer !== tabId && remoteRev > prevRev) {
                    const overlap = changed.filter(k => remoteChanged.includes(k));
                    conflict = { localRev: prevRev, remoteRev, overlap, changed: [...changed], remoteKeys: [...remoteKeys] };
                }
                nextRev = Math.max(prevRev, remoteRev) + 1;
                // Preserve non-overlapping keys added by another tab so disjoint edits never clobber each other.
                const mergedKeys = new Set([...remoteKeys, ...nextMap.keys()]);
                for (const k of removed) { mergedKeys.delete(k); }
                for (const k of changed) {
                    st.put(state[k], SLICE_PREFIX + k);
                }
                for (const k of removed) {
                    st.delete(SLICE_PREFIX + k);
                }
                st.put({
                    v: (state && state.v) || STATE_VERSION,
                    rev: nextRev,
                    keys: [...mergedKeys],
                    lastChanged: changed,
                    writer: tabId,
                }, MANIFEST_ROW);
            };
            t.oncomplete = () => res();
            t.onerror = () => rej(t.error);
            t.onabort = () => rej(t.error || new Error("transaction aborted"));
        });
        lastKnownRev = nextRev;
        for (const k of removed) { lastSliceJson.delete(k); }
        for (const [k, json] of nextMap) {
            if (changed.includes(k) || !lastSliceJson.has(k)) {
                lastSliceJson.set(k, json);
            }
        }
        broadcastWrite(changed, removed);
        if (conflict) {
            for (const fn of conflictListeners) {
                try { fn(conflict); } catch { /* listener errors must not break storage */ }
            }
        }
        return { wrote: true, rev: nextRev, conflict };
    });
}

export function localWrite(state) {
    try {
        localStorage.setItem(KEY, JSON.stringify(state));
    }
    catch (e) {
        storeErr = "Browser storage is full";
    }
}
/* Returns the saved state (migrated to current schema version), or null when there is none. */
export async function loadStored() {
    try {
        const sliced = await idbReadSlices();
        if (sliced) {
            if (!sliced.v || sliced.v < STATE_VERSION) {
                const migrated = migrateState(sliced);
                await idbWriteSlices(migrated);
                return migrated;
            }
            return sliced;
        }
        const cur = await idbRead();
        if (cur) {
            const migrated = (!cur.v || cur.v < STATE_VERSION) ? migrateState(cur) : cur;
            await idbWriteSlices(migrated);
            return migrated;
        }
        const raw = localStorage.getItem(KEY);
        if (!raw)
            {return null;}
        const old = JSON.parse(raw);
        await idbWrite(old);
        const check = await idbRead();
        if (JSON.stringify(check) !== JSON.stringify(old))
            {throw new Error("copy check failed");}
        const migrated = migrateState(old);
        await idbWriteSlices(migrated);
        localStorage.setItem(KEY + "-migrated", "1");
        return migrated;
    }
    catch (e) {
        storeMode = "local";
        storeErr = String((e && e.message) || e);
        try {
            const raw = localStorage.getItem(KEY);
            return raw ? migrateState(JSON.parse(raw)) : null;
        }
        catch (x) {
            return null;
        }
    }
}
/* Every save queues a dirty-slice write in IndexedDB, so unchanged slices are skipped. */
export function persistState(state) {
    if (!ui.storeReady)
        {return;}
    pendingWrites += 1;
    storeChain = storeChain.then(() => {
        if (storeMode === "idb")
            {return idbWriteSlices(state).catch(e => { storeMode = "local"; storeErr = String((e && e.message) || e); localWrite(state); });}
        localWrite(state);
    }).finally(() => {
        pendingWrites = Math.max(0, pendingWrites - 1);
    });
}
export function askPersistent() {
    try {
        if (navigator.storage && navigator.storage.persist)
            {navigator.storage.persist();}
    }
    catch (e) { }
}
export const storageLabel = () => storeMode === "idb" ? "IndexedDB (this browser)" : "Older browser storage (fallback)";

export const getStoreMode = () => storeMode;
export const getStoreErr = () => storeErr;
export const getStoreStatus = () => ({ storeMode, storeErr });
