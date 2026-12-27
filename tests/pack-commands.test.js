import { test } from "node:test";
import assert from "node:assert/strict";
import {
    loadDialoguePackWithFallback,
    loadSamplePackWithFallback,
} from "../js/application/pack-commands.js";

test("loadSamplePackWithFallback returns loaded pack data when available", async () => {
    const media = {
        loadPackById: async (id) => ({
            ok: true,
            source: "cache",
            manifest: { id },
            data: { friends: [{ id: "cached-mira" }] },
        }),
    };
    const res = await loadSamplePackWithFallback("sample-social", { media });
    assert.equal(res.ok, true);
    assert.equal(res.source, "cache");
    assert.deepEqual(res.data, { friends: [{ id: "cached-mira" }] });
});

test("loadSamplePackWithFallback falls back to bundled JS builders when offline or failing", async () => {
    const offlineMedia = {
        loadPackById: async () => ({ ok: false, offline: true, error: "offline" }),
    };
    const res = await loadSamplePackWithFallback("sample-social", { media: offlineMedia });
    assert.equal(res.ok, true);
    assert.equal(res.source, "fallback");
    assert.equal(res.fallbackReason, "offline");
    assert.ok(Array.isArray(res.data.friends) && res.data.friends.length > 0);
    assert.ok(Array.isArray(res.data.friendMessages));
    assert.ok(res.data.garden);

    const throwingMedia = {
        loadPackById: async () => { throw new Error("boom"); },
    };
    const res2 = await loadSamplePackWithFallback("sample-palace", { media: throwingMedia });
    assert.equal(res2.ok, true);
    assert.equal(res2.source, "fallback");
    assert.equal(res2.fallbackReason, "boom");
    assert.ok(Array.isArray(res2.data.memoryPalaces) && res2.data.memoryPalaces.length > 0);
});

test("loadDialoguePackWithFallback supports friend and pet packs with fallback", async () => {
    const media = {
        loadPackById: async () => ({ ok: false, error: "not cached" }),
    };
    const friend = await loadDialoguePackWithFallback("locale-friend-dialogue", { media });
    assert.equal(friend.ok, true);
    assert.equal(friend.source, "fallback");
    assert.ok(friend.data.styleTips);
    assert.ok(friend.data.styleGreetings);
    assert.ok(friend.data.intentReplies);
    assert.ok(friend.data.recommendations);

    const cat = await loadDialoguePackWithFallback("locale-pet-cat", { media });
    assert.equal(cat.ok, true);
    assert.equal(cat.source, "fallback");
    assert.equal(cat.data.profile.name, "Tom");
    assert.ok(Array.isArray(cat.data.proactiveLines));
});

test("loadSamplePackWithFallback and loadDialoguePackWithFallback fail cleanly for unknown IDs", async () => {
    const media = {
        loadPackById: async (id) => ({ ok: false, error: `Pack not found in catalog: ${id}` }),
    };
    const unknownSample = await loadSamplePackWithFallback("sample-unknown", { media });
    assert.equal(unknownSample.ok, false);
    assert.match(unknownSample.error, /not found/i);

    const unknownDialogue = await loadDialoguePackWithFallback("locale-unknown", { media: {} });
    assert.equal(unknownDialogue.ok, false);
    assert.match(unknownDialogue.error, /Unknown pack id/i);
});
