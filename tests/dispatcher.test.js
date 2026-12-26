import { test } from "node:test";
import assert from "node:assert/strict";
import { migrateState, norm, onSave, persist, setPersistence } from "#domain/core.js";
import { STATE_VERSION, state } from "#domain/state.js";
import { dispatch, emitEvent, hasCommand, listCommands, onEvent, registerCommand, resetDispatcher } from "#application/dispatcher.js";
import { registerAllCommands } from "#application/register-commands.js";
import { reset } from "./helpers.js";

test("migrateState hoists v6 domain slices out of settings into top-level state", () => {
    const legacy = {
        v: 6,
        habits: [{ id: "h1", name: "Run" }],
        cats: [{ id: "c1", name: "Health", color: "#000000" }],
        settings: {
            weekStart: 1,
            coachOn: false,
            badges: { streak7: "2026-01-07" },
            plan: { m_walk: "skip" },
            reflections: { "2026-W01": "Good week" },
            rough: { "2026-01-02": 1 },
            rest: { "2026-01-03": ["h1"] },
            adjLog: [{ id: "a1", delta: 5 }],
            periods: [{ id: "p1", name: "Morning" }],
            profile: { name: "Sam" },
        },
    };

    const migrated = migrateState(legacy);
    assert.equal(migrated.v, STATE_VERSION);
    assert.deepEqual(migrated.badges, { streak7: "2026-01-07" });
    assert.deepEqual(migrated.plan, { m_walk: "skip" });
    assert.deepEqual(migrated.reflections, { "2026-W01": "Good week" });
    assert.deepEqual(migrated.rough, { "2026-01-02": 1 });
    assert.deepEqual(migrated.rest, { "2026-01-03": ["h1"] });
    assert.deepEqual(migrated.adjLog, [{ id: "a1", delta: 5 }]);
    assert.deepEqual(migrated.periods, [{ id: "p1", name: "Morning" }]);
    assert.deepEqual(migrated.profile, { name: "Sam" });

    assert.equal(migrated.settings.weekStart, 1);
    assert.equal(migrated.settings.coachOn, false);
    for (const key of ["badges", "plan", "reflections", "rough", "rest", "adjLog", "periods", "profile"]) {
        assert.equal(key in migrated.settings, false);
    }

    // Idempotent when called a second time
    assert.deepEqual(migrateState(migrated), migrated);
});

test("norm hoists stray legacy slices left on state.settings and snapshots top-level slices", () => {
    reset();
    state.settings.badges = { b1: "2026-01-01" };
    state.settings.profile = { name: "Legacy" };
    norm();
    assert.deepEqual(state.badges, { b1: "2026-01-01" });
    assert.deepEqual(state.profile, { name: "Legacy" });
    assert.equal("badges" in state.settings, false);
    assert.equal("profile" in state.settings, false);

    let captured = null;
    setPersistence(snap => { captured = snap; });
    persist();
    assert.equal(captured.v, STATE_VERSION);
    assert.deepEqual(captured.badges, { b1: "2026-01-01" });
    assert.deepEqual(captured.profile, { name: "Legacy" });
    setPersistence(() => { });
});

test("dispatcher validates, executes, emits events, and commits in order", () => {
    resetDispatcher();
    const order = [];
    setPersistence(() => order.push("persist"));
    onSave(() => order.push("saveHook"));

    const unsubEvent = onEvent("habit/created", ev => order.push(`event:${ev.type}:${ev.data.id}`));
    const unsubWild = onEvent("*", ev => order.push(`wild:${ev.type}`));

    registerCommand("habits/create", (payload, ctx) => {
        order.push("handler");
        ctx.emit("habit/created", { id: payload.id });
        return { ok: true, id: payload.id };
    }, {
        validate: payload => (!payload || !payload.id ? "id is required" : null),
    });

    assert.equal(hasCommand("habits/create"), true);
    assert.deepEqual(listCommands(), ["habits/create"]);

    const bad = dispatch("habits/create", {});
    assert.equal(bad.ok, false);
    assert.equal(bad.error, "id is required");
    assert.deepEqual(order, []);

    const good = dispatch("habits/create", { id: "h42" });
    assert.equal(good.ok, true);
    assert.equal(good.id, "h42");
    assert.equal(good.events.length, 1);
    assert.deepEqual(order, [
        "handler",
        "persist",
        "saveHook",
        "event:habit/created:h42",
        "wild:habit/created",
    ]);

    unsubEvent();
    unsubWild();
    setPersistence(() => { });
    resetDispatcher();
});

test("dispatcher handles unknown commands, rejected results, and skipCommit", () => {
    resetDispatcher();
    let persisted = 0;
    setPersistence(() => { persisted++; });

    const unknown = dispatch("nope/missing");
    assert.equal(unknown.ok, false);
    assert.match(unknown.error, /Unknown command/);
    assert.equal(persisted, 0);

    registerCommand("items/fail", () => ({ ok: false, error: "blocked" }));
    const failed = dispatch("items/fail");
    assert.equal(failed.ok, false);
    assert.equal(failed.error, "blocked");
    assert.equal(persisted, 0);

    registerCommand("items/read", () => ({ ok: true, skipCommit: true, value: 9 }));
    const read = dispatch("items/read");
    assert.equal(read.ok, true);
    assert.equal(read.value, 9);
    assert.equal(persisted, 0);

    let seen = null;
    const unsub = onEvent("custom/ping", ev => { seen = ev; });
    emitEvent({ type: "custom/ping", data: 123 });
    assert.equal(seen.data, 123);
    assert.ok(seen.at);
    unsub();

    setPersistence(() => { });
    resetDispatcher();
});

test("registerAllCommands exposes both Life OS and legacy command modules", () => {
    resetDispatcher();
    registerAllCommands();
    for (const name of ["mood/log", "habits/add", "log/toggleDone", "goals/add", "home/setRoughDay", "timer/startMain", "settings/toggleCoach"]) {
        assert.equal(hasCommand(name), true, `expected command ${name} to be registered`);
    }
    resetDispatcher();
});

test("dispatcher skips synchronous commit for async Promise-returning handlers", async () => {
    resetDispatcher();
    let persisted = 0;
    let emitted = 0;
    setPersistence(() => { persisted++; });
    const unsub = onEvent("async/done", () => { emitted++; });

    registerCommand("async/job", async (_payload, ctx) => {
        ctx.emit("async/done", {});
        await Promise.resolve();
        return { ok: true, value: 42 };
    });

    const res = dispatch("async/job");
    assert.equal(res.ok, true);
    assert.equal(typeof res.result.then, "function");
    assert.equal(persisted, 0);
    assert.equal(emitted, 0);

    const resolved = await res.result;
    assert.equal(resolved.value, 42);
    unsub();
    setPersistence(() => { });
    resetDispatcher();
});
