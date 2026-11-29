// How the Habits list is organised: sections by category, archived habits, group children, and the order shown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";

const sections = () => JSON.parse(ev("JSON.stringify(habitsGroups(state.habits))"));

test("habits are grouped under their categories, in category order", () => {
    reset({ habits: [H({ id: "a", name: "A", cat: "health" }), H({ id: "b", name: "B", cat: "study" }), H({ id: "c", name: "C", cat: "health" })] });
    const s = sections();
    // default category order: Study comes before Health
    assert.deepEqual(s.map(x => x.key), ["study", "health"]);
    const health = s.find(x => x.key === "health");
    assert.deepEqual(health.items.map(i => i.habit.id), ["a", "c"]);
});

test("a category with no active habit is left out", () => {
    reset({ habits: [H({ id: "a", name: "A", cat: "health", archived: true })] });
    assert.deepEqual(sections().map(x => x.key), ["_arch"]);
});

test("archived habits go to the Archived section, after the categories", () => {
    reset({ habits: [H({ id: "a", name: "A", cat: "study" }), H({ id: "b", name: "B", cat: "study", archived: true })] });
    const s = sections();
    assert.equal(s[s.length - 1].key, "_arch");
    assert.deepEqual(s[s.length - 1].items.map(i => i.habit.id), ["b"]);
});

test("a group carries its children, which follow the group's archived state", () => {
    reset({
        habits: [
            H({ id: "g", name: "Group", type: "group", cat: "study" }),
            H({ id: "k", name: "Kid", type: "yes", cat: "study", parent: "g" }),
            H({ id: "x", name: "Old kid", type: "yes", cat: "study", parent: "g", archived: true }),
        ],
    });
    const [s] = sections();
    assert.deepEqual(s.items[0].kids.map(k => k.id), ["k"]);
});

test("the sort changes only the order shown; manual order is returned as saved", () => {
    reset({ habits: [H({ id: "b", name: "Beta" }), H({ id: "a", name: "Alpha" })] });
    const shown = JSON.parse(ev(`JSON.stringify(habitsOrder(state.habits, { sort: "az" }).map(x => x.id))`));
    assert.deepEqual(shown, ["a", "b"]);
    const saved = JSON.parse(ev(`JSON.stringify(habitsOrder(state.habits, { sort: "manual" }).map(x => x.id))`));
    assert.deepEqual(saved, ["b", "a"]);
});
