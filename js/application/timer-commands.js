import { state } from "#domain/state.js";
import { save } from "#domain/core.js";
import { addEntry, compactEntries, runH } from "#domain/stats.js";
import { r1 } from "#domain/time-math.js";
import { ackTiming, adjustTimer, canTime, endSession, lastAdjId, promoteBg, runStart, runStop, startBg, stopBg, switchBgToMain, undoTimerAdjust} from "#domain/timer-logic.js";
import { commit } from "./commit.js";

/* timer-commands.js: application layer for timer actions. Owns state changes and commit()/save(); handlers own UI state and toasts. */

export const POMO_LIMITS = { focus: [5, 120], short: [1, 60], long: [5, 60], every: [2, 10] };

export function startMain(habitId, { markTimer = false } = {}) {
    const h = state.habits.find(x => x.id === habitId);
    if (!h || !canTime(h))
        {return { ok: false };}
    if (state.settings.run && state.settings.run.id === h.id) {
        const stopped = runStop();
        commit();
        return { ok: true, action: "stopped", habit: h, stopped };
    }
    let stopped = null;
    if (state.settings.run)
        {stopped = runStop();}
    if (markTimer)
        {h.timer = true;}
    runStart(h);
    commit();
    return { ok: true, action: stopped ? "switched" : "started", habit: h, stopped };
}

export function stopMain({ end = false } = {}) {
    const stopped = end ? endSession() : runStop();
    if (!stopped)
        {return { ok: false };}
    commit();
    return { ok: true, stopped };
}

export function startBackground(habitId, { markBg = false } = {}) {
    const h = state.habits.find(x => x.id === habitId);
    if (!h || !canTime(h))
        {return { ok: false, reason: "invalid" };}
    if (markBg)
        {h.bg = true;}
    if (startBg(h)) {
        commit();
        return { ok: true, habit: h };
    }
    if (markBg)
        {commit();}
    return { ok: false, reason: "no-main" };
}

export function stopBackground() {
    const stopped = stopBg();
    if (!stopped)
        {return { ok: false };}
    commit();
    return { ok: true, stopped };
}

export function swapBackground() {
    const res = switchBgToMain();
    if (!res || !res.promoted)
        {return { ok: false };}
    commit();
    return { ok: true, promoted: res.promoted, stopped: res.stopped };
}

export function keepTiming() {
    if (!ackTiming())
        {return { ok: false };}
    commit();
    return { ok: true };
}

export function adjust(which, delta) {
    if (!adjustTimer(which, delta))
        {return { ok: false };}
    const entryId = lastAdjId();
    commit();
    return { ok: true, which, delta, entryId };
}

export function undoAdjust(which, entryId, delta) {
    if (!undoTimerAdjust(which, entryId, delta))
        {return { ok: false };}
    commit();
    return { ok: true, which, delta };
}

export function answerOrphan(keep) {
    if (keep) {
        const promoted = promoteBg();
        commit();
        return { ok: !!promoted, keep: true, promoted };
    }
    const stopped = stopBg();
    commit();
    return { ok: !!stopped, keep: false, stopped };
}

export function togglePomodoro() {
    const P = state.settings.pomo;
    P.on = !P.on;
    if (P.on && state.settings.run) {
        const h = runH();
        runStop();
        runStart(h);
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
    const h = P.brk && state.habits.find(x => x.id === P.brk.hid);
    P.brk = null;
    if (h)
        {return startMain(h.id, { markTimer: true });}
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
    if (!limits)
        {return { ok: false };}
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
    if (!h)
        {return { ok: false, reason: "not-found" };}
    const m = parseFloat(minutes);
    if (!(m >= 1 && m <= 1440))
        {return { ok: false, reason: "range" };}
    addEntry(h, date, { t: start || "", d: Math.round(m * 60), man: 1 });
    compactEntries();
    commit();
    return { ok: true };
}

export function deleteTimeEntry(habitId, date, index) {
    const h = state.habits.find(x => x.id === habitId);
    if (!h || !h.ent || !h.ent[date] || index < 0 || index >= h.ent[date].length)
        {return { ok: false };}
    h.ent[date].splice(index, 1);
    if (!h.ent[date].length)
        {delete h.ent[date];}
    commit();
    return { ok: true };
}

export function editTimeEntry(habitId, date, index, field, rawValue) {
    const h = state.habits.find(x => x.id === habitId);
    if (!h)
        {return { ok: false, reason: "not-found" };}
    const entries = (h.ent && h.ent[date]) || [];
    const entry = entries[index];
    if (!entry)
        {return { ok: false, reason: "not-found" };}
    if (field === "t") {
        entry.t = rawValue || "";
    }
    else {
        const m = parseFloat(rawValue);
        if (!(m >= 0.5 && m <= 1440))
            {return { ok: false, reason: "range", fallback: r1(entry.d / 60) };}
        entry.d = Math.round(m * 60);
    }
    entries.sort((p, q) => (p.t || "").localeCompare(q.t || ""));
    commit();
    return { ok: true };
}
