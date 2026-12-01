import { state, ui } from "./state.js";
import { addEntry, compactEntries, fmtClock, hmFmt, r1, runH, save } from "./core.js";
import { toast, showAdjToast } from "./toast.js";
import { html } from "./template.js";
import { ackTiming, adjustTimer, bgH, canTime, checkAutoPause, endFocus, endSession, mmss, orphDue, promoteBg, runLong, runStart, runStop, startBg, stillTimingDue, stopBg, switchBgToMain } from "./timer-logic.js";
import { commit } from "./commit.js";
import { onAction, onChange, onInput, render } from "./ui-kit.js";
import { ic } from "./view-day.js";
import { getRemainingAdjBudget, getNextAdjUnlockMin, undoTimerAdjust, lastAdjId } from "./timer-logic.js";

/* timers.js: the timers on screen. The two bars, the one-second tick (clocks, pomodoro phases, the grace prompt), notifications, and the clicks that start and stop timers.
   The rules themselves are in timer-logic.js. Load after ui.js, before app.js. */
export function ping(t, b) { toast(t + " " + b); try {
    if (state.settings.notify && typeof Notification !== "undefined" && Notification.permission === "granted")
        new Notification(t, { body: b });
}
catch (e) { } }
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
    if (!a || a.which !== which || a.id !== id || now >= a.until) return "";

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
    let pre = "";
    if (state.settings.run && state.settings.run.id === h.id) {
        const r = runStop();
        ui.timerAdjust = null;
        commit();
        if (r)
            toast(savedMsg(r));
        return;
    }
    if (state.settings.run) {
        const r = runStop();
        if (r)
            pre = "Paused " + r.h.name + " (" + hmFmt(r.secs / 60) + "). ";
    }
    h.timer = true;
    runStart(h);
    armTimerAdjust("run", h.id);
    commit();
    toast(pre + "Timer started for " + h.name + ".");
}
export function orphCard() {
    if (!orphDue())
        return "";
    const b = bgH();
    if (!b)
        return "";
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
            ping("🍅 Focus round done.", "Take a " + done.minutes + " minute break.");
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
        startPrimary(h);
});
onAction("data-xend", () => {
    const r = endSession();
    ui.timerAdjust = null;
    commit();
    if (r)
        toast(savedMsg(r));
});
onAction("data-xbg", el => {
    const h = state.habits.find(x => x.id === el.dataset.xbg);
    if (!h || !canTime(h))
        return;
    if (startBg(h)) {
        armTimerAdjust("bg", h.id);
        commit();
        toast(h.name + " is running in the background.");
    }
    else
        toast("Start a main timer first.");
});
onAction("data-xbgstop", () => {
    const r = stopBg();
    if (ui.timerAdjust && ui.timerAdjust.which === "bg")
        ui.timerAdjust = null;
    commit();
    if (r)
        toast(savedMsg(r));
});
onAction("data-xswapbg", () => {
    const res = switchBgToMain();
    if (!res || !res.promoted)
        return;
    ui.timerAdjust = null;
    commit();
    const pre = res.stopped ? "Stopped " + res.stopped.h.name + " (" + hmFmt(res.stopped.secs / 60) + "). " : "";
    toast(pre + res.promoted.name + " is now your main task.");
});
onAction("data-xkeep", () => {
    if (ackTiming()) {
        commit();
        toast("Timer kept running.");
    }
});
onAction("data-xadj", el => {
    const which = el.dataset.xadj, delta = +el.dataset.delta;
    const r = which === "bg" ? state.settings.bg : state.settings.run;
    const dir = ui.timerAdjust ? ui.timerAdjust.dir : 1; // preserve active Add/Subtract mode
    if (!r) return;
    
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

    if (adjustTimer(which, delta)) {
        const entryId = lastAdjId();
        armTimerAdjust(which, r.id, dir);
        commit();
        const abs = Math.abs(delta);
        const msg = delta > 0 ? `Added ${abs} min` : `Removed ${abs} min`;

        showAdjToast(msg, {
            onUndo: () => {
                if (undoTimerAdjust(which, entryId, delta)) {
                    commit();
                    const sign = delta > 0 ? `+${abs}` : `-${abs}`;
                    showAdjToast(`Undid ${sign} min`, { duration: 2000 });
                }
            }
        });
    }
});
onAction("data-xadjdir", el => {
    if (!ui.timerAdjust) return;
    const { which, id } = ui.timerAdjust;
    armTimerAdjust(which, id, +el.dataset.xadjdir);
    render();
});
onAction("data-xadjopen", el => {
    const which = el.dataset.xadjopen, id = el.dataset.xadjid;
    if (ui.timerAdjust && ui.timerAdjust.which === which && ui.timerAdjust.id === id)
        ui.timerAdjust = null;
    else
        armTimerAdjust(which, id, 1);
    render();
});

onAction("data-xorphyes", () => {
    const h = promoteBg();
    commit();
    if (h)
        toast(h.name + " is now your main task.");
});
onAction("data-xorphno", () => {
    const r = stopBg();
    commit();
    if (r)
        toast(savedMsg(r));
});
/* pomodoro: on or off, and the next round after a break */
onAction("data-xpomo", () => {
    const P = state.settings.pomo;
    P.on = !P.on;
    if (P.on && state.settings.run) {
        const h = runH();
        runStop();
        runStart(h);
    }
    else if (!P.on) {
        P.phase = null;
        P.brk = null;
    }
    commit();
});
onAction("data-xpnext", () => {
    const P = state.settings.pomo;
    const h = P.brk && state.habits.find(x => x.id === P.brk.hid);
    P.brk = null;
    if (h)
        startPrimary(h);
    else
        commit();
});
/* the pickers: start from a list, and the durations in Settings */
onInput("xhsel", el => {
    const h = state.habits.find(x => x.id === el.value);
    if (h && canTime(h))
        startPrimary(h);
});
onInput("xbgsel", el => {
    const h = state.habits.find(x => x.id === el.value);
    if (!h || !canTime(h))
        return;
    h.bg = true;
    if (startBg(h)) {
        armTimerAdjust("bg", h.id);
        commit();
        toast(h.name + " is running in the background.");
    }
    else {
        commit();
        toast("Start a main timer first.");
    }
});
export const POMO_LIMITS = { focus: [5, 120], short: [1, 60], long: [5, 60], every: [2, 10] };
onChange("data-xpset", (el) => {
    const P = state.settings.pomo, key = el.dataset.xpset;
    if (key === "bgKeep")
        P.bgKeep = el.checked;
    else {
        const [lo, hi] = POMO_LIMITS[key];
        const v = Math.min(hi, Math.max(lo, Math.round(+el.value) || lo));
        P[key] = v;
        el.value = v;
    }
    save();
});
onInput("xautopause", el => {
    state.settings.pomo.autoPause = +el.value || 0;
    save();
});
/* ---- timer log: start or stop a habit's timer from its row, and add or delete a time entry. */
onAction("data-ttoggle", el => {
    const h = state.habits.find(x => x.id === el.dataset.ttoggle);
    if (!h)
        return;
    if (state.settings.run && state.settings.run.id === h.id) {
        const r = runStop();
        ui.timerAdjust = null;
        commit();
        if (r)
            toast(savedMsg(r));
        return;
    }
    let pre = "";
    if (state.settings.run) {
        const r = runStop();
        if (r)
            pre = "Paused " + r.h.name + " (" + hmFmt(r.secs / 60) + "). ";
    }
    runStart(h);
    armTimerAdjust("run", h.id);
    commit();
    toast(pre + "Timer started for " + h.name + ".");
});
onAction("data-tstop", () => {
    const r = runStop();
    if (r) {
        commit();
        toast(savedMsg(r));
    }
});
onAction("data-eadd", el => {
    const h = state.habits.find(x => x.id === el.dataset.eadd);
    if (!h)
        return;
    const start = document.querySelector('[data-eat="' + h.id + '"]').value;
    const minutes = parseFloat(document.querySelector('[data-eam="' + h.id + '"]').value);
    if (!(minutes >= 1 && minutes <= 1440)) {
        toast("Enter the minutes spent, from 1 to 1440.");
        return;
    }
    addEntry(h, el.dataset.d, { t: start || "", d: Math.round(minutes * 60), man: 1 });
    compactEntries();
    commit();
});
onAction("data-edel", el => {
    const h = state.habits.find(x => x.id === el.dataset.id);
    if (h && h.ent && h.ent[el.dataset.d]) {
        h.ent[el.dataset.d].splice(+el.dataset.edel, 1);
        if (!h.ent[el.dataset.d].length)
            delete h.ent[el.dataset.d];
        commit();
    }
});
/* a time entry's start or length, edited in the time log */
onChange("data-ef", el => {
    const h = state.habits.find(x => x.id === el.dataset.id);
    if (!h)
        return;
    const entries = (h.ent && h.ent[el.dataset.d]) || [], entry = entries[+el.dataset.ei];
    if (!entry)
        return;
    if (el.dataset.ef === "t")
        entry.t = el.value || "";
    else {
        const m = parseFloat(el.value);
        if (!(m >= 0.5 && m <= 1440)) {
            el.value = r1(entry.d / 60);
            toast("Minutes must be between 0.5 and 1440.");
            return;
        }
        entry.d = Math.round(m * 60);
    }
    entries.sort((p, q) => (p.t || "").localeCompare(q.t || ""));
    commit();
});
