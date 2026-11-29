import { GRACE_REASONS, TODAY, WINDOW, act, addDays, addEntry, behindList, bounds, catOf, cycleEnd, dayVal, entMins, fmt, freq, graceLeft, hasSlots, hmFmt, isDone, isSmall, isWeekly, kids, nowMin, patOf, periodOf, r1, setOffDay, setVal, skipped, streak, tmValue, tmin, tstr, undoGrace, unitMins, useGrace, weekDone } from "./core.js";
import { holidaysOn, manualOff } from "./holidays.js";
import { state, ui } from "./state.js";
import { html } from "./template.js";
import { noteGet, noteLocked, noteSet } from "./vault.js";
import { logPlan } from "./log-logic.js";
import { attentionPrompts, coachNote, coachOn, dismissKey, logMessage } from "./coach.js";
import { findObj } from "./goals-logic.js";
import { deadlineOf, isPending, minutesLeft } from "./today-logic.js";
import { onAction, onChange, render } from "./ui-kit.js";
import { commit } from "./commit.js";
import { toast } from "./toast.js";

/* view-day.js: the Log tab (daily check-ins, groups, sessions, deadlines, skip). */
export let graceOpen = false;
export const valText = (h, d) => { if (h.type === "group")
    return isDone(h, d) ? "✓" : ""; const v = dayVal(h, d); if (!v)
    return ""; if (h.type === "yes")
    return hasSlots(h) ? v + "/" + h.slots.length : "✓"; if (h.type === "num")
    return String(r1(v)); return v; };
/* After a habit is logged: show the coach's line, when there is one. */
const coachToast = (h, d, was) => { const m = logMessage(h, d, was); if (m)
    toast(m); };
/* The words under a habit's name in the Habits list. Plain text; the template that draws it escapes it. */
export const typeLabel = h => {
    if (h.type === "group") {
        const n = kids(h).length;
        return "Group of " + n + (n === 1 ? " habit" : " habits");
    }
    const S = hasSlots(h) ? " · " + h.slots.length + " times a day" : "";
    return (h.type === "num" ? "Number" + (h.target ? ", goal " + h.target + " " + (h.unit || "") : h.unit ? " (" + h.unit + ")" : "") : h.type === "time" ? "Time of day" + (h.target ? ", by " + h.target : "") : "Yes or no") + S;
};
/* The icon of a habit or a category, with a space after it; an empty string when there is none. */
export const ic = h => h.icon ? html`<span class="ic">${h.icon}</span> ` : "";
export const ci = c => c.icon ? html`<span class="ic">${c.icon}</span> ` : "";
export const streakText = (h, d) => isWeekly(h) ? weekDone(h, d) + " of " + (freq(h).n || 1) + " this week · " + streak(h) + "-week streak" : streak(h) + "-day streak";
export const offBanner = () => {
    const H = holidaysOn(ui.sel), own = state.settings.days && state.settings.days[ui.sel];
    if (!H.length && !own)
        return "";
    return html`<div class="gcard"><b>${H.map(x => x.name).join(", ") || "Off day"}</b>${manualOff(ui.sel)
        ? html`<p class="meta">Habits are not scheduled today, so they do not count for or against you.</p>`
        : html`<p class="meta">Holiday today. It only affects habits set to pause on national holidays.</p>`}${own ? html`<button class="link" data-offdel="${ui.sel}">Remove this off day</button>` : ""}</div>`;
};
export function slotCells(h, d, fut) {
    const v = h.done[d] || {};
    return html`<div class="slots">${h.slots.map(s => {
        const p = periodOf(s.by), al = h.name + " " + s.name;
        const control = h.type === "num"
            ? html`<input type="number" min="0" step="any" inputmode="decimal" data-id="${h.id}" data-d="${d}" data-slot="${s.id}" value="${v[s.id] || ""}" placeholder="0" ${fut ? "disabled" : ""} aria-label="${al}">`
            : html`<button class="chk slot" data-id="${h.id}" data-d="${d}" data-slot="${s.id}" aria-pressed="${String(!!v[s.id])}" ${fut ? "disabled" : ""} aria-label="${al}">${v[s.id] ? "✓" : ""}</button>`;
        return html`<div class="slot"><span>${s.name}${p ? html`<em>by ${p.to}</em>` : ""}</span>${control}</div>`;
    })}</div>`;
}
export function row(h, d, o) {
    const T = !!(o && o.today);
    const fut = d > TODAY(), sk = skipped(h, d), dis = fut ? "disabled" : "";
    const v = h.done[d], note = noteGet(h, d), nlock = noteLocked(h, d), open = ui.noteOpen[h.id];
    const S = hasSlots(h), tm = tmValue(h), done = isDone(h, d);
    const idAttrs = html`data-id="${h.id}" data-d="${d}" data-pat="${patOf(h)}"`;
    const unit = h.unit || "", target = h.target ? " / " + h.target : "";

    let ctl;
    if (sk) ctl = html`<div class="skipbox">Skip</div>`;
    else if (S) ctl = html`<div class="gbadge${done ? " ok" : ""}">${done ? "✓" : r1(dayVal(h, d))}</div>`;
    else if (tm) ctl = html`<div class="numin${done ? " ok" : ""}"><div class="tval">${r1(dayVal(h, d) || 0)}</div><span>${unit}${target}</span></div>`;
    else if (h.type === "num") ctl = html`<label class="numin${done ? " ok" : ""}"><input type="number" min="0" step="any" inputmode="decimal" ${idAttrs} value="${v || ""}" placeholder="0" ${dis} aria-label="${h.name} amount"><span>${unit}${target}</span></label>`;
    else if (h.type === "time") ctl = html`<label class="numin wide${done ? " ok" : ""}"><input type="time" ${idAttrs} value="${v || ""}" ${dis} aria-label="${h.name} time"><span>${h.target ? "by " + h.target : "time"}</span></label>`;
    else ctl = html`<button class="chk" ${idAttrs} aria-pressed="${String(!!v)}" ${dis} aria-label="Mark ${h.name} done">${v ? "✓" : ""}</button>`;

    const m = [streakText(h, d)];
    if (S) m.push(h.type === "num" ? r1(dayVal(h, d)) + (h.target ? " of " + h.target : "") + " " + unit : dayVal(h, d) + " of " + (h.need || h.slots.length) + " done");
    else if (h.by && periodOf(h.by)) m.push("by " + periodOf(h.by).name.toLowerCase());
    if (h.type === "time" && v && h.target) {
        const df = tmin(v) - tmin(h.target);
        m.push(df > 0 ? hmFmt(df) + " late" : "on time");
    }
    const runOn = !!state.settings.run && state.settings.run.id === h.id;
    const tb = h.timer && !S && !sk && d === TODAY()
        ? html`<button class="tbtn${runOn ? " on" : ""}" data-ttoggle="${h.id}" aria-label="${runOn ? "Pause timer for " : "Start timer for "}${h.name}">${runOn ? "⏸" : "▶"}</button>`
        : "";
    if (h.timer && !tm && entMins(h, d) > 0) m.push("⏱ " + hmFmt(entMins(h, d)));
    if (isSmall(h, d)) m.push("small step counted");
    const tc = h.tiny && h.type === "num" && !S && !sk && d <= TODAY() && !isDone(h, d)
        ? html`<button class="tinychip" data-tiny="${h.id}" data-d="${d}">Small step: ${h.tiny} ${unit}</button>`
        : "";
    if (sk) m.push("skipped");
    if (nlock && !open) m.push("🔒 Locked note");
    else if (note && !open) m.push(note);

    const pnl = open ? html`<div class="pnl">${h.desc ? html`<p class="desc">${h.desc}</p>` : ""}<input class="nt" data-note ${idAttrs} value="${nlock ? "" : note}" maxlength="200" ${nlock ? "disabled" : ""} placeholder="Note for this day" aria-label="Note for ${h.name}">${h.type === "time" && state.settings.rollover > 0 ? html`<p class="hint">Times before ${tstr(state.settings.rollover * 60)} count as late night of this day.</p>` : ""}${!isWeekly(h) && !fut ? html`<button class="link" data-skip="${h.id}" data-d="${d}">${sk ? "Undo skip" : "Skip this day (not counted for or against you)"}</button>` : ""}${h.timer && !S ? timeLog(h, d) : ""}</div>` : "";
    const cls = "habit sm" + (sk ? " skipd" : "") + (T ? " trow" + (done ? " done" : "") : "");
    return html`<section class="${cls}" data-pat="${patOf(h)}" style="--c:${h.color}"><div class="top">${ctl}<div class="grow"><div class="name">${ic(h)}${h.name}</div><div class="meta">${T ? todayMeta(h, d) : m.join(" · ")}</div></div>${tb}<button class="link" data-nt="${h.id}">${open ? "Close" : "More"}</button></div>${tc}${S && !sk ? slotCells(h, d, fut) : ""}${pnl}</section>`;
}
export function groupCard(g, d, K, V) {
    const col = state.settings.collapsed["g" + g.id], n = K.filter(k => isDone(k, d)).length, ok = isDone(g, d);
    return html`<section class="habit sm group" style="--c:${g.color}"><div class="top"><div class="gbadge${ok ? " ok" : ""}">${ok ? "✓" : n + "/" + K.length}</div><div class="grow"><div class="name">${ic(g)}${g.name}</div><div class="meta">${streakText(g, d)} · ${n} of ${K.length} done</div></div><button class="link" data-gc="${g.id}">${col ? "Show" : "Hide"}</button></div>${col ? "" : html`<div class="kids">${V.map(k => row(k, d))}</div>`}</section>`;
}
export function behindHtml() {
    if (ui.sel !== TODAY() || state.settings.rough[TODAY()])
        return "";
    const b = behindList();
    if (!b.length)
        return "";
    const items = b.map(x => html`${ic(x.h)}${x.h.name}${x.slot ? " (" + x.slot.name + ")" : ""}, due by ${x.p.to}`);
    return html`<div class="behind">⏰ <b>Behind schedule:</b> ${items.map((it, i) => i ? html` · ${it}` : it)}</div>`;
}
export function cycleHtml() {
    if (ui.sel !== TODAY())
        return "";
    const t = TODAY();
    return html`${act().filter(h => h.type !== "group" && t > cycleEnd(h) && t <= addDays(cycleEnd(h), 7))
        .map(h => html`<div class="cyc">🎉 <b>${h.name}</b> finished its ${WINDOW * (h.cycles || 1)}-day cycle. <button class="link" data-extend="${h.id}">Add 66 more days</button></div>`)}`;
}
export function dayView() {
    const t = TODAY(), bd = bounds(), day = ui.sel;
    const label = day === t ? "Today" : fmt(day, { weekday: "long" });
    const plan = logPlan(day);
    const off = manualOff(day);
    const head = html`
        <div class="nav">
            <button class="nb" data-nav="-1" ${addDays(day, -1) < bd.min ? "disabled" : ""} aria-label="Previous day">‹</button>
            <b>${label}<br><small>${fmt(day, { day: "numeric", month: "long", year: "numeric" })}</small></b>
            <button class="nb" data-nav="1" ${addDays(day, 1) > bd.max ? "disabled" : ""} aria-label="Next day">›</button>
        </div>
        <div class="tools">
            ${day !== t ? html`<button class="nb" data-today>Back to today</button>` : ""}
            <button class="nb" data-hide aria-pressed="${String(!!state.settings.hideDone)}">Hide done</button>
            <button class="nb" data-offtoggle aria-pressed="${String(off)}">${off ? "Off day ✓" : "Mark as off day"}</button>
            ${coachOn() && day === t ? html`<button class="nb" data-rough>Rough day?</button>` : ""}
        </div>
        ${offBanner()}
        <div id="behindbar">${behindHtml()}</div>
        ${cycleHtml()}${graceHtml()}${attentionHtml()}${coachCard()}`;
    if (!plan.anyHabits)
        return html`${head}<p class="empty">No habits yet. Add one in the Habits tab, or start from a template in Settings.</p>`;
    const off2 = plan.offCount;
    const legend = off2 || ui.showOff ? html`<p class="legend">${off2} habit${off2 === 1 ? "" : "s"} not scheduled for this day. <button class="link" data-showoff>${ui.showOff ? "Hide them" : "Show them"}</button></p>` : "";
    return html`${head}${plan.sections.map(s => sectionHtml(s, day))}${legend}`;
}

/* One category: its header with the done count, then its habits and groups (or "All done" when everything is hidden). */
export function sectionHtml(s, day) {
    const c = s.category;
    const body = s.items.map(it => {
        if (it.group) return it.showGroup ? groupCard(it.group, day, it.all, it.shown) : "";
        return it.shown ? row(it.habit, day) : "";
    }).filter(Boolean);
    const contents = s.collapsed ? "" : body.length ? body : html`<p class="empty" style="margin:0 0 8px">All done.</p>`;
    return html`<button class="cat" data-cc="${c.id}" aria-expanded="${String(!s.collapsed)}"><i style="background:${c.color}"></i>${ci(c)}${c.name}<small>${s.done} of ${s.total} ${s.collapsed ? "▸" : "▾"}</small></button>${contents}`;
}

export function timeLog(h, d) {
    const es = (h.ent && h.ent[d]) || [], tot = entMins(h, d);
    const total = tot ? hmFmt(tot) + " in " + es.length + (es.length === 1 ? " entry" : " entries") : "No entries yet";
    const add = d <= TODAY()
        ? html`<div class="erow add"><input type="time" data-eat="${h.id}" aria-label="Start time (optional)"><input type="number" min="1" step="any" inputmode="decimal" data-eam="${h.id}" placeholder="minutes" aria-label="Minutes to add"><button class="btn" data-eadd="${h.id}" data-d="${d}">Add time</button></div><p class="hint">Forgot to press start or pause? Add the minutes here. A start time is optional and is used for the time-of-day report.</p>`
        : "";
    return html`<div class="tlog"><div class="mh"><b>Time log</b><span class="meta">${total}</span></div>${es.map((e, i) => e.c
        ? html`<div class="erow merged"><span class="meta">Earlier entries merged into one total</span><b>${hmFmt(e.d / 60)}</b></div>`
        : html`<div class="erow"><input type="time" data-id="${h.id}" data-d="${d}" data-ei="${i}" data-ef="t" value="${e.t || ""}" aria-label="Start time"><input type="number" min="0.5" step="any" inputmode="decimal" data-id="${h.id}" data-d="${d}" data-ei="${i}" data-ef="m" value="${r1(e.d / 60)}" aria-label="Minutes"><span class="meta">min${e.man ? " · added" : ""}</span><button class="link" data-id="${h.id}" data-d="${d}" data-edel="${i}">Delete</button></div>`)}${add}</div>`;
}
export function coachCard() {
    const t = TODAY();
    if (ui.sel !== t)
        return "";
    if (!state.settings.profile)
        return (!state.settings.promptSeen && !state.habits.length)
            ? html`<div class="gcard"><b>Want guidance that fits your life?</b><p class="meta">Answer a few short questions and get small, doable steps for where you are right now. Everything stays on your device.</p><button class="add" data-obstart>Take the questionnaire</button> <button class="link" data-pdismiss>Not now</button></div>`
            : "";
    if (!coachOn())
        return "";
    const r = state.settings.rough[t];
    if (r)
        return html`<div class="coach rough">${coachNote()}<div class="row wrap" style="margin-top:8px">${r === 2
            ? html`<button class="btn" data-restundo>Undo rest day</button>`
            : html`<button class="btn" data-roughoff>I am okay now</button>`}</div></div>`;
    return html`${ui.roughOpen
        ? html`<div class="gcard"><b>Some days are heavy. That is okay.</b><p class="meta">Choose what feels right. Neither choice counts against you.</p><div class="row wrap"><button class="btn" data-roughon>Small steps only</button><button class="btn" data-rest>Take a rest day</button></div><p class="hint">Small steps only: do the smallest version of what you can, and the rest can wait. Rest day: today is left out of your totals and your streaks are protected.</p></div>`
        : ""}<div class="coach">${coachNote()}</div>`;
}
export function graceHtml() {
    const g = state.settings.grace.days[ui.sel];
    if (g)
        return html`<div class="gcard"><b>Grace day</b><p class="meta">${(GRACE_REASONS.find(r => r[0] === g) || [])[1] || ""} · habits paused, streaks kept. ${graceLeft()} of ${state.settings.grace.max} left.</p><button class="link" data-gundo="${ui.sel}">Undo grace day</button></div>`;
    if (ui.sel !== TODAY() || state.settings.grace.max < 1)
        return "";
    return html`<p class="legend">${graceLeft()} of ${state.settings.grace.max} grace days left in this 66-day window. <button class="link" data-gopen>Use a grace day</button></p>${graceOpen
        ? html`<div class="row wrap">${GRACE_REASONS.map(([v, l]) => html`<button class="btn" data-guse="${v}">${l}</button>`)}</div>`
        : ""}`;
}
/* "by 17:00 · in 2 h", shown under a habit's title. Late deadlines are marked. */
export function spanText(m) {
    const a = Math.abs(m), txt = a < 60 ? a + " min" : Math.floor(a / 60) + " h" + (a % 60 ? " " + (a % 60) + " min" : "");
    return m < 0 ? "overdue by " + txt : "in " + txt;
}
/* The meta line under a habit title: category, parent objective, deadline and streak. Used by row() in view-day.js. */
export function todayMeta(h, d) {
    const c = catOf(h.cat), f = h.obj && findObj(h.obj), parts = [html`<span class="cchip">${ci(c)}${c.name}</span>`];
    if (f)
        parts.push(html`<span class="objn">${f.o.name}</span>`);
    const dl = d === TODAY() && isPending(h, d) ? deadlineOf(h, d) : "";
    if (dl) {
        const left = minutesLeft(h, nowMin(), d);
        parts.push(html`<span class="dl2${left < 0 ? " late" : ""}">by ${dl} · ${spanText(left)}</span>`);
    }
    const s = streak(h);
    return html`<span class="mline">${parts}</span>${s > 0 ? html`<span class="streak">🔥 ${s}${isWeekly(h) ? "w" : ""}</span>` : ""}`;
}
/* ---- Log: grace days, which keep a streak through one missed day */
onAction("data-gopen", () => { graceOpen = !graceOpen; render(); });
onAction("data-guse", el => {
    const r = useGrace(ui.sel, el.dataset.guse);
    graceOpen = false;
    commit();
    toast(r === "ok" ? "Grace day used. Your streaks are kept." : r === "none" ? "No grace days left in this window." : "This day already has a grace day.");
});
onAction("data-gundo", el => { undoGrace(el.dataset.gundo); commit(); });
/* ---- Log: check habits off, collapse sections, notes, skip, small steps and off days */
/* The check-off buttons carry data-id and data-d. Other buttons with data-id (the timer log's delete) are passed on. */
onAction("data-id", el => {
    if (!el.classList.contains("chk"))
        return false;
    ui.armed = null;
    const h = state.habits.find(x => x.id === el.dataset.id);
    if (!h)
        return;
    const d = el.dataset.d, was = isDone(h, d);
    if (el.dataset.slot)
        setVal(h, d, el.dataset.slot, (h.done[d] || {})[el.dataset.slot] ? 0 : 1);
    else
        setVal(h, d, null, h.done[d] ? 0 : 1);
    commit();
    coachToast(h, d, was);
});
onAction("data-cc", el => { const k = el.dataset.cc; state.settings.collapsed[k] = !state.settings.collapsed[k]; commit(); });
onAction("data-gc", el => { const k = "g" + el.dataset.gc; state.settings.collapsed[k] = !state.settings.collapsed[k]; commit(); });
onAction("data-hide", () => { state.settings.hideDone = !state.settings.hideDone; commit(); });
onAction("data-nt", el => { const k = el.dataset.nt; ui.noteOpen[k] = !ui.noteOpen[k]; render(); });
onAction("data-skip", el => {
    const h = state.habits.find(x => x.id === el.dataset.skip);
    if (!h)
        return;
    const d = el.dataset.d;
    h.skip = h.skip || {};
    if (h.skip[d])
        delete h.skip[d];
    else {
        h.skip[d] = 1;
        delete h.done[d];
    }
    commit();
});
onAction("data-tiny", el => {
    const h = state.habits.find(x => x.id === el.dataset.tiny);
    if (!h || !h.tiny)
        return;
    const d = el.dataset.d, was = isDone(h, d);
    if (tmValue(h))
        addEntry(h, d, { t: "", d: Math.round(h.tiny * unitMins(h) * 60), man: 1 });
    else
        setVal(h, d, null, h.tiny);
    commit();
    coachToast(h, d, was);
});
onAction("data-offtoggle", () => { setOffDay(ui.sel, manualOff(ui.sel) ? null : "off", ""); commit(); });
onAction("data-offdel", el => { setOffDay(el.dataset.offdel, null); commit(); });
onAction("data-pdis", el => {
    state.settings.dismissed = state.settings.dismissed || {};
    state.settings.dismissed[dismissKey(el.dataset.pdis)] = 1;
    commit();
});
/* ---- Log: step between days, and back to today */
onAction("data-nav", el => {
    const next = addDays(ui.sel, +el.dataset.nav), range = bounds();
    if (next < range.min || next > range.max)
        return;
    ui.sel = next;
    ui.noteOpen = {};
    render();
});
onAction("data-today", () => { ui.sel = TODAY(); render(); });
/* a private note on a day, and the amounts and times typed into the Log */
onChange("data-note", el => {
    const h = state.habits.find(x => x.id === el.dataset.id);
    if (!h)
        return;
    noteSet(h, el.dataset.d, el.value.trim()).then(ok => { if (!ok)
        toast("Unlock to change private notes."); commit(); });
});
onChange("data-id", el => {
    // fields that belong to another handler are passed on
    if (el.hasAttribute("data-f") || el.hasAttribute("data-ef") || el.hasAttribute("data-note") || el.hasAttribute("data-slby"))
        return false;
    const h = state.habits.find(x => x.id === el.dataset.id);
    if (!h)
        return;
    const d = el.dataset.d;
    if (el.type === "number" && el.dataset.slot) {
        const was = isDone(h, d);
        setVal(h, d, el.dataset.slot, parseFloat(el.value) || 0);
        commit();
        coachToast(h, d, was);
        return;
    }
    if (el.type === "number") {
        const was = isDone(h, d), v = parseFloat(el.value);
        setVal(h, d, null, v > 0 ? v : 0);
        commit();
        coachToast(h, d, was);
        return;
    }
    if (el.type === "time") {
        const was = isDone(h, d);
        setVal(h, d, null, el.value);
        commit();
        coachToast(h, d, was);
    }
});

/* The "got it" prompts for the day. Dismissed prompts stay hidden for the day. */
export function attentionHtml() {
    if (ui.sel !== TODAY())
        return "";
    return html`${attentionPrompts().map(p => html`<div class="gcard" style="padding:10px 12px"><p class="meta" style="margin:0 0 6px">${p.text}</p><button class="link" data-pdis="${p.k}">Got it</button></div>`)}`;
}
