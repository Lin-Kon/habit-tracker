/**
 * Pure, clock-injected timer state machine for the incubating @lin-kon/timer core.
 *
 * Zero host-app imports: all persistence, target search, notifications, and clock
 * access are passed in via options/bridge.
 */

import { normalizeTarget, targetKey } from "./timer-target.js";
import { createInterval, pruneIntervals, DEFAULT_IV_RETENTION_DAYS } from "./timer-overlap.js";
import {
    DEFAULT_AUTOPAUSE_GRACE_MS,
    DEFAULT_ADJ_WINDOW_MS,
    DEFAULT_ADJ_CAP_MIN,
    DEFAULT_LONGRUN_MS,
    defaultPomoConfig,
    createTimerSnapshot,
    mergeBackgrounds,
    formatMmSs,
    cloneTimerSnapshot,
    restorePausedBackgrounds,
} from "./timer-helpers.js";

export {
    DEFAULT_AUTOPAUSE_GRACE_MS,
    DEFAULT_ADJ_WINDOW_MS,
    DEFAULT_ADJ_CAP_MIN,
    DEFAULT_LONGRUN_MS,
    defaultPomoConfig,
    createTimerSnapshot,
    mergeBackgrounds,
    formatMmSs,
};

/**
 * Create a pure clock-injected timer engine instance.
 *
 * @param {{
 *   initial?: any,
 *   now?: () => number,
 *   dayKey?: (ts: number) => string,
 *   adjWindowMs?: number,
 *   adjCapMin?: number,
 *   autoPauseGraceMs?: number,
 *   ivRetentionDays?: number,
 *   onSessionComplete?: (session: any) => void,
 *   persist?: (snapshot: any) => void,
 *   notify?: (event: any) => void,
 *   onTick?: (snapshot: any) => void,
 * }} [options]
 */
export function createTimerEngine(options = {}) {
    const now = typeof options.now === "function" ? options.now : () => Date.now();
    const dayKey = typeof options.dayKey === "function"
        ? options.dayKey
        : ts => new Date(ts).toISOString().slice(0, 10);
    const adjWindowMs = options.adjWindowMs ?? DEFAULT_ADJ_WINDOW_MS;
    const adjCapMin = options.adjCapMin ?? DEFAULT_ADJ_CAP_MIN;
    const autoPauseGraceMs = options.autoPauseGraceMs ?? DEFAULT_AUTOPAUSE_GRACE_MS;
    const ivRetentionDays = options.ivRetentionDays ?? DEFAULT_IV_RETENTION_DAYS;

    const onSessionComplete = typeof options.onSessionComplete === "function" ? options.onSessionComplete : null;
    const persist = typeof options.persist === "function" ? options.persist : null;
    const notify = typeof options.notify === "function" ? options.notify : null;
    const onTick = typeof options.onTick === "function" ? options.onTick : null;

    let snap = createTimerSnapshot(options.initial);
    snap.backgrounds = mergeBackgrounds(snap.backgrounds);
    snap.ivs = pruneIntervals(snap.ivs, now(), ivRetentionDays);

    let seq = snap.adjLog.length;
    const makeId = (prefix, ts) => `${prefix}-${ts}-${(++seq).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    const cloneSnapshot = () => cloneTimerSnapshot(snap);

    const emitPersist = () => {
        if (persist) { persist(cloneSnapshot()); }
    };

    const emitNotify = (event) => {
        if (notify) { notify(event); }
    };

    const emitTick = () => {
        if (onTick) { onTick(cloneSnapshot()); }
    };

    const findBgIndex = (key) => {
        if (!key) { return -1; }
        return snap.backgrounds.findIndex(b => b.key === key || targetKey(b.target) === key);
    };

    const pruneAdjLog = (ts) => {
        snap.adjLog = snap.adjLog.filter(e => e && ts - e.at < adjWindowMs);
    };

    const getRemainingAdjBudget = (ts = now()) => {
        pruneAdjLog(ts);
        const used = snap.adjLog.reduce((sum, e) => sum + Math.abs(e.min), 0);
        return Math.max(0, adjCapMin - used);
    };

    const getNextAdjUnlockMin = (ts = now()) => {
        pruneAdjLog(ts);
        if (!snap.adjLog.length) { return 0; }
        const oldest = Math.min(...snap.adjLog.map(e => e.at));
        return Math.ceil((oldest + adjWindowMs - ts) / 60000);
    };

    const lastAdjId = () => (snap.adjLog.length ? snap.adjLog[snap.adjLog.length - 1].id : null);

    const recordCompleted = (entry, side, endAt) => {
        const startAt = Number(entry.at);
        const secs = Math.max(1, Math.round((endAt - startAt) / 1000));
        const tk = targetKey(entry.target);
        const legacyHabitId = entry.target.kind === "habit" && entry.target.id ? entry.target.id : undefined;
        snap.ivs.push(createInterval(tk, startAt, endAt, side, legacyHabitId));
        snap.ivs = pruneIntervals(snap.ivs, endAt, ivRetentionDays);

        const session = {
            target: { ...entry.target },
            targetKey: tk,
            side,
            at: startAt,
            endAt,
            secs,
            mode: entry.mode || "stopwatch",
            laps: [...(entry.laps || [])],
            notes: [...(entry.notes || [])],
        };
        if (onSessionComplete) { onSessionComplete(session); }
        return session;
    };

    const restorePaused = ts => restorePausedBackgrounds(snap, ts);

    /**
     * Start the optional main timer (stopwatch, countdown, or Pomodoro focus).
     * Duplicate-target policy:
     * - Already running as main → no-op `{ status: "already_running", slot: "main", key }`
     * - Already running as background → promotes it cleanly to main
     */
    function startMain(targetRef, opts = {}) {
        const target = normalizeTarget(targetRef);
        if (!target) { return { status: "invalid_target" }; }
        const ts = opts.at ?? now();
        const tk = targetKey(target);

        if (snap.main && targetKey(snap.main.target) === tk) {
            return { status: "already_running", slot: "main", key: tk };
        }

        const bgIdx = findBgIndex(tk);
        if (bgIdx !== -1) {
            const promoted = switchBackgroundToMain(snap.backgrounds[bgIdx].key, ts);
            return { status: "promoted", slot: "main", key: tk, ...promoted };
        }

        let stopped = null;
        if (snap.main) {
            stopped = stopMain(ts);
        }

        const mode = opts.mode === "countdown" || opts.mode === "pomodoro" ? opts.mode : "stopwatch";
        snap.main = {
            key: tk,
            target,
            at: ts,
            mode,
            durationSecs: Number.isFinite(opts.durationSecs) && opts.durationSecs > 0 ? Math.round(opts.durationSecs) : null,
            laps: [],
            notes: [],
            ackAt: 0,
            warned: 0,
        };

        const today = dayKey(ts);
        if (snap.pomo.nd !== today) {
            snap.pomo.nd = today;
            snap.pomo.n = 0;
        }
        snap.pomo.brk = null;
        snap.pomo.phase = snap.pomo.on || mode === "pomodoro" ? "focus" : null;
        snap.pomo.at = ts;

        restorePaused(ts);
        emitPersist();
        emitNotify({ type: "main_started", target });
        return { status: "started", slot: "main", key: tk, stopped };
    }

    /**
     * Stop the active main timer and emit a completed session.
     * Background timers continue undisturbed with no forced orphan prompt.
     */
    function stopMain(endAt = now()) {
        const r = snap.main;
        if (!r) { return null; }
        snap.main = null;
        snap.pomo.phase = null;
        const session = recordCompleted(r, "p", endAt);
        emitPersist();
        emitNotify({ type: "main_stopped", session });
        return session;
    }

    /**
     * Start a background timer independently (no main timer prerequisite).
     * Duplicate-target policy: returns `{ status: "already_running", slot, key }` without double-starting.
     */
    function startBackground(targetRef, opts = {}) {
        const target = normalizeTarget(targetRef);
        if (!target) { return { status: "invalid_target" }; }
        const ts = opts.at ?? now();
        const tk = targetKey(target);

        if (snap.main && targetKey(snap.main.target) === tk) {
            return { status: "already_running", slot: "main", key: tk };
        }
        const existingIdx = findBgIndex(tk);
        if (existingIdx !== -1) {
            return { status: "already_running", slot: "background", key: snap.backgrounds[existingIdx].key };
        }

        const key = typeof opts.key === "string" && opts.key.trim() ? opts.key.trim() : tk;
        const entry = {
            key,
            target,
            at: ts,
            mode: opts.mode === "countdown" ? "countdown" : "stopwatch",
            durationSecs: Number.isFinite(opts.durationSecs) && opts.durationSecs > 0 ? Math.round(opts.durationSecs) : null,
            laps: [],
            notes: [],
            ackAt: 0,
            warned: 0,
        };
        snap.backgrounds.push(entry);
        emitPersist();
        emitNotify({ type: "background_started", target, key });
        return { status: "started", slot: "background", key };
    }

    /**
     * Stop one specific background timer by key (or the most recent one if omitted).
     */
    function stopBackground(key, endAt = now()) {
        if (!snap.backgrounds.length) { return null; }
        const idx = key ? findBgIndex(key) : snap.backgrounds.length - 1;
        if (idx === -1) { return null; }
        const [removed] = snap.backgrounds.splice(idx, 1);
        const session = recordCompleted(removed, "b", endAt);
        emitPersist();
        emitNotify({ type: "background_stopped", session, key: removed.key });
        return session;
    }

    /**
     * Promote a specific background timer to main without disturbing other running background timers.
     */
    function switchBackgroundToMain(key, ts = now()) {
        const idx = key ? findBgIndex(key) : snap.backgrounds.length - 1;
        if (idx === -1) { return null; }
        const [bg] = snap.backgrounds.splice(idx, 1);
        const stoppedMain = snap.main ? stopMain(ts) : null;
        const stoppedBg = recordCompleted(bg, "b", ts);

        snap.main = {
            key: targetKey(bg.target),
            target: { ...bg.target },
            at: ts,
            mode: "stopwatch",
            durationSecs: null,
            laps: [],
            notes: [],
            ackAt: 0,
            warned: 0,
        };
        const today = dayKey(ts);
        if (snap.pomo.nd !== today) {
            snap.pomo.nd = today;
            snap.pomo.n = 0;
        }
        snap.pomo.brk = null;
        snap.pomo.phase = snap.pomo.on ? "focus" : null;
        snap.pomo.at = ts;

        emitPersist();
        emitNotify({ type: "background_promoted", target: bg.target });
        return { stoppedMain, stoppedBg, promoted: { ...snap.main.target } };
    }

    /**
     * Adjust a running timer's elapsed start within the shared rolling budget.
     * @param {"main" | "run" | "bg"} which
     * @param {number} deltaMin
     * @param {{ key?: string, at?: number }} [opts]
     */
    function adjustTimer(which, deltaMin, opts = {}) {
        const ts = opts.at ?? now();
        const isBg = which === "bg";
        const r = isBg ? snap.backgrounds[findBgIndex(opts.key)] : snap.main;
        if (!r) { return false; }

        const absDelta = Math.abs(deltaMin);
        if (!Number.isFinite(absDelta) || absDelta === 0 || absDelta > getRemainingAdjBudget(ts)) {
            return false;
        }

        r.at = Math.min(ts, r.at - deltaMin * 60000);
        if (!isBg && (snap.pomo.on || r.mode === "pomodoro") && snap.pomo.phase === "focus") {
            snap.pomo.at = r.at;
        }
        const entryId = makeId("adj", ts);
        snap.adjLog.push({ id: entryId, at: ts, min: deltaMin, key: r.key });
        emitPersist();
        return { entryId, remaining: getRemainingAdjBudget(ts) };
    }

    /**
     * Undo a prior adjustment and refund its budget slice.
     */
    function undoTimerAdjust(which, entryId, deltaMin, opts = {}) {
        const ts = opts.at ?? now();
        const isBg = which === "bg";
        const r = isBg ? snap.backgrounds[findBgIndex(opts.key)] : snap.main;
        if (!r) { return false; }

        const idx = snap.adjLog.findIndex(e => e.id === entryId);
        if (idx === -1) { return false; }

        r.at = Math.min(ts, r.at + deltaMin * 60000);
        if (!isBg && (snap.pomo.on || r.mode === "pomodoro") && snap.pomo.phase === "focus") {
            snap.pomo.at = r.at;
        }
        snap.adjLog.splice(idx, 1);
        emitPersist();
        return true;
    }

    /**
     * Append a lap timestamp to a running main or background timer.
     */
    function addLap(which, label = "", opts = {}) {
        const ts = opts.at ?? now();
        const isBg = which === "bg";
        const r = isBg ? snap.backgrounds[findBgIndex(opts.key)] : snap.main;
        if (!r) { return null; }
        const lap = {
            at: ts,
            elapsedSecs: Math.max(0, Math.round((ts - r.at) / 1000)),
            label: String(label ?? "").trim(),
        };
        r.laps = r.laps || [];
        r.laps.push(lap);
        emitPersist();
        return lap;
    }

    /**
     * Append a quick note to a running main or background timer.
     */
    function addNote(which, text, opts = {}) {
        const clean = String(text ?? "").trim();
        if (!clean) { return null; }
        const ts = opts.at ?? now();
        const isBg = which === "bg";
        const r = isBg ? snap.backgrounds[findBgIndex(opts.key)] : snap.main;
        if (!r) { return null; }
        const note = { at: ts, text: clean };
        r.notes = r.notes || [];
        r.notes.push(note);
        emitPersist();
        return note;
    }

    /**
     * Acknowledge the auto-pause "still timing?" check-in to reset the countdown.
     */
    function ackAutoPause(which = "main", opts = {}) {
        const ts = opts.at ?? now();
        const r = which === "bg" ? snap.backgrounds[findBgIndex(opts.key)] : snap.main;
        if (!r) { return false; }
        r.ackAt = ts;
        r.warned = 0;
        emitPersist();
        return true;
    }

    /**
     * Check whether the main timer should warn or auto-pause.
     */
    function checkAutoPause(ts = now()) {
        const limitHours = Number(snap.pomo.autoPause) || 0;
        const r = snap.main;
        if (!limitHours || !r) { return null; }
        const base = r.ackAt || r.at;
        const limitMs = limitHours * 3600000;
        if (ts - base < limitMs) {
            if (r.warned) { r.warned = 0; }
            return null;
        }
        if (!r.warned) {
            r.warned = ts;
            emitPersist();
            emitNotify({ type: "autopause_warn", target: r.target, hours: limitHours });
            return { action: "warn", target: { ...r.target }, hours: limitHours };
        }
        if (ts - r.warned >= autoPauseGraceMs) {
            const endAt = Math.min(ts, base + limitMs);
            const totalHours = Math.round(((endAt - r.at) / 3600000) * 10) / 10;
            const session = stopMain(endAt);
            return session ? { action: "paused", session, hours: totalHours } : null;
        }
        return null;
    }

    /**
     * Finish the current Pomodoro focus round, start a short/long break,
     * and if `bgKeep === false`, pause all concurrent background timers into `bgPausedKeys[]`.
     */
    function endFocus(ts = now()) {
        const r = snap.main;
        if (!r) { return null; }
        snap.main = null;

        const focusStart = snap.pomo.at || r.at;
        const focusEnd = focusStart + snap.pomo.focus * 60000;
        const session = recordCompleted({ ...r, at: focusStart }, "p", focusEnd);

        snap.pomo.n += 1;
        const isLong = snap.pomo.n % snap.pomo.every === 0;
        const minutes = isLong ? snap.pomo.long : snap.pomo.short;
        snap.pomo.brk = {
            kind: isLong ? "long" : "short",
            until: ts + minutes * 60000,
            targetKey: targetKey(r.target),
            over: false,
        };
        snap.pomo.phase = null;

        if (!snap.pomo.bgKeep && snap.backgrounds.length) {
            snap.pomo.bgPausedKeys = snap.backgrounds.map(b => ({ key: b.key, target: { ...b.target } }));
            const active = snap.backgrounds.slice();
            snap.backgrounds = [];
            for (const b of active) {
                recordCompleted(b, "b", ts);
            }
        }

        emitPersist();
        emitNotify({ type: "focus_complete", minutes, kind: snap.pomo.brk.kind, session });
        return { minutes, kind: snap.pomo.brk.kind, session };
    }

    /**
     * End the active focus/break session (leaves independent backgrounds running).
     */
    function endSession(endAt = now()) {
        snap.pomo.phase = null;
        snap.pomo.brk = null;
        snap.pomo.bgPausedKeys = [];
        if (snap.main) {
            return stopMain(endAt);
        }
        emitPersist();
        return null;
    }

    /**
     * Merge an incoming snapshot (e.g. from another tab or sync restore).
     */
    function hydrate(nextSnapshot) {
        snap = createTimerSnapshot(nextSnapshot);
        snap.backgrounds = mergeBackgrounds(snap.backgrounds);
        snap.ivs = pruneIntervals(snap.ivs, now(), ivRetentionDays);
        emitTick();
    }

    return {
        getSnapshot: cloneSnapshot,
        hydrate,
        startMain,
        stopMain,
        startBackground,
        stopBackground,
        switchBackgroundToMain,
        adjustTimer,
        undoTimerAdjust,
        getRemainingAdjBudget,
        getNextAdjUnlockMin,
        lastAdjId,
        addLap,
        addNote,
        ackAutoPause,
        checkAutoPause,
        endFocus,
        endSession,
        tick: emitTick,
    };
}
