import { state } from "#domain/state.js";
import { save } from "#domain/core.js";
import { addEntry, compactEntries, runH } from "#domain/stats.js";
import { r1 } from "#domain/time-math.js";
import {
    ackTiming,
    addTimerLap,
    addTimerNote,
    adjustTimer,
    canTime,
    endSession,
    lastAdjId,
    promoteBg,
    runStart,
    runStop,
    searchTimerTargets,
    startBgResult,
    stopBg,
    switchBgToMain,
    undoTimerAdjust,
} from "#domain/timer-logic.js";
import { resolveTargetRef } from "#domain/timer-bridge.js";
import { targetKey } from "#domain/timer-core/timer-core.js";
import { commit } from "./commit.js";

/* timer-commands.js: application layer for timer actions. Owns state changes and commit()/save(); handlers own UI state and toasts. */

export const POMO_LIMITS = { focus: [5, 120], short: [1, 60], long: [5, 60], every: [2, 10] };

export function searchTargets(query = "") {
    return searchTimerTargets(query, canTime);
}

/**
 * Start or toggle the main timer for a habit ID or universal target object / custom label.
 * @param {any} targetOrHabitId
 * @param {{ markTimer?: boolean, mode?: string, durationSecs?: number }} [opts]
 */
export function startMain(targetOrHabitId, { markTimer = false, mode, durationSecs } = {}) {
    const isIdString = typeof targetOrHabitId === "string";
    const h = isIdString ? state.habits.find(x => x.id === targetOrHabitId) : null;
    if (h && !canTime(h)) {
        return { ok: false };
    }
    const target = h
        ? { kind: "habit", id: h.id, label: h.name, ...(h.color ? { color: h.color } : {}), ...(h.icon ? { icon: h.icon } : {}) }
        : resolveTargetRef(targetOrHabitId);
    if (!target) {
        return { ok: false };
    }

    const tk = targetKey(target);
    const curRun = state.settings.run;
    const curRunKey = curRun ? (curRun.key || (curRun.id ? `habit:${curRun.id}` : "")) : "";
    if (curRun && curRunKey === tk) {
        const stopped = runStop();
        commit();
        return { ok: true, action: "stopped", habit: h, target, stopped };
    }

    let stopped = null;
    if (curRun) {
        stopped = runStop();
    }
    if (markTimer && h) {
        h.timer = true;
    }
    const res = runStart(target, { mode, durationSecs });
    commit();
    return {
        ok: res.status === "started" || res.status === "promoted",
        action: res.status === "promoted" ? "promoted" : (stopped ? "switched" : "started"),
        habit: h,
        target,
        stopped,
    };
}

export function stopMain({ end = false } = {}) {
    const stopped = end ? endSession() : runStop();
    if (!stopped) { return { ok: false }; }
    commit();
    return { ok: true, stopped };
}

/**
 * Start a concurrent background timer for a habit ID or universal target object / custom label.
 * No main-timer prerequisite.
 * @param {any} targetOrHabitId
 * @param {{ markBg?: boolean, mode?: string, durationSecs?: number }} [opts]
 */
export function startBackground(targetOrHabitId, { markBg = false, mode, durationSecs } = {}) {
    const isIdString = typeof targetOrHabitId === "string";
    const h = isIdString ? state.habits.find(x => x.id === targetOrHabitId) : null;
    if (h && !canTime(h)) {
        return { ok: false, reason: "invalid" };
    }
    const target = h
        ? { kind: "habit", id: h.id, label: h.name, ...(h.color ? { color: h.color } : {}), ...(h.icon ? { icon: h.icon } : {}) }
        : resolveTargetRef(targetOrHabitId);
    if (!target) {
        return { ok: false, reason: "invalid" };
    }
    if (markBg && h) {
        h.bg = true;
    }
    const res = startBgResult(target, { mode, durationSecs });
    if (res.status === "started") {
        commit();
        return { ok: true, habit: h, target, key: res.key };
    }
    if (markBg && h) {
        commit();
    }
    return { ok: false, reason: res.status === "already_running" ? "already_running" : "invalid", slot: res.slot, key: res.key };
}

export function stopBackground(key) {
    const stopped = stopBg(key);
    if (!stopped) { return { ok: false }; }
    commit();
    return { ok: true, stopped };
}

export function swapBackground(key) {
    const res = switchBgToMain(key);
    if (!res || !res.promoted) { return { ok: false }; }
    commit();
    return { ok: true, promoted: res.promoted, stopped: res.stopped, stoppedBg: res.stoppedBg };
}

export function keepTiming() {
    if (!ackTiming()) { return { ok: false }; }
    commit();
    return { ok: true };
}

export function adjust(which, delta, key) {
    if (!adjustTimer(which, delta, key ? { key } : Date.now())) { return { ok: false }; }
    const entryId = lastAdjId();
    commit();
    return { ok: true, which, delta, entryId, ...(key ? { key } : {}) };
}

export function undoAdjust(which, entryId, delta, key) {
    if (!undoTimerAdjust(which, entryId, delta, key ? { key } : Date.now())) { return { ok: false }; }
    commit();
    return { ok: true, which, delta, ...(key ? { key } : {}) };
}

export function addLap(which, label = "", key) {
    const lap = addTimerLap(which, label, key ? { key } : {});
    if (!lap) { return { ok: false }; }
    commit();
    return { ok: true, lap };
}

export function addNote(which, text, key) {
    const note = addTimerNote(which, text, key ? { key } : {});
    if (!note) { return { ok: false }; }
    commit();
    return { ok: true, note };
}

/** Compatibility wrapper for Phase 2 UI callers until Phase 3 removes orphan banner. */
export function answerOrphan(keep, key) {
    if (keep) {
        const promoted = promoteBg(key);
        commit();
        return { ok: !!promoted, keep: true, promoted };
    }
    const stopped = stopBg(key);
    commit();
    return { ok: !!stopped, keep: false, stopped };
}

export function togglePomodoro() {
    const P = state.settings.pomo;
    P.on = !P.on;
    if (P.on && state.settings.run) {
        const curTarget = state.settings.run.target || runH();
        runStop();
        if (curTarget) { runStart(curTarget); }
    }
    else if (!P.on) {
        P.phase = null;
        P.brk = null;
    }
    commit();
    return { ok: true, on: P.on };
}

export function nextRound() {
    const P = state.settings.pomo;
    const brk = P.brk;
    const targetRef = brk?.hid || brk?.targetKey || null;
    P.brk = null;
    if (targetRef) {
        const hid = typeof targetRef === "string" && targetRef.startsWith("habit:") ? targetRef.slice(6) : targetRef;
        const h = state.habits.find(x => x.id === hid);
        if (h) { return startMain(h.id, { markTimer: true }); }
    }
    commit();
    return { ok: false };
}

export function setPomodoroField(key, rawValue) {
    const P = state.settings.pomo;
    if (key === "bgKeep") {
        const value = !!rawValue;
        P.bgKeep = value;
        save();
        return { ok: true, key, value };
    }
    const limits = POMO_LIMITS[key];
    if (!limits) { return { ok: false }; }
    const [lo, hi] = limits;
    const value = Math.min(hi, Math.max(lo, Math.round(+rawValue) || lo));
    P[key] = value;
    save();
    return { ok: true, key, value };
}

export function setAutoPause(minutes) {
    const value = +minutes || 0;
    state.settings.pomo.autoPause = value;
    save();
    return { ok: true, value };
}

export function addTimeEntry(habitId, date, start, minutes) {
    const h = state.habits.find(x => x.id === habitId);
    if (!h) { return { ok: false, reason: "not-found" }; }
    const m = parseFloat(minutes);
    if (!(m >= 1 && m <= 1440)) { return { ok: false, reason: "range" }; }
    addEntry(h, date, { t: start || "", d: Math.round(m * 60), man: 1 });
    compactEntries();
    commit();
    return { ok: true };
}

export function deleteTimeEntry(habitId, date, index) {
    const h = state.habits.find(x => x.id === habitId);
    if (!h || !h.ent || !h.ent[date] || index < 0 || index >= h.ent[date].length) { return { ok: false }; }
    h.ent[date].splice(index, 1);
    if (!h.ent[date].length) { delete h.ent[date]; }
    commit();
    return { ok: true };
}

export function deleteTimeLog(id) {
    if (!id || !Array.isArray(state.timeLogs)) { return { ok: false }; }
    const idx = state.timeLogs.findIndex(r => r && r.id === id);
    if (idx < 0) { return { ok: false }; }
    state.timeLogs.splice(idx, 1);
    commit();
    return { ok: true };
}

export function editTimeEntry(habitId, date, index, field, rawValue) {
    const h = state.habits.find(x => x.id === habitId);
    if (!h) { return { ok: false, reason: "not-found" }; }
    const entries = (h.ent && h.ent[date]) || [];
    const entry = entries[index];
    if (!entry) { return { ok: false, reason: "not-found" }; }
    if (field === "t") {
        entry.t = rawValue || "";
    }
    else {
        const m = parseFloat(rawValue);
        if (!(m >= 0.5 && m <= 1440)) { return { ok: false, reason: "range", fallback: r1(entry.d / 60) }; }
        entry.d = Math.round(m * 60);
    }
    entries.sort((p, q) => (p.t || "").localeCompare(q.t || ""));
    commit();
    return { ok: true };
}
