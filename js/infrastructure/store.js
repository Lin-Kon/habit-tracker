import { STATE_VERSION, ui } from "#domain/state.js";
import { migrateState } from "#domain/core.js";
import { clearDirtySlices, consumeDirtySet, getPendingDirtySlices, markSlicesDirty, resolveDirtySet, snapshotSlices, toDirtySet } from "./store-dirty.js";
export { clearDirtySlices, getPendingDirtySlices, markSlicesDirty };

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

/** True when one or more queued or coalesced IndexedDB/localStorage writes are still in flight. */
export function hasPendingWrites() {
    return coalesceDirty || pendingWrites > 0;
}

/** Current monotonic manifest revision known to this tab. */
export function getStoreRev() {
    return lastKnownRev;
}

/** Flush any coalesced write and wait for all queued IndexedDB/localStorage writes to settle. */
export function flushStore() {
    flushCoalescedWrite();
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

export async function idbWriteSlices(state, dirtyKeys = null) {
    const consumedDirty = resolveDirtySet(dirtyKeys, lastSliceJson.size > 0);
    const allKeys = state && typeof state === "object" ? Object.keys(state).filter(k => k !== "v") : [];
    const allKeySet = new Set(allKeys);
    const nextMap = snapshotSlices(state, consumedDirty, lastSliceJson);
    const changed = [];
    for (const [k, json] of nextMap) { if (lastSliceJson.get(k) !== json) { changed.push(k); } }
    const removed = [];
    for (const k of lastSliceJson.keys()) { if (!allKeySet.has(k)) { removed.push(k); } }
    if (!changed.length && !removed.length && lastSliceJson.size > 0) {
        consumeDirtySet(consumedDirty);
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
                const mergedKeys = new Set([...remoteKeys, ...allKeys]);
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
            t.oncomplete = () => res(undefined);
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
        consumeDirtySet(consumedDirty);
        broadcastWrite(changed, removed);
        if (conflict) {
            for (const fn of conflictListeners) {
                try { fn(conflict); } catch { /* listener errors must not break storage */ }
            }
        }
        return { wrote: true, rev: nextRev, conflict };
    });
}

/**
 * @typedef {Object} StorageDriver
 * @property {string} id
 * @property {string} label
 * @property {() => Promise<Record<string, any> | null>} readAll
 * @property {(keys?: string[]) => Promise<{ rev: number, slices: Record<string, any> }>} readChanged
 * @property {(state: Record<string, any>, dirtyKeys?: Iterable<string> | null) => Promise<{ wrote: boolean, rev: number, conflict: any }>} writeState
 * @property {() => Promise<void> | void} [close]
 */

/** Default per-slice IndexedDB storage driver. @type {StorageDriver} */
export const idbDriver = {
    id: "idb",
    label: "IndexedDB (this browser)",
    readAll: () => idbReadSlices(),
    readChanged: (keys = []) => idbReadChangedSlices(keys),
    writeState: (state, dirtyKeys = null) => idbWriteSlices(state, dirtyKeys),
    close: () => closeStoreChannel(),
};

let activeDriver = idbDriver;

function assertValidDriver(driver) {
    if (!driver || typeof driver !== "object") {
        throw new TypeError("Storage driver must be an object");
    }
    for (const fn of ["readAll", "readChanged", "writeState"]) {
        if (typeof driver[fn] !== "function") {
            throw new TypeError(`Storage driver missing required method: ${fn}`);
        }
    }
    if (!driver.id || typeof driver.id !== "string") {
        throw new TypeError("Storage driver must declare a non-empty string id");
    }
}

/**
 * Swap the active storage driver (e.g. a future OPFS + SQLite WASM driver or test double).
 * Pass null/undefined to reset back to the default per-slice IndexedDB driver.
 * @param {StorageDriver | null | undefined} driver
 * @returns {StorageDriver}
 */
export function setStorageDriver(driver) {
    if (driver == null) {
        activeDriver = idbDriver;
        storeMode = idbDriver.id;
        storeErr = "";
        lastKnownRev = 0;
        return activeDriver;
    }
    assertValidDriver(driver);
    activeDriver = driver;
    storeMode = driver.id;
    storeErr = "";
    lastKnownRev = 0;
    return activeDriver;
}

/** Return the currently active storage driver. @returns {StorageDriver} */
export function getStorageDriver() {
    return activeDriver;
}

/**
 * Create an in-memory StorageDriver implementing the same per-slice revision contract.
 * Useful for driver contract tests, SSR/Node runs, and dry-run migrations.
 * @param {Record<string, any> | null} [initialState]
 * @returns {StorageDriver}
 */
export function createMemoryStorageDriver(initialState = null) {
    const slices = new Map();
    const jsonMap = new Map();
    let rev = 0;
    let version = STATE_VERSION;

    if (initialState && typeof initialState === "object") {
        version = initialState.v || STATE_VERSION;
        for (const k of Object.keys(initialState)) {
            if (k === "v") { continue; }
            const json = JSON.stringify(initialState[k]);
            jsonMap.set(k, json);
            slices.set(k, JSON.parse(json));
        }
        rev = 1;
    }

    return {
        id: "memory",
        label: "In-memory storage",
        async readAll() {
            if (!rev && !slices.size) { return null; }
            const out = { v: version };
            for (const [k, v] of slices) {
                out[k] = JSON.parse(JSON.stringify(v));
            }
            return out;
        },
        async readChanged(keys = []) {
            const cleanKeys = [...new Set((Array.isArray(keys) ? keys : []).filter(k => typeof k === "string" && k && k !== "v"))];
            const out = {};
            for (const k of cleanKeys) {
                if (slices.has(k)) {
                    out[k] = JSON.parse(JSON.stringify(slices.get(k)));
                }
            }
            return { rev, slices: out };
        },
        async writeState(state, dirtyKeys = null) {
            const allKeys = state && typeof state === "object" ? Object.keys(state).filter(k => k !== "v") : [];
            const allKeySet = new Set(allKeys);
            const next = snapshotSlices(state, toDirtySet(dirtyKeys), jsonMap);
            const changed = [];
            for (const [k, json] of next) { if (jsonMap.get(k) !== json) { changed.push(k); } }
            const removed = [];
            for (const k of jsonMap.keys()) { if (!allKeySet.has(k)) { removed.push(k); } }
            if (!changed.length && !removed.length && jsonMap.size > 0) {
                return { wrote: false, rev, conflict: null };
            }
            if (state && typeof state === "object" && state.v) {
                version = state.v;
            }
            for (const k of changed) {
                const json = next.get(k);
                jsonMap.set(k, json);
                slices.set(k, JSON.parse(json));
            }
            for (const k of removed) {
                jsonMap.delete(k);
                slices.delete(k);
            }
            rev += 1;
            return { wrote: true, rev, conflict: null };
        },
        close() {},
    };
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
    if (activeDriver !== idbDriver) {
        try {
            const data = await activeDriver.readAll();
            if (!data) { return null; }
            if (!data.v || data.v < STATE_VERSION) {
                const migrated = migrateState(data);
                const res = await activeDriver.writeState(migrated);
                lastKnownRev = Number(res?.rev) || lastKnownRev;
                return migrated;
            }
            return data;
        }
        catch (e) {
            storeMode = "local";
            storeErr = String((e && e.message) || e);
            try {
                const raw = localStorage.getItem(KEY);
                return raw ? migrateState(JSON.parse(raw)) : null;
            }
            catch {
                return null;
            }
        }
    }
    try {
        const sliced = await idbDriver.readAll();
        if (sliced) {
            if (!sliced.v || sliced.v < STATE_VERSION) {
                const migrated = migrateState(sliced);
                await idbDriver.writeState(migrated);
                return migrated;
            }
            return sliced;
        }
        const cur = await idbRead();
        if (cur) {
            const migrated = (!cur.v || cur.v < STATE_VERSION) ? migrateState(cur) : cur;
            await idbDriver.writeState(migrated);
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
        await idbDriver.writeState(migrated);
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
let lastPersistedState = null;
let flushListenersBound = false;
let coalesceTimer = null;
let coalesceDirty = false;
const WRITE_COALESCE_MS = 100;

function enqueueStoreWrite(state) {
    coalesceDirty = false;
    pendingWrites += 1;
    storeChain = storeChain.then(async () => {
        if (storeMode === activeDriver.id) {
            await activeDriver.writeState(state)
                .then(res => {
                    if (res && typeof res.rev === "number") { lastKnownRev = Math.max(lastKnownRev, res.rev); }
                    return res;
                })
                .catch(e => {
                    storeMode = "local";
                    storeErr = String((e && e.message) || e);
                    localWrite(state);
                });
            return;
        }
        localWrite(state);
    }).finally(() => {
        pendingWrites = Math.max(0, pendingWrites - 1);
    });
}

function flushCoalescedWrite() {
    if (coalesceTimer !== null) {
        clearTimeout(coalesceTimer);
        coalesceTimer = null;
    }
    if (coalesceDirty && lastPersistedState) {
        enqueueStoreWrite(lastPersistedState);
    }
}

function flushPendingWrites() {
    flushCoalescedWrite();
    if (pendingWrites > 0 && lastPersistedState) {
        try { localWrite(lastPersistedState); }
        catch { /* ignore quota or private-mode errors during unload */ }
    }
}

function ensureFlushListeners() {
    if (flushListenersBound || typeof window === "undefined") { return; }
    flushListenersBound = true;
    window.addEventListener("pagehide", flushPendingWrites);
    if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "hidden") { flushPendingWrites(); }
        });
    }
}

/* Coalesce rapid commits into a single dirty-slice serialization pass; flush immediately on unload. */
export function persistState(state, dirtyKeys = null) {
    if (!ui.storeReady)
        {return;}
    if (dirtyKeys != null) { markSlicesDirty(dirtyKeys); }
    ensureFlushListeners();
    lastPersistedState = state;
    coalesceDirty = true;
    if (coalesceTimer !== null) {
        clearTimeout(coalesceTimer);
    }
    coalesceTimer = setTimeout(() => {
        coalesceTimer = null;
        if (coalesceDirty && lastPersistedState) {
            enqueueStoreWrite(lastPersistedState);
        }
    }, WRITE_COALESCE_MS);
}
export function askPersistent() {
    try {
        if (navigator.storage && navigator.storage.persist)
            {navigator.storage.persist();}
    }
    catch (e) { }
}
export const storageLabel = () => (storeMode === activeDriver.id && activeDriver.label)
    ? activeDriver.label
    : "Older browser storage (fallback)";

export const getStoreMode = () => storeMode;
export const getStoreErr = () => storeErr;
export const getStoreStatus = () => ({ storeMode, storeErr });
