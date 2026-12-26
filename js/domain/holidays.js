import { state } from "./state.js";
import { ds } from "./dates.js";

export const manualOff = d => !!(state.settings.days && state.settings.days[d]);
/* holidays.js: preset public holidays by country, and the lookup used by scheduling and the calendar.
   Fixed and rule-based dates are computed. Moon-based dates are blank until entered for a year in Settings.
   Check each pack against the official gazette or notice before relying on it. */
export const HOLIDAY_PACKS = {
    US: { name: "United States", holidays: [
            { id: "newyear", name: "New Year's Day", r: { t: "fixed", m: 1, d: 1 } },
            { id: "mlk", name: "Martin Luther King Jr. Day", r: { t: "nth", m: 1, wd: 1, n: 3 } },
            { id: "pres", name: "Presidents' Day", r: { t: "nth", m: 2, wd: 1, n: 3 } },
            { id: "memorial", name: "Memorial Day", r: { t: "last", m: 5, wd: 1 } },
            { id: "juneteenth", name: "Juneteenth", r: { t: "fixed", m: 6, d: 19 } },
            { id: "july4", name: "Independence Day", r: { t: "fixed", m: 7, d: 4 } },
            { id: "labor", name: "Labor Day", r: { t: "nth", m: 9, wd: 1, n: 1 } },
            { id: "columbus", name: "Columbus Day / Indigenous Peoples' Day", r: { t: "nth", m: 10, wd: 1, n: 2 } },
            { id: "veterans", name: "Veterans Day", r: { t: "fixed", m: 11, d: 11 } },
            { id: "thanks", name: "Thanksgiving", r: { t: "nth", m: 11, wd: 4, n: 4 } },
            { id: "xmas", name: "Christmas Day", r: { t: "fixed", m: 12, d: 25 } }
        ] },
    BD: { name: "Bangladesh", holidays: [
            { id: "lang", name: "International Mother Language Day", r: { t: "fixed", m: 2, d: 21 } },
            { id: "indep", name: "Independence Day", r: { t: "fixed", m: 3, d: 26 } },
            { id: "pohela", name: "Bengali New Year (Pohela Boishakh)", r: { t: "fixed", m: 4, d: 14 } },
            { id: "may", name: "May Day", r: { t: "fixed", m: 5, d: 1 } },
            { id: "victory", name: "Victory Day", r: { t: "fixed", m: 12, d: 16 } },
            { id: "xmas", name: "Christmas Day", r: { t: "fixed", m: 12, d: 25 } },
            { id: "eidfitr", name: "Eid-ul-Fitr", r: { t: "moon" } },
            { id: "eidadha", name: "Eid-ul-Azha", r: { t: "moon" } },
            { id: "buddha", name: "Buddha Purnima", r: { t: "moon" } },
            { id: "janm", name: "Janmashtami", r: { t: "moon" } },
            { id: "durga", name: "Durga Puja", r: { t: "moon" } }
        ] }
};
export const HOLLBL = { cur: "Public holiday", own: "Holiday", home: "Home country", personal: "Off day" };
export let holCache = {};
export const holReset = () => { holCache = {}; };
export const hyear = d => +d.slice(0, 4);
export function ruleDate(r, y) {
    if (r.t === "fixed")
        {return ds(new Date(y, r.m - 1, r.d));}
    if (r.t === "nth") {
        const off = (r.wd - new Date(y, r.m - 1, 1).getDay() + 7) % 7;
        return ds(new Date(y, r.m - 1, 1 + off + 7 * (r.n - 1)));
    }
    if (r.t === "last") {
        const last = new Date(y, r.m, 0), off = (last.getDay() - r.wd + 7) % 7;
        return ds(new Date(y, r.m - 1, last.getDate() - off));
    }
    return null;
}
/* A date entered in Settings for one year wins over the built-in rule. */
export function presetDate(code, h, y) { const o = (state.settings.holOverride || {})[code + "|" + h.id + "|" + y]; return o || ruleDate(h.r, y); }
/* Preset holidays for one year, keyed by date. Current country first, then home country if it differs. */
export function holMap(y) {
    if (holCache[y])
        {return holCache[y];}
    const m = {}, /** @type {any} */ p = state.settings.place || {}, codes = [["cur", p.country]];
    if (p.home && p.home !== p.country)
        {codes.push(["home", p.home]);}
    codes.forEach(([src, code]) => {
        const pk = HOLIDAY_PACKS[code];
        if (!pk)
            {return;}
        pk.holidays.forEach(h => {
            if ((state.settings.holOff || {})[code + "|" + h.id])
                {return;}
            const dt = presetDate(code, h, y);
            if (!dt)
                {return;}
            (m[dt] = m[dt] || []).push({ name: h.name, src, code, id: h.id });
        });
    });
    return holCache[y] = m;
}
/* Everything that falls on a day: presets (src cur or home) and custom entries (src own or personal). */
export function holidaysOn(d) {
    const out = (holMap(hyear(d))[d] || []).slice();
    if (state.settings.days && state.settings.days[d])
        {out.push({ name: state.settings.days[d].n || "Off day", src: state.settings.days[d].k === "holiday" ? "own" : "personal" });}
    return out;
}
/* Current-country holidays are not scheduled unless the user turns that off. Home-country holidays are only shown. */
// const presetOff=d=>!!(settings.place&&settings.place.exclude!==false)&&holidaysOn(d).some(x=>x.src==="cur");
/* A national or other preset holiday that pauses this habit. Only the current country counts, and only if the habit opts in. */
export const presetOff = d => holidaysOn(d).some(x => x.src === "cur");
/* A national or other preset holiday that pauses this habit. Only the current country counts, and only if the habit opts in. */
export const offFor = (h, d) => manualOff(d) || (!!h.holPause && presetOff(d));
