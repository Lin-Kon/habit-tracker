import test from "node:test";
import assert from "node:assert/strict";
import { rankHomeUtilities } from "#domain/home-logic.js";

test("sleep active always ranks first", () => {
    const order = rankHomeUtilities({
        nowMinutes: 14 * 60, // 2:00 PM
        sleepStart: "01:00",
        sleepEnd: "09:00",
        sleepActive: true,
        focusActive: true,
        pomoOn: true,
        moodOpen: true,
        voiceSupported: true,
    });
    assert.equal(order[0], "sleep");
});

test("sleep rises to first right before sleeptime across midnight", () => {
    const order = rankHomeUtilities({
        nowMinutes: 23 * 60 + 30, // 11:30 PM (90 min before 01:00)
        sleepStart: "01:00",
        sleepEnd: "09:00",
        hasMoodToday: false,
        voiceSupported: true,
    });
    assert.equal(order[0], "sleep");
    assert.equal(order[order.length - 1], "explore");
    assert.equal(order[order.length - 2], "voice");
});

test("sleep rises to first right before an evening bedtime", () => {
    const order = rankHomeUtilities({
        nowMinutes: 22 * 60, // 10:00 PM (60 min before 23:00)
        sleepStart: "23:00",
        sleepEnd: "07:00",
        hasMoodToday: true,
    });
    assert.equal(order[0], "sleep");
});

test("morning promotes mood check-in over sleep", () => {
    const order = rankHomeUtilities({
        nowMinutes: 9 * 60 + 30, // 9:30 AM (30 min after 09:00 wake)
        sleepStart: "01:00",
        sleepEnd: "09:00",
        hasMoodToday: false,
    });
    assert.equal(order[0], "mood");
    assert.ok(order.indexOf("sleep") > order.indexOf("focus"));
});

test("midday with mood logged prioritizes focus and pomo", () => {
    const order = rankHomeUtilities({
        nowMinutes: 14 * 60,
        sleepStart: "01:00",
        sleepEnd: "09:00",
        hasMoodToday: true,
        voiceSupported: true,
    });
    assert.deepEqual(order.slice(0, 4), ["focus", "pomo", "mood", "sleep"]);
    assert.deepEqual(order.slice(4), ["voice", "explore"]);
});

test("active focus and pomo jump ahead of idle toggles", () => {
    const order = rankHomeUtilities({
        nowMinutes: 22 * 60 + 30,
        sleepStart: "23:00",
        sleepEnd: "07:00",
        focusActive: true,
        pomoOn: true,
        hasMoodToday: true,
    });
    assert.deepEqual(order.slice(0, 3), ["focus", "pomo", "sleep"]);
});

test("omits voice when unsupported", () => {
    const order = rankHomeUtilities({
        nowMinutes: 14 * 60,
        voiceSupported: false,
    });
    assert.equal(order.includes("voice"), false);
    assert.equal(order.includes("explore"), true);
});
