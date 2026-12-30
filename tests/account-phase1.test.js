import test from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import {
    defaultAccountState,
    defaultCirclesState,
    normalizeAccountState,
    filterSharedContext
} from "#domain/account-rules.js";
import { getCloudAdapter, registerCloudAdapter, resetCloudAdapter } from "#infrastructure/cloud-adapter.js";
import { dispatch, resetDispatcher } from "#application/dispatcher.js";
import { registerAllCommands } from "#application/register-commands.js";
import { reset } from "./helpers.js";

test("default account state preserves offline zero-server root", () => {
    const acct = defaultAccountState();
    assert.equal(acct.enabled, false);
    assert.equal(acct.backupEnabled, false);
    assert.equal(acct.userId, null);
    assert.deepEqual(acct.shareSlices, {
        habits: true,
        goals: false,
        mood: false,
        reflections: false
    });
    assert.deepEqual(defaultCirclesState(), { members: [], incomingSuggestions: [] });
});

test("filterSharedContext enforces slice toggles and excludes vault-locked reflections", () => {
    const sample = {
        habits: [{ id: "h1", name: "Read" }, { id: "h2", name: "Old", arch: true }],
        goals: [{ id: "g1", title: "Run 5k" }],
        mood: { "2026-12-20": 4 },
        reflections: { "2026-12-20": "Private note" },
        account: normalizeAccountState({
            enabled: true,
            shareSlices: { habits: true, goals: false, mood: true, reflections: true }
        })
    };

    const lockedOut = filterSharedContext(sample, { vaultLocked: true });
    assert.equal(lockedOut.habits.length, 1);
    assert.deepEqual(lockedOut.goals, []);
    assert.deepEqual(lockedOut.mood, { "2026-12-20": 4 });
    assert.deepEqual(lockedOut.reflections, {});

    const unlockedOut = filterSharedContext(sample, { vaultLocked: false });
    assert.deepEqual(unlockedOut.reflections, { "2026-12-20": "Private note" });

    // Canonical settings.goals takes precedence over empty legacy top-level goals array.
    const canonical = filterSharedContext({
        goals: [],
        settings: { goals: [{ id: "g-canon", title: "Canonical goal" }] },
        account: normalizeAccountState({ enabled: true, shareSlices: { goals: true } }),
    });
    assert.deepEqual(canonical.goals, [{ id: "g-canon", title: "Canonical goal" }]);
});

test("dispatcher commands toggle opt-in and share slices while preserving local profile", () => {
    reset();
    state.profile = { name: "Alex", tone: "neutral" };
    resetDispatcher();
    registerAllCommands();

    const optInRes = dispatch("account/setOptIn", { enabled: true });
    assert.equal(optInRes.ok, true);
    assert.equal(state.account.enabled, true);

    const sliceRes = dispatch("account/setShareSlice", { slice: "goals", allowed: true });
    assert.equal(sliceRes.ok, true);
    assert.equal(state.account.shareSlices.goals, true);

    state.account.backupEnabled = true;
    dispatch("account/setOptIn", { enabled: false });
    assert.equal(state.account.enabled, false);
    assert.equal(state.account.backupEnabled, false);
    assert.equal(state.profile.name, "Alex");

    resetDispatcher();
});

test("cloud adapter defaults to offline noop and supports pluggable registration", async () => {
    resetCloudAdapter();
    const noop = getCloudAdapter();
    assert.equal(noop.isConfigured(), false);
    const res = await noop.auth.signIn({ handle: "alex" });
    assert.equal(res.ok, false);
    assert.equal(res.offline, true);

    registerCloudAdapter({
        ...noop,
        id: "test-mock",
        isConfigured: () => true
    });
    assert.equal(getCloudAdapter().id, "test-mock");
    resetCloudAdapter();
});
