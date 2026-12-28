import { state } from "#domain/state.js";
import { dayVal, hasSlots, isDone, isWeekly, longest, skipped, streak } from "#domain/habits.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { stats } from "#domain/stats.js";
import { normalizePriority, subtaskProgress } from "#domain/tasks.js";
import { TODAY, addDays, formatDate, pct } from "#domain/time-math.js";

import { dispatch } from "#application/dispatcher.js";
import { logMicroRep, setAmount, setTimeOfDay, takeSmallStep, toggleDone, toggleSkip } from "#application/log-commands.js";

import { planIcon } from "#ui/views/plan-icons.js";
import { burstConfetti } from "./celebrate.js";
import { openFormDialog } from "./dialog.js";
import { html } from "./template.js";
import { toast } from "./toast.js";
import { onAction, render } from "./ui-kit.js";

/* check-in-dialog.js: Intelligent global check-in dialog that adapts to the calling entity
   (Habit: check / num / time / slots / tiny step / skip / date; Task: complete / defer / cancel;
   Promise: +1 log / evaluate / cancel) and clears linked notifications on save. */

function currentTimeHHMM() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function clearLinkedNotifications({ notifId = "", groupIds = [] } = {}) {
    const ids = Array.isArray(groupIds) && groupIds.length ? groupIds : (notifId ? [notifId] : []);
    if (ids.length) {
        dispatch("notifications/removeGroup", { ids });
    }
}

function habitCheckInRaw(habit, activeDate, activeSlotId) {
    if (activeSlotId) { return (habit.done && habit.done[activeDate] && habit.done[activeDate][activeSlotId]) ?? ""; }
    return (habit.done && habit.done[activeDate]) ?? "";
}

function habitCheckInLogged(habit, activeDate, activeSlotId) {
    if (activeSlotId) { return Number((habit.done && habit.done[activeDate] && habit.done[activeDate][activeSlotId]) || 0) > 0; }
    return isDone(habit, activeDate);
}

function habitCheckInStats(ctx) {
    const statusText = ctx.isSkip ? "Skipped" : (ctx.isLogged ? "Done" : "Open");
    const dateText = ctx.activeDate === ctx.today ? "Today" : formatDate(ctx.activeDate);
    return html`
      <div class="cid-stats" role="status">
        <div class="cid-stat"><b>${ctx.curStreak}${ctx.unit}</b><span class="meta">Streak</span></div>
        <div class="cid-stat"><b>${ctx.bestStreak}${ctx.unit}</b><span class="meta">Best</span></div>
        <div class="cid-stat"><b>${ctx.r14}%</b><span class="meta">14 days</span></div>
        <div class="cid-stat"><b>${statusText}</b><span class="meta">${dateText}</span></div>
      </div>`;
}

function habitCheckInSlots(habit, activeDate, slots, activeSlotId) {
    if (!slots.length) { return ""; }
    return html`
      <div class="cid-block">
        <span class="meta">Session</span>
        <div class="cid-chips" role="radiogroup" aria-label="Select session">
          ${slots.map(s => {
              const sDone = Boolean(habit.done && habit.done[activeDate] && habit.done[activeDate][s.id] > 0);
              const on = s.id === activeSlotId;
              return html`<button type="button" class="nb chip${on ? " on" : ""}" data-cid-slot="${s.id}" aria-pressed="${String(on)}">${sDone ? "✓ " : ""}${s.name}</button>`;
          })}
        </div>
      </div>`;
}

function habitCheckInValueBlock(ctx) {
    const { habit, activeDate, today, isNum, isTime, isLogged, slotLabel, curRaw } = ctx;
    const dateLabel = activeDate === today ? "today" : formatDate(activeDate);
    if (!isNum && !isTime) {
        const msg = isLogged
            ? `Already logged for ${dateLabel}${slotLabel}.`
            : `Mark ${habit.name}${slotLabel} complete for ${dateLabel}.`;
        return html`<div class="cid-block"><p class="desc" style="margin:0">${msg}</p></div>`;
    }
    const isValidTime = typeof curRaw === "string" && curRaw.includes(":");
    const initialVal = isTime
        ? (isValidTime ? curRaw : currentTimeHHMM())
        : (curRaw !== "" && curRaw !== 0 && curRaw !== true ? String(curRaw) : (habit.target ? String(habit.target) : ""));
    const quickChips = isNum
        ? [
            habit.tiny ? { label: `+${habit.tiny} small`, val: Number(dayVal(habit, activeDate) || 0) + Number(habit.tiny) } : null,
            habit.target ? { label: `Target (${habit.target})`, val: Number(habit.target) } : null,
            { label: "+1", val: Number(curRaw || 0) + 1 },
            { label: "+5", val: Number(curRaw || 0) + 5 },
        ].filter(Boolean)
        : [{ label: "Now", val: currentTimeHHMM() }];
    const labelText = isTime ? "Time completed" : `Amount completed${habit.unit ? ` (${habit.unit})` : ""}`;
    return html`
      <div class="cid-block">
        <label class="meta" for="cid-val">${labelText}${slotLabel}</label>
        <div class="notif-log-field">
          <input id="cid-val" name="val" type="${isTime ? "time" : "number"}"${isNum ? html` step="any" min="0" inputmode="decimal"` : ""} value="${initialVal}" placeholder="${isNum && habit.target ? String(habit.target) : "Amount"}" required>
          ${isNum && habit.unit ? html`<span class="meta">${habit.unit}</span>` : ""}
        </div>
        ${quickChips.length ? html`<div class="cid-chips">${quickChips.map(c => html`<button type="button" class="nb chip" data-cid-preset="${c.val}">${c.label}</button>`)}</div>` : ""}
      </div>`;
}

function habitCheckInActions({ habit, isNum, isTime, isLogged, isSkip, activeSlotId }) {
    const submitLabel = isNum || isTime ? "Save check-in" : (isLogged ? "Keep done" : "Mark done");
    return html`
      <div class="cid-actions">
        <div class="cid-actions-left">
          ${!isLogged && !isSkip ? html`<button type="button" class="btn-ghost" data-cid-skip="1">Skip day</button>` : ""}
          ${isSkip ? html`<button type="button" class="btn-ghost" data-cid-skip="1">Undo skip</button>` : ""}
          ${habit.tiny && isNum && !activeSlotId ? html`<button type="button" class="btn-ghost" data-cid-tiny="1">Small step</button>` : ""}
          ${!isNum && !isTime && !isLogged && !activeSlotId ? html`<button type="button" class="btn-ghost" data-cid-micro="1">60s rep</button>` : ""}
          ${isLogged ? html`<button type="button" class="btn-ghost cid-undo" data-cid-clear="1">Undo</button>` : ""}
        </div>
        <div class="row" style="gap:8px">
          <button type="button" class="btn-ghost" data-cid-cancel="1">Cancel</button>
          <button type="submit" class="btn primary">${submitLabel}</button>
        </div>
      </div>`;
}

function buildHabitCheckInBody(ctx) {
    const { habit, activeDate, today, slots, activeSlotId } = ctx;
    const activeSlot = activeSlotId ? slots.find(s => s && s.id === activeSlotId) : null;
    const fullCtx = {
        ...ctx,
        curRaw: habitCheckInRaw(habit, activeDate, activeSlotId),
        isLogged: habitCheckInLogged(habit, activeDate, activeSlotId),
        isSkip: skipped(habit, activeDate),
        slotLabel: activeSlot ? ` (${activeSlot.name})` : "",
    };
    return html`
      <form class="cid-form" data-cid-form="habit" novalidate>
        ${habitCheckInStats(fullCtx)}
        <div class="cid-row">
          <label class="meta" for="cid-date">Date</label>
          <input id="cid-date" name="date" type="date" value="${activeDate}" max="${today}">
        </div>
        ${habitCheckInSlots(habit, activeDate, slots, activeSlotId)}
        ${habitCheckInValueBlock(fullCtx)}
        ${(habit.cue || habit.tiny) ? html`
          <div class="cid-hint meta">
            ${habit.cue ? html`<span>Cue: <b>${habit.cue}</b></span>` : ""}
            ${habit.tiny ? html`<span>Small step: <b>${habit.tiny}${habit.unit ? " " + habit.unit : ""}</b></span>` : ""}
          </div>` : ""}
        ${habitCheckInActions(fullCtx)}
      </form>`;
}

function handleHabitCheckInSubmit(e, form, valInput, stateRef, close, finish) {
    e.preventDefault();
    const { habit, activeDate, activeSlotId, slots, isTime, isNum } = stateRef;
    const submitBtn = form.querySelector("button[type='submit']");
    const activeSlot = activeSlotId ? slots.find(s => s && s.id === activeSlotId) : null;
    const slotLabel = activeSlot ? ` (${activeSlot.name})` : "";
    let res = { ok: true };
    if (isTime || isNum) {
        const raw = valInput ? String(valInput.value || "").trim() : "";
        if (!raw || (isNum && !(parseFloat(raw) > 0))) { valInput?.focus(); return; }
        res = isTime ? setTimeOfDay(habit.id, activeDate, raw) : setAmount(habit.id, activeDate, raw, activeSlotId);
    } else if (!habitCheckInLogged(habit, activeDate, activeSlotId)) {
        res = toggleDone(habit.id, activeDate, activeSlotId);
    }
    if (res?.ok) {
        if (submitBtn) { burstConfetti(submitBtn, { intensity: "micro" }); }
        close();
        const detail = (isNum || isTime) && valInput ? `: ${valInput.value}${isNum && habit.unit ? " " + habit.unit : ""}` : "";
        finish(`Checked in ${habit.name}${slotLabel}${detail}.`, { confetti: false });
    }
}

function bindHabitCheckInEvents(dialog, stateRef, close, rerenderBody, finish) {
    const { habit, today, isTime, isNum } = stateRef;
    const form = dialog.querySelector("form[data-cid-form='habit']");
    const dateInput = dialog.querySelector("#cid-date");
    const valInput = dialog.querySelector("#cid-val");
    const runQuick = (el, fn, msg, opts) => {
        const res = fn();
        if (res?.ok) {
            if (el) { burstConfetti(el, { intensity: "micro" }); }
            close();
            finish(msg, opts);
        }
    };

    dateInput?.addEventListener("change", () => {
        if (dateInput.value) { stateRef.activeDate = dateInput.value; rerenderBody(); }
    });
    dialog.querySelectorAll("[data-cid-slot]").forEach(btn => {
        btn.addEventListener("click", () => { stateRef.activeSlotId = btn.dataset.cidSlot || null; rerenderBody(); });
    });
    dialog.querySelectorAll("[data-cid-preset]").forEach(btn => {
        btn.addEventListener("click", () => {
            if (valInput) { valInput.value = btn.dataset.cidPreset || ""; valInput.focus(); }
        });
    });
    dialog.querySelector("[data-cid-cancel]")?.addEventListener("click", () => close());
    dialog.querySelector("[data-cid-skip]")?.addEventListener("click", () => {
        const wasSkip = skipped(habit, stateRef.activeDate);
        const dateLbl = stateRef.activeDate === today ? "today" : formatDate(stateRef.activeDate);
        runQuick(null, () => toggleSkip(habit.id, stateRef.activeDate), wasSkip ? "Skip removed." : `Skipped ${habit.name} for ${dateLbl}.`, { tone: "warn", confetti: false });
    });
    dialog.querySelector("[data-cid-tiny]")?.addEventListener("click", e => {
        runQuick(e.currentTarget, () => takeSmallStep(habit.id, stateRef.activeDate), `Logged small step for ${habit.name}.`, { confetti: false });
    });
    dialog.querySelector("[data-cid-micro]")?.addEventListener("click", e => {
        runQuick(e.currentTarget, () => logMicroRep(habit.id, stateRef.activeDate), `Logged 60s micro-rep for ${habit.name}.`, { confetti: false });
    });
    dialog.querySelector("[data-cid-clear]")?.addEventListener("click", () => {
        const fn = isTime
            ? () => setTimeOfDay(habit.id, stateRef.activeDate, "")
            : (isNum ? () => setAmount(habit.id, stateRef.activeDate, "0", stateRef.activeSlotId) : () => toggleDone(habit.id, stateRef.activeDate, stateRef.activeSlotId));
        runQuick(null, fn, `Cleared check-in for ${habit.name}.`, { tone: "warn", confetti: false });
    });
    form?.addEventListener("submit", e => handleHabitCheckInSubmit(e, form, valInput, stateRef, close, finish));
}

function openHabitCheckIn({ habit, date, slotId = null, notifId = "", groupIds = [], onComplete = null }) {
    const today = TODAY();
    const slots = hasSlots(habit) ? habit.slots : [];
    const s14 = stats(habit, addDays(today, -13), today);
    const stateRef = {
        habit, today, slots,
        activeDate: date || today,
        activeSlotId: slotId && slots.some(s => s && s.id === slotId) ? slotId : (slots[0]?.id || null),
        isTime: habit.type === "time",
        isNum: habit.type === "num",
        curStreak: streak(habit),
        bestStreak: longest(habit),
        unit: isWeekly(habit) ? "w" : "d",
        r14: s14.el ? pct(s14.dn, s14.el) : 0,
    };
    const finish = (msg, { tone = "ok", confetti = true, targetEl = null } = {}) => {
        clearLinkedNotifications({ notifId, groupIds });
        if (confetti && targetEl) { burstConfetti(targetEl, { intensity: "micro" }); }
        if (msg) { toast(msg, false, { tone }); }
        if (typeof onComplete === "function") { onComplete({ kind: "habit", id: habit.id, date: stateRef.activeDate, slotId: stateRef.activeSlotId }); }
        render();
    };
    const close = openFormDialog({
        title: html`${habit.icon ? html`<span style="margin-right:6px" aria-hidden="true">${habit.icon}</span>` : planIcon("hab")}${habit.name}`,
        bodyHtml: buildHabitCheckInBody(stateRef),
        focusSelector: stateRef.isNum || stateRef.isTime ? "#cid-val" : "button[type='submit']",
    });
    const dialog = typeof document !== "undefined" ? document.querySelector("dialog.los-form-dialog:last-of-type") : null;
    if (!dialog) { return close; }
    const rerenderBody = () => {
        const host = dialog.querySelector(".los-form-dialog-body") || dialog.querySelector("form")?.parentElement;
        if (!host) { return; }
        // html-safe: buildHabitCheckInBody() uses the escaping html`...` tagged template
        host.innerHTML = buildHabitCheckInBody(stateRef);
        bindHabitCheckInEvents(dialog, stateRef, close, rerenderBody, finish);
    };
    bindHabitCheckInEvents(dialog, stateRef, close, rerenderBody, finish);
    return close;
}

function openTaskCheckIn({ task, onComplete = null }) {
    const prog = subtaskProgress(task);
    const prio = normalizePriority(task.priority);
    const dueIso = typeof task.dueAt === "string" && /^\d{4}-\d{2}-\d{2}/.test(task.dueAt) ? task.dueAt.slice(0, 10) : "";
    const isOpen = (task.status || "open") === "open";

    const close = openFormDialog({
        title: html`${planIcon("tasks")}${task.title || "Untitled task"}`,
        bodyHtml: html`
          <form class="cid-form" data-cid-form="task">
            <div class="cid-stats" role="status">
              <div class="cid-stat"><b style="text-transform:capitalize">${task.status || "open"}</b><span class="meta">Status</span></div>
              <div class="cid-stat"><b style="text-transform:capitalize">${prio}</b><span class="meta">Priority</span></div>
              ${dueIso ? html`<div class="cid-stat"><b>${formatDate(dueIso)}</b><span class="meta">Due</span></div>` : ""}
              ${prog.total ? html`<div class="cid-stat"><b>${prog.done}/${prog.total}</b><span class="meta">Steps</span></div>` : ""}
            </div>
            ${task.notes ? html`<p class="desc" style="margin:0;white-space:pre-wrap;overflow-wrap:anywhere">${task.notes}</p>` : ""}
            <div class="cid-actions">
              <div class="cid-actions-left">
                ${isOpen ? html`<button type="button" class="btn-ghost" data-cid-task-status="deferred">Defer</button>` : ""}
                ${isOpen ? html`<button type="button" class="btn-ghost" data-cid-task-status="cancelled">Cancel task</button>` : ""}
              </div>
              <div class="row" style="gap:8px">
                <button type="button" class="btn-ghost" data-cid-cancel="1">Close</button>
                ${isOpen
                    ? html`<button type="submit" class="btn primary">Mark complete</button>`
                    : html`<button type="button" class="btn primary" data-cid-task-status="open">Reopen</button>`}
              </div>
            </div>
          </form>`,
        focusSelector: "button[type='submit'], [data-cid-task-status='open']",
    });

    const dialog = typeof document !== "undefined" ? document.querySelector("dialog.los-form-dialog:last-of-type") : null;
    if (!dialog) { return close; }
    dialog.querySelector("[data-cid-cancel]")?.addEventListener("click", () => close());
    dialog.querySelectorAll("[data-cid-task-status]").forEach(btn => {
        btn.addEventListener("click", () => {
            const nextStatus = btn.dataset.cidTaskStatus;
            const res = dispatch("tasks/update", { id: task.id, patch: { status: nextStatus } });
            if (res?.ok) {
                close();
                toast(`Task ${nextStatus}.`, false, { tone: nextStatus === "open" ? "ok" : "warn" });
                if (typeof onComplete === "function") { onComplete({ kind: "task", id: task.id, status: nextStatus }); }
                render();
            }
        });
    });
    dialog.querySelector("form[data-cid-form='task']")?.addEventListener("submit", e => {
        e.preventDefault();
        const res = dispatch("tasks/complete", { id: task.id });
        if (res?.ok) {
            close();
            toast(`Completed ${task.title}.`, false, { tone: "ok" });
            if (typeof onComplete === "function") { onComplete({ kind: "task", id: task.id, status: "completed" }); }
            render();
        }
    });
    return close;
}

function bindPromiseCheckInEvents(dialog, promise, today, close, onComplete) {
    const finish = (msg, tone = "ok") => {
        close();
        toast(msg, false, { tone });
        if (typeof onComplete === "function") { onComplete({ kind: "promise", id: promise.id }); }
        render();
    };
    dialog.querySelector("[data-cid-cancel]")?.addEventListener("click", () => close());
    dialog.querySelector("[data-cid-promise-eval]")?.addEventListener("click", () => {
        const res = dispatch("promises/evaluate", { id: promise.id });
        if (res?.ok) { finish(`Promise updated: ${res.promise?.status || "done"}.`); }
    });
    dialog.querySelector("[data-cid-promise-cancel]")?.addEventListener("click", () => {
        const res = dispatch("promises/cancel", { id: promise.id });
        if (res?.ok) { finish("Promise cancelled.", "warn"); }
    });
    dialog.querySelector("form[data-cid-form='promise']")?.addEventListener("submit", e => {
        e.preventDefault();
        const res = dispatch("promises/progress", { id: promise.id, delta: 1, today });
        if (res?.ok) { finish(`Logged progress on ${promise.title}.`); }
        else if (res?.error) { toast(res.error, false, { tone: "err" }); }
    });
}

function openPromiseCheckIn({ promise, onComplete = null }) {
    const vm = buildLifeOsViewModel();
    const progress = Number(promise.progress || 0);
    const target = Math.max(1, Number(promise.target || 1));
    const periodDays = Number(promise.periodDays || 1);
    const pctDone = Math.min(100, Math.round((progress / target) * 100));
    const isActive = (promise.status || "active") === "active";
    const isFull = progress >= target;
    const loggedToday = periodDays > 1 && target <= periodDays && promise.lastLoggedDate === vm.today;
    const hintText = loggedToday
        ? "Already logged today. Next check-in opens tomorrow."
        : (isFull ? "Target reached! Ready to complete and evaluate." : `Stakes: ${promise.consequenceLabel || "Protected commitment consequence"}.`);
    const primaryBtn = isActive
        ? (isFull ? html`<button type="button" class="btn primary" data-cid-promise-eval="1">Complete</button>` : html`<button type="submit" class="btn primary"${loggedToday ? " disabled" : ""}>+1 Check in</button>`)
        : "";
    const close = openFormDialog({
        title: html`${planIcon("promises")}${promise.title || "Untitled promise"}`,
        bodyHtml: html`
          <form class="cid-form" data-cid-form="promise">
            <div class="cid-stats" role="status">
              <div class="cid-stat"><b>${progress}/${target}</b><span class="meta">Progress</span></div>
              <div class="cid-stat"><b>${pctDone}%</b><span class="meta">Complete</span></div>
              <div class="cid-stat"><b>${periodDays}d</b><span class="meta">Window</span></div>
            </div>
            <div class="los-bar"><div class="los-bar-fill" style="width:${pctDone}%"></div></div>
            <p class="meta" style="margin:0">${hintText}</p>
            <div class="cid-actions">
              <div class="cid-actions-left">
                ${isActive ? html`<button type="button" class="btn-ghost" data-cid-promise-cancel="1">Cancel promise</button>` : ""}
              </div>
              <div class="row" style="gap:8px">
                <button type="button" class="btn-ghost" data-cid-cancel="1">Close</button>
                ${primaryBtn}
              </div>
            </div>
          </form>`,
        focusSelector: "button[type='submit']:not(:disabled), [data-cid-promise-eval]",
    });
    const dialog = typeof document !== "undefined" ? document.querySelector("dialog.los-form-dialog:last-of-type") : null;
    if (dialog) { bindPromiseCheckInEvents(dialog, promise, vm.today, close, onComplete); }
    return close;
}

export function openCheckInDialog({ kind = "habit", id, date = "", slotId = null, notifId = "", groupIds = [], onComplete = null } = {}) {
    if (!id) { return null; }
    if (kind === "task" || kind === "tasks") {
        const task = (state.tasks || []).find(t => t && t.id === id);
        return task ? openTaskCheckIn({ task, onComplete }) : null;
    }
    if (kind === "promise" || kind === "promises") {
        const promise = (state.promises || []).find(p => p && p.id === id);
        return promise ? openPromiseCheckIn({ promise, onComplete }) : null;
    }
    const habit = (state.habits || []).find(h => h && h.id === id);
    return habit ? openHabitCheckIn({ habit, date, slotId, notifId, groupIds, onComplete }) : null;
}

onAction("data-hab-checkin", (el, e) => {
    e?.stopPropagation?.();
    const id = el.dataset.habCheckin;
    if (!id) { return; }
    openCheckInDialog({ kind: "habit", id, date: el.dataset.date || "", slotId: el.dataset.slot || null });
});

onAction("data-task-checkin", (el, e) => {
    e?.stopPropagation?.();
    const id = el.dataset.taskCheckin;
    if (!id) { return; }
    openCheckInDialog({ kind: "task", id });
});

onAction("data-promise-checkin", (el, e) => {
    e?.stopPropagation?.();
    const id = el.dataset.promiseCheckin;
    if (!id) { return; }
    openCheckInDialog({ kind: "promise", id });
});

onAction("data-checkin", (el, e) => {
    e?.stopPropagation?.();
    const id = el.dataset.checkinId || el.dataset.id || "";
    const kind = el.dataset.checkin || el.dataset.kind || "habit";
    if (!id) { return; }
    openCheckInDialog({ kind, id, date: el.dataset.date || "", slotId: el.dataset.slot || null });
});
