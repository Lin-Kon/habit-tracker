import { test } from "node:test";
import assert from "node:assert/strict";
import { reset, H } from "./helpers.js";
import { onSave, persist, save, setPersistence } from "#domain/core.js";
import { state } from "#domain/state.js";

test("before any storage is plugged in, saving writes nothing and does not fail", () => {
    reset({ habits: [H({ id: "a" })] });
    assert.doesNotThrow(() => persist());
});

test("saving hands the whole data to the plugged-in storage, then runs the save hooks", () => {
    reset({ habits: [H({ id: "a" })] });
    const order = [], got = [];
    setPersistence(snapshot => { order.push("stored"); got.push(snapshot); });
    onSave(() => order.push("hook"));
    save();
    assert.deepEqual(order, ["stored", "hook"]);
    assert.equal(got[0].v, 8);
    assert.equal(got[0].habits, state.habits);
    assert.equal(got[0].settings, state.settings);
    assert.equal(got[0].cats, state.cats);
    setPersistence(() => { });
});

function createFakeIdb() {
    const rows = new Map();
    const ops = { puts: [], deletes: [], txCount: 0 };
    const clone = val => (val === undefined ? undefined : JSON.parse(JSON.stringify(val)));
    const db = {
        createObjectStore() { return {}; },
        transaction(_store, _mode) {
            ops.txCount += 1;
            const pending = [];
            const tx = {
                oncomplete: null,
                onerror: null,
                onabort: null,
                error: null,
                objectStore() {
                    return {
                        get(k) {
                            const req = { result: undefined, onsuccess: null };
                            pending.push(() => {
                                req.result = rows.has(k) ? clone(rows.get(k)) : undefined;
                                if (req.onsuccess) { req.onsuccess(); }
                            });
                            return req;
                        },
                        put(v, k) {
                            ops.puts.push(k);
                            pending.push(() => { rows.set(k, clone(v)); });
                        },
                        delete(k) {
                            ops.deletes.push(k);
                            pending.push(() => { rows.delete(k); });
                        }
                    };
                }
            };
            queueMicrotask(() => {
                for (const run of pending) { run(); }
                if (tx.oncomplete) { tx.oncomplete(); }
            });
            return tx;
        }
    };
    const indexedDB = {
        open() {
            const req = { result: db, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
            queueMicrotask(() => {
                if (req.onupgradeneeded) { req.onupgradeneeded(); }
                if (req.onsuccess) { req.onsuccess(); }
            });
            return req;
        }
    };
    return { indexedDB, rows, ops };
}

function createFakeLocalStorage(initial = {}) {
    const data = new Map(Object.entries(initial));
    return {
        data,
        getItem: k => (data.has(k) ? data.get(k) : null),
        setItem: (k, v) => { data.set(k, String(v)); },
        removeItem: k => { data.delete(k); }
    };
}

async function withStorageEnv({ indexedDB, localStorage }, fn) {
    const prevSelf = Object.getOwnPropertyDescriptor(globalThis, "self");
    const prevIdb = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    const prevLs = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "self", { value: { indexedDB }, configurable: true, writable: true });
    Object.defineProperty(globalThis, "indexedDB", { value: indexedDB, configurable: true, writable: true });
    Object.defineProperty(globalThis, "localStorage", { value: localStorage, configurable: true, writable: true });
    try {
        return await fn();
    } finally {
        if (prevSelf) { Object.defineProperty(globalThis, "self", prevSelf); } else { delete globalThis.self; }
        if (prevIdb) { Object.defineProperty(globalThis, "indexedDB", prevIdb); } else { delete globalThis.indexedDB; }
        if (prevLs) { Object.defineProperty(globalThis, "localStorage", prevLs); } else { delete globalThis.localStorage; }
    }
}

async function importFreshStore(tag) {
    const url = new URL(`../js/infrastructure/store.js?test=${tag}-${Date.now()}`, import.meta.url);
    return import(url.href);
}

test("idbWriteSlices writes only changed slices, skips unchanged commits, and deletes removed slices", async () => {
    const fake = createFakeIdb();
    const ls = createFakeLocalStorage();
    await withStorageEnv({ indexedDB: fake.indexedDB, localStorage: ls }, async () => {
        const store = await importFreshStore("write-slices");
        const habit = H({ id: "h1" });
        const initial = { v: 8, habits: [habit], settings: { theme: "dark" }, logs: { "2026-12-01": 1 } };
        await store.idbWriteSlices(initial);
        assert.deepEqual(
            fake.ops.puts.sort(),
            ["state:__manifest", "state:habits", "state:logs", "state:settings"]
        );
        assert.equal(fake.rows.get("state:__manifest").v, 8);
        assert.deepEqual(fake.rows.get("state:__manifest").keys, ["habits", "settings", "logs"]);
        assert.equal(fake.rows.get("state:__manifest").rev, 1);

        // Unchanged commit should not open a write transaction or put any keys.
        fake.ops.puts.length = 0;
        fake.ops.deletes.length = 0;
        const txBefore = fake.ops.txCount;
        await store.idbWriteSlices({ v: 8, habits: [{ ...habit }], settings: { theme: "dark" }, logs: { "2026-12-01": 1 } });
        assert.equal(fake.ops.txCount, txBefore);
        assert.deepEqual(fake.ops.puts, []);
        assert.deepEqual(fake.ops.deletes, []);

        // Changing one slice and removing another should only put the changed slice + manifest and delete the removed slice.
        await store.idbWriteSlices({ v: 8, habits: [{ ...habit }], settings: { theme: "light" } });
        assert.deepEqual(fake.ops.puts.sort(), ["state:__manifest", "state:settings"]);
        assert.deepEqual(fake.ops.deletes, ["state:logs"]);
        assert.equal(fake.rows.has("state:logs"), false);
        assert.equal(fake.rows.get("state:__manifest").v, 8);
        assert.deepEqual(fake.rows.get("state:__manifest").keys, ["habits", "settings"]);
        assert.equal(fake.rows.get("state:__manifest").rev, 2);
    });
});

test("idbReadSlices reconstructs state from manifest and seeds dirty tracking", async () => {
    const fake = createFakeIdb();
    const ls = createFakeLocalStorage();
    fake.rows.set("state:__manifest", { v: 7, keys: ["habits", "settings"] });
    fake.rows.set("state:habits", [H({ id: "h2" })]);
    fake.rows.set("state:settings", { theme: "auto" });

    await withStorageEnv({ indexedDB: fake.indexedDB, localStorage: ls }, async () => {
        const store = await importFreshStore("read-slices");
        const loaded = await store.idbReadSlices();
        assert.equal(loaded.v, 7);
        assert.deepEqual(loaded.habits.map(h => h.id), ["h2"]);
        assert.deepEqual(loaded.settings, { theme: "auto" });

        // Re-writing the exact reconstructed state should skip all puts because lastSliceJson was seeded.
        fake.ops.puts.length = 0;
        const txBefore = fake.ops.txCount;
        await store.idbWriteSlices(loaded);
        assert.equal(fake.ops.txCount, txBefore);
        assert.deepEqual(fake.ops.puts, []);
    });
});

test("loadStored migrates legacy single-row state into slices without deleting the legacy row", async () => {
    const fake = createFakeIdb();
    const ls = createFakeLocalStorage();
    const legacy = { v: 7, habits: [H({ id: "legacy1" })], settings: { theme: "dark" } };
    fake.rows.set("state", legacy);

    await withStorageEnv({ indexedDB: fake.indexedDB, localStorage: ls }, async () => {
        const store = await importFreshStore("migrate-legacy");
        const loaded = await store.loadStored();
        assert.equal(loaded.v, 8);
        assert.equal(loaded.habits[0].id, "legacy1");
        assert.equal(fake.rows.has("state"), true);
        assert.equal(fake.rows.has("state:__manifest"), true);
        assert.equal(fake.rows.get("state:habits")[0].id, "legacy1");
        assert.equal(store.getStoreStatus().storeMode, "idb");
    });
});

test("loadStored falls back to localStorage and records storeErr when IndexedDB is unavailable", async () => {
    const fallbackState = { v: 7, habits: [H({ id: "ls1" })], settings: { theme: "light" } };
    const ls = createFakeLocalStorage({ "habit-tracker-v1": JSON.stringify(fallbackState) });

    await withStorageEnv({ indexedDB: undefined, localStorage: ls }, async () => {
        const store = await importFreshStore("fallback-ls");
        const loaded = await store.loadStored();
        assert.equal(loaded.habits[0].id, "ls1");
        const status = store.getStoreStatus();
        assert.equal(status.storeMode, "local");
        assert.match(status.storeErr, /IndexedDB is not available/i);
    });
});

test("store exposes flushStore and onExternalStoreWrite for cross-tab write notices", async () => {
    const channels = [];
    const prevBC = Object.getOwnPropertyDescriptor(globalThis, "BroadcastChannel");
    class FakeBroadcastChannel {
        constructor(name) {
            this.name = name;
            this.onmessage = null;
            channels.push(this);
        }
        postMessage(data) {
            for (const ch of channels) {
                if (ch.name === this.name && ch.onmessage) {
                    ch.onmessage({ data });
                }
            }
        }
    }
    Object.defineProperty(globalThis, "BroadcastChannel", { value: FakeBroadcastChannel, configurable: true, writable: true });
    try {
        const store = await importFreshStore("broadcast-write");
        const events = [];
        const off = store.onExternalStoreWrite(msg => events.push(msg));
        assert.equal(typeof store.flushStore, "function");
        await store.flushStore();

        const otherTab = new FakeBroadcastChannel(store.STORE_CHANNEL_NAME);
        otherTab.postMessage({ type: "store-write", sender: "other-tab", at: 123, changed: ["habits"], removed: [] });
        assert.equal(events.length, 1);
        assert.deepEqual(events[0].changed, ["habits"]);

        off();
        otherTab.postMessage({ type: "store-write", sender: "other-tab", at: 456, changed: ["plan"], removed: [] });
        assert.equal(events.length, 1);
    } finally {
        if (prevBC) { Object.defineProperty(globalThis, "BroadcastChannel", prevBC); } else { delete globalThis.BroadcastChannel; }
    }
});

test("idbWriteSlices detects concurrent external writes, preserves disjoint keys, and reports overlap", async () => {
    const fake = createFakeIdb();
    const ls = createFakeLocalStorage();
    await withStorageEnv({ indexedDB: fake.indexedDB, localStorage: ls }, async () => {
        const store = await importFreshStore("conflict-guard");
        await store.idbWriteSlices({ v: 7, habits: [H({ id: "h1" })], settings: { theme: "light" } });
        assert.equal(store.getStoreRev(), 1);

        // Simulate another tab writing a newer revision touching "tasks" and "settings".
        fake.rows.set("state:tasks", [{ id: "t_remote" }]);
        fake.rows.set("state:__manifest", {
            v: 7,
            rev: 5,
            keys: ["habits", "settings", "tasks"],
            lastChanged: ["tasks", "settings"],
            writer: "other-tab-id",
        });

        const conflicts = [];
        const off = store.onStoreConflict(c => conflicts.push(c));
        const res = await store.idbWriteSlices({ v: 7, habits: [H({ id: "h1" })], settings: { theme: "dark" } });
        off();

        assert.equal(res.wrote, true);
        assert.equal(res.rev, 6);
        assert.equal(conflicts.length, 1);
        assert.equal(conflicts[0].localRev, 1);
        assert.equal(conflicts[0].remoteRev, 5);
        assert.deepEqual(conflicts[0].overlap, ["settings"]);
        // Disjoint slice added by the other tab MUST remain in manifest.
        assert.ok(fake.rows.get("state:__manifest").keys.includes("tasks"));
        assert.equal(fake.rows.has("state:tasks"), true);
        assert.equal(store.hasPendingWrites(), false);

        // idbReadChangedSlices loads only requested keys and advances local revision cache.
        fake.rows.set("state:tasks", [{ id: "t_remote_v2" }]);
        fake.rows.set("state:__manifest", { v: 7, rev: 9, keys: ["habits", "settings", "tasks"], lastChanged: ["tasks"], writer: "other" });
        const reloaded = await store.idbReadChangedSlices(["tasks"]);
        assert.equal(reloaded.rev, 9);
        assert.deepEqual(Object.keys(reloaded.slices), ["tasks"]);
        assert.deepEqual(reloaded.slices.tasks, [{ id: "t_remote_v2" }]);
        assert.equal(store.getStoreRev(), 9);
    });
});

test("idbWriteSlices dirty-slice tracking skips JSON.stringify on untouched slices", async () => {
    const fake = createFakeIdb();
    const ls = createFakeLocalStorage();
    await withStorageEnv({ indexedDB: fake.indexedDB, localStorage: ls }, async () => {
        const store = await importFreshStore("dirty-slices");
        const base = { v: 8, habits: [H({ id: "h1" })], settings: { theme: "dark" }, logs: { "2026-12-01": 1 } };
        await store.idbWriteSlices(base);

        // Replace untouched slices with throwing toJSON() traps: if JSON.stringify touches them, the test fails.
        const untouchedLogs = {
            toJSON() { throw new Error("untouched logs slice should not be stringified"); },
        };
        const untouchedHabits = {
            toJSON() { throw new Error("untouched habits slice should not be stringified"); },
        };

        // Mark only settings dirty and write.
        fake.ops.puts.length = 0;
        store.markSlicesDirty("settings");
        assert.deepEqual(store.getPendingDirtySlices(), ["settings"]);
        const res = await store.idbWriteSlices({ v: 8, habits: untouchedHabits, settings: { theme: "light" }, logs: untouchedLogs });
        assert.equal(res.wrote, true);
        assert.deepEqual(fake.ops.puts.sort(), ["state:__manifest", "state:settings"]);
        assert.deepEqual(store.getPendingDirtySlices(), []);
        assert.deepEqual(fake.rows.get("state:__manifest").keys.sort(), ["habits", "logs", "settings"]);

        // Explicit dirtyKeys detects newly added and removed slices without touching existing ones.
        fake.ops.puts.length = 0;
        fake.ops.deletes.length = 0;
        const res2 = await store.idbWriteSlices({ v: 8, habits: untouchedHabits, settings: { theme: "light" }, tasks: [{ id: "t1" }] }, []);
        assert.equal(res2.wrote, true);
        assert.deepEqual(fake.ops.puts.sort(), ["state:__manifest", "state:tasks"]);
        assert.deepEqual(fake.ops.deletes, ["state:logs"]);
    });
});
