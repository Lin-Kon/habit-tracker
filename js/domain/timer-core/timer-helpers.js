/**
 * Shared defaults, snapshot builders, merge logic, and formatting helpers
 * for the zero-dependency incubating @lin-kon/timer core.
 */

import { normalizeTarget, targetKey } from "./timer-target.js";

export const DEFAULT_AUTOPAUSE_GRACE_MS = 15 * 60000;
export const DEFAULT_ADJ_WINDOW_MS = 2 * 60 * 60000;
export const DEFAULT_ADJ_CAP_MIN = 30;
export const DEFAULT_LONGRUN_MS = 6 * 3600000;

/** Default Pomodoro configuration. */
export function defaultPomoConfig() {
    return {
        on: false,
        focus: 25,
        short: 5,
        long: 15,
        every: 4,
        n: 0,
        nd: "",
        bgKeep: true,
        autoPause: 4,
        phase: null,
        at: 0,
        brk: null,
        bgPausedKeys: [],
    };
}

/** Create a blank timer engine snapshot. @param {any} [initial] */
export function createTimerSnapshot(initial = {}) {
    const pomo = Object.assign(defaultPomoConfig(), initial.pomo || {});
    if (!Array.isArray(pomo.bgPausedKeys)) { pomo.bgPausedKeys = []; }
    return {
        main: initial.main || null,
        backgrounds: Array.isArray(initial.backgrounds) ? initial.backgrounds.slice() : [],
        ivs: Array.isArray(initial.ivs) ? initial.ivs.slice() : [],
        adjLog: Array.isArray(initial.adjLog) ? initial.adjLog.slice() : [],
        pomo,
    };
}

/** Deduplicate concurrent background timers across multi-tab or sync merges (newest `at` wins). */
export function mergeBackgrounds(backgrounds) {
    if (!Array.isArray(backgrounds)) { return []; }
    /** @type {Map<string, any>} */
    const best = new Map();
    for (const bg of backgrounds) {
        if (!bg || typeof bg !== "object") { continue; }
        const target = normalizeTarget(bg.target);
        if (!target) { continue; }
        const tk = targetKey(target);
        if (!tk) { continue; }
        const normalized = { ...bg, target, key: typeof bg.key === "string" && bg.key ? bg.key : tk };
        const prev = best.get(tk);
        if (!prev || (Number(normalized.at) || 0) >= (Number(prev.at) || 0)) {
            best.set(tk, normalized);
        }
    }
    return Array.from(best.values());
}

/** Format milliseconds as MM:SS (ceiling-rounded to seconds, matching legacy mmss). */
export function formatMmSs(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Restore paused Pomodoro background timers into `snap.backgrounds`. */
export function restorePausedBackgrounds(snap, ts) {
    const paused = snap.pomo.bgPausedKeys || [];
    if (!paused.length) { return; }
    snap.pomo.bgPausedKeys = [];
    const mainTk = snap.main ? targetKey(snap.main.target) : "";
    for (const item of paused) {
        const target = normalizeTarget(typeof item === "object" ? item.target : item);
        if (!target) { continue; }
        const tk = targetKey(target);
        if (tk === mainTk || snap.backgrounds.some(b => b.key === tk || targetKey(b.target) === tk)) { continue; }
        snap.backgrounds.push({
            key: typeof item === "object" && item.key ? item.key : tk,
            target,
            at: ts,
            mode: "stopwatch",
            laps: [],
            notes: [],
        });
    }
}

/** Deep-clone a timer engine snapshot for persistence or subscriber notifications. */
export function cloneTimerSnapshot(snap) {
    return {
        main: snap.main ? { ...snap.main, target: { ...snap.main.target }, laps: [...(snap.main.laps || [])], notes: [...(snap.main.notes || [])] } : null,
        backgrounds: snap.backgrounds.map(b => ({ ...b, target: { ...b.target }, laps: [...(b.laps || [])], notes: [...(b.notes || [])] })),
        ivs: snap.ivs.slice(),
        adjLog: snap.adjLog.slice(),
        pomo: { ...snap.pomo, bgPausedKeys: [...(snap.pomo.bgPausedKeys || [])] },
    };
}
