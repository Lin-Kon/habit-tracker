import test from "node:test";
import assert from "node:assert/strict";
import {
    createCustomTarget,
    normalizeTarget,
    targetKey,
    computeOverlap,
    createInterval,
    mergeBackgrounds,
    createTimerEngine,
} from "../js/domain/timer-core/timer-core.js";

test("normalizeTarget and targetKey treat targets as opaque snapshots", () => {
    const habit = normalizeTarget({ kind: "habit", id: "h1", label: "Read", color: "moss" });
    assert.deepEqual(habit, { kind: "habit", id: "h1", label: "Read", color: "moss" });
    assert.equal(targetKey(habit), "habit:h1");

    const custom = createCustomTarget("  Laundry   Fold  ");
    assert.equal(custom.kind, "custom");
    assert.equal(custom.id, null);
    assert.equal(custom.label, "Laundry   Fold");
    assert.equal(targetKey(custom), "custom:laundry fold");

    assert.equal(normalizeTarget("  "), null);
    assert.equal(normalizeTarget(null), null);
});

test("background timers start and run concurrently without a main timer", () => {
    let clock = 1_000_000;
    const completed = [];
    const engine = createTimerEngine({
        now: () => clock,
        onSessionComplete: s => completed.push(s),
    });

    const r1 = engine.startBackground({ kind: "task", id: "t1", label: "Wash dishes" });
    assert.equal(r1.status, "started");

    clock += 60_000;
    const r2 = engine.startBackground("Podcast");
    assert.equal(r2.status, "started");
    assert.equal(engine.getSnapshot().main, null);
    assert.equal(engine.getSnapshot().backgrounds.length, 2);

    // Duplicate target is a no-op
    const dup = engine.startBackground({ kind: "task", id: "t1", label: "Wash dishes" });
    assert.equal(dup.status, "already_running");
    assert.equal(dup.slot, "background");

    clock += 60_000;
    const s1 = engine.stopBackground(r1.key);
    assert.equal(s1.secs, 120);
    assert.equal(s1.side, "b");
    assert.equal(engine.getSnapshot().backgrounds.length, 1);
    assert.equal(completed.length, 1);
});

test("promoting a background timer leaves other concurrent background timers running", () => {
    let clock = 2_000_000;
    const engine = createTimerEngine({ now: () => clock });

    const b1 = engine.startBackground({ kind: "task", id: "t1", label: "Research" });
    engine.startBackground({ kind: "custom", label: "Render" });

    clock += 90_000;
    const res = engine.switchBackgroundToMain(b1.key);
    assert.equal(res.promoted.label, "Research");
    assert.equal(engine.getSnapshot().main.target.label, "Research");
    assert.equal(engine.getSnapshot().backgrounds.length, 1);
    assert.equal(engine.getSnapshot().backgrounds[0].target.label, "Render");
});

test("starting main with a running background target promotes it instead of duplicating", () => {
    let clock = 3_000_000;
    const engine = createTimerEngine({ now: () => clock });

    engine.startBackground({ kind: "note", id: "n1", label: "Draft memo" });
    clock += 30_000;
    const res = engine.startMain({ kind: "note", id: "n1", label: "Draft memo" });
    assert.equal(res.status, "promoted");
    assert.equal(engine.getSnapshot().backgrounds.length, 0);
    assert.equal(engine.getSnapshot().main.target.id, "n1");
});

test("Pomodoro endFocus with bgKeep=false pauses all concurrent backgrounds and restores them on next focus", () => {
    let clock = 4_000_000;
    const engine = createTimerEngine({
        now: () => clock,
        initial: { pomo: { on: true, focus: 25, short: 5, long: 15, every: 4, bgKeep: false } },
    });

    engine.startMain({ kind: "habit", id: "h1", label: "Deep work" }, { mode: "pomodoro" });
    engine.startBackground({ kind: "custom", label: "Tea steeping" });
    engine.startBackground({ kind: "task", id: "t2", label: "Download" });

    clock += 25 * 60_000;
    const brk = engine.endFocus();
    assert.equal(brk.minutes, 5);
    assert.equal(engine.getSnapshot().main, null);
    assert.equal(engine.getSnapshot().backgrounds.length, 0);
    assert.equal(engine.getSnapshot().pomo.bgPausedKeys.length, 2);

    clock += 5 * 60_000;
    engine.startMain({ kind: "habit", id: "h1", label: "Deep work" }, { mode: "pomodoro" });
    assert.equal(engine.getSnapshot().backgrounds.length, 2);
    assert.equal(engine.getSnapshot().pomo.bgPausedKeys.length, 0);
});

test("shared rolling adjustment budget works across main and multiple background timers with undo refunds", () => {
    let clock = 5_000_000;
    const engine = createTimerEngine({ now: () => clock });

    engine.startMain({ kind: "habit", id: "h1", label: "Code" });
    const bg = engine.startBackground({ kind: "custom", label: "Music" });

    clock += 40 * 60_000;
    const a1 = engine.adjustTimer("main", 15);
    assert.equal(a1.remaining, 15);

    const a2 = engine.adjustTimer("bg", 10, { key: bg.key });
    assert.equal(a2.remaining, 5);

    // Over remaining 5-min budget
    assert.equal(engine.adjustTimer("bg", 10, { key: bg.key }), false);

    // Undo refunds 10 minutes
    assert.equal(engine.undoTimerAdjust("bg", a2.entryId, 10, { key: bg.key }), true);
    assert.equal(engine.getRemainingAdjBudget(), 15);
});

test("auto-pause warns at limit and caps logged duration after grace period", () => {
    let clock = 6_000_000;
    const completed = [];
    const engine = createTimerEngine({
        now: () => clock,
        initial: { pomo: { autoPause: 2 } },
        onSessionComplete: s => completed.push(s),
    });

    engine.startMain({ kind: "custom", label: "Long session" });
    clock += 2 * 3600_000;
    const warn = engine.checkAutoPause();
    assert.equal(warn.action, "warn");
    assert.equal(warn.hours, 2);

    // Acknowledge resets the 2h countdown
    assert.equal(engine.ackAutoPause("main"), true);
    clock += 30 * 60_000;
    assert.equal(engine.checkAutoPause(), null);

    // Wait full 2h + 15m grace
    clock += 90 * 60_000;
    assert.equal(engine.checkAutoPause().action, "warn");
    clock += 15 * 60_000;
    const paused = engine.checkAutoPause();
    assert.equal(paused.action, "paused");
    assert.equal(engine.getSnapshot().main, null);
    assert.equal(completed.length, 1);
    assert.equal(completed[0].secs, 4 * 3600);
});

test("laps and notes attach to running timers and flow into completed sessions", () => {
    let clock = 7_000_000;
    const completed = [];
    const engine = createTimerEngine({
        now: () => clock,
        onSessionComplete: s => completed.push(s),
    });

    engine.startMain({ kind: "habit", id: "h9", label: "Run" });
    clock += 60_000;
    engine.addLap("main", "km 1");
    engine.addNote("main", "Felt steady");
    clock += 60_000;
    const session = engine.stopMain();
    assert.equal(session.laps.length, 1);
    assert.equal(session.laps[0].elapsedSecs, 60);
    assert.equal(session.notes[0].text, "Felt steady");
    assert.equal(completed[0].notes.length, 1);
});

test("mergeBackgrounds deduplicates by targetKey and keeps the newest timestamp", () => {
    const merged = mergeBackgrounds([
        { key: "old", target: { kind: "task", id: "t1", label: "Task" }, at: 100 },
        { key: "new", target: { kind: "task", id: "t1", label: "Task" }, at: 200 },
        { key: "c1", target: { kind: "custom", label: "Tea" }, at: 150 },
    ]);
    assert.equal(merged.length, 2);
    const t1 = merged.find(b => b.target.id === "t1");
    assert.equal(t1.at, 200);
});

test("computeOverlap mixes target-keyed (k) and legacy (h) intervals without double-counting", () => {
    const base = 10_000_000;
    const ivs = [
        createInterval("habit:h1", base, base + 60 * 60_000, "p", "h1"),
        createInterval("task:t1", base + 10 * 60_000, base + 40 * 60_000, "b"),
        // Legacy row without `k`
        { h: "h2", a: base + 20 * 60_000, b: base + 50 * 60_000, s: "b" },
    ];
    const { pair, pTot, bTot, pWith } = computeOverlap(ivs, 7, base + 60 * 60_000);
    assert.equal(pTot["habit:h1"], 60);
    assert.equal(bTot["task:t1"], 30);
    assert.equal(bTot["h2"], 30);
    assert.equal(pair["habit:h1|task:t1"], 30);
    assert.equal(pair["habit:h1|h2"], 30);
    // Merged span [10, 50] = 40 minutes, NOT 60
    assert.equal(pWith["habit:h1"], 40);
});
