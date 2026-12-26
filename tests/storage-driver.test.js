import test from "node:test";
import assert from "node:assert/strict";
import { STATE_VERSION, ui } from "#domain/state.js";
import {
    createMemoryStorageDriver,
    flushStore,
    getStorageDriver,
    getStoreMode,
    idbDriver,
    loadStored,
    persistState,
    setStorageDriver,
    storageLabel,
} from "#infrastructure/store.js";

test("idbDriver implements the StorageDriver interface", () => {
    assert.equal(idbDriver.id, "idb");
    assert.equal(typeof idbDriver.label, "string");
    assert.equal(typeof idbDriver.readAll, "function");
    assert.equal(typeof idbDriver.readChanged, "function");
    assert.equal(typeof idbDriver.writeState, "function");
});

test("createMemoryStorageDriver supports dirty-slice writes, removals, and readChanged", async () => {
    const driver = createMemoryStorageDriver({ v: STATE_VERSION, habits: [{ id: "a" }], tasks: [] });
    assert.equal((await driver.readAll()).habits.length, 1);

    const noOp = await driver.writeState({ v: STATE_VERSION, habits: [{ id: "a" }], tasks: [] });
    assert.equal(noOp.wrote, false);

    const updated = await driver.writeState({ v: STATE_VERSION, habits: [{ id: "a" }, { id: "b" }] });
    assert.equal(updated.wrote, true);
    assert.ok(updated.rev > noOp.rev);

    const partial = await driver.readChanged(["habits", "tasks"]);
    assert.equal(partial.rev, updated.rev);
    assert.equal(partial.slices.habits.length, 2);
    assert.equal("tasks" in partial.slices, false);
});

test("setStorageDriver swaps and resets the active driver cleanly", async () => {
    const prevReady = ui.storeReady;
    const mem = createMemoryStorageDriver();
    try {
        setStorageDriver(mem);
        assert.equal(getStorageDriver(), mem);
        assert.equal(getStoreMode(), "memory");
        assert.equal(storageLabel(), "In-memory storage");

        assert.equal(await loadStored(), null);

        ui.storeReady = true;
        persistState({ v: STATE_VERSION, habits: [{ id: "h1", name: "Read" }] });
        await flushStore();

        const loaded = await loadStored();
        assert.equal(loaded.habits.length, 1);
        assert.equal(loaded.habits[0].name, "Read");
    } finally {
        ui.storeReady = prevReady;
        setStorageDriver(null);
    }
    assert.equal(getStorageDriver(), idbDriver);
    assert.equal(getStoreMode(), "idb");
});

test("setStorageDriver rejects invalid drivers and resets on null", () => {
    assert.throws(() => setStorageDriver({ id: "bad" }), TypeError);
    assert.doesNotThrow(() => setStorageDriver(null));
    assert.equal(getStorageDriver(), idbDriver);
});
