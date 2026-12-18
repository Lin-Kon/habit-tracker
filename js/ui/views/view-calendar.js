import { state, ui } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { calInfo, calRows, cellState } from "#domain/calendar-logic.js";
import { act, cycleEnd, dueOn, inWin, isDone, logged, patOf, safeColor, skipped, winStart } from "#domain/habits.js";
import { HOLIDAY_PACKS, HOLLBL, holidaysOn, presetDate } from "#domain/holidays.js";
import { bounds, dayStat } from "#domain/stats.js";
import { TODAY, WD, addDays, fmt, monthShift, parse, pct, span, wdOrder, weekStartOf } from "#domain/time-math.js";

import { addOffDays, setGraceMax, setHolidayDate, setHolidayOn, setPlace } from "#application/settings-commands.js";

import { html } from "#ui/kit/template.js";
import { onAction, onChange, onInput, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { ci, ic, valText } from "./view-day.js";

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
    if (!L.length)
        {return "";}
    return html`<i class="hdot${L.some(x => x.src !== "home") ? "" : " home"}" title="${L.map(x => x.name).join(", ")}"></i>`;
};
export const holLine = d => { const dot = holDot(d); return dot ? html`<em class="hl">${dot}</em>` : ""; };
export const holCls = d => { const L = holidaysOn(d); return L.some(x => x.src !== "home") ? "hol" : L.length ? "hol home" : ""; };

/* ---- week grid */
export function wcell(h, d) {
    const s = cellState(h, d);
    if (s.na)
        {return html`<div class="wc na"></div>`;}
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
    if (!rows.length)
        {return html`<p class="empty">No habits are active in this week.</p>`;}
    return html`<div class="wg"><div></div>${days.map(d => dayHead(d, t))}${rows.map(r => html`${catRow(r, days)}${r.items.map(it => html`${it.g ? groupRow(it.g, it.list, days) : ""}${it.list.map(x => habitRow(x, !!it.g, days))}`)}`)}</div>`;
}

/* ---- month grid */
function dayBody(S, d) {
    if (S.one)
        {return html`<em>${skipped(S.one, d) ? "skip" : valText(S.one, d) || ""}</em>`;}
    if (S.c || S.g)
        {return html`<div class="dots">${S.L.filter(x => dueOn(x, d)).map(x => html`<i class="d${isDone(x, d) ? " full" : ""}" style="--c:${safeColor(x.color)}"></i>`)}</div>`;}
    return html`<div class="dots">${state.cats.map(c => {
        const L = S.L.filter(x => x.cat === c.id && dueOn(x, d));
        if (!L.length)
            {return "";}
        const k = L.filter(x => isDone(x, d)).length;
        return html`<i class="d${k === L.length ? " full" : ""}" style="--c:${safeColor(c.color)}${k && k < L.length ? ";opacity:.55" : ""}"></i>`;
    })}</div>`;
}
const dayCell = (S, d, i, t) => {
    const s = dayStat(S.L, d), hc = holCls(d);
    const dateLabel = fmt(d, { day: "numeric", month: "long" });
    let status;
    if (S.one) {
        if (!inWin(S.one, d))
            {status = "outside cycle";}
        else if (skipped(S.one, d))
            {status = "skipped";}
        else {
            const val = valText(S.one, d);
            status = isDone(S.one, d) ? (val ? `done, ${val}` : "done")
                : val || (d > t ? "upcoming" : "not done");
        }
    }
    else {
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
    return html`<div class="detail"><div class="nav" style="margin-bottom:4px"><b style="text-align:left">${fmt(d, { weekday: "long", day: "numeric", month: "long" })}</b><button class="nb" data-open="${d}">Open day</button></div>${hols.length ? html`<div class="dcat">Holidays</div>${hols.map(holidayRow)}` : ""}${rows.length ? "" : html`<p class="empty">Nothing scheduled this day.</p>`}${rows.map(r => detailCat(r, d))}</div>`;
}

/* ---- off days and holidays (calendar setup) */
const offDayRow = d => html`<div class="crow"><span class="meta" style="min-width:110px">${fmt(d, { day: "numeric", month: "short", year: "numeric" })}</span><span class="grow">${state.settings.days[d].n || "Off day"}</span><button type="button" class="link" data-offdel="${d}">Remove</button></div>`;
function offSection() {
    const L = Object.keys(state.settings.days || {}).sort(), G = state.settings.grace || { max: 6, days: {} };
    return html`<div class="set-body"><p class="note">Off days are dates you choose. They are left out of your habits, and streaks are kept. Use a range for a trip or a longer leave.</p><form id="offf" class="offform"><div class="crow"><input type="date" id="offd" aria-label="Start date"><button type="button" class="link" id="offr" data-offr aria-pressed="false">+ Make it a range</button></div><div class="crow" id="offtowrap" hidden><label class="note">To</label><input type="date" id="offd2" aria-label="End date"></div><div class="crow"><select id="offk" aria-label="Type"><option value="off">Personal off-day</option><option value="holiday">Holiday</option></select><input id="offn" maxlength="40" placeholder="Name (optional)" aria-label="Name"><button class="add">Add</button></div></form><p class="err" id="offerr" role="alert" hidden></p>${L.length ? L.map(offDayRow) : html`<p class="empty">No off days yet.</p>`}<label class="note" for="gmax">Grace days per 66 days (for medical, personal or work reasons)</label><select id="gmax">${[3, 4, 5, 6, 7, 8, 9, 10].map(n => html`<option value="${n}"${G.max === n ? " selected" : ""}>${n}</option>`)}</select></div>`;
}
function holSettings() {
    const P = state.settings.place || {}, Y = parse(TODAY()).getFullYear(), years = [Y, Y + 1], ov = state.settings.holOverride || {}, off = state.settings.holOff || {};
    const countrySel = (id, cur, none, label) => html`<label class="note" for="${id}">${label}</label><select id="${id}"><option value="">${none}</option>${Object.keys(HOLIDAY_PACKS).map(c => html`<option value="${c}"${cur === c ? " selected" : ""}>${HOLIDAY_PACKS[c].name}</option>`)}</select>`;
    const dateInputs = (key, h) => html`<div class="hdates">${years.map(y => { const k = key + "|" + y; return html`<label class="note">${y} <input type="date" data-hdate="${k}" value="${ov[k] || ""}" aria-label="${h.name} date ${y}"></label>`; })}</div>`;
    const row = (code, h) => {
        const key = code + "|" + h.id, fixed = h.r.t !== "moon";
        const dates = fixed ? html`<small class="meta">${years.map(y => fmt(presetDate(code, h, y), { day: "numeric", month: "short" })).join(" · ")} (set by the app)</small>` : dateInputs(key, h);
        return html`<div class="hitem"><label class="chkrow"><input type="checkbox" data-hon="${key}"${off[key] ? "" : " checked"}> ${h.name}</label>${dates}</div>`;
    };
    const block = (code, label) => HOLIDAY_PACKS[code] ? html`<p class="meta"><b>${HOLIDAY_PACKS[code].name} (${label})</b></p>${HOLIDAY_PACKS[code].holidays.map(h => row(code, h))}` : "";
    return html`<div class="set-body"><p class="note">Holidays are shown on the calendar. They change your habits only if you turn on “Pause on national holidays” in a habit’s edit panel. Moon-based dates are blank until you enter them from the official notice.</p>${countrySel("hcur", P.country || "", "No country set", "Current country")}${countrySel("hhome", P.home || "", "No home country", "Home country (shown dimmed, never pauses habits)")}${block(P.country, "current")}${P.home && P.home !== P.country ? block(P.home, "home") : ""}</div>`;
}
const calSetup = () => {
    const offCount = Object.keys(state.settings.days || {}).length;
    const country = (state.settings.place || {}).country;
    const cName = country && HOLIDAY_PACKS[country] ? HOLIDAY_PACKS[country].name : "None";
    return html`<div class="cal-setup"><h2 class="set-group">Calendar setup</h2><details data-sec="off"${openSec.off ? " open" : ""}><summary><span class="set-sum"><span>Off days &amp; grace days</span><span class="set-badge">${offCount ? offCount + " set" : "None"}</span></span></summary>${offSection()}</details><details data-sec="hol"${openSec.hol ? " open" : ""}><summary><span class="set-sum"><span>National &amp; other holidays</span><span class="set-badge">${cName}</span></span></summary>${holSettings()}</details></div>`;
};

/* ---- the screen */
const calNav = (lbl, canPrev, canNext) => html`<div class="nav"><button class="nb" data-cnav="-1" ${canPrev ? "" : "disabled "}aria-label="Previous">‹</button><b>${lbl}</b><button class="nb" data-ctoday>Today</button><button class="nb" data-cnav="1" ${canNext ? "" : "disabled "}aria-label="Next">›</button></div>`;
const MONTH_LEGEND = { one: "Each cell shows what you logged. Colour shows done days.", group: "Each dot is a sub-habit of the group: filled when done, ring when not. Shading shows how much of the group was done.", cat: "Each dot is a habit: filled when done, ring when not. Shading shows overall completion.", all: "Each dot is a category: filled when all its habits are done, faded when some are, ring when none. Shading shows overall completion. Choose a group in the menu to see its sub-habits, or tap a day to see categories and groups by name. Holidays are marked with a pink outline. Home-country holidays are dimmed. Tap a day to see its holidays and your custom days." };
export function calView() {
    if (!act().length)
        {return html`<p class="empty">No habits yet. Add some in the Habits tab or start from a template under Manage.</p>${calSetup()}`;}
    const S = calInfo(), wk = ui.calMode === "week", ws = weekStartOf(ui.calDate), bd = bounds();
    const canPrev = wk ? addDays(ws, -1) >= bd.min : ui.calDate.slice(0, 7) > bd.minYM, canNext = wk ? addDays(ws, 7) <= bd.max : ui.calDate.slice(0, 7) < bd.maxYM;
    const modes = html`<div class="rng"><button class="tab" data-cmode="week" aria-pressed="${String(wk)}">Week</button><button class="tab" data-cmode="month" aria-pressed="${String(!wk)}">Month</button></div>${scopeSel("calScope", ui.calScope)}`;
    const lbl = wk ? fmt(ws, { day: "numeric", month: "short" }) + " – " + fmt(addDays(ws, 6), { day: "numeric", month: "short" }) : parse(ui.calDate).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const head = html`${modes}${calNav(lbl, canPrev, canNext)}`;
    const lim = html`<p class="legend">You can browse from ${fmt(bd.min, { month: "short", year: "numeric" })} to ${fmt(bd.max, { month: "short", year: "numeric" })}. Habits only appear inside their 66-day cycle.</p>`;
    if (wk) {
        let n = 0, t = 0;
        span(ws, addDays(ws, 6)).forEach(d => { const s = dayStat(S.L, d); n += s.n; t += s.t; });
        return html`${head}${weekGrid(S)}<p class="legend">${n} of ${t} habit-days done this week (${pct(n, t)}%). Numbers beside a category or group show how many of its habits were done that day. Tap a cell to open the day.</p>${lim}${calSetup()}`;
    }
    const lg = S.one ? MONTH_LEGEND.one : S.g ? MONTH_LEGEND.group : S.c ? MONTH_LEGEND.cat : MONTH_LEGEND.all;
    return html`${head}${monthGrid(S)}<p class="legend">${lg}</p>${ui.calPick && ui.calPick.slice(0, 7) === ui.calDate.slice(0, 7) ? dayDetail(ui.calPick, S) : ""}${lim}${calSetup()}`;
}
/* ---- Calendar: week or month, stepping between periods, and picking a day */
onAction("data-cmode", el => { ui.calMode = el.dataset.cmode; ui.calPick = null; render(); });
onAction("data-cnav", el => {
    const k = +el.dataset.cnav, range = bounds();
    if (ui.calMode === "week") {
        const next = addDays(ui.calDate, 7 * k), ws = weekStartOf(next);
        if (addDays(ws, 6) < range.min || ws > range.max)
            {return;}
        ui.calDate = next;
    }
    else {
        const ym = monthShift(ui.calDate.slice(0, 7), k);
        if (ym < range.minYM || ym > range.maxYM)
            {return;}
        ui.calDate = ym === TODAY().slice(0, 7) ? TODAY() : ym + "-01";
    }
    ui.calPick = null;
    render();
});
onAction("data-ctoday", () => { ui.calDate = TODAY(); ui.calPick = null; render(); });
onAction("data-calpick", el => { ui.calPick = el.dataset.calpick; render(); });
onInput("calScope", el => { ui.calScope = el.value; ui.calPick = null; render(); });
onAction("data-offr", el => {
    const wrap = document.getElementById("offtowrap"), on = wrap.hidden;
    wrap.hidden = !on;
    el.textContent = on ? "Single date" : "+ Make it a range";
    el.setAttribute("aria-pressed", String(on));
});
onInput("gmax", el => setGraceMax(el.value));
["hcur", "hhome"].forEach(id => onInput(id, el => setPlace(id === "hcur" ? "country" : "home", el.value)));
onChange("data-hon", el => setHolidayOn(el.dataset.hon, el.checked));
onChange("data-hdate", el => setHolidayDate(el.dataset.hdate, el.value));
onSubmit("offf", () => {
    const d1 = document.getElementById("offd").value;
    const rangeOn = !document.getElementById("offtowrap").hidden;
    const d2 = rangeOn ? document.getElementById("offd2").value : d1;
    const r = addOffDays(d1, d2, document.getElementById("offk").value, document.getElementById("offn").value.trim());
    const er = document.getElementById("offerr");
    er.textContent = r.error || "";
    er.hidden = !r.error;
    if (r.ok)
        {toast(r.count === 1 ? "Off day saved." : r.count + " off days saved.");}
});
