import test from "node:test";
import assert from "node:assert/strict";
import {
    compareHlc,
    createHlc,
    mergeEntityCollections,
    mergeEntityLww,
    packHlc,
    receiveHlc,
    tickHlc,
    unpackHlc,
} from "#domain/hlc.js";

test("packHlc and unpackHlc round-trip and preserve lexicographical order", () => {
    const a = createHlc("devA", 1000);
    const b = tickHlc(a, 1000);
    const c = tickHlc(b, 2000);

    assert.deepEqual(unpackHlc(packHlc(b)), b);
    assert.ok(packHlc(a) < packHlc(b));
    assert.ok(packHlc(b) < packHlc(c));
    assert.equal(compareHlc(packHlc(a), packHlc(b)), -1);
    assert.equal(compareHlc(packHlc(c), packHlc(b)), 1);
    assert.equal(compareHlc(packHlc(b), packHlc(b)), 0);
});

test("receiveHlc merges ahead remote clock and rejects extreme future drift", () => {
    const local = createHlc("devA", 1000);
    const remoteAhead = { ts: 5000, lc: 3, node: "devB" };
    const merged = receiveHlc(local, remoteAhead, 1000);
    assert.deepEqual(merged, { ts: 5000, lc: 4, node: "devA" });

    const farFuture = { ts: 1000 + 48 * 60 * 60 * 1000, lc: 0, node: "devC" };
    const guarded = receiveHlc(local, farFuture, 1000);
    assert.deepEqual(guarded, { ts: 1000, lc: 1, node: "devA" });
});

test("mergeEntityLww keeps newer HLC and favors tombstone on exact tie", () => {
    const older = { id: "t1", hlc: packHlc({ ts: 1000, lc: 0, node: "a" }), data: { title: "Old" } };
    const newer = { id: "t1", hlc: packHlc({ ts: 1000, lc: 1, node: "b" }), data: { title: "New" } };
    assert.equal(mergeEntityLww(older, newer), newer);
    assert.equal(mergeEntityLww(newer, older), newer);

    const tieAlive = { id: "t2", hlc: packHlc({ ts: 2000, lc: 0, node: "a" }), data: { title: "Alive" } };
    const tieTomb = { id: "t2", hlc: packHlc({ ts: 2000, lc: 0, node: "a" }), deleted: true };
    assert.equal(mergeEntityLww(tieAlive, tieTomb), tieTomb);
});

test("mergeEntityCollections merges disjoint and overlapping entities deterministically", () => {
    const local = [
        { id: "k1", hlc: packHlc({ ts: 100, lc: 0, node: "a" }), data: { title: "Local old" } },
        { id: "k2", hlc: packHlc({ ts: 200, lc: 0, node: "a" }), data: { title: "Only local" } },
    ];
    const remote = [
        { id: "k1", hlc: packHlc({ ts: 150, lc: 0, node: "b" }), data: { title: "Remote newer" } },
        { id: "k3", hlc: packHlc({ ts: 120, lc: 0, node: "b" }), deleted: true },
    ];
    const merged = mergeEntityCollections(local, remote);
    const byId = new Map(merged.map(r => [r.id, r]));
    assert.equal(byId.size, 3);
    assert.equal(byId.get("k1").data.title, "Remote newer");
    assert.equal(byId.get("k2").data.title, "Only local");
    assert.equal(byId.get("k3").deleted, true);
});
