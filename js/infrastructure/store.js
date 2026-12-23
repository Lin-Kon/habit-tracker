import { STATE_VERSION, ui } from "#domain/state.js";
import { migrateState } from "#domain/core.js";

export const KEY = "habit-tracker-v1";
/* store.js: saves app data in IndexedDB using per-slice rows so small commits do not rewrite
   years of untouched logs and reflections. Reads legacy single-row ("state") and localStorage
   entries automatically on first run without deleting the old backup. */
export const DB_NAME = "lifeos", DB_STORE = "kv", DB_ROW = "state";
export const MANIFEST_ROW = "state:__manifest", SLICE_PREFIX = "state:";
export let storeDB = null, storeChain = Promise.resolve(), storeMode = "idb", storeErr = "";
const lastSliceJson = new Map();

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
        return;
    }
    const manifest = { v: (state && state.v) || STATE_VERSION, keys: [...nextMap.keys()] };
    const db = await openStoreDB();
    await new Promise((res, rej) => {
        const t = db.transaction(DB_STORE, "readwrite"), st = t.objectStore(DB_STORE);
        for (const k of changed) {
            st.put(state[k], SLICE_PREFIX + k);
        }
        for (const k of removed) {
            st.delete(SLICE_PREFIX + k);
        }
        st.put(manifest, MANIFEST_ROW);
        t.oncomplete = () => res();
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error("transaction aborted"));
    });
    lastSliceJson.clear();
    for (const [k, json] of nextMap) {
        lastSliceJson.set(k, json);
    }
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
    storeChain = storeChain.then(() => {
        if (storeMode === "idb")
            {return idbWriteSlices(state).catch(e => { storeMode = "local"; storeErr = String((e && e.message) || e); localWrite(state); });}
        localWrite(state);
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
