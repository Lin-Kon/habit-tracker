import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { state } from "#domain/state.js";
import { TODAY } from "#domain/time-math.js";
import { cancelSleep, deleteSleepLog, isLikelyBedtime, resetSleepStart, shiftSleepStart, startSleep, wakeSleep } from "#application/home-commands.js";

describe("sleep session commands", () => {
    beforeEach(() => {
        state.settings.sleep = { start: "01:00", end: "09:00", on: true, active: null, activeKind: null, inBedAt: null, log: {}, naps: {} };
    });

    it("detects likely bedtime relative to scheduled sleep start", () => {
        assert.equal(isLikelyBedtime(new Date(2027, 0, 1, 0, 30), "01:00"), true);
        assert.equal(isLikelyBedtime(new Date(2027, 0, 1, 2, 0), "01:00"), true);
        assert.equal(isLikelyBedtime(new Date(2027, 0, 1, 14, 0), "01:00"), false);
    });

    it("keeps naps separate from night sleep log", () => {
        const t = TODAY();
        const nightStart = new Date(2027, 0, 1, 1, 0).getTime();
        const nightEnd = new Date(2027, 0, 1, 8, 0).getTime();
        startSleep({ kind: "night", startedAt: nightStart });
        const r1 = wakeSleep({ endAt: nightEnd, quality: 4 });
        assert.equal(r1.woke, true);
        assert.equal(r1.kind, "night");
        assert.equal(r1.quality, 4);
        assert.equal(state.settings.sleep.log[t].mins, 420);
        assert.equal(state.settings.sleep.log[t].quality, 4);

        const napStart = new Date(2027, 0, 1, 14, 0).getTime();
        const napEnd = new Date(2027, 0, 1, 14, 30).getTime();
        startSleep({ kind: "nap", startedAt: napStart });
        const r2 = wakeSleep({ endAt: napEnd });
        assert.equal(r2.kind, "nap");
        assert.equal(state.settings.sleep.log[t].mins, 420);
        assert.equal(state.settings.sleep.naps[t].length, 1);
        assert.equal(state.settings.sleep.naps[t][0].mins, 30);
    });

    it("merges split night sleep stretches instead of overwriting", () => {
        const t = TODAY();
        const s1 = new Date(2027, 0, 1, 1, 0).getTime();
        const e1 = new Date(2027, 0, 1, 4, 0).getTime();
        startSleep({ kind: "night", startedAt: s1 });
        wakeSleep({ endAt: e1 });

        const s2 = new Date(2027, 0, 1, 4, 30).getTime();
        const e2 = new Date(2027, 0, 1, 8, 0).getTime();
        startSleep({ kind: "night", startedAt: s2 });
        const r2 = wakeSleep({ endAt: e2, quality: 5 });

        assert.equal(r2.merged, true);
        assert.equal(state.settings.sleep.log[t].mins, 390);
        assert.equal(state.settings.sleep.log[t].segments.length, 2);
        assert.equal(state.settings.sleep.log[t].quality, 5);
    });

    it("tracks sleep latency when start is shifted or reset and clamps to now", () => {
        const t = TODAY();
        const inBed = new Date(2027, 0, 1, 1, 0).getTime();
        const nowTs = inBed + 50 * 60000;
        startSleep({ kind: "night", startedAt: inBed });

        const sh1 = shiftSleepStart(30, nowTs);
        assert.equal(sh1.ok, true);
        assert.equal(sh1.clamped, false);
        assert.equal(sh1.active, inBed + 30 * 60000);

        // Shifting +60m from +30m would exceed nowTs, so it clamps cleanly.
        const sh2 = shiftSleepStart(60, nowTs);
        assert.equal(sh2.clamped, true);
        assert.equal(sh2.active, nowTs);

        const rs = resetSleepStart(nowTs + 10 * 60000);
        assert.equal(rs.ok, true);
        assert.equal(rs.inBedAt, inBed);

        const wake = wakeSleep({ endAt: nowTs + 7 * 3600000 });
        assert.equal(wake.latencyMins, 60);
        assert.equal(state.settings.sleep.log[t].latencyMins, 60);
    });

    it("discards short or canceled sessions and deletes saved sleep logs", () => {
        const t = TODAY();
        const s = new Date(2027, 0, 1, 1, 0).getTime();
        startSleep({ kind: "night", startedAt: s });
        const d = wakeSleep({ endAt: s + 120000, discardShort: true });
        assert.equal(d.discarded, true);
        assert.equal(state.settings.sleep.active, null);
        assert.equal(state.settings.sleep.log[t], undefined);

        startSleep({ kind: "night", startedAt: s });
        wakeSleep({ endAt: s + 3600000 });
        assert.equal(deleteSleepLog(t), true);
        assert.equal(state.settings.sleep.log[t], undefined);
        assert.equal(deleteSleepLog(t), false);

        startSleep({ kind: "nap", startedAt: s });
        const c = cancelSleep();
        assert.equal(c.canceled, true);
        assert.equal(state.settings.sleep.active, null);
        assert.equal(state.settings.sleep.naps[t], undefined);
    });
});
