// schedule-rules.js: Time-of-day periods, period validation, and manual off-days.
import { state } from "./state.js";
import { hm2m, tstr } from "./time-math.js";

export const DEFAULT_PERIODS = [
    { id: "latenight", name: "Late night", from: "00:00", to: "05:00" },
    { id: "morning", name: "Morning", from: "05:00", to: "12:00" },
    { id: "afternoon", name: "Afternoon", from: "12:00", to: "17:00" },
    { id: "evening", name: "Evening", from: "17:00", to: "21:00" },
    { id: "night", name: "Night", from: "21:00", to: "23:59" },
];

export const PMIN = 30;
export const normName = s => String(s).trim().replace(/\s+/g, " ").toLowerCase();

export function fixTo() {
    const P = state.settings.periods;
    P.forEach((p, i) => { p.to = i < P.length - 1 ? P[i + 1].from : "23:59"; });
}

export function fixPeriods() {
    let P = Array.isArray(state.settings.periods)
        ? state.settings.periods.filter(p => p && p.id && p.name && /^\d\d:\d\d$/.test(p.from || ""))
        : [];
    if (P.length && !P.some(p => p.id === "latenight")) {
        P = [{ id: "latenight", name: "Late night", from: "00:00" }].concat(P.filter(p => p.from !== "00:00"));
    }
    P.sort((a, b) => hm2m(a.from) - hm2m(b.from));
    const names = new Set(P.map(p => normName(p.name)));
    const ok = P.length >= 2 &&
        P[0].from === "00:00" &&
        names.size === P.length &&
        P.every((p, i) => i === 0 || hm2m(p.from) - hm2m(P[i - 1].from) >= PMIN) &&
        hm2m("23:59") - hm2m(P[P.length - 1].from) >= PMIN;
    state.settings.periods = ok ? P : DEFAULT_PERIODS.map(p => ({ ...p }));
    fixTo();
}

export function periodStartError(i, v) {
    const P = state.settings.periods;
    if (i === 0) { return "Late night always starts at 00:00."; }
    const lo = hm2m(P[i - 1].from) + PMIN;
    const hi = (i < P.length - 1 ? hm2m(P[i + 1].from) : hm2m("23:59")) - PMIN;
    const m = hm2m(v);
    if (m < lo || m > hi) {
        return P[i].name + " must start between " + tstr(lo) + " and " + tstr(hi) +
            ": after " + P[i - 1].name + " has been running at least " + PMIN + " minutes, and " +
            (i < P.length - 1 ? "at least " + PMIN + " minutes before " + P[i + 1].name + " starts" : "before the day ends") +
            ". Periods can’t overlap or leave gaps.";
    }
    return "";
}

export function periodNameError(i, v) {
    if (!v) { return "A period needs a name."; }
    const dup = state.settings.periods.find((p, j) => j !== i && normName(p.name) === normName(v));
    return dup ? "“" + v + "” is already used by another time of day. Names must be different." : "";
}

export const periodOf = id => state.settings.periods.find(p => p.id === id);

export const guessPeriod = n => {
    const p = state.settings.periods.find(x => x.name.toLowerCase() === String(n).toLowerCase() || x.id === String(n).toLowerCase());
    return p ? p.id : "";
};

/* ---- off days (public holidays and personal days): not scheduled. Streaks skip them, as they skip unscheduled days. */
export function setOffDay(d, k, n) {
    state.settings.days = state.settings.days || {};
    if (k) { state.settings.days[d] = { k, n: String(n || "").trim().slice(0, 40) }; }
    else { delete state.settings.days[d]; }
}
