import { state } from "./state.js";
import { act, dayVal, freqLabel, isDone, isSmall, isWeekly, kids, longest, streak } from "./habits.js";
import { isTimed, minsOf, stats, timeStats } from "./stats.js";
import { addDays, formatTime, hm2m, parse, pct, r1, tstr, wdOrder } from "./time-math.js";

/* reports-logic.js: everything the Reports screen shows, as plain data. Which habits a scope holds, the range, the summary cards (each a [value, label] pair),
   the weekly and weekday bars, the time split, the timed minutes by time of day, the roll-ups and the line of numbers under each habit.
   No HTML and no screen state here, so the rules can be tested by setting a state. view-reports.js only draws; a different front end can use the same functions.
   Labels are plain text; the template that draws them escapes them. */

/* ---- scope and range. A scope is "all", "c:<category id>", a group id or a habit id; an id that matches nothing means "all", and the result's id says so. */
export function resolveScope(scopeId) {
    const A = act();
    if (scopeId.startsWith("c:")) {
        const c = state.cats.find(x => x.id === scopeId.slice(2));
        if (c)
            {return { id: scopeId, L: A.filter(x => x.cat === c.id && x.type !== "group"), c };}
    }
    const x = A.find(y => y.id === scopeId);
    if (x && x.type === "group")
        {return { id: scopeId, L: kids(x), g: x };}
    if (x)
        {return { id: scopeId, L: [x], one: x };}
    return { id: "all", L: A.filter(y => y.type !== "group") };
}
/* The first day of the range: the last `range` days up to today, or (range 0) the earliest start among the habits. */
export const rangeStart = (range, L, today) => range ? addDays(today, -(range - 1)) : L.map(x => x.created).sort()[0];
/* Each habit's stats over the range, and the totals: el scheduled, dn done. */
export function rangeStats(L, from, to) {
    const per = L.map(x => ({ h: x, ...stats(x, from, to) }));
    return { per, el: per.reduce((a, p) => a + p.el, 0), dn: per.reduce((a, p) => a + p.dn, 0) };
}

/* ---- the two bar charts */
/* Share of due habit-days completed in each of the last 12 weeks, oldest first. ws is the first day of the week. */
export function weeklyCompletion(list, today, weekStart) {
    const mon = addDays(today, -((parse(today).getDay() - weekStart + 7) % 7)), out = [];
    for (let i = 11; i >= 0; i--) {
        const ws = addDays(mon, -7 * i), we = addDays(ws, 6) > today ? today : addDays(ws, 6);
        let e = 0, n = 0;
        list.forEach(x => { const s = stats(x, ws, we); e += s.el; n += s.dn; });
        out.push({ ws, p: pct(n, e) });
    }
    return out;
}
/* Share of due days completed on each weekday over the range, in the order the week starts. Days-per-week habits are left out: they have no fixed days. */
export function weekdayCompletion(list, from, to) {
    const e = Array(7).fill(0), n = Array(7).fill(0);
    list.filter(x => !isWeekly(x)).forEach(x => stats(x, from, to).due.forEach(d => { const w = parse(d).getDay(); e[w]++; if (isDone(x, d))
        {n[w]++;} }));
    return wdOrder().map(w => ({ w, p: pct(n[w], e[w]) }));
}

/* ---- time spent */
/* Minutes per part: for a category or group scope, one part per habit ({h, m}); for the combined scope, one per category ({c, m}); biggest first, empty parts left out.
   total is all the minutes; missing is the names of habits that cannot be counted (no minutes set); a single habit has no parts. */
export function timeSpent(per, one, S) {
    const rows = per.map(p => ({ h: p.h, m: p.days.reduce((a, d) => a + minsOf(p.h, d), 0) })), total = rows.reduce((a, x) => a + x.m, 0);
    const missing = per.filter(p => p.h.type !== "time" && !isTimed(p.h)).map(p => p.h.name);
    if (one || !total)
        {return { total, missing, parts: [] };}
    const parts = ((S.c || S.g)
        ? rows.filter(x => x.m > 0).map(x => ({ h: x.h, m: x.m }))
        : state.cats.map(c => ({ c, m: rows.filter(x => x.h.cat === c.id).reduce((a, x) => a + x.m, 0) })).filter(g => g.m > 0)).sort((a, b) => b.m - a.m);
    return { total, missing, parts };
}
/* The index of the time-of-day period a clock time falls in. */
export function periodIdx(t) {
    const P = state.periods;
    for (let i = P.length - 1; i >= 0; i--)
        {if (hm2m(t) >= hm2m(P[i].from))
            {return i;}}
    return 0;
}
/* Timer minutes by the time of day each entry started, or null when there are no timer entries. all and n count every entry; placed is the minutes that have a start time,
   unplaced those that have none; parts are the periods that have minutes ({period, index, m}). */
export function timedByPeriod(per) {
    const P = state.periods, tot = P.map(() => 0);
    let unplaced = 0, all = 0, n = 0;
    per.forEach(p => { const E = p.h.ent; if (!E || !p.h.timer)
        {return;} p.days.forEach(d => (E[d] || []).forEach(e => { const m = e.d / 60; all += m; n++; if (e.t)
        {tot[periodIdx(e.t)] += m;}
    else
        {unplaced += m;} })); });
    if (!all)
        {return null;}
    return { all, n, unplaced, placed: tot.reduce((a, b) => a + b, 0), parts: P.map((period, index) => ({ period, index, m: tot[index] })).filter(x => x.m > 0) };
}

/* ---- the details under the summary */
/* One roll-up per category that has habits in the range: {c, dn, el, count}. */
export function categoryRollup(per) {
    return state.cats.map(c => {
        const ps = per.filter(p => p.h.cat === c.id);
        return ps.length ? { c, dn: ps.reduce((a, p) => a + p.dn, 0), el: ps.reduce((a, p) => a + p.el, 0), count: ps.length } : null;
    }).filter(Boolean);
}
/* The groups a scope lists: none inside a group, those of the category inside a category, all of them for the combined scope. */
export const groupsInScope = (S, groups) => S.g ? [] : (S.c ? groups.filter(g => g.cat === S.c.id) : groups);
export function groupRollup(g, from, to) {
    const s = stats(g, from, to);
    return { g, dn: s.dn, el: s.el, count: kids(g).length, streak: streak(g), best: longest(g) };
}
/* The numbers under a habit: how often, the streak and the best streak (in weeks for a days-per-week habit), and for a number habit the total and the average per
   logged day, or for a time-of-day habit the average, earliest and latest. p is the habit's stats over the range. */
export function habitStatLine(x, p) {
    const out = { freq: freqLabel(x), streak: streak(x), best: longest(x), weekly: isWeekly(x) };
    if (x.type === "num") {
        const total = p.days.reduce((a, d) => a + (dayVal(x, d) || 0), 0), n = p.days.filter(d => dayVal(x, d) > 0).length;
        out.num = { total, average: n ? total / n : 0 };
    }
    else if (x.type === "time") {
        const ts = timeStats(x, p.days);
        if (ts)
            {out.time = ts;}
    }
    return out;
}
/* The dates of a habit's most recent notes, newest first. */
export const recentNoteDates = (h, n = 8) => Object.keys(h.notes).sort().reverse().slice(0, n);

/* ---- the summary cards */

/* The summary cards for a scope. S is the scope, L its habits, per the stats for each habit over the range. */
export function reportCards(S, L, one, per, dn, el) {
    /** @type {Array<[string | number, string]>} */
    const cards = [[pct(dn, el) + "%", "Completion"], [dn + " of " + el, "Habit-days done"]];
    if (one) {
        const U = isWeekly(one) ? "weeks" : "days";
        cards.push([streak(one), "Current streak (" + U + ")"], [longest(one), "Longest streak (" + U + ")"]);
        const sk = Object.keys(one.skip || {}).filter(d => per[0].days.includes(d)).length;
        if (sk) {cards.push([sk, "Days skipped on purpose"]);}
        if (one.type === "num") {
            const p = per[0], tot = p.days.reduce((a, d) => a + (dayVal(one, d) || 0), 0), n = p.days.filter(d => dayVal(one, d) > 0).length;
            const mx = Math.max(0, ...p.days.map(d => dayVal(one, d) || 0));
            cards.push([r1(tot), "Total " + (one.unit || "")], [r1(n ? tot / n : 0), "Average per logged day"], [r1(mx), "Best single day"], [n, "Days logged"]);
        }
        if (one.type === "time") {
            const ts = timeStats(one, per[0].days);
            cards.push([ts ? formatTime(tstr(ts.avg)) : "–", "Average time"], [ts ? formatTime(tstr(ts.min)) : "–", "Earliest"], [ts ? formatTime(tstr(ts.max)) : "–", "Latest"], [ts ? ts.n : 0, "Days logged"]);
        }
    } else {
        const Dd = L.filter(x => !isWeekly(x));
        if (S.g) {cards.push([streak(S.g), "Group streak (days)"], [longest(S.g), "Longest group streak (days)"]);}
        cards.push([Dd.length ? Math.max(...Dd.map(streak)) : "–", "Best current streak (days)"], [Dd.length ? Math.max(...Dd.map(longest)) : "–", "Longest streak ever (days)"]);
    }
    const smallSteps = per.reduce((a, p) => a + p.days.filter(d => isSmall(p.h, d)).length, 0);
    if (smallSteps) {cards.push([smallSteps, "Small steps counted"]);}
    return cards;
}

/* ---- condition-weighted contextual statistics (INTEL-003) */
/* Pure, non-diagnostic interpretation of user effort relative to self-reported mood and energy.
   Low-condition days (mood <= 2 or energy <= 2) carry a 1.5x effort weight so small wins count fairly
   without erasing raw completion stats. Comparisons are only surfaced when both buckets have enough days. */
export function conditionWeightedStats(per, moodLogs = state.moodLogs, { minDays = 3, lowWeight = 1.5 } = {}) {
    const moodByDate = new Map();
    if (Array.isArray(moodLogs)) {
        for (const entry of moodLogs) {
            if (entry && typeof entry.date === "string" && entry.date) {
                moodByDate.set(entry.date, entry);
            }
        }
    }

    const seenDates = new Set();
    let lowDays = 0;
    let normalDays = 0;
    let rawDn = 0;
    let rawEl = 0;
    let weightedDn = 0;
    let weightedEl = 0;
    let lowDn = 0;
    let lowEl = 0;
    let normalDn = 0;
    let normalEl = 0;
    let smallStepsOnLowDays = 0;

    for (const p of per || []) {
        if (!p || !p.h) { continue; }
        const days = Array.isArray(p.due) ? p.due : [];
        for (const d of days) {
            const m = moodByDate.get(d);
            if (!m) { continue; }
            const mood = Number(m.mood);
            const energy = Number(m.energy);
            const isLow = (Number.isFinite(mood) && mood <= 2) || (Number.isFinite(energy) && energy <= 2);
            const w = isLow ? lowWeight : 1;
            const done = isDone(p.h, d);

            if (!seenDates.has(d)) {
                seenDates.add(d);
                if (isLow) { lowDays += 1; } else { normalDays += 1; }
            }
            rawEl += 1;
            weightedEl += w;
            if (done) {
                rawDn += 1;
                weightedDn += w;
                if (isLow && isSmall(p.h, d)) { smallStepsOnLowDays += 1; }
            }
            if (isLow) {
                lowEl += 1;
                if (done) { lowDn += 1; }
            } else {
                normalEl += 1;
                if (done) { normalDn += 1; }
            }
        }
    }

    const loggedDays = seenDates.size;
    const rawPct = pct(rawDn, rawEl);
    const weightedPct = weightedEl > 0 ? Math.min(100, Math.round((weightedDn / weightedEl) * 100)) : 0;
    const confidence = loggedDays < minDays ? "insufficient" : loggedDays < 7 ? "tentative" : "moderate";
    const sortedDates = [...seenDates].sort();
    const comparison = (lowDays >= 2 && normalDays >= 2 && lowEl > 0 && normalEl > 0)
        ? {
            lowPct: pct(lowDn, lowEl),
            normalPct: pct(normalDn, normalEl),
            lowDn,
            lowEl,
            normalDn,
            normalEl,
        }
        : null;

    let summary;
    if (!loggedDays) {
        summary = "Log mood and energy check-ins to see your effort interpreted in context (non-diagnostic).";
    } else if (confidence === "insufficient") {
        summary = `Based on ${loggedDays} mood check-in${loggedDays === 1 ? "" : "s"} (early sample, not a diagnosis): keep logging to unlock contextual comparisons.`;
    } else if (comparison) {
        summary = `Based on ${loggedDays} check-in days (${lowDays} low-energy/mood, ${normalDays} steady; ${confidence} sample, not a diagnosis): ${comparison.lowPct}% on harder days vs. ${comparison.normalPct}% on steady days. Effort-weighted completion is ${weightedPct}% (raw ${rawPct}%).`;
    } else {
        summary = `Based on ${loggedDays} check-in days (${confidence} sample, not a diagnosis): effort-weighted completion is ${weightedPct}% (raw ${rawPct}%). More mixed check-in days are needed before comparing harder vs. steady days.`;
    }

    return {
        rawPct,
        weightedPct,
        rawDn,
        rawEl,
        confidence,
        comparison,
        summary,
        nonDiagnostic: true,
        evidence: {
            loggedDays,
            lowDays,
            normalDays,
            smallStepsOnLowDays,
            from: sortedDates[0] || null,
            to: sortedDates[sortedDates.length - 1] || null,
        },
    };
}
