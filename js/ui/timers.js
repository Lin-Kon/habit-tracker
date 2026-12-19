import { state, ui } from "#domain/state.js";
import { save } from "#domain/core.js";
import { runH } from "#domain/stats.js";
import { fmtClock, hmFmt } from "#domain/time-math.js";
import { bgH, canTime, checkAutoPause, endFocus, mmss, orphDue, runLong, stillTimingDue, getRemainingAdjBudget, getNextAdjUnlockMin } from "#domain/timer-logic.js";

import { commit } from "#application/commit.js";
import { dispatch } from "#application/dispatcher.js";
import * as T from "#application/timer-commands.js";

import { html } from "#ui/kit/template.js";
import { toast, showAdjToast } from "#ui/kit/toast.js";
import { onAction, onChange, onInput, render } from "#ui/kit/ui-kit.js";
import { ic } from "#ui/views/view-day.js";

/* timers.js: the timers on screen. The two bars, the one-second tick (clocks, pomodoro phases, the grace prompt), notifications, and the clicks that start and stop timers.
   The rules themselves are in timer-logic.js. Load after ui.js, before app.js. */
export function ping(t, b) {
    toast(t + " " + b);
    dispatch("notifications/enqueue", {
        title: String(t || "Timer update"),
        body: String(b || ""),
        priority: "normal",
        kind: "timer",
        actionView: "home",
    });
    try {
        if (state.settings.notify && typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification(t, { body: b });
        }
    } catch { /* Notification blocked or unsupported in this browser context. */ }
}
export let adjustT;
// export function armTimerAdjust(which, id) {
//     ui.timerAdjust = { which, id, until: Date.now() + 10000 };
//     clearTimeout(adjustT);
//     adjustT = setTimeout(() => {
//         ui.timerAdjust = null;
//         render();
//     }, 10000);
// }
// export function adjustChips(which, id) {
//     const a = ui.timerAdjust;
//     if (!a || a.which !== which || a.id !== id || Date.now() >= a.until)
//         return "";
//     return html`<div class="tadj" role="group" aria-label="Adjust timer minutes"><span class="meta">Started earlier?</span>${[-5, 5, 10, 15].map(d => html`<button class="nb tadj-btn" data-xadj="${which}" data-delta="${d}">${d > 0 ? "+" + d : d}m</button>`)}</div>`;
// }

export function armTimerAdjust(which, id, dir = 1) {
    ui.timerAdjust = { which, id, dir, until: Date.now() + 10000 };
    clearTimeout(adjustT);
    adjustT = setTimeout(() => {
        ui.timerAdjust = null;
        render();
    }, 10000);
}

export function adjustChips(which, id, startedAt) {
    const a = ui.timerAdjust;
    const now = Date.now();
    if (!a || a.which !== which || a.id !== id || now >= a.until) {return "";}

    const rem = getRemainingAdjBudget(now);
    if (rem <= 0) {
        const wait = getNextAdjUnlockMin(now);
        return html`<div class="tadj" role="group" aria-label="Adjustment limit reached">
            <span class="meta">30m quick limit used (next in ${wait}m). Edit larger changes in the Log.</span>
        </div>`;
    }

    const dir = a.dir || 1;
    const elapsedMin = Math.floor((now - startedAt) / 60000);
    const steps = [1, 5, 10, 15, 30];

    return html`<div class="tadj" role="group" aria-label="Adjust timer minutes">
        <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px">
            <div class="row" role="group" aria-label="Adjustment direction">
                <button class="nb tadj-dir ${dir === 1 ? "on" : ""}" data-xadjdir="1">+ Add</button>
                <button class="nb tadj-dir ${dir === -1 ? "on" : ""}" data-xadjdir="-1">- Subtract</button>
            </div>
            <span class="meta">${rem}m / 30m left</span>
        </div>
        <div class="row wrap">
            ${steps.map(m => {
                const locked = m > rem || (dir === -1 && m > elapsedMin);
                return html`<button 
                    class="nb tadj-btn" 
                    data-xadj="${which}" 
                    data-delta="${dir * m}"
                    data-locked="${locked ? "1" : ""}"
                    aria-disabled="${locked}">${m}m</button>`;
            })}
        </div>
    </div>`;
}

export function startPrimary(h) {
    const stopping = state.settings.run && state.settings.run.id === h.id;
    if (stopping)
        {ui.timerAdjust = null;}
    else
        {armTimerAdjust("run", h.id);}
    const res = T.startMain(h.id, { markTimer: true });
    if (!res.ok)
        {return;}
    if (res.action === "stopped") {
        if (res.stopped)
            {toast(savedMsg(res.stopped));}
        return;
    }
    const pre = res.stopped ? "Paused " + res.stopped.h.name + " (" + hmFmt(res.stopped.secs / 60) + "). " : "";
    toast(pre + "Timer started for " + res.habit.name + ".");
}
export function orphCard() {
    if (!orphDue())
        {return "";}
    const b = bgH();
    if (!b)
        {return "";}
    return html`<div class="runbar orph">Your main task stopped. Keep <b>${b.name}</b> as your main task? <span class="row"><button class="nb" data-xorphyes>Yes</button><button class="nb" data-xorphno>No, stop it</button></span></div>`;
}
/* ---- one-second tick: clocks, pomodoro phases, grace prompt. Re-renders only when the discrete state changes. */
export const tSig = () => { const P = state.settings.pomo; return [state.settings.run && state.settings.run.id, state.settings.bg && state.settings.bg.id, P.phase, P.brk && P.brk.over, orphDue(), runLong(), stillTimingDue()].join("|"); };
export let lastSig = tSig();
export const tSigSync = () => { lastSig = tSig(); };
setInterval(() => {
    const P = state.settings.pomo, now = Date.now();
    if (P.on && state.settings.run && P.phase === "focus" && now - P.at >= P.focus * 60000) {
        const done = endFocus();
        if (done)
            {ping("🍅 Focus round done.", "Take a " + done.minutes + " minute break.");}
        save();
    }
    else if (P.brk && !P.brk.over && now >= P.brk.until) {
        P.brk.over = true;
        ping("Break over.", "Ready for the next round?");
        save();
    }
    const ap = checkAutoPause(now);
    if (ap) {
        if (ap.action === "warn") {
            ping("Still timing " + (ap.h ? ap.h.name : "your habit") + "?", "Tap Yes to keep going, or it will auto-pause in 15 min.");
            save();
        }
        else if (ap.action === "paused") {
            ping("Auto-paused " + ap.h.name + ".", "Saved " + hmFmt(ap.secs / 60) + " (capped at " + ap.hours + "h).");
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
/* ---- compact bar shown above every tab except Home (replaces runHtml from view-day.js) */
export function runHtml() {
    const h = runH(), b = bgH(), P = state.settings.pomo;
    const still = stillTimingDue() ? html`<div class="runbar orph">Still timing <b>${h.name}</b>? <span class="row"><button class="nb" data-xkeep>Yes, keep going</button><button class="nb" data-xend>Stop</button></span></div>` : "";
    const main = h
        ? html`<div class="runbar">⏱ <b>${ic(h)}${h.name}</b> <span class="tk" data-tkat="${state.settings.run.at}">${fmtClock((Date.now() - state.settings.run.at) / 1000)}</span>${P.on && P.phase === "focus" ? html` <span class="meta">🍅 <b data-tkleft="${P.at + P.focus * 60000}">${mmss(P.at + P.focus * 60000 - Date.now())}</b></span>` : ""}<span class="row runbar-btns"><button class="nb tadj-tog" data-xadjopen="run" data-xadjid="${h.id}" aria-label="Adjust minutes">±</button><button class="nb" data-xend>Stop</button></span>${adjustChips("run", h.id)}</div>`
        : P.brk ? html`<div class="runbar">🍅 ${P.brk.over ? "Break is over" : html`Break <b data-tkleft="${P.brk.until}">${mmss(P.brk.until - Date.now())}</b>`}<button class="nb" data-view="home">Open</button></div>` : "";
    const bg = b ? html`<div class="runbar bgbar">🎧 <b>${ic(b)}${b.name}</b> <span class="tk" data-tkat="${state.settings.bg.at}">${fmtClock((Date.now() - state.settings.bg.at) / 1000)}</span><span class="row runbar-btns"><button class="nb" data-xswapbg>Make main</button><button class="nb tadj-tog" data-xadjopen="bg" data-xadjid="${b.id}" aria-label="Adjust minutes">±</button><button class="nb" data-xbgstop>Stop</button></span>${adjustChips("bg", b.id)}</div>` : "";
    return html`${still}${main}${bg}${orphCard()}`;
}
/* What a saved timer entry says. */
export const savedMsg = r => "Saved " + hmFmt(r.secs / 60) + " to " + r.h.name + "." + (r.secs > 28800 ? " That is a long entry. If you forgot to pause, fix it in More, Time log." : "");
/* ---- timer actions (Today, Home and the run bar). */
onAction("data-xstart", el => {
    const h = state.habits.find(x => x.id === el.dataset.xstart);
    if (h && canTime(h))
        {startPrimary(h);}
});
onAction("data-xend", () => {
    ui.timerAdjust = null;
    const res = T.stopMain({ end: true });
    if (res.ok && res.stopped)
        {toast(savedMsg(res.stopped));}
});
onAction("data-xbg", el => {
    const h = state.habits.find(x => x.id === el.dataset.xbg);
    if (!h || !canTime(h))
        {return;}
    armTimerAdjust("bg", h.id);
    const res = T.startBackground(h.id);
    if (res.ok)
        {toast(res.habit.name + " is running in the background.");}
    else {
        ui.timerAdjust = null;
        toast("Start a main timer first.");
    }
});
onAction("data-xbgstop", () => {
    if (ui.timerAdjust && ui.timerAdjust.which === "bg")
        {ui.timerAdjust = null;}
    const res = T.stopBackground();
    if (res.ok && res.stopped)
        {toast(savedMsg(res.stopped));}
});
onAction("data-xswapbg", () => {
    ui.timerAdjust = null;
    const res = T.swapBackground();
    if (!res.ok)
        {return;}
    const pre = res.stopped ? "Stopped " + res.stopped.h.name + " (" + hmFmt(res.stopped.secs / 60) + "). " : "";
    toast(pre + res.promoted.name + " is now your main task.");
});
onAction("data-xkeep", () => {
    if (T.keepTiming().ok)
        {toast("Timer kept running.");}
});
onAction("data-xadj", el => {
    const which = el.dataset.xadj, delta = +el.dataset.delta;
    const r = which === "bg" ? state.settings.bg : state.settings.run;
    const dir = ui.timerAdjust ? ui.timerAdjust.dir : 1; // preserve active Add/Subtract mode
    if (!r) {return;}
    
    if (el.dataset.locked) {
        el.classList.remove("shake");
        void el.offsetWidth; // restart CSS animation on repeated taps
        el.classList.add("shake");
        armTimerAdjust(which, r.id, dir);
        
        const rem = getRemainingAdjBudget();
        const msg = rem === 0
        ? `30m quick limit reached · Next unlocks in ${getNextAdjUnlockMin()}m`
        : dir === -1
        ? `Can't subtract more than elapsed time`
        : `Only ${rem}m left in your 2-hour quick budget`;
        showAdjToast(msg, { isWarn: true });
        return;
    }

    armTimerAdjust(which, r.id, dir);
    const res = T.adjust(which, delta);
    if (res.ok) {
        const entryId = res.entryId;
        const abs = Math.abs(delta);
        const msg = delta > 0 ? `Added ${abs} min` : `Removed ${abs} min`;

        showAdjToast(msg, {
            onUndo: () => {
                if (T.undoAdjust(which, entryId, delta).ok) {
                    const sign = delta > 0 ? `+${abs}` : `-${abs}`;
                    showAdjToast(`Undid ${sign} min`, { duration: 2000 });
                }
            }
        });
    }
});
onAction("data-xadjdir", el => {
    if (!ui.timerAdjust) {return;}
    const { which, id } = ui.timerAdjust;
    armTimerAdjust(which, id, +el.dataset.xadjdir);
    render();
});
onAction("data-xadjopen", el => {
    const which = el.dataset.xadjopen, id = el.dataset.xadjid;
    if (ui.timerAdjust && ui.timerAdjust.which === which && ui.timerAdjust.id === id)
        {ui.timerAdjust = null;}
    else
        {armTimerAdjust(which, id, 1);}
    render();
});

onAction("data-xorphyes", () => {
    const res = T.answerOrphan(true);
    if (res.ok && res.promoted)
        {toast(res.promoted.name + " is now your main task.");}
});
onAction("data-xorphno", () => {
    const res = T.answerOrphan(false);
    if (res.ok && res.stopped)
        {toast(savedMsg(res.stopped));}
});
/* pomodoro: on or off, and the next round after a break */
onAction("data-xpomo", () => {
    T.togglePomodoro();
});
onAction("data-xpnext", () => {
    const P = state.settings.pomo;
    const h = P.brk && state.habits.find(x => x.id === P.brk.hid);
    if (h)
        {armTimerAdjust("run", h.id);}
    const res = T.nextRound();
    if (res.ok && res.habit) {
        const pre = res.stopped ? "Paused " + res.stopped.h.name + " (" + hmFmt(res.stopped.secs / 60) + "). " : "";
        toast(pre + "Timer started for " + res.habit.name + ".");
    }
});
/* the pickers: start from a list, and the durations in Settings */
onInput("xhsel", el => {
    const h = state.habits.find(x => x.id === el.value);
    if (h && canTime(h))
        {startPrimary(h);}
});
onInput("xbgsel", el => {
    const h = state.habits.find(x => x.id === el.value);
    if (!h || !canTime(h))
        {return;}
    armTimerAdjust("bg", h.id);
    const res = T.startBackground(h.id, { markBg: true });
    if (res.ok)
        {toast(res.habit.name + " is running in the background.");}
    else {
        ui.timerAdjust = null;
        toast("Start a main timer first.");
    }
});
export const POMO_LIMITS = T.POMO_LIMITS;
onChange("data-xpset", (el) => {
    const key = el.dataset.xpset;
    const res = T.setPomodoroField(key, key === "bgKeep" ? el.checked : el.value);
    if (res.ok && key !== "bgKeep")
        {el.value = res.value;}
});
onInput("xautopause", el => {
    T.setAutoPause(el.value);
});
/* ---- timer log: start or stop a habit's timer from its row, and add or delete a time entry. */
onAction("data-ttoggle", el => {
    const h = state.habits.find(x => x.id === el.dataset.ttoggle);
    if (!h)
        {return;}
    const stopping = state.settings.run && state.settings.run.id === h.id;
    if (stopping)
        {ui.timerAdjust = null;}
    else
        {armTimerAdjust("run", h.id);}
    const res = T.startMain(h.id);
    if (!res.ok)
        {return;}
    if (res.action === "stopped") {
        if (res.stopped)
            {toast(savedMsg(res.stopped));}
        return;
    }
    const pre = res.stopped ? "Paused " + res.stopped.h.name + " (" + hmFmt(res.stopped.secs / 60) + "). " : "";
    toast(pre + "Timer started for " + res.habit.name + ".");
});
onAction("data-tstop", () => {
    ui.timerAdjust = null;
    const res = T.stopMain();
    if (res.ok && res.stopped)
        {toast(savedMsg(res.stopped));}
});
onAction("data-eadd", el => {
    const id = el.dataset.eadd;
    const start = document.querySelector('[data-eat="' + id + '"]').value;
    const minutes = document.querySelector('[data-eam="' + id + '"]').value;
    const res = T.addTimeEntry(id, el.dataset.d, start, minutes);
    if (!res.ok && res.reason === "range")
        {toast("Enter the minutes spent, from 1 to 1440.");}
});
onAction("data-edel", el => {
    T.deleteTimeEntry(el.dataset.id, el.dataset.d, +el.dataset.edel);
});
/* a time entry's start or length, edited in the time log */
onChange("data-ef", el => {
    const res = T.editTimeEntry(el.dataset.id, el.dataset.d, +el.dataset.ei, el.dataset.ef, el.value);
    if (!res.ok && res.reason === "range") {
        el.value = res.fallback;
        toast("Minutes must be between 0.5 and 1440.");
    }
});
