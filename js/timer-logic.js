import { state } from "./state.js";
import { TODAY, addEntry, compactEntries, hasSlots, onNormalize, pad2, vis } from "./core.js";
import { ds } from "./dates.js";

/* timer-logic.js: the rules of the dual timers (primary + background), the pomodoro rounds and the interval log used for overlap insights.
   No screen, no notification, no timer of its own: it changes state and returns what happened. timers.js draws the bars, ticks, notifies and handles clicks.
   settings.run = primary {id,at}; settings.bg = background {id,at}; settings.orph = when the primary stopped while a background was running (grace period);
   settings.ivs = [{h,a,b,s:"p"|"b"}] live timer intervals (kept 180 days) used for overlap; settings.pomo = pomodoro state and options.
   A background timer entry is a normal h.ent entry with s:"b". A habit may be flagged h.bg (can run in background) and linked to an objective via h.obj. */
export const GRACE = 120000, LONGRUN = 6 * 3600000;
export const bgH = () => state.settings.bg ? state.habits.find(h => h.id === state.settings.bg.id) || null : null;
export const canTime = h => h.type !== "group" && h.type !== "time" && !h.archived && !hasSlots(h) && vis(h, TODAY());
export const runLong = () => !!state.settings.run && Date.now() - state.settings.run.at > LONGRUN;
export const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return pad2(Math.floor(s / 60)) + ":" + pad2(s % 60); };
export function tNorm() {
    state.settings.pomo = Object.assign({ on: false, focus: 25, short: 5, long: 15, every: 4, n: 0, nd: "", bgKeep: true, phase: null, at: 0, brk: null, bgPaused: null }, state.settings.pomo || {});
    const P = state.settings.pomo;
    if (!Array.isArray(state.settings.ivs))
        state.settings.ivs = [];
    if (!Array.isArray(state.settings.goals))
        state.settings.goals = [];
    if (!state.settings.hv)
        state.settings.hv = { mode: "list", sort: "manual" };
    if (state.settings.bg && !state.habits.some(h => h.id === state.settings.bg.id))
        state.settings.bg = null;
    if (typeof state.settings.orph !== "number")
        state.settings.orph = 0;
    if (!state.settings.run && !P.brk)
        P.phase = null;
    if (state.settings.bg && !state.settings.run && !P.brk && !state.settings.orph)
        state.settings.orph = Date.now();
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
        stopBg();
    if (P.bgPaused) {
        const b = state.habits.find(x => x.id === P.bgPaused);
        P.bgPaused = null;
        if (b && b.id !== h.id && !state.settings.bg)
            state.settings.bg = { id: b.id, at: Date.now() };
    }
}
export function runStop() {
    const r = state.settings.run, x = endPrimaryRun();
    if (x && r) {
        logIv(r.id, r.at, Date.now(), "p");
        if (state.settings.bg && !state.settings.pomo.brk)
            state.settings.orph = Date.now();
    }
    return x;
}
export function endPrimaryRun() {
    const r = state.settings.run;
    if (!r)
        return null;
    state.settings.run = null;
    const h = state.habits.find(x => x.id === r.id);
    if (!h)
        return null;
    const secs = Math.max(1, Math.round((Date.now() - r.at) / 1000)), s = new Date(r.at);
    addEntry(h, ds(s), { t: pad2(s.getHours()) + ":" + pad2(s.getMinutes()), d: secs });
    compactEntries();
    return { h, secs };
}
export function endSession() {
    const P = state.settings.pomo;
    P.phase = null;
    P.brk = null;
    P.bgPaused = null;
    if (state.settings.run)
        return runStop();
    if (state.settings.bg)
        state.settings.orph = Date.now();
    return null;
}
/* ---- background */
export function startBg(h) {
    if (!state.settings.run && !state.settings.pomo.brk)
        return false;
    if (state.settings.run && state.settings.run.id === h.id)
        return false;
    if (state.settings.bg)
        stopBg();
    h.timer = true;
    state.settings.bg = { id: h.id, at: Date.now() };
    state.settings.orph = 0;
    return true;
}
export function stopBg() {
    const r = state.settings.bg;
    if (!r)
        return null;
    state.settings.bg = null;
    state.settings.orph = 0;
    const h = state.habits.find(x => x.id === r.id);
    if (!h)
        return null;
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
export const orphDue = () => !!state.settings.bg && !state.settings.run && !state.settings.pomo.brk && state.settings.orph > 0 && Date.now() - state.settings.orph >= GRACE;
/* ---- pomodoro: a focus round logs as a normal entry, then a break starts. Breaks are not logged.
   Returns the length of the break that starts, or null when no timer was running; the caller decides how to tell the user. */
export function endFocus() {
    const P = state.settings.pomo, r = state.settings.run;
    if (!r)
        return null;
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
export function overlapData(days) {
    const lim = days ? Date.now() - days * 864e5 : 0, I = state.settings.ivs.filter(v => v.b >= lim), Pm = I.filter(v => v.s === "p"), B = I.filter(v => v.s === "b"), pair = {}, pTot = {}, bTot = {}, pWith = {};
    I.forEach(v => { const T = v.s === "p" ? pTot : bTot; T[v.h] = (T[v.h] || 0) + (v.b - v.a) / 60000; });
    Pm.forEach(p => B.forEach(b => { const o = Math.min(p.b, b.b) - Math.max(p.a, b.a); if (o > 0) {
        const m = o / 60000, k = p.h + "|" + b.h;
        pair[k] = (pair[k] || 0) + m;
        pWith[p.h] = (pWith[p.h] || 0) + m;
    } }));
    return { pair, pTot, bTot, pWith };
}
