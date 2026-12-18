//  Contains period completion stats, behind-schedule checks, calendar bounds, and timer entry helpers.
import { state } from "./state.js";
import {
    act, cycleEnd, dayVal, dueOn, entBacked, entMins, hasSlots,
    inWin, isDone, isDue, isWeekly, needOf, unitMins, vis, winStart,
} from "./habits.js";
import { periodOf } from "./schedule-rules.js";
import { TODAY, addDays, hm2m, monthShift, nowMin, span, tmin, weekStartOf } from "./time-math.js";

/* stats: el = scheduled days (or weekly targets), dn = how many were met, days = every day in range inside the window, due = scheduled days. */
export function stats(h, from, to) {
    const e = cycleEnd(h), ws = winStart(h);
    if (to > e) { to = e; }
    const s = ws > from ? ws : from;
    if (s > to) { return { el: 0, dn: 0, days: [], due: [] }; }
    const days = span(s, to);
    const t = TODAY(), segs = {};
    let el = 0, dn = 0;
    if (!isWeekly(h)) {
        const due = days.filter(d => isDue(h, d));
        return { el: due.length, dn: due.filter(d => isDone(h, d)).length, days, due };
    }
    days.forEach(d => { const k = weekStartOf(d); (segs[k] = segs[k] || []).push(d); });
    Object.keys(segs).forEach(k => {
        const seg = segs[k], N = needOf(h, k), done = seg.filter(d => isDone(h, d)).length, wEnd = addDays(k, 6);
        if (k <= t && wEnd >= t && to >= t) {
            if (done >= N) {
                el += N;
                dn += N;
            } else if (done + span(t, wEnd).length < N) {
                el += N;
                dn += done;
            }
        } else {
            const tg = Math.min(N, seg.length);
            el += tg;
            dn += Math.min(tg, done);
        }
    });
    return { el, dn, days, due: days };
}

export function dayStat(list, d) {
    let n = 0, t = 0;
    if (d > TODAY()) { return { n, t }; }
    list.forEach(h => {
        if (dueOn(h, d)) {
            t++;
            if (isDone(h, d)) { n++; }
        }
    });
    return { n, t };
}

export function timeStats(h, days) {
    const v = days.filter(d => h.done[d]).map(d => tmin(h.done[d]));
    return v.length
        ? { n: v.length, avg: v.reduce((a, b) => a + b, 0) / v.length, min: Math.min(...v), max: Math.max(...v) }
        : null;
}

/* Time spent. A number habit counts if its unit is minutes or hours, or if "minutes per unit" (mpu) is set (e.g. 40 per TV episode).
   A yes/no habit counts mpu minutes per completed check-in. Time-of-day habits and groups are never counted. */
export const isTimed = h => h.timer ? true : h.type === "yes" ? h.mpu > 0 : h.type === "num" ? (unitMins(h) > 0 || h.mpu > 0) : false;

export const minsOf = (h, d) => {
    if (h.type === "group" || h.type === "time" || !inWin(h, d)) { return 0; }
    if (h.timer || entBacked(h)) {
        const E = entMins(h, d);
        if (E > 0) { return E; }
    }
    const v = dayVal(h, d) || 0;
    if (h.type === "yes") { return h.mpu > 0 ? v * h.mpu : 0; }
    const u = unitMins(h);
    return u ? v * u : (h.mpu > 0 ? v * h.mpu : 0);
};

/* ---- time-of-day deadlines ("finish by the end of the morning") */
export function behindList() {
    const t = TODAY(), now = nowMin(), out = [];
    act().forEach(h => {
        if (h.type === "group" || isWeekly(h) || !vis(h, t) || !isDue(h, t) || isDone(h, t)) { return; }
        if (hasSlots(h)) {
            const v = h.done[t] || {};
            h.slots.forEach(s => {
                const p = periodOf(s.by);
                if (p && hm2m(p.to) < now && !v[s.id]) { out.push({ h, slot: s, p }); }
            });
        } else {
            const p = periodOf(h.by);
            if (p && hm2m(p.to) < now) { out.push({ h, p }); }
        }
    });
    return out;
}

/* ---- calendar browsing limits: 3 months ahead; back to one month before the earliest record (a start date or a logged entry) */
export function bounds() {
    const t = TODAY();
    let first = t;
    state.habits.forEach(h => {
        [h.created].concat(Object.keys(h.done)).concat(Object.keys(h.ent || {})).forEach(x => {
            if (x < first) { first = x; }
        });
    });
    const min = monthShift(first.slice(0, 7), -1) + "-01";
    const max = addDays(monthShift(t.slice(0, 7), 4) + "-01", -1);
    return { min, max, minYM: min.slice(0, 7), maxYM: max.slice(0, 7) };
}

/* ---- optional timer: start, pause, resume and manual entries */
export function tmValue(h) { return !!h.timer && h.type === "num" && !hasSlots(h) && unitMins(h) > 0; }
export function keepDays() { return state.settings.keepDays || 30; }

export function compactEntries() {
    const lim = addDays(TODAY(), -keepDays());
    state.habits.forEach(h => {
        if (!h.ent) { return; }
        Object.keys(h.ent).forEach(d => {
            const es = h.ent[d];
            if (!es || !es.length) {
                delete h.ent[d];
                return;
            }
            if (d < lim && !(es.length === 1 && es[0].c)) {
                h.ent[d] = [{ t: "", d: es.reduce((a, e) => a + e.d, 0), c: 1 }];
            }
        });
    });
}

export function addEntry(h, d, e) {
    h.ent = h.ent || {};
    const cur = h.ent[d] || (h.ent[d] = []);
    if (!cur.length && tmValue(h) && h.done[d] > 0) {
        cur.push({ t: "", d: Math.round(h.done[d] * unitMins(h) * 60), man: 1 });
        delete h.done[d];
    }
    cur.push(e);
    cur.sort((a, b) => (a.t || "").localeCompare(b.t || ""));
    if (h.type === "yes" && !h.done[d] && e.d >= 60) { h.done[d] = 1; }
    if (h.skip) { delete h.skip[d]; }
}

export function runH() {
    return state.settings.run ? state.habits.find(h => h.id === state.settings.run.id) : null;
}
