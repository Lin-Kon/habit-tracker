// What the calendar shows: which habits a scope covers, how rows group, and the state of a week cell.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";

const DAY = "2026-11-16", FUTURE = "2026-11-20";

test("the combined scope covers every habit except groups", () => {
    reset({ habits: [H({ id: "g", name: "Group", type: "group" }), H({ id: "k", name: "Kid", parent: "g" }), H({ id: "s", name: "Solo" })] });
    ev(`ui.calScope = "all"`);
    const S = JSON.parse(ev("JSON.stringify(calInfo())"));
    assert.deepEqual(S.L.map(x => x.id).sort(), ["k", "s"]);
});

test("a category scope covers that category's habits and names it", () => {
    reset({ habits: [H({ id: "a", name: "A", cat: "health" }), H({ id: "b", name: "B", cat: "study" })] });
    ev(`ui.calScope = "c:health"`);
    const S = JSON.parse(ev("JSON.stringify(calInfo())"));
    assert.deepEqual(S.L.map(x => x.id), ["a"]);
    assert.equal(S.c.id, "health");
});

test("rows group a group's children together, and standalone habits on their own", () => {
    reset({
        habits: [
            H({ id: "g", name: "Group", type: "group", cat: "study" }),
            H({ id: "k1", name: "K1", cat: "study", parent: "g" }),
            H({ id: "k2", name: "K2", cat: "study", parent: "g" }),
            H({ id: "s", name: "Solo", cat: "study" }),
        ],
    });
    ev(`ui.calScope = "all"`);
    const rows = JSON.parse(ev("JSON.stringify(calRows(calInfo(), () => true))"));
    const study = rows.find(r => r.c.id === "study");
    assert.deepEqual(study.items.map(i => [i.g ? i.g.id : null, i.list.map(x => x.id)]), [["g", ["k1", "k2"]], [null, ["s"]]]);
});

test("a day in the future is marked as future; a skipped day is marked as skipped and off", () => {
    reset({ habits: [H({ id: "a", name: "A", skip: { [DAY]: 1 } })] });
    const skipped = JSON.parse(ev(`JSON.stringify(cellState(state.habits[0], "${DAY}"))`));
    assert.equal(skipped.skip, true);
    assert.equal(skipped.off, true);
    const future = JSON.parse(ev(`JSON.stringify(cellState(state.habits[0], "${FUTURE}"))`));
    assert.equal(future.fut, true);
});

test("a done day is marked done, not partly done", () => {
    reset({ habits: [H({ id: "a", name: "A", done: { [DAY]: 1 } })] });
    const s = JSON.parse(ev(`JSON.stringify(cellState(state.habits[0], "${DAY}"))`));
    assert.equal(s.ok, true);
    assert.equal(s.part, false);
});
