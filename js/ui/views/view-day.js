import { state, ui } from "#domain/state.js";
import { attentionPrompts, coachNote, coachOn, logMessage } from "#domain/coach.js";
import { findObj } from "#domain/goals-logic.js";
import { GRACE_REASONS, WINDOW, act, catOf, cycleEnd, dayVal, entMins, freq, graceLeft, hasSlots, isDone, isSmall, isWeekly, kids, patOf, safeColor, skipped, streak, weekDone } from "#domain/habits.js";
import { holidaysOn, manualOff } from "#domain/holidays.js";
import { logPlan } from "#domain/log-logic.js";
import { periodOf } from "#domain/schedule-rules.js";
import { behindList, bounds, tmValue } from "#domain/stats.js";
import { TODAY, addDays, fmt, formatDate, formatTime, hmFmt, nowMin, r1, tmin, tstr } from "#domain/time-math.js";
import { deadlineOf, isPending, minutesLeft } from "#domain/today-logic.js";
import { habitVitality } from "#domain/vitality.js";
import { anchorPactStatus, microRepPayload } from "#domain/anchor-pacts.js";

import { commit } from "#application/commit.js";
import { dismissPrompt, logMicroRep, setAmount, setAnchorPact, setTimeOfDay, takeSmallStep, toggleDone, toggleHideDone, toggleSectionCollapsed, toggleSkip, undoGraceDay, useGraceDay } from "#application/log-commands.js";
import { removeOffDay, toggleOffDay } from "#application/settings-commands.js";
import { getVault } from "#application/ports.js";
import { onSwipe } from "#ui/kit/swipe.js";

import { dateStrip } from "#ui/kit/nav.js";
import { burstConfetti, pulseConfirm } from "#ui/kit/celebrate.js";
import { onAction, onChange, render } from "#ui/kit/ui-kit.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";

/* view-day.js: the Log tab (daily check-ins, groups, sessions, deadlines, skip). */
export let graceOpen = false;
export const valText = (h, d) => {
    if (h.type === "group") { return isDone(h, d) ? "✓" : ""; } const v = dayVal(h, d); if (!v) { return ""; } if (h.type === "yes") { return hasSlots(h) ? v + "/" + h.slots.length : "✓"; } if (h.type === "num") { return String(r1(v)); } return v;
};
/* After a habit is logged: burst grounded confetti when newly completed, and always show confirmation feedback. */
const coachToast = (h, d, was, anchor = null) => {
    const nowDone = h ? isDone(h, d) : false;
    const m = logMessage(h, d, was);
    if (!was && nowDone) {
        burstConfetti(anchor, { intensity: "normal" });
        pulseConfirm(anchor);
        toast(m || (h?.name ? `Done: ${h.name}` : "Habit completed."), false, { tone: "ok" });
        return;
    }
    if (m) {
        toast(m);
    }
};
/* The words under a habit's name in the Habits list. Plain text; the template that draws it escapes it. */
export const typeLabel = h => {
    if (h.type === "group") {
        const n = kids(h).length;
        return "Group of " + n + (n === 1 ? " habit" : " habits");
    }
    const S = hasSlots(h) ? " · " + h.slots.length + " times a day" : "";
    return (h.type === "num" ? "Number" + (h.target ? ", goal " + h.target + " " + (h.unit || "") : h.unit ? " (" + h.unit + ")" : "") : h.type === "time" ? "Time of day" + (h.target ? ", by " + formatTime(h.target) : "") : "Yes or no") + S;
};
/* The icon of a habit or a category, with a space after it; an empty string when there is none. */
export const ic = h => h.icon ? html`<span class="ic">${h.icon}</span> ` : "";
export const ci = c => c.icon ? html`<span class="ic">${c.icon}</span> ` : "";
export const streakText = (h, d) => isWeekly(h) ? weekDone(h, d) + " of " + (freq(h).n || 1) + " this week · " + streak(h) + "-week streak" : streak(h) + "-day streak";
export const offBanner = () => {
    const H = holidaysOn(ui.sel), own = state.settings.days && state.settings.days[ui.sel];
    if (!H.length && !own) { return ""; }
    return html`<div class="gcard"><b>${H.map(x => x.name).join(", ") || "Off day"}</b>${manualOff(ui.sel)
        ? html`<p class="meta">Habits are not scheduled today, so they do not count for or against you.</p>`
        : html`<p class="meta">Holiday today. It only affects habits set to pause on national holidays.</p>`}${own ? html`<button class="link" data-offdel="${ui.sel}">Remove this off day</button>` : ""}</div>`;
};

function renderSlotControl(h, d, fut, s, v, al, val) {
    if (h.type === "num") {
        return html`<span class="slot-inline-step" data-slot-step>
            <button type="button" class="nb slot-btn" data-slot-delta="-1" data-id="${h.id}" data-d="${d}" data-slot="${s.id}" ${fut || val <= 0 ? "disabled" : ""} aria-label="Decrease ${al}">−</button>
            <input type="number" min="0" step="any" inputmode="decimal" data-id="${h.id}" data-d="${d}" data-slot="${s.id}" value="${v[s.id] || ""}" placeholder="0" ${fut ? "disabled" : ""} aria-label="${al}">
            <button type="button" class="nb slot-btn" data-slot-delta="1" data-id="${h.id}" data-d="${d}" data-slot="${s.id}" ${fut ? "disabled" : ""} aria-label="Increase ${al}">+</button>
        </span>`;
    }
    return html`<button type="button" class="chk slot" data-id="${h.id}" data-d="${d}" data-slot="${s.id}" aria-pressed="${String(!!v[s.id])}" ${fut ? "disabled" : ""} aria-label="${al}">${v[s.id] ? "✓" : ""}</button>`;
}

function renderSlotPill(h, d, fut, s, v, perSlotTarget) {
    const al = h.name + " " + s.name;
    const val = Number(v[s.id]) || 0;
    const slotDone = val >= perSlotTarget;
    const ratio = h.type === "num" ? `${r1(val)}/${perSlotTarget}` : `${val ? 1 : 0}/1`;
    return html`<div class="slot-pill${slotDone ? " done" : ""}">
        <span class="slot-pill-lbl">${s.name} <b>(${ratio})</b></span>
        ${renderSlotControl(h, d, fut, s, v, al, val)}
    </div>`;
}

export function slotCells(h, d, fut) {
    const v = h.done[d] || {};
    const perSlotTarget = h.type === "num" && h.target && h.slots.length
        ? Math.max(1, Math.round((h.target / h.slots.length) * 10) / 10)
        : 1;

    const orderedSlots = [...h.slots].sort((a, b) => {
        const aDone = (Number(v[a.id]) || 0) >= perSlotTarget;
        const bDone = (Number(v[b.id]) || 0) >= perSlotTarget;
        return Number(aDone) - Number(bDone);
    });

    return html`<div class="slots slots-inline">${orderedSlots.map(s => renderSlotPill(h, d, fut, s, v, perSlotTarget))}</div>`;
}

if (typeof document !== "undefined" && !document.documentElement.dataset.slotStepBound) {
    document.documentElement.dataset.slotStepBound = "1";
    onAction("data-slot-delta", el => {
        const stepEl = el.closest("[data-slot-step]");
        const input = stepEl && stepEl.querySelector('input[type="number"]');
        if (!input || input.disabled) {
            return;
        }
        const delta = Number(el.dataset.slotDelta) || 0;
        const cur = Number(input.value) || 0;
        const next = Math.max(0, Math.round((cur + delta) * 100) / 100);
        const r = setAmount(el.dataset.id, el.dataset.d, String(next), el.dataset.slot);
        if (r.ok) {
            coachToast(r.habit, el.dataset.d, r.was, el);
            if (!r.was && !isDone(r.habit, el.dataset.d) && delta > 0) {
                toast("Logged.", false, { tone: "ok", duration: 1500 });
            }
        }
    });
}

function rowControl({ h, d, sk, S, tm, done, v, idAttrs, unit, target, dis }) {
    if (sk) { return html`<div class="skipbox">Skip</div>`; }
    if (S) { return html`<div class="gbadge${done ? " ok" : ""}">${done ? "✓" : r1(dayVal(h, d)) + (h.target ? "/" + h.target : "")}</div>`; }
    if (tm) { return html`<div class="numin${done ? " ok" : ""}"><div class="tval">${r1(dayVal(h, d) || 0)}</div><span>${unit}${target}</span></div>`; }
    if (h.type === "num") { return html`<label class="numin${done ? " ok" : ""}"><input type="number" min="0" step="any" inputmode="decimal" ${idAttrs} value="${v || ""}" placeholder="0" ${dis} aria-label="${h.name} amount"><span>${unit}${target}</span></label>`; }
    if (h.type === "time") { return html`<label class="numin wide${done ? " ok" : ""}"><input type="time" ${idAttrs} value="${v || ""}" ${dis} aria-label="${h.name} time"><span>${h.target ? "by " + formatTime(h.target) : "time"}</span></label>`; }
    return html`<button class="chk" ${idAttrs} aria-pressed="${String(!!v)}" ${dis} aria-label="Mark ${h.name} done">${v ? "✓" : ""}</button>`;
}

function rowMeta({ h, d, S, tm, v, unit, sk, note, nlock, open, vit, pact }) {
    const m = [streakText(h, d)];
    if (vit && vit.shields > 0) { m.push(`🛡 ${vit.shields}`); }
    if (pact && pact.active) { m.push(`⚓ Anchor · ${pact.remainingDays}d left`); }
    if (S) { m.push(h.type === "num" ? r1(dayVal(h, d)) + (h.target ? " of " + h.target : "") + " " + unit : dayVal(h, d) + " of " + (h.need || h.slots.length) + " done"); }
    else if (h.by && periodOf(h.by)) { m.push("by " + periodOf(h.by).name.toLowerCase()); }
    if (h.type === "time" && v && h.target) {
        const df = tmin(v) - tmin(h.target);
        m.push(df > 0 ? hmFmt(df) + " late" : "on time");
    }
    if (h.timer && !tm && entMins(h, d) > 0) { m.push("⏱ " + hmFmt(entMins(h, d))); }
    if (isSmall(h, d)) { m.push("small step counted"); }
    if (sk) { m.push("skipped"); }
    if (nlock && !open) { m.push("🔒 Locked note"); }
    else if (note && !open) { m.push(note); }
    return m;
}

function rowTimerButton(h, d, S, sk, isNext) {
    if (!h.timer || S || sk || d !== TODAY()) { return ""; }
    const runOn = !!state.settings.run && state.settings.run.id === h.id;
    if (isNext && !runOn) {
        return html`<button type="button" class="tbtn-start" data-ttoggle="${h.id}" aria-label="Start timer for ${h.name}">▶ Start</button>`;
    }
    return html`<button type="button" class="tbtn${runOn ? " on" : ""}" data-ttoggle="${h.id}" aria-label="${runOn ? "Pause timer for " : "Start timer for "}${h.name}">${runOn ? "⏸" : "▶"}</button>`;
}

function rowTinyChips(h, d, S, sk, done, unit) {
    if (!h.tiny || h.type !== "num" || S || sk || d > TODAY() || done) { return ""; }
    const base = h.tiny, tgt = h.target || 0;
    const raw = tgt >= 45 ? [base, Math.round(tgt / 3), Math.round(tgt / 2)]
        : tgt >= 15 ? [base, Math.round(tgt / 3), Math.round((tgt * 2) / 3)]
            : [base];
    const steps = [...new Set(raw.filter(v => v > 0 && (!tgt || v < tgt)))].sort((a, b) => a - b).slice(0, 3);
    return html`<div class="tiny-stack">${steps.map((v, i) => html`<button type="button" class="tinychip" data-tiny="${h.id}" data-d="${d}" data-step="${v}">${i === 0 ? `${v} ${unit}` : `+${v}${unit[0] || ""}`}</button>`)}</div>`;
}

function rowPanel({ h, d, S, sk, fut, idAttrs, note, nlock, done, pact }) {
    const mr = microRepPayload(h);
    return html`
        <div class="pnl">${h.cue ? html`
            <p class="hint">Cue: ${h.cue}</p>` : ""}${h.desc ? html`
            <p class="desc">${h.desc}</p>` : ""}
            <input class="nt" data-note ${idAttrs} value="${nlock ? "" : note}" maxlength="200" ${nlock ? "disabled" : ""} placeholder="Note for this day" aria-label="Note for ${h.name}">
            <div class="pact-row">
                ${!done && !sk && !fut && !S ? html`<button type="button" class="nb" data-microrep="${h.id}" data-d="${d}">${mr.label}</button>` : ""}
                <button type="button" class="nb" data-pact-toggle="${h.id}" data-d="${d}">${pact && pact.active ? `Clear ${pact.days}d anchor pact` : "Lock 21d anchor pact"}</button>
            </div>
            ${h.type === "time" && state.settings.rollover > 0 ? html`<p class="hint">
                Times before ${formatTime(tstr(state.settings.rollover * 60))} count as late night of this day.</p>` : ""}${!isWeekly(h) && !fut ? html`
            <button class="link" data-skip="${h.id}" data-d="${d}">${sk ? "Undo skip" : "Skip this day (not counted for or against you)"}</button>` : ""}
            ${h.timer && !S ? timeLog(h, d) : ""}</div>`;
}

export function row(h, d, o) {
    const T = !!(o && o.today);
    const showDots = !T || (o.index !== undefined && o.index < 2);
    const isNext = T && o.nextId === h.id;
    const fut = d > TODAY(), sk = skipped(h, d), dis = fut ? "disabled" : "";
    const v = h.done[d], note = getVault().noteGet(h, d), nlock = getVault().noteLocked(h, d), open = ui.noteOpen[h.id];
    const S = hasSlots(h), tm = tmValue(h), done = isDone(h, d);
    const idAttrs = html`data-id="${h.id}" data-d="${d}" data-pat="${patOf(h)}"`;
    const unit = h.unit || "", target = h.target ? " / " + h.target : "";

    const vit = habitVitality(h, d, { settings: state.settings });
    const pact = anchorPactStatus(h, d);
    const ctl = rowControl({ h, d, sk, S, tm, done, v, idAttrs, unit, target, dis });
    const m = rowMeta({ h, d, S, tm, v, unit, sk, note, nlock, open, vit, pact });
    const tb = rowTimerButton(h, d, S, sk, isNext);
    const tc = rowTinyChips(h, d, S, sk, done, unit);
    const pnl = open ? rowPanel({ h, d, S, sk, fut, idAttrs, note, nlock, done, pact }) : "";
    const cls = "habit sm" + (sk ? " skipd" : "") + (T ? " trow" + (done ? " done" : "") : "");
    const moreBtn = showDots
        ? html`<button type="button" class="link trow-more" data-nt="${h.id}" aria-expanded="${String(!!open)}" aria-label="${open ? "Close details" : "More options"} for ${h.name}">${open ? "✕" : "⋮"}</button>`
        : "";

    const rightCol = html`<div class="trow-right">
        <div class="trow-ctl-col">${ctl}${tc}</div>
        ${tb}
        ${moreBtn}
    </div>`;

    return html`<section class="${cls}" data-pat="${patOf(h)}" data-vitality="${vit.state}"${pact.active ? html` data-anchor="1"` : ""}>
        <div class="top trow-split">
            <div class="grow trow-body-tap" data-nt="${h.id}" role="button" tabindex="0" aria-expanded="${String(!!open)}">
                <div class="name">${h.name}</div>
                <div class="meta">${T ? todayMeta(h, d) : m.join(" · ")}</div>
            </div>
            ${rightCol}
        </div>
        ${S && !sk ? slotCells(h, d, fut) : ""}
        ${pnl}
    </section>`;
}

export function groupCard(g, d, K, V) {
    const col = state.settings.collapsed["g" + g.id], n = K.filter(k => isDone(k, d)).length, ok = isDone(g, d);
    return html`<section class="habit sm group"><div class="top"><div class="gbadge${ok ? " ok" : ""}">${ok ? "✓" : n + "/" + K.length}</div><div class="grow"><div class="name">${g.name}</div><div class="meta">${streakText(g, d)} · ${n} of ${K.length} done</div></div><button class="link" data-gc="${g.id}">${col ? "Show" : "Hide"}</button></div>${col ? "" : html`<div class="kids">${V.map(k => row(k, d))}</div>`}</section>`;
}
export function behindHtml() {
    if (ui.sel !== TODAY() || state.rough[TODAY()]) { return ""; }
    const b = behindList();
    if (!b.length) { return ""; }
    const items = b.map(x => html`${x.h.name}${x.slot ? " (" + x.slot.name + ")" : ""}, due by ${formatTime(x.p.to)}`);
    return html`<div class="behind">⏰ <b>Behind schedule:</b> ${items.map((it, i) => i ? html` · ${it}` : it)}</div>`;
}
export function cycleHtml() {
    if (ui.sel !== TODAY()) { return ""; }
    const t = TODAY();
    return html`${act().filter(h => h.type !== "group" && t > cycleEnd(h) && t <= addDays(cycleEnd(h), 7))
        .map(h => html`<div class="cyc">🎉 <b>${h.name}</b> finished its ${WINDOW * (h.cycles || 1)}-day cycle. <button class="link" data-extend="${h.id}">Add 66 more days</button></div>`)}`;
}
export function dayView() {
    const t = TODAY(), bd = bounds(), day = ui.sel;
    const label = day === t ? "Today" : fmt(day, { weekday: "long" });
    const plan = logPlan(day);
    const off = manualOff(day);
    const activeHabits = act();
    const moodDates = new Set(Array.isArray(state.moodLogs) ? state.moodLogs.map(m => m && m.date).filter(Boolean) : []);
    const centered = day < addDays(t, -6) || day > t;
    const stripAnchor = centered ? day : t;
    const head = html`
        ${dateStrip(day, {
            anchorDate: stripAnchor,
            before: centered ? 3 : 6,
            after: centered ? 3 : 0,
            minDate: bd.min,
            maxDate: bd.max,
            relativeLabels: true,
            label: centered ? "Days around selected date" : "Last 7 days",
            getDayMeta: d => {
                const doneCount = activeHabits.filter(h => isDone(h, d)).length;
                const hasMood = moodDates.has(d);
                const hasNote = activeHabits.some(h => Boolean(h.notes && h.notes[d]));
                const parts = [formatDate(d)];
                if (doneCount) { parts.push(`${doneCount} done`); }
                if (hasMood) { parts.push("mood logged"); }
                if (hasNote) { parts.push("has note"); }
                return {
                    dot: hasMood || hasNote,
                    badge: doneCount ? String(doneCount) : "",
                    ariaLabel: parts.join(", "),
                };
            },
        })}
        <div class="nav" data-day-nav-swipe>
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
    if (!plan.anyHabits) { return html`${head}<p class="empty">No habits yet. Add one in the Habits tab, or start from a template in Settings.</p>`; }
    const off2 = plan.offCount;
    const legend = off2 || ui.showOff ? html`<p class="legend">${off2} habit${off2 === 1 ? "" : "s"} not scheduled for this day. <button class="link" data-showoff>${ui.showOff ? "Hide them" : "Show them"}</button></p>` : "";
    return html`${head}${plan.sections.map(s => sectionHtml(s, day))}${legend}`;
}

/* One category: its header with the done count, then its habits and groups (or "All done" when everything is hidden). */
export function sectionHtml(s, day) {
    const c = s.category;
    const body = s.items.map(it => {
        if (it.group) { return it.showGroup ? groupCard(it.group, day, it.all, it.shown) : ""; }
        return it.shown ? row(it.habit, day) : "";
    }).filter(Boolean);
    const contents = s.collapsed ? "" : body.length ? body : html`<p class="empty" style="margin:0 0 8px">All done.</p>`;
    return html`<button class="cat" data-cc="${c.id}" aria-expanded="${String(!s.collapsed)}"><i style="background:${safeColor(c.color)}"></i>${ci(c)}${c.name}<small>${s.done} of ${s.total} ${s.collapsed ? "▸" : "▾"}</small></button>${contents}`;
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
    if (ui.sel !== t) { return ""; }
    if (!state.profile) {
        return (!state.settings.promptSeen && !state.habits.length)
            ? html`<div class="gcard"><b>Want guidance that fits your life?</b><p class="meta">Answer a few short questions and get small, doable steps for where you are right now. Everything stays on your device.</p><button class="add" data-obstart>Take the questionnaire</button> <button class="link" data-pdismiss>Not now</button></div>`
            : "";
    }
    if (!coachOn()) { return ""; }
    const r = state.rough[t];
    if (r) {
        return html`<div class="coach rough">${coachNote()}<div class="row wrap" style="margin-top:8px">${r === 2
            ? html`<button class="btn" data-restundo>Undo rest day</button>`
            : html`<button class="btn" data-roughoff>I am okay now</button>`}</div></div>`;
    }
    return html`${ui.roughOpen
        ? html`<div class="gcard"><b>Some days are heavy. That is okay.</b><p class="meta">Choose what feels right. Neither choice counts against you.</p><div class="row wrap"><button class="btn" data-roughon>Small steps only</button><button class="btn" data-rest>Take a rest day</button></div><p class="hint">Small steps only: do the smallest version of what you can, and the rest can wait. Rest day: today is left out of your totals and your streaks are protected.</p></div>`
        : ""}<div class="coach">${coachNote()}</div>`;
}
export function graceHtml() {
    const g = state.settings.grace.days[ui.sel];
    if (g) { return html`<div class="gcard"><b>Grace day</b><p class="meta">${(GRACE_REASONS.find(r => r[0] === g) || [])[1] || ""} · habits paused, streaks kept. ${graceLeft()} of ${state.settings.grace.max} left.</p><button class="link" data-gundo="${ui.sel}">Undo grace day</button></div>`; }
    if (ui.sel !== TODAY() || state.settings.grace.max < 1) { return ""; }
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
    if (f) { parts.push(html`<span class="objn">${f.o.name}</span>`); }
    const dl = d === TODAY() && isPending(h, d) ? deadlineOf(h, d) : "";
    if (dl) {
        const left = minutesLeft(h, nowMin(), d);
        parts.push(html`<span class="dl2${left < 0 ? " late" : ""}">by ${formatTime(dl)} · ${spanText(left)}</span>`);
    }
    const s = streak(h);
    return html`<span class="mline">${parts}</span>${s > 0 ? html`<span class="streak">🔥 ${s}${isWeekly(h) ? "w" : ""}</span>` : ""}`;
}
/* ---- Log: the changes themselves are in log-commands.js. These handlers read the element, call a command and show what it returns. */
/* grace days, which keep a streak through one missed day */
onAction("data-gopen", () => { graceOpen = !graceOpen; render(); });
onAction("data-guse", el => {
    graceOpen = false;
    const r = useGraceDay(ui.sel, el.dataset.guse);
    toast(r.status === "ok" ? "Grace day used. Your streaks are kept." : r.status === "none" ? "No grace days left in this window." : "This day already has a grace day.", false, { tone: r.status === "ok" ? "ok" : "warn" });
});
onAction("data-gundo", el => {
    undoGraceDay(el.dataset.gundo);
    toast("Grace day removed.");
});
/* The check-off buttons carry data-id and data-d. Other buttons with data-id (the timer log's delete) are passed on. */
onAction("data-id", el => {
    if (!el.classList.contains("chk")) { return false; }
    ui.armed = null;
    const r = toggleDone(el.dataset.id, el.dataset.d, el.dataset.slot);
    if (r.ok) {
        coachToast(r.habit, el.dataset.d, r.was, el);
        if (r.was && !isDone(r.habit, el.dataset.d)) {
            toast("Marked undone.", false, { duration: 1800 });
        }
    }
});
onAction("data-cc", el => toggleSectionCollapsed(el.dataset.cc));
onAction("data-gc", el => toggleSectionCollapsed("g" + el.dataset.gc));
onAction("data-hide", () => toggleHideDone());
onAction("data-nt", el => { const k = el.dataset.nt; ui.noteOpen[k] = !ui.noteOpen[k]; render(); });
onAction("data-skip", el => {
    const h = state.habits.find(x => x.id === el.dataset.skip);
    const wasSkipped = h ? skipped(h, el.dataset.d) : false;
    toggleSkip(el.dataset.skip, el.dataset.d);
    toast(wasSkipped ? "Skip removed." : "Day skipped.", false, { duration: 2200 });
});
onAction("data-tiny", el => {
    const r = takeSmallStep(el.dataset.tiny, el.dataset.d, el.dataset.step);
    if (r.ok) {
        coachToast(r.habit, el.dataset.d, r.was, el);
        if (!r.was && !isDone(r.habit, el.dataset.d)) {
            burstConfetti(el, { intensity: "micro" });
            toast("Small step logged.", false, { tone: "ok", duration: 2000 });
        }
    }
});
onAction("data-microrep", el => {
    const r = logMicroRep(el.dataset.microrep, el.dataset.d);
    if (r.ok) {
        coachToast(r.habit, el.dataset.d, r.was, el);
        if (!r.was && !isDone(r.habit, el.dataset.d)) {
            burstConfetti(el, { intensity: "micro" });
            toast("60s micro-rep logged.", false, { tone: "ok", duration: 2000 });
        }
    }
});
onAction("data-pact-toggle", el => {
    const h = state.habits.find(x => x.id === el.dataset.pactToggle);
    if (!h) { return; }
    const active = anchorPactStatus(h, el.dataset.d).active;
    const r = setAnchorPact(h.id, active ? null : { enabled: true, days: 21, startedAt: el.dataset.d, locked: true });
    if (r.ok) {
        toast(active ? "Anchor pact cleared." : "21-day anchor pact locked.", false, { tone: "ok", duration: 2200 });
    }
});
onAction("data-offtoggle", () => {
    const wasOff = manualOff(ui.sel);
    toggleOffDay(ui.sel);
    toast(wasOff ? "Off day removed." : "Marked as off day.", false, { tone: "ok", duration: 2200 });
});
onAction("data-offdel", el => {
    removeOffDay(el.dataset.offdel);
    toast("Off day removed.", false, { duration: 2200 });
});
onAction("data-pdis", el => {
    dismissPrompt(el.dataset.pdis);
    toast("Prompt dismissed.", false, { duration: 1800 });
});
/* ---- Log: step between days, and back to today */
function stepDay(delta) {
    const next = addDays(ui.sel, delta), range = bounds();
    if (next < range.min || next > range.max) { return; }
    ui.sel = next;
    ui.noteOpen = {};
    render();
}
onSwipe("[data-day-nav-swipe]", {
    onLeft: () => stepDay(1),
    onRight: () => stepDay(-1),
});
onAction("data-nav", el => stepDay(+el.dataset.nav));
onAction("data-today", () => { ui.sel = TODAY(); render(); });
/* a private note on a day (it goes through the vault), and the amounts and times typed into the Log */
/* Vault / encrypted private note: kept in the view because vault.js is infrastructure and cannot be imported by *-commands.js. */
onChange("data-note", el => {
    const h = state.habits.find(x => x.id === el.dataset.id);
    if (!h) { return; }
    getVault().noteSet(h, el.dataset.d, el.value.trim()).then(ok => {
        if (!ok) { toast("Unlock to change private notes.", false, { tone: "warn" }); }
        else { toast("Note saved.", false, { tone: "ok", duration: 2000 }); }
        commit();
    });
});
onChange("data-id", el => {
    // fields that belong to another handler are passed on
    if (el.hasAttribute("data-f") || el.hasAttribute("data-ef") || el.hasAttribute("data-note") || el.hasAttribute("data-slby")) { return false; }
    const r = el.type === "number" ? setAmount(el.dataset.id, el.dataset.d, el.value, el.dataset.slot) : el.type === "time" ? setTimeOfDay(el.dataset.id, el.dataset.d, el.value) : { ok: false };
    if (r.ok) {
        coachToast(r.habit, el.dataset.d, r.was, el);
        if (!(!r.was && isDone(r.habit, el.dataset.d))) {
            toast("Saved.", false, { tone: "ok", duration: 1600 });
        }
    }
});

/* The "got it" prompts for the day. Dismissed prompts stay hidden for the day. */
export function attentionHtml() {
    if (ui.sel !== TODAY()) { return ""; }
    return html`${attentionPrompts().map(p => html`<div class="gcard" style="padding:10px 12px"><p class="meta" style="margin:0 0 6px">${p.text}</p><button class="link" data-pdis="${p.k}">Got it</button></div>`)}`;
}
