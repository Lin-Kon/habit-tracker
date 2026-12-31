/* timer-bridge.js: Life OS host bridge helpers for the incubating @lin-kon/timer core.
   Handles legacy migrations, cross-app target search, dayStart attribution,
   habit vs. state.timeLogs persistence routing, and keepDays compaction. */

import { state } from "./state.js";
import { ds } from "./dates.js";
import { addEntry, compactEntries, keepDays } from "./stats.js";
import { TODAY, addDays, formatDate, formatTime, pad2 } from "./time-math.js";
import {
    createCustomTarget,
    defaultPomoConfig,
    mergeBackgrounds,
    normalizeTarget,
    pruneIntervals,
    targetKey,
} from "./timer-core/timer-core.js";

/** Attribute a timestamp to the active logical day using `dayStart` (fallback `rollover`, default 4). */
export function dayKeyFor(ts = Date.now()) {
    const raw = state.settings?.dayStart ?? state.settings?.rollover ?? 4;
    const startHour = Number.isFinite(Number(raw)) ? Math.max(0, Math.min(23, Math.floor(Number(raw)))) : 4;
    const d = new Date(ts);
    const calDay = ds(d);
    return d.getHours() < startHour ? addDays(calDay, -1) : calDay;
}

/** Build an opaque TimerTarget from a Life OS habit object. */
export function habitToTarget(h) {
    if (!h || typeof h !== "object" || !h.id) { return null; }
    /** @type {any} */
    const t = { kind: "habit", id: String(h.id), label: String(h.name || h.id) };
    if (h.color) { t.color = String(h.color); }
    if (h.icon) { t.icon = String(h.icon); }
    return t;
}

/** Normalize a legacy `{ id, at }` or universal `{ target, at, ... }` timer entry. */
export function normalizeTimerEntry(entry, habits = state.habits) {
    if (!entry || typeof entry !== "object") { return null; }
    const at = Number(entry.at);
    if (!Number.isFinite(at)) { return null; }

    let target = null;
    if (entry.target && typeof entry.target === "object") {
        target = normalizeTarget(entry.target);
        if (target && target.kind === "habit" && target.id) {
            const h = habits.find(x => x.id === target.id);
            if (!h) { return null; }
            target = habitToTarget(h) || target;
        }
    } else if (entry.id) {
        const h = habits.find(x => x.id === entry.id);
        if (!h) { return null; }
        target = habitToTarget(h);
    }

    if (!target) { return null; }
    const key = typeof entry.key === "string" && entry.key.trim() ? entry.key.trim() : targetKey(target);
    /** @type {any} */
    const out = {
        key,
        target,
        at,
        mode: entry.mode === "countdown" || entry.mode === "pomodoro" ? entry.mode : "stopwatch",
        durationSecs: Number.isFinite(entry.durationSecs) && entry.durationSecs > 0 ? Math.round(entry.durationSecs) : null,
        laps: Array.isArray(entry.laps) ? entry.laps.slice() : [],
        notes: Array.isArray(entry.notes) ? entry.notes.slice() : [],
        ackAt: Number(entry.ackAt) || 0,
        warned: Number(entry.warned) || 0,
    };
    if (target.kind === "habit" && target.id) {
        out.id = target.id;
    }
    return out;
}

/**
 * Migrate legacy timer settings into canonical Phase 2 shapes in place:
 * - `{ id, at }` main timer -> `{ key, target, at, ... }`
 * - single `settings.bg` -> `settings.bgs[]`
 * - `pomo.bgPaused` string -> `pomo.bgPausedKeys[]`
 */
export function migrateTimerState(now = Date.now()) {
    const S = state.settings;
    const habits = Array.isArray(state.habits) ? state.habits : [];

    const prevPomo = S.pomo && typeof S.pomo === "object" ? S.pomo : {};
    S.pomo = Object.assign(defaultPomoConfig(), { bgPaused: null }, prevPomo);
    const P = S.pomo;
    if (!Array.isArray(P.bgPausedKeys)) { P.bgPausedKeys = []; }
    if (typeof P.bgPaused === "string" && P.bgPaused.trim()) {
        const legacyId = P.bgPaused.trim();
        const h = habits.find(x => x.id === legacyId);
        const tk = `habit:${legacyId}`;
        if (!P.bgPausedKeys.some(x => (typeof x === "string" ? x : x?.key) === tk)) {
            P.bgPausedKeys.push({
                key: tk,
                target: h ? habitToTarget(h) : { kind: "habit", id: legacyId, label: legacyId },
            });
        }
    }

    if (!Array.isArray(S.ivs)) { S.ivs = []; }
    if (!Array.isArray(S.goals)) { S.goals = []; }
    if (!S.hv) { S.hv = { mode: "list", sort: "manual" }; }
    if (!Array.isArray(state.timeLogs)) { state.timeLogs = []; }

    if (S.run) {
        S.run = normalizeTimerEntry(S.run, habits);
    }

    const combinedBgs = [];
    if (Array.isArray(S.bgs)) {
        for (const item of S.bgs) {
            const norm = normalizeTimerEntry(item, habits);
            if (norm) { combinedBgs.push(norm); }
        }
    }
    if (S.bg) {
        const normLegacy = normalizeTimerEntry(S.bg, habits);
        if (normLegacy) { combinedBgs.push(normLegacy); }
    }
    S.bgs = mergeBackgrounds(combinedBgs);
    S.bg = S.bgs.length ? S.bgs[0] : null;
    S.orph = 0;

    if (!S.run && !P.brk) { P.phase = null; }
    S.ivs = pruneIntervals(S.ivs, now, 180);
}

/**
 * Compact `state.timeLogs` entries older than `state.settings.keepDays` into
 * per-day, per-targetKey, per-side duration summaries while dropping raw laps/notes.
 */
export function compactTimeLogs() {
    if (!Array.isArray(state.timeLogs) || !state.timeLogs.length) { return; }
    const lim = addDays(TODAY(), -keepDays());
    const recent = [];
    /** @type {Map<string, any>} */
    const oldBuckets = new Map();

    for (const row of state.timeLogs) {
        if (!row || typeof row !== "object" || !row.date || !row.target) { continue; }
        if (row.date >= lim) {
            recent.push(row);
            continue;
        }
        const tk = targetKey(row.target);
        const side = row.side === "b" ? "b" : "p";
        const bucketKey = `${row.date}|${tk}|${side}`;
        const prev = oldBuckets.get(bucketKey);
        const secs = Math.max(0, Number(row.secs) || 0);
        if (!prev) {
            oldBuckets.set(bucketKey, {
                id: row.id || `tl-${row.date}-${tk.replace(/[^\w-]/g, "_")}-${side}`,
                date: row.date,
                start: "",
                secs,
                side,
                target: { ...row.target },
                c: 1,
            });
        } else {
            prev.secs += secs;
            prev.target = { ...row.target };
        }
    }

    state.timeLogs = [...oldBuckets.values(), ...recent];
}

let timeLogSeq = 0;

/**
 * Route a completed session from the timer core into Life OS storage:
 * - `kind: "habit"` -> `h.ent` via `addEntry()` (preserves streaks/badges/reports)
 * - non-habit & custom -> `state.timeLogs`
 */
export function routeCompletedSession(session) {
    if (!session || !session.target) { return null; }
    const startAt = Number(session.at) || Date.now();
    const s = new Date(startAt);
    const dateStr = dayKeyFor(startAt);
    const hhmm = `${pad2(s.getHours())}:${pad2(s.getMinutes())}`;
    const secs = Math.max(1, Math.round(Number(session.secs) || 1));

    if (session.target.kind === "habit" && session.target.id) {
        const h = state.habits.find(x => x.id === session.target.id);
        if (!h) { return null; }
        addEntry(h, dateStr, { t: hhmm, d: secs, ...(session.side === "b" ? { s: "b" } : {}) });
        compactEntries();
        return { h, secs, target: session.target, side: session.side };
    }

    if (!Array.isArray(state.timeLogs)) { state.timeLogs = []; }
    /** @type {any} */
    const log = {
        id: `tl-${startAt}-${(++timeLogSeq).toString(36)}`,
        date: dateStr,
        start: hhmm,
        secs,
        side: session.side === "b" ? "b" : "p",
        target: { ...session.target },
    };
    if (Array.isArray(session.laps) && session.laps.length) { log.laps = session.laps.slice(); }
    if (Array.isArray(session.notes) && session.notes.length) { log.notes = session.notes.slice(); }
    state.timeLogs.push(log);
    compactTimeLogs();
    return { log, secs, target: session.target, side: session.side };
}

/**
 * Search across all timeable Life OS entities plus an instant custom-label option.
 * @param {string} [query]
 * @param {(h: any) => boolean} [habitFilter]
 */
export function searchTimerTargets(query = "", habitFilter = null) {
    const q = String(query ?? "").trim();
    const ql = q.toLowerCase();
    const matches = text => !ql || String(text || "").toLowerCase().includes(ql);
    const out = [];

    for (const h of state.habits || []) {
        if (!h || h.archived || h.type === "group" || h.type === "time") { continue; }
        if (habitFilter && !habitFilter(h)) { continue; }
        if (matches(h.name)) {
            out.push(habitToTarget(h));
        }
    }
    for (const t of state.tasks || []) {
        if (!t || t.status === "completed" || t.status === "cancelled" || t.status === "done") { continue; }
        if (matches(t.title)) {
            out.push({ kind: "task", id: String(t.id), label: String(t.title) });
        }
    }
    for (const g of state.settings?.goals || []) {
        if (!g || g.archived || g.status === "done" || g.status === "completed") { continue; }
        const label = g.name || g.title || "";
        if (label && matches(label)) {
            out.push({ kind: "goal", id: String(g.id), label: String(label) });
        }
    }
    for (const p of state.promises || []) {
        if (!p || p.status !== "active") { continue; }
        if (matches(p.title)) {
            out.push({ kind: "promise", id: String(p.id), label: String(p.title) });
        }
    }
    for (const mp of state.memoryPalaces || []) {
        if (!mp) { continue; }
        if (matches(mp.name)) {
            out.push({ kind: "palace", id: String(mp.id), label: String(mp.name) });
        }
    }
    for (const kb of state.knowledgeBank || []) {
        if (!kb) { continue; }
        if (matches(kb.title)) {
            out.push({ kind: "note", id: String(kb.id), label: String(kb.title) });
        }
    }
    for (const ex of state.experiments || []) {
        if (!ex) { continue; }
        const label = ex.title || ex.name || "";
        if (label && matches(label)) {
            out.push({ kind: "experiment", id: String(ex.id), label: String(label) });
        }
    }

    if (q) {
        out.push(createCustomTarget(q));
    }
    return out;
}

/**
 * Resolve any legacy habit object/id or universal target ref into an opaque TimerTarget.
 */
export function resolveTargetRef(ref) {
    if (!ref) { return null; }
    if (typeof ref === "string") {
        const h = state.habits.find(x => x.id === ref);
        return h ? habitToTarget(h) : createCustomTarget(ref);
    }
    if (typeof ref === "object") {
        if (ref.kind && ref.label) { return normalizeTarget(ref); }
        if (ref.id && ref.name) { return habitToTarget(ref); }
        return normalizeTarget(ref);
    }
    return null;
}

/** Build the default host bridge options object for `createTimerEngine`. */
export function createHostBridgeOptions(overrides = {}) {
    return {
        now: overrides.now || (() => Date.now()),
        dayKey: overrides.dayKey || dayKeyFor,
        searchTargets: overrides.searchTargets || searchTimerTargets,
        onSessionComplete: overrides.onSessionComplete || routeCompletedSession,
        persist: overrides.persist || (snap => {
            const S = state.settings;
            S.run = snap.main ? {
                ...snap.main,
                ...(snap.main.target?.kind === "habit" && snap.main.target.id ? { id: snap.main.target.id } : {}),
            } : null;
            S.bgs = (snap.backgrounds || []).map(b => ({
                ...b,
                ...(b.target?.kind === "habit" && b.target.id ? { id: b.target.id } : {}),
            }));
            S.bg = S.bgs.length ? S.bgs[0] : null;
            S.ivs = snap.ivs || [];
            state.adjLog = snap.adjLog || [];
            if (snap.pomo) {
                const bgPausedKeys = snap.pomo.bgPausedKeys || [];
                S.pomo = {
                    ...S.pomo,
                    ...snap.pomo,
                    bgPausedKeys,
                    // Legacy compatibility mirror for single habit pause reads
                    bgPaused: bgPausedKeys.length && bgPausedKeys[0]?.target?.kind === "habit"
                        ? bgPausedKeys[0].target.id
                        : (typeof bgPausedKeys[0] === "string" && bgPausedKeys[0].startsWith("habit:")
                            ? bgPausedKeys[0].slice(6)
                            : null),
                };
            }
        }),
        notify: overrides.notify || (() => { }),
        onTick: overrides.onTick || (() => { }),
        formatTime: overrides.formatTime || formatTime,
        formatDate: overrides.formatDate || formatDate,
    };
}
