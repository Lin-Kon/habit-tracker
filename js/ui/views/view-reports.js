import { state, ui } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { PAL, act, isDone, safeColor } from "#domain/habits.js";
import { summarizePersonalPace } from "#domain/benchmarks.js";
import { keepDays } from "#domain/stats.js";
import { categoryRollup, conditionWeightedStats, groupRollup, groupsInScope, habitStatLine, rangeStart, rangeStats, recentNoteDates, reportCards, resolveScope, timeSpent, timedByPeriod, weekdayCompletion, weeklyCompletion } from "#domain/reports-logic.js";
import { TODAY, WD, fmt, formatTime, formatTimeRange, hmFmt, parse, pct, r1, tstr } from "#domain/time-math.js";

import { deleteSleepLog } from "#application/home-commands.js";
import { getVault } from "#application/ports.js";

import { confirmDialog } from "#ui/kit/confirm.js";
import { navPush } from "#ui/kit/nav.js";
import { html, markup } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onInput, render } from "#ui/kit/ui-kit.js";
import { ci, ic } from "./view-day.js";

/* view-reports.js: the Reports tab, drawn with html templates. Scope = combined, a category, a group or a single habit.
   Two collapsible sections: Summary and Details. reports-logic.js decides every number and list; this file only draws them. */

/* ---- charts */
const weekBar = (ws, p, color) => html`<div class="wk" title="Week of ${fmt(ws, { day: "numeric", month: "short" })}: ${p}%"><i style="height:${p}%${color ? ";background:" + safeColor(color) : ""}"></i>${parse(ws).getDate()}</div>`;
export function weekBars(list, color) {
    return html`<div class="chart">${weeklyCompletion(list, TODAY(), state.settings.weekStart).map(b => weekBar(b.ws, b.p, color))}</div>`;
}
const dayBar = (w, p) => html`<div class="wk" title="${WD[w]}: ${p}%"><i style="height:${p}%"></i>${WD[w]}<br>${p}%</div>`;
export function dowBars(list, from, to) {
    return html`<div class="chart">${weekdayCompletion(list, from, to).map(({ w, p }) => dayBar(w, p))}</div>`;
}

/* ---- scope */
/** Resolve the active report scope without mutating ui.repScope during render. */
export function scopeInfo() {
    return resolveScope(ui.repScope);
}

/** Update the active report range (days, or 0 for all time) and re-render. */
export function setReportRange(rng) {
    ui.rng = +rng;
    render();
}

/** Update the active report scope, normalizing it and optionally pushing history. */
export function setReportScope(scope, { push = false, scrollTop = false } = {}) {
    if (push) { navPush(); }
    ui.repScope = resolveScope(scope).id;
    render();
    if (scrollTop && typeof window !== "undefined") { window.scrollTo(0, 0); }
}
const scopeOption = (value, name, on) => html`<option value="${value}"${on ? " selected" : ""}>${name}</option>`;
const scopeSelect = (S, A, groups) => html`
    <select class="scope" id="scope" aria-label="Report scope">
        <option value="all">Combined: all habits</option>
        <optgroup label="Categories">
            ${state.cats.filter(c => A.some(x => x.cat === c.id)).map(c => scopeOption("c:" + c.id, c.name, S.c === c))}</optgroup>
            ${groups.length ? html`
        <optgroup label="Groups">${groups.map(x => scopeOption(x.id, x.name, S.g === x))}</optgroup>` : ""}
        <optgroup label="Habits">${A.filter(x => x.type !== "group").map(x => scopeOption(x.id, x.name, S.one === x))}</optgroup>
    </select>`;
const RANGES = [[7, "7 days"], [30, "30 days"], [90, "90 days"], [0, "All time"]];
const rangeTabs = () => html`<div class="rng" role="group" aria-label="Report time range">${RANGES.map(([v, l]) => html`<button class="tab" data-rng="${v}" aria-pressed="${String(ui.rng === v)}">${l}</button>`)}</div>`;

/* ---- cards and rows */
const statCard = ([value, label]) => html`<div class="stat"><b>${value}</b><small>${label}</small></div>`;
export const grpTag = h => { const g = h.parent && state.habits.find(x => x.id === h.parent); return g ? html` <span class="meta">· ${g.name}</span>` : ""; };
/* label and extra are markup (a template result) or plain text; plain text is escaped. */
export const mrow = (label, color, p, extra, scope) => html`<div class="habit sm" style="--c:${safeColor(color)}"><div class="mh"><div class="name">${label}</div><button class="link" data-scope="${scope}">Details</button></div><div class="meter"><i style="width:${pct(p.dn, p.el)}%"></i></div><div class="meta">${pct(p.dn, p.el)}% · ${p.dn} of ${p.el} days${extra}</div></div>`;
export function habitExtra(x, p) {
    const L = habitStatLine(x, p), wk = L.weekly ? " wk" : "";
    const base = html` · ${L.freq} · streak ${L.streak}${wk} · best ${L.best}${wk}`;
    if (L.num) { return html`${base}<br>Total ${r1(L.num.total)} ${x.unit || ""} · average ${r1(L.num.average)} per logged day`; }
    if (L.time) { return html`${base}<br>Average ${formatTime(tstr(L.time.avg))} · earliest ${formatTime(tstr(L.time.min))} · latest ${formatTime(tstr(L.time.max))}`; }
    return base;
}
/* A collapsible section. body is a template result, an array of them, or (as insights.js passes it) a string of markup built elsewhere. */
export const rsec = (id, title, body, def, count) => {
    const o = openSec[id] === undefined ? def : openSec[id];
    return html`<details class="rs" data-sec="${id}"${o ? " open" : ""}><summary>${title}${count !== undefined ? html` <span class="meta">(${count})</span>` : ""}</summary>${markup(body)}</details>`;
};

/* ---- time spent: visual balance ring + 2-column category chip grid. total is what the percentages are shares of. */
const RING_R = 52;
const RING_C = 2 * Math.PI * RING_R;
const splitBar = (parts, total) => {
    const safeTotal = Math.max(1, total);
    let offset = 0;
    const rings = parts.filter(g => g.m > 0).map(g => {
        const len = (g.m / safeTotal) * RING_C;
        const dashOffset = -offset;
        offset += len;
        return html`<circle class="rt-donut-seg" cx="66" cy="66" r="${RING_R}" stroke="${safeColor(g.color)}" stroke-dasharray="${len.toFixed(2)} ${RING_C.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"/>`;
    });
    return html`<div class="rt-balance-row">
        <div class="rt-donut-wrap">
            <svg class="rt-donut" viewBox="0 0 132 132" aria-label="Time breakdown totaling ${hmFmt(total)}">
                <circle class="rt-donut-track" cx="66" cy="66" r="${RING_R}"/>
                ${rings}
            </svg>
            <div class="rt-donut-center">
                <span class="rt-donut-val">${hmFmt(total)}</span>
                <span class="rt-donut-lbl">Total time</span>
            </div>
        </div>
        <div class="rt-cat-grid">
            ${parts.map(g => html`<div class="rt-cat-chip">
                <span class="rt-cat-left"><svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true"><circle cx="4.5" cy="4.5" r="4.5" fill="${safeColor(g.color)}"/></svg>${g.name}</span>
                <span class="rt-cat-val">${hmFmt(g.m)} · ${pct(g.m, total)}%</span>
            </div>`)}
        </div>
    </div>`;
};
export function timeSection(per, one, S) {
    const T = timeSpent(per, one, S);
    if (one) { return T.total > 0 ? html`<div class="cards"><div class="stat"><b>${hmFmt(T.total)}</b><small>Time spent</small></div></div>` : ""; }
    const note = T.missing.length ? " Not counted (no time set): " + T.missing.slice(0, 6).join(", ") + (T.missing.length > 6 ? " and " + (T.missing.length - 6) + " more" : "") + ". Add minutes per check-in or per unit in a habit’s edit panel to include it. Time-of-day habits are never counted." : "";
    if (!T.total) { return html`<h2>Where your time goes</h2><p class="empty">No time logged in this range yet.${note}</p>`; }
    const G = T.parts.map(g => g.h ? { name: html`${ic(g.h)}${g.h.name}`, color: g.h.color, m: g.m } : { name: html`${ci(g.c)}${g.c.name}`, color: g.c.color, m: g.m });
    return html`<h2>Where your time goes</h2>${splitBar(G, T.total)}<p class="legend">${hmFmt(T.total)} in total for this range, from your logged minutes and any minutes per unit you set.${note}</p>`;
}

/* ---- the two collapsible sections of the screen */
function contextSection(per) {
    const ctx = conditionWeightedStats(per, state.moodLogs);
    if (!ctx.evidence.loggedDays) { return ""; }
    const cards = [
        [ctx.weightedPct + "%", "Effort-weighted"],
        [ctx.rawPct + "%", "Raw on checked-in days"],
        [ctx.evidence.loggedDays, "Check-in days"],
    ];
    if (ctx.evidence.smallStepsOnLowDays) {
        cards.push([ctx.evidence.smallStepsOnLowDays, "Small steps on low days"]);
    }
    const comp = ctx.comparison
        ? html`<p class="meta">Evidence: ${ctx.comparison.lowDn}/${ctx.comparison.lowEl} done on low-energy/mood days (${ctx.comparison.lowPct}%) · ${ctx.comparison.normalDn}/${ctx.comparison.normalEl} done on steady days (${ctx.comparison.normalPct}%).</p>`
        : "";
    return rsec("rctx", "Effort in context", html`<div class="cards">${cards.map(statCard)}</div><p class="note">${ctx.summary}</p>${comp}`, true);
}
function paceSection(L, t) {
    const completedDates = L.flatMap(h => {
        if (!h || h.type === "group" || !h.done) { return []; }
        return Object.keys(h.done).filter(d => isDone(h, d));
    });
    if (!completedDates.length) { return ""; }
    const pace7 = summarizePersonalPace({ completedDates, todayIso: t, windowDays: 7 });
    const pace30 = summarizePersonalPace({ completedDates, todayIso: t, windowDays: 30 });
    const delta7 = pace7.delta > 0 ? `+${pace7.delta}` : `${pace7.delta}`;
    const delta30 = pace30.delta > 0 ? `+${pace30.delta}` : `${pace30.delta}`;
    const cards = [
        [pace7.currentCount, "Done, last 7d"],
        [delta7, "vs prior 7d"],
        [pace30.currentCount, "Done, last 30d"],
        [delta30, "vs prior 30d"],
    ];
    return rsec("rpace", "Personal pace", html`<div class="cards">${cards.map(statCard)}</div><p class="note">Offline comparison against your own previous equal-length window (${pace7.activeDays} active days in the last 7d).</p>`, true);
}
function summarySection(S, L, one, per, from, t, dn, el) {
    const cards = reportCards(S, L, one, per, dn, el);
    const pace = paceSection(L, t);
    const wk = html`<h2>Weekly completion, last 12 weeks</h2>${weekBars(L, one && one.color)}<p class="legend">Share of due habit-days completed in each week. Labels are the first day of each week.</p>`;
    const dw = html`<h2>By day of the week</h2>${dowBars(L, from, t)}<p class="legend">Share of due days completed on each weekday over the selected range.</p>`;
    return html`<div class="cards">${cards.map(statCard)}</div>${pace}${contextSection(per)}${timeSection(per, one, S)}${whenSection(per)}${wk}${dw}`;
}
const noteItem = (one, d) => html`<li><b>${fmt(d, { day: "numeric", month: "short" })}</b> ${getVault().noteLocked(one, d) ? "🔒 Locked note" : getVault().noteGet(one, d)}</li>`;
function detailsSection(S, L, one, per, groups, from, t) {
    if (one) {
        const ks = recentNoteDates(one);
        return rsec("rn", "Recent notes", ks.length ? html`<ul class="nl">${ks.map(d => noteItem(one, d))}</ul>` : html`<p class="empty">No notes yet.</p>`, ks.length > 0, ks.length);
    }
    const det = [];
    if (!S.c && !S.g) {
        const rows = categoryRollup(per).map(r => mrow(html`${ci(r.c)}${r.c.name}`, r.c.color, r, " · " + r.count + (r.count === 1 ? " habit" : " habits"), "c:" + r.c.id));
        det.push(rsec("rc", "By category", rows, false, rows.length));
    }
    const GL = groupsInScope(S, groups);
    if (GL.length) { det.push(rsec("rg", "By group", GL.map(g => { const r = groupRollup(g, from, t); return mrow(html`${ic(g)}${g.name}`, g.color, r, " · " + r.count + (r.count === 1 ? " sub-habit" : " sub-habits") + " · streak " + r.streak + " · best " + r.best, g.id); }), false, GL.length)); }
    const sleepCfg = state.settings.sleep || {};
    const slp = Object.entries(sleepCfg.log || {}).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7);
    const napEntries = Object.entries(sleepCfg.naps || {}).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7);
    if (slp.length) {
        const avg = Math.round(slp.reduce((s, [, v]) => s + (v.mins || 0), 0) / slp.length);
        const maxSlp = Math.max(480, ...slp.map(([, v]) => Number(v.mins) || 0));
        const rows = html`<div class="rt-block-list">${slp.map(([d, v]) => {
            const mins = Number(v.mins) || 0, w = Math.max(4, Math.min(100, pct(mins, maxSlp)));
            const stretchNote = Array.isArray(v.segments) && v.segments.length > 1 ? ` · ${v.segments.length} stretches` : "";
            const qualNote = v.quality ? ` · ${v.quality}/5` : "";
            const latNote = Number(v.latencyMins) >= 10 ? ` · ${v.latencyMins} min to fall asleep` : "";
            return html`
            <div class="rt-block-row rt-event-rest">
                <div class="rt-block-top">
                    <b>${fmt(d, { day: "numeric", month: "short" })}</b>
                    <span class="row" style="gap:6px;align-items:center">
                        <span class="rt-cat-val">${hmFmt(mins)}</span>
                        <button type="button" class="btn-ghost" data-slp-del="${d}" aria-label="Delete sleep log for ${fmt(d, { day: "numeric", month: "short" })}" title="Delete">×</button>
                    </span>
                </div>
                <div class="rt-mini-bar"><span class="rt-seg rt-seg-rest" style="width:${w}%"></span><span class="rt-seg rt-seg-free" style="width:${100 - w}%"></span></div>
                <div class="rt-block-meta">${formatTimeRange(v.start, v.end)}${stretchNote}${qualNote}${latNote}</div>
            </div>`;
        })}</div>`;
        const napTotal = napEntries.reduce((sum, [, list]) => sum + (Array.isArray(list) ? list.reduce((a, x) => a + (Number(x.mins) || 0), 0) : 0), 0);
        const napLine = napTotal ? html`<p class="note">Naps (recent): ${hmFmt(napTotal)}</p>` : "";
        det.push(rsec("rslp", "Sleep consistency", html`<p class="note">Default schedule: ${formatTimeRange(sleepCfg.start || "01:00", sleepCfg.end || "09:00")} · Avg: ${hmFmt(avg)}</p>${rows}${napLine}`, false, slp.length));
    }
    det.push(rsec("rh", "By habit", per.map(p => mrow(html`${ic(p.h)}${p.h.name}${grpTag(p.h)}`, p.h.color, p, habitExtra(p.h, p), p.h.id)), false, per.length));
    return det;
}
export function repView() {
    const A = act();
    if (!A.length) { return html`<p class="empty">Reports appear once you add a habit.</p>`; }
    const S = scopeInfo(), L = S.L, one = S.one, t = TODAY(), groups = A.filter(x => x.type === "group");
    const head = scopeSelect(S, A, groups);
    if (!L.length) { return html`${head}<p class="empty">No active habits here yet.</p>`; }
    const from = rangeStart(ui.rng, L, t), { per, el, dn } = rangeStats(L, from, t);
    return html`${head}${rangeTabs()}${one && one.desc ? html`<p class="note">${one.desc}</p>` : ""}${rsec("rs", "Summary", summarySection(S, L, one, per, from, t, dn, el), true)}${rsec("rd", "Details", detailsSection(S, L, one, per, groups, from, t), true)}`;
}

/* ---- timed minutes by the time of day each timer entry started. Only shows when timer entries exist, so most people never see it. */
export function whenSection(per) {
    const W = timedByPeriod(per);
    if (!W) { return ""; }
    const rows = W.parts.map(x => ({ name: html`${x.period.name} <span class="meta">${formatTimeRange(x.period.from, x.period.to)}</span>`, m: x.m, color: PAL[x.index % PAL.length] }));
    return html`<h2>When you spend timed minutes</h2>${W.placed ? splitBar(rows, W.placed) : ""}<p class="legend">From ${W.n} timer ${W.n === 1 ? "entry" : "entries"}: ${hmFmt(W.all)} in total${W.unplaced ? ", of which " + hmFmt(W.unplaced) + " has no start time (added without one, or older than the " + keepDays() + "-day detail window)" : ""}. Each entry is placed by the time it started. Detailed entries are kept for ${keepDays()} days; older ones are merged into daily totals.</p>`;
}
/* ---- reports: the range (7, 30, 90 days, all time) and the drill-down into a scope */
onAction("data-rng", el => setReportRange(el.dataset.rng));
onAction("data-scope", el => setReportScope(el.dataset.scope, { push: true, scrollTop: true }));
onInput("scope", el => setReportScope(el.value));
onAction("data-slp-del", async el => {
    const d = el.dataset.slpDel;
    if (!d) { return; }
    const ok = await confirmDialog(`Delete the sleep log for ${fmt(d, { day: "numeric", month: "short" })}?`, {
        title: "Delete sleep log",
        confirmLabel: "Delete",
        cancelLabel: "Cancel",
        tone: "danger",
    });
    if (!ok) { return; }
    if (deleteSleepLog(d)) {
        toast("Sleep log deleted.", false, { tone: "info", duration: 1800 });
        render();
    }
});
