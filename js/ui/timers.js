import { state, ui } from "#domain/state.js";
import { save } from "#domain/core.js";
import { fmtClock, hmFmt } from "#domain/time-math.js";
import { bgList, canTime, checkAutoPause, endFocus, mmss, runLong, stillTimingDue } from "#domain/timer-logic.js";

import { commit } from "#application/commit.js";
import { dispatch } from "#application/dispatcher.js";
import * as T from "#application/timer-commands.js";

import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onInput, render } from "#ui/kit/ui-kit.js";
import { ic } from "#ui/views/view-day.js";

import { adjustChips, adjustT, armTimerAdjust } from "./timer-adjust.js";
export { adjustChips, adjustT, armTimerAdjust };

const MAX_MINI_BG_ROWS = 2;

/* timers.js: persistent mini run bar, 1-second tick, notifications, and timer action handlers.
   The forced 2-minute orphan prompt is retired in Phase 2/3. */
export function ping(t, b) {
    toast(t + " " + b);
    dispatch("notifications/enqueue", {
        title: String(t || "Timer update"),
        body: String(b || ""),
        priority: "normal",
        kind: "timer",
        actionView: "timer",
    });
    try {
        if (state.settings.notify && typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification(t, { body: b });
        }
    } catch { /* Notification blocked or unsupported in this browser context. */ }
}

function targetDisplayName(entry) {
    if (!entry) { return "timer"; }
    if (entry.target?.label) { return entry.target.label; }
    const hid = entry.id || entry.target?.id;
    const h = hid ? state.habits.find(x => x.id === hid) : null;
    return h ? h.name : "timer";
}

function targetHabit(entry) {
    if (!entry) { return null; }
    const isHabit = !entry.target || entry.target.kind === "habit";
    const hid = isHabit ? (entry.target?.id ?? entry.id) : null;
    return hid ? state.habits.find(x => x.id === hid) || null : null;
}

export function startPrimary(h) {
    const stopping = state.settings.run && (state.settings.run.id === h.id || state.settings.run.key === `habit:${h.id}`);
    if (stopping) { ui.timerAdjust = null; }
    else { armTimerAdjust("run", `habit:${h.id}`); }
    const res = T.startMain(h.id, { markTimer: true });
    if (!res.ok) { return; }
    if (res.action === "stopped") {
        if (res.stopped) { toast(savedMsg(res.stopped)); }
        return;
    }
    const prevName = res.stopped ? (res.stopped.h?.name || res.stopped.target?.label || "timer") : "";
    const pre = res.stopped ? "Paused " + prevName + " (" + hmFmt(res.stopped.secs / 60) + "). " : "";
    const sleepActive = Boolean(state.settings.sleep && state.settings.sleep.active);
    const sleepNote = sleepActive ? " Sleep is still running — wake up or discard on Today." : "";
    toast(pre + "Timer started for " + res.habit.name + "." + sleepNote, false, sleepActive ? { tone: "warn", duration: 3500 } : undefined);
}

export function orphCard() {
    return "";
}

/* ---- one-second tick: clocks, pomodoro phases, auto-pause. Re-renders only when discrete state changes. */
export const tSig = () => {
    const P = state.settings.pomo;
    const bgKeys = bgList().map(b => b.key || b.id).join(",");
    return [state.settings.run && (state.settings.run.key || state.settings.run.id), bgKeys, P.phase, P.brk && P.brk.over, runLong(), stillTimingDue()].join("|");
};
export let lastSig = tSig();
export const tSigSync = () => { lastSig = tSig(); };
setInterval(() => {
    const P = state.settings.pomo, now = Date.now();
    if (P.on && state.settings.run && P.phase === "focus" && now - P.at >= P.focus * 60000) {
        const done = endFocus();
        if (done) { ping("🍅 Focus round done.", "Take a " + done.minutes + " minute break."); }
        save();
    }
    else if (P.brk && !P.brk.over && now >= P.brk.until) {
        P.brk.over = true;
        ping("Break over.", "Ready for the next round?");
        save();
    }
    const r = state.settings.run;
    if (r && r.mode === "countdown" && Number(r.durationSecs) > 0 && now - Number(r.at) >= Number(r.durationSecs) * 1000) {
        const res = T.stopMain({ end: true });
        if (res.ok) {
            const label = res.stopped?.h?.name || res.stopped?.target?.label || targetDisplayName(r);
            ping("Countdown done.", label + " finished (" + hmFmt(Number(r.durationSecs) / 60) + ").");
        }
    }
    const ap = checkAutoPause(now);
    if (ap) {
        const label = ap.h?.name || ap.target?.label || "your timer";
        if (ap.action === "warn") {
            ping("Still timing " + label + "?", "Tap Yes to keep going, or it will auto-pause in 15 min.");
            save();
        }
        else if (ap.action === "paused") {
            ping("Auto-paused " + label + ".", "Saved " + hmFmt(ap.secs / 60) + " (capped at " + ap.hours + "h).");
            commit();
        }
    }
    document.querySelectorAll("[data-tkat]").forEach(el => { el.textContent = fmtClock((now - +el.dataset.tkat) / 1000); });
    document.querySelectorAll("[data-tkleft]").forEach(el => { el.textContent = mmss(+el.dataset.tkleft - now); });
    const g = tSig();
    if (g !== lastSig) {
        lastSig = g;
        render();
    }
}, 1000);

/* ---- compact bar shown above non-Home/non-Timer tabs */
export function runHtml() {
    const r = state.settings.run;
    const h = targetHabit(r);
    const P = state.settings.pomo;
    const bgs = bgList();
    const mainLabel = targetDisplayName(r);
    const mainKey = r ? (r.key || r.id || "") : "";
    const mainIcon = h ? ic(h) : (r?.target?.icon ? r.target.icon + " " : "");

    const still = r && stillTimingDue()
        ? html`<div class="runbar orph">Still timing <b>${mainLabel}</b>? <span class="row"><button class="nb" data-xkeep>Yes, keep going</button><button class="nb" data-xend>Stop</button></span></div>`
        : "";

    const main = r ? html`
        <div class="runbar">⏱
            <button type="button" class="btn-ghost" data-view="timer"><b>${mainIcon}${mainLabel}</b></button>
            <span class="tk" data-tkat="${r.at}">${fmtClock((Date.now() - r.at) / 1000)}</span>
            ${P.on && P.phase === "focus" ? html`
            <span class="meta">🍅 <b data-tkleft="${P.at + P.focus * 60000}">${mmss(P.at + P.focus * 60000 - Date.now())}</b></span>` : ""}
            <span class="row runbar-btns">
                <button class="nb tadj-tog" data-xadjopen="run" data-xadjid="${mainKey}" aria-label="Adjust minutes">±</button>
                <button class="nb" data-xend>Stop</button>
            </span>
            ${adjustChips("run", mainKey, r.at)}
        </div>` : P.brk ? html`
        <div class="runbar">🍅 ${P.brk.over ? "Break is over" : html`Break
            <b data-tkleft="${P.brk.until}">${mmss(P.brk.until - Date.now())}</b>`}
            <button class="nb" data-view="timer">Open</button>
        </div>` : "";

    const visibleBgs = bgs.slice(0, MAX_MINI_BG_ROWS);
    const extraCount = bgs.length - visibleBgs.length;
    const bgRows = visibleBgs.map(entry => {
        const bh = targetHabit(entry);
        const label = targetDisplayName(entry);
        const key = entry.key || entry.id || "";
        const icon = bh ? ic(bh) : (entry.target?.icon ? entry.target.icon + " " : "");
        return html`
        <div class="runbar bgbar">🎧
            <button type="button" class="btn-ghost" data-view="timer"><b>${icon}${label}</b></button>
            <span class="tk" data-tkat="${entry.at}">${fmtClock((Date.now() - entry.at) / 1000)}</span>
            <span class="row runbar-btns">
                <button class="nb" data-xswapbg="${key}">Make main</button>
                <button class="nb tadj-tog" data-xadjopen="bg" data-xadjid="${key}" aria-label="Adjust minutes">±</button>
                <button class="nb" data-xbgstop="${key}">Stop</button>
            </span>${adjustChips("bg", key, entry.at)}
        </div>`;
    });

    const extraRow = extraCount > 0
        ? html`<div class="runbar bgbar tm-runbar-extra"><span>+${extraCount} more background ${extraCount === 1 ? "timer" : "timers"} running</span><button type="button" class="nb" data-view="timer">Open Timer</button></div>`
        : "";

    return html`${still}${main}${bgRows}${extraRow}`;
}

export const savedMsg = r => {
    const label = r.h?.name || r.target?.label || "timer";
    return "Saved " + hmFmt(r.secs / 60) + " to " + label + "." + (r.secs > 28800 ? " That is a long entry. If you forgot to pause, fix it in More, Time log." : "");
};

/* ---- timer actions (Today, Home, Timer view and the run bar). */
onAction("data-xstart", el => {
    const h = state.habits.find(x => x.id === el.dataset.xstart);
    if (h && canTime(h)) { startPrimary(h); }
});
onAction("data-xend", () => {
    ui.timerAdjust = null;
    const res = T.stopMain({ end: true });
    if (res.ok && res.stopped) { toast(savedMsg(res.stopped)); }
});
onAction("data-xbg", el => {
    const h = state.habits.find(x => x.id === el.dataset.xbg);
    if (!h || !canTime(h)) { return; }
    const res = T.startBackground(h.id);
    if (res.ok) {
        armTimerAdjust("bg", res.key);
        toast(res.habit.name + " is running in the background.");
    } else if (res.reason === "already_running") {
        toast(h.name + " is already running.");
    }
});
onAction("data-xbgstop", el => {
    const key = el.dataset.xbgstop || undefined;
    if (ui.timerAdjust && ui.timerAdjust.which === "bg" && (!key || ui.timerAdjust.id === key)) {
        ui.timerAdjust = null;
    }
    const res = T.stopBackground(key);
    if (res.ok && res.stopped) { toast(savedMsg(res.stopped)); }
});
onAction("data-xswapbg", el => {
    const key = el.dataset.xswapbg || undefined;
    ui.timerAdjust = null;
    const res = T.swapBackground(key);
    if (!res.ok) { return; }
    const prevName = res.stopped ? (res.stopped.h?.name || res.stopped.target?.label || "timer") : "";
    const pre = res.stopped ? "Stopped " + prevName + " (" + hmFmt(res.stopped.secs / 60) + "). " : "";
    const promotedName = res.promoted.name || res.promoted.label || "timer";
    toast(pre + promotedName + " is now your main task.");
});
onAction("data-xkeep", () => {
    if (T.keepTiming().ok) { toast("Timer kept running."); }
});

/* pomodoro: on or off, and the next round after a break */
onAction("data-xpomo", () => {
    T.togglePomodoro();
});
onAction("data-xpnext", () => {
    const P = state.settings.pomo;
    const h = P.brk && state.habits.find(x => x.id === P.brk.hid);
    if (h) { armTimerAdjust("run", `habit:${h.id}`); }
    const res = T.nextRound();
    if (res.ok && res.habit) {
        const prevName = res.stopped ? (res.stopped.h?.name || res.stopped.target?.label || "timer") : "";
        const pre = res.stopped ? "Paused " + prevName + " (" + hmFmt(res.stopped.secs / 60) + "). " : "";
        toast(pre + "Timer started for " + res.habit.name + ".");
    }
});
onInput("xhsel", el => {
    const h = state.habits.find(x => x.id === el.value);
    if (h && canTime(h)) { startPrimary(h); }
});
onInput("xbgsel", el => {
    const h = state.habits.find(x => x.id === el.value);
    if (!h || !canTime(h)) { return; }
    const res = T.startBackground(h.id, { markBg: true });
    if (res.ok) {
        armTimerAdjust("bg", res.key);
        toast(res.habit.name + " is running in the background.");
    } else if (res.reason === "already_running") {
        toast(h.name + " is already running.");
    }
});
export const POMO_LIMITS = T.POMO_LIMITS;
onChange("data-xpset", (el) => {
    const key = el.dataset.xpset;
    const res = T.setPomodoroField(key, key === "bgKeep" ? el.checked : el.value);
    if (res.ok && key !== "bgKeep") { el.value = res.value; }
});
onInput("xautopause", el => {
    T.setAutoPause(el.value);
});
onAction("data-ttoggle", el => {
    const h = state.habits.find(x => x.id === el.dataset.ttoggle);
    if (!h) { return; }
    const stopping = state.settings.run && (state.settings.run.id === h.id || state.settings.run.key === `habit:${h.id}`);
    if (stopping) { ui.timerAdjust = null; }
    else { armTimerAdjust("run", `habit:${h.id}`); }
    const res = T.startMain(h.id);
    if (!res.ok) { return; }
    if (res.action === "stopped") {
        if (res.stopped) { toast(savedMsg(res.stopped)); }
        return;
    }
    const prevName = res.stopped ? (res.stopped.h?.name || res.stopped.target?.label || "timer") : "";
    const pre = res.stopped ? "Paused " + prevName + " (" + hmFmt(res.stopped.secs / 60) + "). " : "";
    toast(pre + "Timer started for " + res.habit.name + ".");
});
onAction("data-tstop", () => {
    ui.timerAdjust = null;
    const res = T.stopMain();
    if (res.ok && res.stopped) { toast(savedMsg(res.stopped)); }
});
onAction("data-eadd", el => {
    const id = el.dataset.eadd;
    const start = document.querySelector('[data-eat="' + id + '"]').value;
    const minutes = document.querySelector('[data-eam="' + id + '"]').value;
    const res = T.addTimeEntry(id, el.dataset.d, start, minutes);
    if (!res.ok && res.reason === "range") { toast("Enter the minutes spent, from 1 to 1440."); }
});
onAction("data-edel", el => {
    T.deleteTimeEntry(el.dataset.id, el.dataset.d, +el.dataset.edel);
});
onChange("data-ef", el => {
    const res = T.editTimeEntry(el.dataset.id, el.dataset.d, +el.dataset.ei, el.dataset.ef, el.value);
    if (!res.ok && res.reason === "range") {
        el.value = res.fallback;
        toast("Minutes must be between 0.5 and 1440.");
    }
});
