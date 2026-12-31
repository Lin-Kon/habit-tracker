import { state, ui } from "#domain/state.js";
import { calInfo, calRows, cellState } from "#domain/calendar-logic.js";
import { gl } from "#domain/goals-logic.js";
import { act, cycleEnd, dueOn, inWin, isDone, logged, patOf, safeColor, skipped, winStart } from "#domain/habits.js";
import { HOLLBL, holidaysOn } from "#domain/holidays.js";
import { planAgendaCountsByDate, planAgendaForDate } from "#domain/plan-agenda.js";
import { bounds, dayStat } from "#domain/stats.js";
import { TODAY, WD, addDays, fmt, monthShift, parse, pct, span, wdOrder, weekStartOf } from "#domain/time-math.js";

import { html } from "#ui/kit/template.js";
import { segmentedTabs } from "#ui/kit/segmented-tabs.js";
import { onAction, onInput, render } from "#ui/kit/ui-kit.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { ci, ic, valText } from "./view-day.js";
import { planIcon } from "./plan-icons.js";

/* view-calendar.js: the Calendar tab (week grid by category, group and habit; month overview; day detail), drawn with html templates.
   calendar-logic.js decides what each cell shows; this file draws it. Browsing is limited by bounds(). */

/* ---- scope picker */
const scopeOption = (value, name, on) => html`<option value="${value}"${on ? " selected" : ""}>${name}</option>`;
export const scopeSel = (id, cur) => {
    const A = act(), G = A.filter(x => x.type === "group");
    return html`<select class="scope" id="${id}" aria-label="Show"><option value="all">All categories</option><optgroup label="Categories">${state.cats.map(c => scopeOption("c:" + c.id, c.name, cur === "c:" + c.id))}</optgroup>${G.length ? html`<optgroup label="Groups">${G.map(x => scopeOption(x.id, x.name, cur === x.id))}</optgroup>` : ""}<optgroup label="Habits">${A.filter(x => x.type !== "group").map(x => scopeOption(x.id, x.name, cur === x.id))}</optgroup></select>`;
};

/* ---- holidays: the dot on a day (empty text when there is none, so callers can test it), the line in a month cell, the class on it */
export const holDot = d => {
    const L = holidaysOn(d).filter(x => x.src !== "personal");
    if (!L.length) { return ""; }
    return html`<i class="hdot${L.some(x => x.src !== "home") ? "" : " home"}" title="${L.map(x => x.name).join(", ")}"></i>`;
};
export const holLine = d => { const dot = holDot(d); return dot ? html`<em class="hl">${dot}</em>` : ""; };
export const holCls = d => { const L = holidaysOn(d); return L.some(x => x.src !== "home") ? "hol" : L.length ? "hol home" : ""; };

/* ---- week grid */
export function wcell(h, d) {
    const s = cellState(h, d);
    if (s.na) { return html`<div class="wc na"></div>`; }
    const val = valText(h, d);
    const status = s.skip ? "skipped"
        : s.ok ? (val ? `done, ${val}` : "done")
            : s.part ? (val ? `partial, ${val}` : "partial")
                : val || (s.off ? "off day" : s.fut ? "upcoming" : "not done");
    const extra = s.off && (s.skip || s.ok || s.part || val) ? ", off day" : "";
    return html`<button class="wc${s.ok ? " ok" : s.part ? " part" : ""}${s.fut ? " fut" : ""}${s.off ? " off" : ""}" style="--c:${safeColor(h.color)}" data-open="${d}" data-pat="${patOf(h)}" aria-label="${h.name}, ${d}, ${status}${extra}">${s.skip ? "skip" : val || "·"}</button>`;
}

const dayHead = (d, t) => html`<div class="wh${d === t ? " today" : ""}">${fmt(d, { weekday: "short" })}<b>${parse(d).getDate()}</b>${holDot(d)}</div>`;
const countText = s => s.t ? s.n + "/" + s.t : "";
const catRow = (r, days) => {
    const all = r.items.flatMap(i => i.list);
    return html`<div class="wcat"><i style="background:${safeColor(r.c.color)}"></i>${ci(r.c)}${r.c.name}</div>${days.map(d => html`<div class="wsum">${countText(dayStat(all, d))}</div>`)}`;
};
const groupRow = (g, list, days) => html`<div class="wgrp" style="--c:${safeColor(g.color)}">${ic(g)}${g.name}</div>${days.map(d => html`<div class="wgs${isDone(g, d) ? " ok" : ""}">${countText(dayStat(list, d))}</div>`)}`;
const habitRow = (x, kid, days) => html`<div class="wn${kid ? " kid" : ""}" style="--c:${safeColor(x.color)}">${ic(x)}${x.name}</div>${days.map(d => wcell(x, d))}`;

export function weekGrid(S) {
    const ws = weekStartOf(ui.calDate), we = addDays(ws, 6), days = span(ws, we), t = TODAY(), ov = x => winStart(x) <= we && cycleEnd(x) >= ws;
    const rows = calRows(S, ov);
    if (!rows.length) { return html`<p class="empty">No habits are active in this week.</p>`; }
    return html`<div class="wg"><div></div>${days.map(d => dayHead(d, t))}${rows.map(r => html`${catRow(r, days)}${r.items.map(it => html`${it.g ? groupRow(it.g, it.list, days) : ""}${it.list.map(x => habitRow(x, !!it.g, days))}`)}`)}</div>`;
}

/* ---- month grid */
function dayBody(S, d) {
    if (S.one) { return html`<em>${skipped(S.one, d) ? "skip" : valText(S.one, d) || ""}</em>`; }
    if (S.c || S.g) { return html`<div class="dots">${S.L.filter(x => dueOn(x, d)).map(x => html`<i class="d${isDone(x, d) ? " full" : ""}" style="--c:${safeColor(x.color)}"></i>`)}</div>`; }
    return html`<div class="dots">${state.cats.map(c => {
        const L = S.L.filter(x => x.cat === c.id && dueOn(x, d));
        if (!L.length) { return ""; }
        const k = L.filter(x => isDone(x, d)).length;
        return html`<i class="d${k === L.length ? " full" : ""}" style="--c:${safeColor(c.color)}${k && k < L.length ? ";opacity:.55" : ""}"></i>`;
    })}</div>`;
}
const dayCell = (S, d, i, t) => {
    const s = dayStat(S.L, d), hc = holCls(d);
    const dateLabel = fmt(d, { day: "numeric", month: "long" });
    let status;
    if (S.one) {
        if (!inWin(S.one, d)) { status = "outside cycle"; }
        else if (skipped(S.one, d)) { status = "skipped"; }
        else {
            const val = valText(S.one, d);
            status = isDone(S.one, d) ? (val ? `done, ${val}` : "done")
                : val || (d > t ? "upcoming" : "not done");
        }
    } else {
        status = s.t ? `${s.n} of ${s.t} done (${pct(s.n, s.t)}%)` : "nothing scheduled";
    }
    const hols = holidaysOn(d).map(x => x.name).join(", ");
    const label = `${dateLabel}, ${status}${hols ? ", " + hols : ""}`;
    return html`<button class="day${d > t ? " fut" : ""}${d === t ? " today" : ""}${d === ui.calPick ? " pick" : ""}${hc ? " " + hc : ""}${S.one && !inWin(S.one, d) ? " na" : ""}" data-calpick="${d}" style="--p:${pct(s.n, s.t)}${S.one ? ";--c:" + safeColor(S.one.color) : S.g ? ";--c:" + safeColor(S.g.color) : ""}" aria-label="${label}"><span>${i}</span>${holLine(d)}${dayBody(S, d)}</button>`;
};

export function monthGrid(S) {
    const mk = ui.calDate.slice(0, 7), [y, m] = mk.split("-").map(Number), n = new Date(y, m, 0).getDate(), off = (new Date(y, m - 1, 1).getDay() - state.settings.weekStart + 7) % 7, t = TODAY();
    return html`<div class="cal">${wdOrder().map(i => html`<div class="wd">${WD[i]}</div>`)}${Array.from({ length: off }, () => html`<div></div>`)}${Array.from({ length: n }, (_, k) => dayCell(S, mk + "-" + String(k + 1).padStart(2, "0"), k + 1, t))}</div>`;
}

/* ---- day detail: holidays, then the day's habits by category and group */
const holidayRow = x => html`<div class="dl${x.src === "home" ? " dim" : ""}"><span>${x.name}</span><b>${HOLLBL[x.src]}</b></div>`;
const detailHabit = (x, d, kid) => html`<div class="dl${kid ? " kid" : ""}"><span>${ic(x)}${x.name}</span><b class="${isDone(x, d) ? "ok" : ""}">${skipped(x, d) ? "skip" : valText(x, d) || "–"}</b></div>`;
const detailItem = (it, d) => {
    const gs = it.g ? dayStat(it.list, d) : null;
    return html`${it.g ? html`<div class="dgrp">${ic(it.g)}${it.g.name}<small>${gs.n} of ${gs.t}</small></div>` : ""}${it.list.map(x => detailHabit(x, d, !!it.g))}`;
};
const detailCat = (r, d) => {
    const s = dayStat(r.items.flatMap(i => i.list), d);
    return html`<div class="dcat"><i style="background:${safeColor(r.c.color)}"></i>${ci(r.c)}${r.c.name}<small>${s.n} of ${s.t}</small></div>${r.items.map(it => detailItem(it, d))}`;
};
export function dayDetail(d, S) {
    const rows = calRows(S, x => dueOn(x, d) || logged(x, d) || skipped(x, d)), hols = holidaysOn(d);
    const s = dayStat(S.L, d), donePct = pct(s.n, s.t);
    const dayBar = s.t ? html`
        <div style="margin:6px 0 8px">
            <div class="rt-mini-bar" role="img" aria-label="${s.n} of ${s.t} habits done (${donePct}%)">
                <span class="rt-seg rt-seg-fixed" style="width:${donePct}%"></span>
                <span class="rt-seg rt-seg-free" style="width:${Math.max(0, 100 - donePct)}%"></span>
            </div>
            <div class="rt-timeline-axis"><span class="rt-cat-val">${s.n}/${s.t} done</span><span class="rt-cat-val">${donePct}%</span></div>
        </div>` : "";
    const agenda = planAgendaForDate(d, { tasks: state.tasks || [], goals: gl(), promises: state.promises || [] });
    const agendaBlock = agenda.total ? html`
        <div class="dcat">Plan agenda</div>
        <div class="rt-block-list">
            ${agenda.tasks.map(t => html`
            <div class="rt-block-row rt-event-flex">
                <div class="rt-block-top">
                    <span>${planIcon("tasks")}<b>${t.title}</b></span>
                    <span class="rt-cat-val">${t.priority || "task"}</span>
                </div>
            </div>`)}
            ${agenda.goals.map(g => html`
            <div class="rt-block-row rt-event-commute">
                <div class="rt-block-top">
                    <span>${planIcon("goals")}<b>${g.name}</b></span>
                    <span class="rt-cat-val">Goal due</span>
                </div>
            </div>`)}
            ${agenda.promises.map(p => html`
            <div class="rt-block-row rt-event-social">
                <div class="rt-block-top">
                    <span>${planIcon("promises")}<b>${p.title}</b></span>
                    <span class="rt-cat-val">${p.progress || 0}/${p.target || 1}</span>
                </div>
            </div>`)}
        </div>
    ` : "";
    const nothing = !rows.length && !agenda.total;
    return html`<div class="detail">
        <div class="nav" style="margin-bottom:4px">
            <b style="text-align:left">${fmt(d, { weekday: "long", day: "numeric", month: "long" })}</b>
            <span class="row" style="gap:4px">
                <button type="button" class="btn-ghost" data-cal-add-plan="${d}">+ Plan</button>
                <button class="nb" data-open="${d}">Open day</button>
            </span>
        </div>
        ${dayBar}
        ${hols.length ? html`<div class="dcat">Holidays</div>${hols.map(holidayRow)}` : ""}
        ${agendaBlock}
        ${nothing ? html`<p class="empty">Nothing scheduled this day.</p>` : ""}
        ${rows.map(r => detailCat(r, d))}
    </div>`;
}

/* ---- the screen */
const calNav = (lbl, canPrev, canNext) => html`<div class="nav" data-cal-nav-swipe><button type="button" class="btn-ghost" data-cnav="-1" ${canPrev ? "" : "disabled "}aria-label="Previous" title="Previous">‹</button><b>${lbl}</b><button type="button" class="btn-ghost" data-ctoday>Today</button><button type="button" class="btn-ghost" data-cnav="1" ${canNext ? "" : "disabled "}aria-label="Next" title="Next">›</button></div>`;
const MONTH_LEGEND = {
    one: "Each cell shows what you logged. Colour marks done days.",
    group: "Dots show sub-habits (filled = done, ring = not). Shading shows group completion.",
    cat: "Dots show habits (filled = done, ring = not). Shading shows overall completion.",
    all: "Dots show categories (filled = all done, faded = some, ring = none). Pink outline = holiday. Tap a day for details."
};
export function calView() {
    const hasOtherPlans = (state.tasks || []).some(t => t && t.status === "open")
        || gl().some(g => g && g.status !== "done")
        || (state.promises || []).some(p => p && p.status === "active");
    if (!act().length && !hasOtherPlans) { return html`<p class="empty">No plans yet. Use <b>+ New plan</b> above to add a habit, task, goal, or promise.</p>`; }
    const S = calInfo(), wk = ui.calMode === "week", ws = weekStartOf(ui.calDate), bd = bounds();
    const agendaSource = { tasks: state.tasks || [], goals: gl(), promises: state.promises || [] };
    const agendaDates = wk ? span(ws, addDays(ws, 6)) : [];
    const weekAgendaCount = wk ? Object.values(planAgendaCountsByDate(agendaDates, agendaSource)).reduce((s, x) => s + x.total, 0) : 0;
    const canPrev = wk ? addDays(ws, -1) >= bd.min : ui.calDate.slice(0, 7) > bd.minYM, canNext = wk ? addDays(ws, 7) <= bd.max : ui.calDate.slice(0, 7) < bd.maxYM;
    const modes = html`${segmentedTabs({
        tabs: [{ id: "week", label: "Week" }, { id: "month", label: "Month" }],
        activeId: wk ? "week" : "month",
        attr: "data-cmode",
        label: "Calendar view mode",
    })}${scopeSel("calScope", ui.calScope)}`;
    const lbl = wk ? fmt(ws, { day: "numeric", month: "short" }) + " – " + fmt(addDays(ws, 6), { day: "numeric", month: "short" }) : parse(ui.calDate).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const head = html`${modes}${calNav(lbl, canPrev, canNext)}`;
    const lim = html`<p class="legend">You can browse from ${fmt(bd.min, { month: "short", year: "numeric" })} to ${fmt(bd.max, { month: "short", year: "numeric" })}. Habits only appear inside their 66-day cycle.</p>`;
    if (wk) {
        let n = 0, t = 0;
        span(ws, addDays(ws, 6)).forEach(d => { const s = dayStat(S.L, d); n += s.n; t += s.t; });
        return html`${head}${weekGrid(S)}<p class="legend">${n} of ${t} habit-days done this week (${pct(n, t)}%).${weekAgendaCount ? ` ${weekAgendaCount} ${weekAgendaCount === 1 ? "deadline" : "deadlines"} this week (tap Month → day for details).` : ""} Numbers beside a category or group show how many of its habits were done that day. Tap a cell to open the day.</p>${lim}`;
    }
    const lg = S.one ? MONTH_LEGEND.one : S.g ? MONTH_LEGEND.group : S.c ? MONTH_LEGEND.cat : MONTH_LEGEND.all;
    return html`${head}${monthGrid(S)}<p class="legend">${lg}</p>${ui.calPick && ui.calPick.slice(0, 7) === ui.calDate.slice(0, 7) ? dayDetail(ui.calPick, S) : ""}${lim}`;
}

/* ---- Calendar: week or month, stepping between periods, and picking a day */
onAction("data-cmode", el => { ui.calMode = el.dataset.cmode; ui.calPick = null; render(); });
function stepCalendar(k) {
    const range = bounds();
    if (ui.calMode === "week") {
        const next = addDays(ui.calDate, 7 * k), ws = weekStartOf(next);
        if (addDays(ws, 6) < range.min || ws > range.max) { return; }
        ui.calDate = next;
    } else {
        const ym = monthShift(ui.calDate.slice(0, 7), k);
        if (ym < range.minYM || ym > range.maxYM) { return; }
        ui.calDate = ym === TODAY().slice(0, 7) ? TODAY() : ym + "-01";
    }
    ui.calPick = null;
    render();
}
onSwipe("[data-cal-nav-swipe]", {
    onLeft: () => stepCalendar(1),
    onRight: () => stepCalendar(-1),
});
onAction("data-cnav", el => stepCalendar(+el.dataset.cnav));
onAction("data-ctoday", () => { ui.calDate = TODAY(); ui.calPick = null; render(); });
onAction("data-calpick", el => { ui.calPick = el.dataset.calpick; render(); });
onInput("calScope", el => { ui.calScope = el.value; ui.calPick = null; render(); });
