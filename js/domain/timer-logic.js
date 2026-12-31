/* timer-logic.js: Thin Life OS adapter around the zero-dependency @lin-kon/timer core.
   Implements the host bridge (searchTargets, onSessionComplete, persist, notify, onTick, formatTime, formatDate),
   migrates legacy { id, at } / settings.bg / pomo.bgPaused, and keeps existing exports compatible during rollout. */

import { state } from "./state.js";
import { onNormalize } from "./core.js";
import { hasSlots, vis } from "./habits.js";
import { TODAY } from "./time-math.js";
import {
    DEFAULT_LONGRUN_MS,
    computeOverlap,
    createTimerEngine,
    formatMmSs,
    mergeBackgrounds,
} from "./timer-core/timer-core.js";
import {
    compactTimeLogs,
    createHostBridgeOptions,
    dayKeyFor,
    migrateTimerState,
    resolveTargetRef,
    searchTimerTargets,
} from "./timer-bridge.js";

export { compactTimeLogs, dayKeyFor, mergeBackgrounds, searchTimerTargets };

export const GRACE = 120000;
export const LONGRUN = DEFAULT_LONGRUN_MS;
export const AUTOPAUSE_GRACE = 15 * 60000;

/** @type {(event: any) => void} */
let notifyHook = () => { };
/** @type {(snapshot: any) => void} */
let tickHook = () => { };

export const setTimerNotifier = fn => { notifyHook = typeof fn === "function" ? fn : () => { }; };
export const setTimerTickListener = fn => { tickHook = typeof fn === "function" ? fn : () => { }; };

export const bgList = () => Array.isArray(state.settings.bgs) ? state.settings.bgs : (state.settings.bg ? [state.settings.bg] : []);
export const bgH = () => {
    const first = bgList().find(b => b && (!b.target || b.target.kind === "habit"));
    const id = first?.target?.id ?? first?.id;
    return id ? state.habits.find(h => h.id === id) || null : null;
};
export const canTime = h => h.type !== "group" && h.type !== "time" && !h.archived && !hasSlots(h) && vis(h, TODAY());
export const runLong = () => !!state.settings.run && Date.now() - state.settings.run.at > LONGRUN;
export const mmss = ms => formatMmSs(ms);

export function tNorm() {
    migrateTimerState(Date.now());
}
onNormalize(tNorm);
tNorm();

/** Build a hydrated timer engine synced to the current `state` snapshot. */
export function getTimerEngine(nowFn = () => Date.now()) {
    migrateTimerState(nowFn());
    const bridge = createHostBridgeOptions({
        now: nowFn,
        notify: evt => notifyHook(evt),
        onTick: snap => tickHook(snap),
    });
    return createTimerEngine({
        ...bridge,
        initial: {
            main: state.settings.run || null,
            backgrounds: state.settings.bgs || [],
            ivs: state.settings.ivs || [],
            adjLog: state.adjLog || [],
            pomo: state.settings.pomo || {},
        },
    });
}

function formatResultWithHabit(session) {
    if (!session) { return null; }
    const h = session.target?.kind === "habit" && session.target.id
        ? state.habits.find(x => x.id === session.target.id) || null
        : null;
    return { h, target: session.target, secs: session.secs, side: session.side };
}

/* ---- overlap interval helper */
export const logIv = (h, a, b, s) => {
    if (!Array.isArray(state.settings.ivs)) { state.settings.ivs = []; }
    state.settings.ivs.push({ h, k: typeof h === "string" && h.includes(":") ? h : `habit:${h}`, a, b, s });
};

/* ---- primary timer: start and stop */
export function runStart(targetOrHabit, opts = {}) {
    const target = resolveTargetRef(targetOrHabit);
    if (!target) { return { status: "invalid_target" }; }
    const now = Number.isFinite(opts.at) ? opts.at : Date.now();
    const engine = getTimerEngine(() => now);
    return engine.startMain(target, { ...opts, at: now });
}

export function runStop(endAt = Date.now()) {
    const engine = getTimerEngine(() => endAt);
    return formatResultWithHabit(engine.stopMain(endAt));
}

export function endPrimaryRun(endAt = Date.now()) {
    return runStop(endAt);
}

/* ---- rolling 30-min / 2-hour adjustment budget */
export function getRemainingAdjBudget(now = Date.now()) {
    const engine = getTimerEngine(() => now);
    const remaining = engine.getRemainingAdjBudget(now);
    state.adjLog = engine.getSnapshot().adjLog;
    return remaining;
}

export function getNextAdjUnlockMin(now = Date.now()) {
    return getTimerEngine(() => now).getNextAdjUnlockMin(now);
}

export function lastAdjId() {
    const log = state.adjLog || [];
    return log.length ? log[log.length - 1].id : null;
}

/** @param {"main" | "run" | "bg"} which @param {number} deltaMin @param {number | { at?: number, key?: string } | null} [nowOrOpts] */
export function adjustTimer(which, deltaMin, nowOrOpts = Date.now()) {
    const opts = nowOrOpts && typeof nowOrOpts === "object" ? nowOrOpts : null;
    const at = opts && Number.isFinite(opts.at) ? Number(opts.at) : (typeof nowOrOpts === "number" && Number.isFinite(nowOrOpts) ? nowOrOpts : Date.now());
    const engine = getTimerEngine(() => at);
    const key = opts && opts.key !== undefined
        ? opts.key
        : (which === "bg" ? engine.getSnapshot().backgrounds[0]?.key : undefined);
    return !!engine.adjustTimer(which === "bg" ? "bg" : "main", deltaMin, { at, key });
}

/** @param {"main" | "run" | "bg"} which @param {string} entryId @param {number} deltaMin @param {number | { at?: number, key?: string } | null} [nowOrOpts] */
export function undoTimerAdjust(which, entryId, deltaMin, nowOrOpts = Date.now()) {
    const opts = nowOrOpts && typeof nowOrOpts === "object" ? nowOrOpts : null;
    const at = opts && Number.isFinite(opts.at) ? Number(opts.at) : (typeof nowOrOpts === "number" && Number.isFinite(nowOrOpts) ? nowOrOpts : Date.now());
    const engine = getTimerEngine(() => at);
    const key = opts && opts.key !== undefined
        ? opts.key
        : (which === "bg" ? engine.getSnapshot().backgrounds[0]?.key : undefined);
    return !!engine.undoTimerAdjust(which === "bg" ? "bg" : "main", entryId, deltaMin, { at, key });
}

/* ---- laps & quick session notes */
export function addTimerLap(which, label = "", opts = {}) {
    const now = Number.isFinite(opts.at) ? opts.at : Date.now();
    const engine = getTimerEngine(() => now);
    return engine.addLap(which === "bg" ? "bg" : "main", label, { ...opts, at: now });
}

export function addTimerNote(which, text, opts = {}) {
    const now = Number.isFinite(opts.at) ? opts.at : Date.now();
    const engine = getTimerEngine(() => now);
    return engine.addNote(which === "bg" ? "bg" : "main", text, { ...opts, at: now });
}

export function endSession(endAt = Date.now()) {
    const engine = getTimerEngine(() => endAt);
    return formatResultWithHabit(engine.endSession(endAt));
}

/* ---- concurrent background timers (no main-timer prerequisite, no forced orphan prompt) */
export function startBgResult(targetOrHabit, opts = {}) {
    const target = resolveTargetRef(targetOrHabit);
    if (!target) { return { status: "invalid_target" }; }
    if (target.kind === "habit" && target.id) {
        const h = state.habits.find(x => x.id === target.id);
        if (h) { h.timer = true; }
    }
    const now = Number.isFinite(opts.at) ? opts.at : Date.now();
    const engine = getTimerEngine(() => now);
    return engine.startBackground(target, { ...opts, at: now });
}

export function startBg(targetOrHabit, opts = {}) {
    const res = startBgResult(targetOrHabit, opts);
    return res.status === "started";
}

export function stopBg(key, endAt = Date.now()) {
    const engine = getTimerEngine(() => endAt);
    return formatResultWithHabit(engine.stopBackground(key, endAt));
}

export function promoteBg(key, ts = Date.now()) {
    const engine = getTimerEngine(() => ts);
    const res = engine.switchBackgroundToMain(key, ts);
    if (!res || !res.promoted) { return null; }
    if (res.promoted.kind === "habit" && res.promoted.id) {
        return state.habits.find(x => x.id === res.promoted.id) || res.promoted;
    }
    return res.promoted;
}

export function switchBgToMain(key, ts = Date.now()) {
    const engine = getTimerEngine(() => ts);
    const res = engine.switchBackgroundToMain(key, ts);
    if (!res || !res.promoted) { return null; }
    const promoted = res.promoted.kind === "habit" && res.promoted.id
        ? state.habits.find(x => x.id === res.promoted.id) || res.promoted
        : res.promoted;
    return {
        stopped: formatResultWithHabit(res.stoppedMain),
        stoppedBg: formatResultWithHabit(res.stoppedBg),
        promoted,
    };
}

/* ---- auto-pause safety */
export function stillTimingDue(now = Date.now()) {
    const P = state.settings.pomo, r = state.settings.run;
    if (!P?.autoPause || !r) { return false; }
    const base = r.ackAt || r.at;
    return !!r.warned || (now - base >= P.autoPause * 3600000);
}

export function ackTiming(now = Date.now()) {
    const engine = getTimerEngine(() => now);
    return engine.ackAutoPause("main", { at: now });
}

export function checkAutoPause(now = Date.now()) {
    const engine = getTimerEngine(() => now);
    const res = engine.checkAutoPause(now);
    if (!res) { return null; }
    if (res.action === "warn") {
        const h = res.target?.kind === "habit" && res.target.id
            ? state.habits.find(x => x.id === res.target.id) || null
            : null;
        return { action: "warn", h, target: res.target, hours: res.hours };
    }
    if (res.action === "paused") {
        const formatted = formatResultWithHabit(res.session);
        return { action: "paused", h: formatted?.h || null, target: res.session.target, secs: res.session.secs, hours: res.hours };
    }
    return null;
}

/* ---- retired forced 2-minute orphan prompt (kept exported for Phase 2 UI compatibility) */
export const orphDue = () => false;

/* ---- pomodoro */
export function endFocus(now = Date.now()) {
    const engine = getTimerEngine(() => now);
    const res = engine.endFocus(now);
    if (!res) { return null; }
    if (state.settings.pomo?.brk && res.session?.target?.kind === "habit" && res.session.target.id) {
        state.settings.pomo.brk.hid = res.session.target.id;
    }
    return { minutes: res.minutes, kind: res.kind };
}

/* ---- overlap maths from live intervals (supports k and legacy h keys) */
export function overlapData(days, now = Date.now()) {
    return computeOverlap(state.settings.ivs || [], days, now);
}
