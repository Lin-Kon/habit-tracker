import { state, ui } from "#domain/state.js";
import { act, isDone, isDue, isWeekly, safeColor, vis } from "#domain/habits.js";
import { homeTimers } from "#domain/home-logic.js";
import { buildLifeOsViewModel } from "#domain/lifeos-logic.js";
import { adaptiveDayCard, focusModeCard, suggestedTechniquesCard } from "./view-lifeos.js";
import { TODAY, fmtClock, hmFmt } from "#domain/time-math.js";
import { mmss, stillTimingDue } from "#domain/timer-logic.js";
import { byName } from "#domain/today-logic.js";

import { clearRoughDay, setRoughDay, takeRestDay, toggleSleep, undoRestDay } from "#application/home-commands.js";
import { setKeepDays } from "#application/settings-commands.js";

import { pomodoroSection } from "#ui/insights.js";
import { adjustChips, orphCard } from "#ui/timers.js";
import { dateStrip } from "#ui/kit/nav.js";
import { html, markup } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onInput, render } from "#ui/kit/ui-kit.js";
import { todayList } from "./view-today.js";
import { ic } from "./view-day.js";

/* view-home.js: the Today tab's timer area (home-logic.js decides what shows). Running timers at the top, then today's habits, then the ready card, background timer and pomodoro. */
const sleepButton = () => {
    const active = state.settings.sleep && state.settings.sleep.active;
    return html`<div class="row wrap" style="margin:8px 0"><button type="button" class="nb" data-sleeptog>${active ? "☀️ I'm awake" : "🌙 Going to sleep"}</button>${active ? html`<span class="meta">Sleeping (${hmFmt(Math.max(0, (Date.now() - active) / 60000))})</span>` : ""}</div>`;
};

export function coachNudge() {
    if (ui.nudgeDismissed) {return "";}
    const t = TODAY();
    const next = act().filter(h => h.type !== "group" && vis(h, t) && (isWeekly(h) || isDue(h, t)) && !isDone(h, t))[0];
    const msg = next ? html`Next up: <b>${ic(next)}${next.name}</b>` : "All scheduled habits are done today.";
    return html`<div class="gcard nudge row" style="justify-content:space-between;align-items:center;margin-bottom:10px"><span>🧭 ${msg}</span><button type="button" class="link" data-dismiss-nudge aria-label="Dismiss nudge">✕</button></div>`;
}

export function adaptiveBanner() {
    const los = buildLifeOsViewModel(TODAY());
    if (los.schedule.mode === "normal" && los.activeShock === "none") {return "";}
    return html`<div class="gcard row" style="justify-content:space-between;align-items:center;margin-bottom:10px"><span>✨ <b>${los.schedule.mode}</b> mode (${los.schedule.factor}x) — ${los.schedule.reason}</span><button type="button" class="link" data-scroll-adaptive>Adjust</button></div>`;
}

export function homeView() {
    const T = homeTimers();
    const los = buildLifeOsViewModel();
    return html`${dateStrip(TODAY())}${adaptiveBanner()}${coachNudge()}${orphCard()}${T.mode === "running" ? runningCard(T) : ""}${T.active ? backgroundCard(T) : ""}${T.mode === "break" ? breakCard(T) : ""}${todayList()}${T.mode === "ready" ? readyCard(T) : ""}${pomodoroButton(T)}${sleepButton()}${pomodoroSection()}${adaptiveDayCard(los)}${focusModeCard(los)}${suggestedTechniquesCard(los)}`;
}

/* a habit's timer is running: its clock, the focus round, and Stop */
export function runningCard(T) {
    const r = T.run, still = stillTimingDue();
    return html`<section class="hcard main" style="--c:${safeColor(r.habit.color)}"><div class="hlab">Now</div><div class="hname">${ic(r.habit)}${r.habit.name}</div><div class="bigt" data-tkat="${r.at}">${fmtClock((Date.now() - r.at) / 1000)}</div>${r.focusing
        ? html`<div class="hsub">🍅 Round ${r.round} · <b data-tkleft="${r.focusUntil}">${mmss(r.focusUntil - Date.now())}</b> left in this focus</div>` : ""}${still
        ? html`<div class="runbar orph" style="margin-top:8px">Still timing <b>${r.habit.name}</b>? <span class="row"><button class="nb" data-xkeep>Yes, keep going</button></span></div>`
        : r.long
            ? html`<p class="hint">This has been running for over 6 hours. If you forgot to stop it, stop it and fix the time in the Log.</p>` : ""}${adjustChips("run", r.habit.id, r.at)}<div class="row wrap"><button class="add" data-xend>Stop and save</button><button class="nb tadj-tog" data-xadjopen="run" data-xadjid="${r.habit.id}" aria-label="Adjust minutes">± min</button></div></section>`;
}

/* a break between focus rounds: its countdown, the next round, and End session */
export function breakCard(T) {
    const b = T.brk;
    return html`<section class="hcard" style="--c:var(--moss)"><div class="hlab">${b.kind === "long" ? "Long break" : "Break"}</div>${b.over
        ? html`<div class="hname">Break is over</div>`
        : html`<div class="bigt" data-tkleft="${b.until}">${mmss(b.until - Date.now())}</div>`}<div class="row wrap">${b.habit ? html`<button class="add" data-xpnext>Start next round: ${b.habit.name}</button>` : ""}<button class="btn" data-xend>End session</button></div></section>`;
}

/* nothing is running: pick a habit to time, from the recent ones or the full list */
/* a quick-pick chip for a habit. attr is the action it triggers. */
export const timeChip = (x, attr) => html`<button class="qchip" style="--c:${safeColor(x.color)}" ${markup(attr)}="${x.id}">${ic(x)}${x.name}</button>`;
export const timeOptions = list => list.slice().sort(byName).map(x => html`<option value="${x.id}">${x.name}</option>`);

/* nothing is running: pick a habit to time, from the recent ones or the full list */
export function readyCard(T) {
    const r = T.ready;
    return html`<section class="hcard" style="--c:var(--moss)"><div class="hlab">Ready</div><div class="hname">What are you working on?</div>${r.any
        ? html`<div class="qs">${r.recent.map(x => timeChip(x, "data-xstart"))}</div><select id="xhsel" aria-label="Choose a habit to time"><option value="">Choose another habit…</option>${timeOptions(r.all)}</select>`
        : html`<p class="meta">No habit can be timed yet. Add one in the Habits tab.</p>`}</section>`;
}

/* background timer: running (with Stop), or the habits that can run in the background */
export function backgroundCard(T) {
    if (T.bg) {
        const b = T.bg;
        return html`<section class="hcard bgc" style="--c:${safeColor(b.habit.color)}"><div class="hlab">Background</div><div class="mh"><div class="hname sm">🎧 ${ic(b.habit)}${b.habit.name}</div><b class="tk" data-tkat="${b.at}">${fmtClock((Date.now() - b.at) / 1000)}</b></div>${!T.run && !T.brk ? html`<p class="hint" style="margin:6px 0 0">Main task stopped — switch this to main or stop it.</p>` : ""}${adjustChips("bg", b.habit.id, b.at)}<div class="row wrap"><button class="btn" data-xswapbg>Make main</button><button class="btn" data-xbgstop>Stop background</button><button class="nb tadj-tog" data-xadjopen="bg" data-xadjid="${b.habit.id}" aria-label="Adjust minutes">± min</button></div></section>`;
    }
    const c = T.bgChoices;
    return html`<section class="hcard bgc" style="--c:var(--mute)"><div class="hlab">Background (optional)</div>${c.quick.length
        ? html`<div class="qs">${c.quick.map(x => timeChip(x, "data-xbg"))}</div>`
        : html`<p class="meta">Something playing while you work, like a TV series or music. Pick one below and it is remembered here.</p>`}${c.other.length
        ? html`<select id="xbgsel" aria-label="Add a background habit"><option value="">Add a background habit…</option>${timeOptions(c.other)}</select>`
        : ""}</section>`;
}

/* the pomodoro switch */
/* the pomodoro switch */
export function pomodoroButton(T) {
    const P = T.pomo;
    return html`<div class="pomo-pill"><button class="nb" data-xpomo aria-pressed="${String(P.on)}" aria-label="Pomodoro ${P.on ? "on" : "off"}">🍅${P.on ? " " + P.focus + "/" + P.short : ""}</button></div>`;
}

/* ---- Today and Home: rest days, rough days and the coach's first-run prompt */
onAction("data-rough", () => { ui.roughOpen = !ui.roughOpen; render(); });
onAction("data-scroll-adaptive", () => {
    const card = document.getElementById("los-adaptive-day");
    if (card) { card.scrollIntoView({ behavior: "smooth", block: "center" }); }
    const sel = document.getElementById("los-shock");
    if (sel) { sel.focus({ preventScroll: true }); }
});
onAction("data-dismiss-nudge", () => { ui.nudgeDismissed = true; render(); });
onAction("data-roughon", () => { ui.roughOpen = false; setRoughDay(); });
onAction("data-roughoff", () => { clearRoughDay(); });
onAction("data-rest", () => {
    ui.roughOpen = false;
    const n = takeRestDay();
    toast(n ? "Rest day set. " + n + " habits are left out of today's totals." : "Rest day set.");
});
onAction("data-restundo", () => { undoRestDay(); });
onAction("data-sleeptog", () => {
    const r = toggleSleep();
    toast(r.woke
        ? `Good morning! Slept ${hmFmt(r.mins)}.`
        : (r.paused ? "Good night! Sleep started (active timer saved)." : "Good night! Sleep started."));
});
onInput("kd", el => {
    const r = setKeepDays(el.value);
    toast(r.shrunk ? "Timer entries older than " + el.value + " days were merged into daily totals." : "Detailed timer entries are now kept for " + el.value + " days.");
});
