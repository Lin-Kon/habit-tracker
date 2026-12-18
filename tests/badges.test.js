import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";
import { checkBadges, onBadgesUnlocked } from "#domain/badges.js";
import { state } from "#domain/state.js";

const told = [];
onBadgesUnlocked(fresh => told.push(fresh.map(b => b.id)));
const today = () => ev("TODAY()");
function oneCheckIn() { reset({ habits: [H({ id: "a", done: { [today()]: 1 } })] }); state.settings.badges = {}; told.length = 0; }

test("a newly earned badge is recorded with today's date and announced to the listeners once", () => {
    oneCheckIn();
    checkBadges(false);
    assert.equal(state.settings.badges.v1, today());
    assert.deepEqual(told, [["v1"]]);
    checkBadges(false);
    assert.equal(told.length, 1, "a badge already earned is not announced again");
});

test("when quiet (as at startup) the badge is still recorded, but nobody is told", () => {
    oneCheckIn();
    checkBadges(true);
    assert.equal(state.settings.badges.v1, today());
    assert.deepEqual(told, []);
});
