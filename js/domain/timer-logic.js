import { state } from "./state.js";
import { onNormalize } from "./core.js";
import { ds } from "./dates.js";
import { hasSlots, vis } from "./habits.js";
import { addEntry, compactEntries } from "./stats.js";
import { TODAY, pad2 } from "./time-math.js";

/* timer-logic.js: the rules of the dual timers (primary + background), the pomodoro rounds and the interval log used for overlap insights.
   No screen, no notification, no timer of its own: it changes state and returns what happened. timers.js draws the bars, ticks, notifies and handles clicks.
   settings.run = primary {id,at}; settings.bg = background {id,at}; settings.orph = when the primary stopped while a background was running (grace period);
   settings.ivs = [{h,a,b,s:"p"|"b"}] live timer intervals (kept 180 days) used for overlap; settings.pomo = pomodoro state and options.
   A background timer entry is a normal h.ent entry with s:"b". A habit may be flagged h.bg (can run in background) and linked to an objective via h.obj. */
export const GRACE = 120000, LONGRUN = 6 * 3600000, AUTOPAUSE_GRACE = 15 * 60000;
export const bgH = () => state.settings.bg ? state.habits.find(h => h.id === state.settings.bg.id) || null : null;
export const canTime = h => h.type !== "group" && h.type !== "time" && !h.archived && !hasSlots(h) && vis(h, TODAY());
export const runLong = () => !!state.settings.run && Date.now() - state.settings.run.at > LONGRUN;
export const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return pad2(Math.floor(s / 60)) + ":" + pad2(s % 60); };
export function tNorm() {
    state.settings.pomo = Object.assign({ on: false, focus: 25, short: 5, long: 15, every: 4, n: 0, nd: "", bgKeep: true, autoPause: 4, phase: null, at: 0, brk: null, bgPaused: null }, state.settings.pomo || {});
    const P = state.settings.pomo;
    if (!Array.isArray(state.settings.ivs))
        {state.settings.ivs = [];}
    if (!Array.isArray(state.settings.goals))
        {state.settings.goals = [];}
    if (!state.settings.hv)
        {state.settings.hv = { mode: "list", sort: "manual" };}
    if (state.settings.bg && !state.habits.some(h => h.id === state.settings.bg.id))
        {state.settings.bg = null;}
    if (typeof state.settings.orph !== "number")
        {state.settings.orph = 0;}
    if (!state.settings.run && !P.brk)
        {P.phase = null;}
    if (state.settings.bg && !state.settings.run && !P.brk && !state.settings.orph)
        {state.settings.orph = Date.now();}
    const lim = Date.now() - 180 * 864e5;
    state.settings.ivs = state.settings.ivs.filter(v => v.b >= lim);
}
onNormalize(tNorm);
tNorm();
export const logIv = (h, a, b, s) => state.settings.ivs.push({ h, a, b, s });
/* ---- primary timer: start and stop */
export function runStart(h) {
    state.settings.run = { id: h.id, at: Date.now() };
    const P = state.settings.pomo;
    state.settings.orph = 0;
    if (P.nd !== TODAY()) {
        P.nd = TODAY();
        P.n = 0;
    }
    P.brk = null;
    P.phase = P.on ? "focus" : null;
    P.at = state.settings.run.at;
    if (state.settings.bg && state.settings.bg.id === h.id)
        {stopBg();}
    if (P.bgPaused) {
        const b = state.habits.find(x => x.id === P.bgPaused);
        P.bgPaused = null;
        if (b && b.id !== h.id && !state.settings.bg)
            {state.settings.bg = { id: b.id, at: Date.now() };}
    }
}
export function runStop(endAt = Date.now()) {
    const r = state.settings.run, x = endPrimaryRun(endAt);
    if (x && r) {
        logIv(r.id, r.at, endAt, "p");
        if (state.settings.bg && !state.settings.pomo.brk)
            {state.settings.orph = Date.now();}
    }
    return x;
}
export function endPrimaryRun(endAt = Date.now()) {
    const r = state.settings.run;
    if (!r)
        {return null;}
    state.settings.run = null;
    const h = state.habits.find(x => x.id === r.id);
    if (!h)
        {return null;}
    const secs = Math.max(1, Math.round((endAt - r.at) / 1000)), s = new Date(r.at);
    addEntry(h, ds(s), { t: pad2(s.getHours()) + ":" + pad2(s.getMinutes()), d: secs });
    compactEntries();
    return { h, secs };
}
// export function adjustTimer(which, deltaMin, now = Date.now()) {
//     const r = which === "bg" ? state.settings.bg : state.settings.run;
//     if (!r)
//         return false;
//     r.at = Math.min(now, r.at - deltaMin * 60000);
//     if (which === "run" && state.settings.pomo.on && state.settings.pomo.phase === "focus")
//         state.settings.pomo.at = r.at;
//     return true;
// }
const ADJ_WINDOW = 2 * 60 * 60 * 1000; // 2 hours
const ADJ_CAP = 30;

export function getRemainingAdjBudget(now = Date.now()) {
    const log = (state.settings.adjLog || []).filter(e => now - e.at < ADJ_WINDOW);
    state.settings.adjLog = log; // prune expired entries
    const used = log.reduce((sum, e) => sum + Math.abs(e.min), 0);
    return Math.max(0, ADJ_CAP - used);
}

export function getNextAdjUnlockMin(now = Date.now()) {
    const log = (state.settings.adjLog || []).filter(e => now - e.at < ADJ_WINDOW);
    if (!log.length) {return 0;}
    const oldest = Math.min(...log.map(e => e.at));
    return Math.ceil((oldest + ADJ_WINDOW - now) / 60000);
}

export function lastAdjId() {
    const log = state.settings.adjLog || [];
    return log.length ? log[log.length - 1].id : null;
}
export function adjustTimer(which, deltaMin, now = Date.now()) {
    const r = which === "bg" ? state.settings.bg : state.settings.run;
    if (!r) {return false;}

    const absDelta = Math.abs(deltaMin);
    if (absDelta === 0 || absDelta > getRemainingAdjBudget(now)) {return false;}

    // const elapsedMin = Math.floor((now - r.at) / 60000);
    // if (deltaMin < 0 && absDelta > elapsedMin) return false;

    r.at = Math.min(now, r.at - deltaMin * 60000);
    if (which === "run" && state.settings.pomo.on && state.settings.pomo.phase === "focus") {
        state.settings.pomo.at = r.at;
    }

    const entryId = `${now}-${Math.random().toString(36).slice(2, 7)}`;
    state.settings.adjLog = state.settings.adjLog || [];
    state.settings.adjLog.push({ id: entryId, at: now, min: deltaMin });
    return true; 
}

export function undoTimerAdjust(which, entryId, deltaMin, now = Date.now()) {
    const r = which === "bg" ? state.settings.bg : state.settings.run;
    if (!r) {return false;}

    // Only allow undo if this adjustment is still in the active log (prevents double-undo)
    const log = state.settings.adjLog || [];
    const idx = log.findIndex(e => e.id === entryId);
    if (idx === -1) {return false;}

    // Reverse the delta on the running timer
    r.at = Math.min(now, r.at + deltaMin * 60000);
    if (which === "run" && state.settings.pomo.on && state.settings.pomo.phase === "focus") {
        state.settings.pomo.at = r.at;
    }

    // Remove the entry so the 30-minute rolling budget is refunded
    log.splice(idx, 1);
    return true;
}

export function endSession() {
    const P = state.settings.pomo;
    P.phase = null;
    P.brk = null;
    P.bgPaused = null;
    if (state.settings.run)
        {return runStop();}
    if (state.settings.bg)
        {state.settings.orph = Date.now();}
    return null;
}
/* ---- background */
export function startBg(h) {
    if (!state.settings.run && !state.settings.pomo.brk)
        {return false;}
    if (state.settings.run && state.settings.run.id === h.id)
        {return false;}
    if (state.settings.bg)
        {stopBg();}
    h.timer = true;
    state.settings.bg = { id: h.id, at: Date.now() };
    state.settings.orph = 0;
    return true;
}
export function stopBg() {
    const r = state.settings.bg;
    if (!r)
        {return null;}
    state.settings.bg = null;
    state.settings.orph = 0;
    const h = state.habits.find(x => x.id === r.id);
    if (!h)
        {return null;}
    const now = Date.now(), secs = Math.max(1, Math.round((now - r.at) / 1000)), s = new Date(r.at);
    addEntry(h, ds(s), { t: pad2(s.getHours()) + ":" + pad2(s.getMinutes()), d: secs, s: "b" });
    logIv(h.id, r.at, now, "b");
    compactEntries();
    return { h, secs };
}
export function promoteBg() { const x = stopBg(); if (x) {
    runStart(x.h);
    return x.h;
} return null; }
export function switchBgToMain() {
    if (!state.settings.bg)
        {return null;}
    const stopped = state.settings.run ? runStop() : null;
    const promoted = promoteBg();
    return { stopped, promoted };
}
export function stillTimingDue (now = Date.now()) {
    const P = state.settings.pomo, r = state.settings.run;
    if (!P.autoPause || !r) {return false;}
    const base = r.ackAt || r.at;
    return !!r.warned || (now - base >= P.autoPause * 3600000);
}
export function ackTiming(now = Date.now()) {
    const r = state.settings.run;
    if (!r) {return false;}
    r.ackAt = now;   // starts a fresh 2h/4h/6h/8h countdown from right now
    r.warned = 0;    // clears the warning flag so the 2nd, 3rd, etc. check-ins can fire
    return true;
}
export function checkAutoPause(now = Date.now()) {
    const P = state.settings.pomo, r = state.settings.run;
    if (!P.autoPause || !r)
        {return null;}
    const base = r.ackAt || r.at, limitMs = P.autoPause * 3600000;
    if (now - base < limitMs) {
        if (r.warned) {r.warned = 0;}  
        return null;
    }
    const h = state.habits.find(x => x.id === r.id) || null;
    if (!r.warned) {
        r.warned = now;
        return { action: "warn", h, hours: P.autoPause };
    }
    if (now - r.warned >= AUTOPAUSE_GRACE) {
        const endAt = Math.min(now, base + limitMs);
        const totalHours = Math.round(((endAt - r.at) / 3600000) * 10) / 10;
        const res = runStop(endAt);
        return res ? { action: "paused", h: res.h, secs: res.secs, hours: totalHours } : null;
    }
    return null;
}
export const orphDue = () => !!state.settings.bg && !state.settings.run && !state.settings.pomo.brk && state.settings.orph > 0 && Date.now() - state.settings.orph >= GRACE;
/* ---- pomodoro: a focus round logs as a normal entry, then a break starts. Breaks are not logged.
   Returns the length of the break that starts, or null when no timer was running; the caller decides how to tell the user. */
export function endFocus() {
    const P = state.settings.pomo, r = state.settings.run;
    if (!r)
        {return null;}
    const h = state.habits.find(x => x.id === r.id);
    state.settings.run = null;
    if (h) {
        const s = new Date(P.at);
        addEntry(h, ds(s), { t: pad2(s.getHours()) + ":" + pad2(s.getMinutes()), d: P.focus * 60 });
        compactEntries();
        logIv(h.id, P.at, P.at + P.focus * 60000, "p");
    }
    P.n++;
    const long = P.n % P.every === 0, m = long ? P.long : P.short;
    P.brk = { kind: long ? "long" : "short", until: Date.now() + m * 60000, hid: r.id, over: false };
    P.phase = null;
    if (!P.bgKeep && state.settings.bg) {
        P.bgPaused = state.settings.bg.id;
        stopBg();
    }
    return { minutes: m };
}

/* ---- overlap maths from live intervals */
export function overlapData(days, now = Date.now()) {
    // Non-positive or non-finite ranges mean all-time (lim = 0) instead of shifting lim into the future or NaN
    const d = Number(days);
    const lim = Number.isFinite(d) && d > 0 ? now - d * 864e5 : 0;
    const I = state.settings.ivs
        // Drop malformed imported rows and unknown sides so stray entries never land in bTot
        .filter(v => v && (v.s === "p" || v.s === "b") && Number.isFinite(v.a) && Number.isFinite(v.b))
        // Clamp to [lim, now] so intervals crossing the cutoff or ending ahead of now only count in-range time
        .map(v => ({ ...v, a: Math.max(v.a, lim), b: Math.min(v.b, now) }))
        // Exclude out-of-window rows and inverted timestamps (e.g. clock jump backward before stop)
        .filter(v => v.b > v.a);
    const Pm = I.filter(v => v.s === "p"), B = I.filter(v => v.s === "b");
    const pair = {}, pTot = {}, bTot = {}, pWith = {};
    I.forEach(v => {
        const T = v.s === "p" ? pTot : bTot;
        T[v.h] = (T[v.h] || 0) + (v.b - v.a) / 60000;
    });
    Pm.forEach(p => {
        const spans = [];
        B.forEach(b => {
            const a = Math.max(p.a, b.a), z = Math.min(p.b, b.b);
            if (z > a) {
                const k = p.h + "|" + b.h;
                pair[k] = (pair[k] || 0) + (z - a) / 60000;
                spans.push([a, z]);
            }
        });
        // Merge overlapping background spans for this primary run so pWith[p.h] never double-counts or exceeds pTot[p.h]
        if (spans.length) {
            spans.sort((x, y) => x[0] - y[0]);
            let [cs, ce] = spans[0], covered = 0;
            for (let i = 1; i < spans.length; i++) {
                if (spans[i][0] <= ce) {
                    ce = Math.max(ce, spans[i][1]);
                } else {
                    covered += ce - cs;
                    [cs, ce] = spans[i];
                }
            }
            covered += ce - cs;
            pWith[p.h] = (pWith[p.h] || 0) + covered / 60000;
        }
    });
    return { pair, pTot, bTot, pWith };
}
