import { state } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { coachNote, coachOn, FOCUS, phaseInfo, TONES, buildPlan, weekLetter, wisdomToday } from "#domain/coach.js";
import { buildLifeOsViewModel } from "#domain/lifeos-logic.js";
import { act, isDone, isDue, isWeekly, vis } from "#domain/habits.js";
import { normName } from "#domain/schedule-rules.js";
import { TODAY, fmt, weekStartOf } from "#domain/time-math.js";

import { addAllPlanSteps, addPlanStep, skipPlanStep, unskipPlanStep } from "#application/guide-commands.js";
import { setCoachTone, toggleCoach } from "#application/settings-commands.js";
import { getVault } from "#application/ports.js";

import { onAction, onChange, onInput, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { html } from "#ui/kit/template.js";
import { ic } from "./view-day.js";
import { finishOb, ob, obView } from "./view-guide-ob.js";

/* view-guide.js: the Guide tab (Today, My plan, This week).
   Reads state and delegates all state mutations to guide-commands.js / settings-commands.js.
   The onboarding questionnaire ("ob") lives in view-guide-ob.js. */

export let guideTab = "today", showHidden = false;

export const disclaimer = html`<p class="legend">Guidance here is general and written to be gentle and safe for most people. It is not medical, legal or financial advice. If you have a health condition, are in pain, or feel unwell or very low for more than a couple of weeks, please talk to a doctor or someone you trust.</p>`;

const hasStepHabit = s => state.habits.some(h => h.step === s.id || normName(h.name) === normName(s.name));

/* ---- Today: coach note, one small next step, current phase, and daily wisdom */
export function guideToday() {
    const p = state.profile, ph = phaseInfo(p), t = TODAY();
    const active = act().filter(h => h.type !== "group");
    const due = active.filter(h => vis(h, t) && (isWeekly(h) || isDue(h, t)));
    const left = due.filter(h => !isDone(h, t));
    const next = left.find(y => y.tiny) || left[0];
    const step = !due.length
        ? "You have nothing scheduled yet. Open My plan and add one small habit that feels easy."
        : !left.length
            ? "Everything scheduled is done. Rest well."
            : html`<b>${ic(next)}${next.name}</b>${next.tiny ? ". On a hard day, even " + next.tiny + " " + (next.unit || "") + " counts." : ". Start with the smallest version you can."}`;
    const los = buildLifeOsViewModel(t);
    const tip = los.techniques[0];
    return html`
        <div class="coach">${coachNote()}</div>
        <div class="gcard"><b>Your one small step today</b><p>${step}</p><button class="btn" data-view="day">Open my Log</button></div>
        <div class="gcard"><b>Where you are: ${ph.title}</b><p>${ph.text}</p><button class="link" data-obstart>Update my answers</button></div>
        ${tip ? html`<div class="gcard"><b>Technique to try: ${tip.name}</b><p>${tip.summary}</p><button class="btn" data-view="lifeos">Open Life OS Hub</button></div>` : ""}
        <div class="gcard"><b>A thought for today</b><p>${wisdomToday()}</p></div>`;
}

/* ---- My plan: personalized habit suggestions grouped by focus area */
export function stepCard(s) {
    const have = hasStepHabit(s);
    const freq = s.fr === "d" ? "daily" : s.fr === "wd" ? "weekdays" : s.fr.slice(1) + " days a week";
    const goal = s.type === "num" ? (s.target ? s.target + " " + s.unit : "no fixed goal") : s.type === "time" ? "by " + (s.target || "") : "yes or no";
    return html`
        <div class="step">
            <div class="mh"><b>${s.icon} ${s.name}</b><span class="meta">${freq} · ${goal}${s.tiny ? " · small step " + s.tiny + " " + (s.unit || "") : ""}</span></div>
            <p class="why">${s.why}</p>
            ${have
                ? html`<span class="warnchip" style="background:#e5f4e4;border-color:#8bc48a;color:#1d5a2a">✓ In your habits</span>`
                : html`<div class="row wrap"><button class="add" data-stepadd="${s.id}">Add to my habits</button><button class="link" data-stepskip="${s.id}">Not for me</button></div>`}
        </div>`;
}

const planArea = (areaId, shown) => {
    const items = shown.filter(s => s.area === areaId);
    if (!items.length)
        {return "";}
    const focus = FOCUS.find(x => x[0] === areaId);
    return html`
        <h2 class="cat static" style="margin-top:14px">${focus[2]} ${focus[1]}</h2>
        ${areaId === "food" ? html`<p class="meta">These are gentle eating habits that suit most people. A personal diet plan, with calories, weight goals or medical needs, is best made with a doctor or dietitian.</p>` : ""}
        ${areaId === "fun" ? html`<p class="meta">Play is part of a good life. The aim is to keep it a choice, so decide when you play and when you stop.</p>` : ""}
        ${items.map(stepCard)}`;
};

export function guidePlan() {
    const p = state.profile, plan = buildPlan(p);
    const shown = plan.filter(s => state.plan[s.id] !== "skip");
    const hid = plan.filter(s => state.plan[s.id] === "skip");
    const addAll = shown.some(s => !hasStepHabit(s))
        ? html`<p><button class="btn" data-stepall>Add everything below</button></p>`
        : "";
    const hidden = hid.length
        ? html`<p><button class="link" data-showhidden>${showHidden ? "Hide" : "Show"} suggestions I hid (${hid.length})</button></p>${showHidden ? hid.map(s => html`<div class="step"><b>${s.icon} ${s.name}</b> <button class="link" data-stepun="${s.id}">Show again</button></div>`) : ""}`
        : "";
    const areas = p.focus && p.focus.length ? p.focus : ["move", "sleep", "mind"];
    return html`
        <p class="meta">Suggestions chosen for you. Start with just one or two; small and steady wins. Every habit you add can be changed or archived later.</p>
        ${addAll}
        ${areas.map(a => planArea(a, shown))}
        ${hidden}
        ${plan.length ? "" : html`<p class="empty">No suggestions yet. Update your answers to get some.</p>`}`;
}

/* ---- This week: weekly letter and vault-backed private reflections */
const lockNote = html`<p class="meta">🔒 Locked. Unlock in Settings, under Private reflections, to read and write.</p>`;

export function guideWeek() {
    const t = TODAY(), ws = weekStartOf(t), locked = getVault().vaultLocked();
    const past = Object.keys(state.reflections).filter(k => k !== ws).sort().reverse().slice(0, 4);
    return html`
        <div class="gcard letter"><b>A note on your week</b>${weekLetter().map(x => html`<p>${x}</p>`)}</div>
        <div class="gcard">
            <b>Your reflection</b>
            ${locked ? lockNote : html`<p class="meta">What are you proud of this week? What would make next week a little easier?</p><textarea data-refl="${ws}" maxlength="600" rows="4" placeholder="Write a few words. Only you can see this.">${getVault().reflGet(ws)}</textarea>`}
        </div>
        ${past.length ? html`<div class="gcard"><b>Earlier reflections</b>${past.map(k => html`<p class="meta"><b>Week of ${fmt(k, { day: "numeric", month: "short" })}:</b> ${locked ? "🔒 locked" : getVault().reflGet(k)}</p>`)}</div>` : ""}`;
}

/* ---- the screen */
const coachSettingsCard = () => html`
    <details data-sec="coach"${openSec.coach ? " open" : ""}>
        <summary><span class="set-sum"><span>Coach &amp; privacy settings</span><span class="set-badge">${coachOn() ? "On" : "Paused"}</span></span></summary>
        <div class="set-body">
            <p class="note">Your answers (name, age range, situation, goals) are stored only in this browser and are included in your JSON export. Nothing is sent anywhere.</p>
            ${state.profile
                ? html`
                    <label class="note" for="tonesel">How I talk to you</label>
                    <select id="tonesel">${TONES.map(t => html`<option value="${t[0]}"${state.profile.tone === t[0] ? " selected" : ""}>${t[1]}</option>`)}</select>
                    <div class="row wrap">
                        <button type="button" class="btn" data-coachtoggle>${coachOn() ? "Turn coach notes off" : "Turn coach notes on"}</button>
                        <button type="button" class="btn" data-obstart>Update my answers</button>
                        <button type="button" class="btn btn-danger" data-profreset>Remove my profile</button>
                    </div>`
                : html`<button type="button" class="btn" data-obstart>Take the questionnaire</button>`}
        </div>
    </details>`;

const GUIDE_TABS = [["today", "Today"], ["plan", "My plan"], ["week", "This week"]];

export function guideView() {
    if (ob)
        {return obView();}
    if (!state.profile)
        {return html`<div class="gcard"><h2>Guidance that fits your life</h2><p>Answer a few short questions about your age range, what life is like now and what you want help with. You get small, doable steps for where you are, and a coach who cheers for small wins. It takes about two minutes, you can skip anything, and everything stays on this device.</p><button class="add" data-obstart>Take the questionnaire</button></div>`;}
    const body = { today: guideToday, plan: guidePlan, week: guideWeek }[guideTab] || guideToday;
    return html`<div class="rng">${GUIDE_TABS.map(([v, l]) => html`<button class="tab" data-gtab="${v}" aria-pressed="${String(guideTab === v)}">${l}</button>`)}</div>${body()}${coachSettingsCard()}${disclaimer}`;
}

/* ---- Guide tab and starter-plan event handlers */
onAction("data-gtab", el => { guideTab = el.dataset.gtab; render(); });
onAction("data-coachtoggle", () => toggleCoach());
onInput("tonesel", el => setCoachTone(el.value));
onAction("data-obfinish", () => finishOb(() => { guideTab = "plan"; }));

onAction("data-stepadd", el => {
    const r = addPlanStep(el.dataset.stepadd);
    if (r.ok)
        {toast(r.habit ? "Added “" + r.habit.name + "”. You will find it in your Log." : "That habit already exists.");}
});
onAction("data-stepall", () => {
    const n = addAllPlanSteps().added;
    toast(n ? "Added " + n + " habits. Start with one or two and archive the rest for later." : "Everything in your plan is already added.");
});
onAction("data-stepskip", el => skipPlanStep(el.dataset.stepskip));
onAction("data-stepun", el => unskipPlanStep(el.dataset.stepun));
onAction("data-showhidden", () => { showHidden = !showHidden; render(); });

/* Weekly reflection: saved through the encrypted vault. */
onChange("data-refl", el => { const k = el.dataset.refl, v = el.value.trim().slice(0, 600); getVault().reflSet(k, v); });
