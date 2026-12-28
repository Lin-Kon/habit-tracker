import { state, ui } from "#domain/state.js";
import { AGES, FOCUS, KIDS, MONEYS, RELS, ROLES, TONES } from "#domain/coach.js";
import { defaultProfile, dismissQuestionnaire, saveProfile } from "#application/guide-commands.js";

import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onInput, render } from "#ui/kit/ui-kit.js";
import { onSwipe } from "#ui/kit/swipe.js";

/* view-guide-ob.js: the onboarding questionnaire ("ob" = onboarding).
   Holds ephemeral draft state (ob) while the user steps through the questions;
   nothing is written to state.profile until finishOb() runs. */

/* ob = { step: number, a: profileDraft } when the questionnaire is open, or null when closed. */
export let ob = null;

const labelFor = (list, id) => {
    const found = list.find(item => item[0] === id);
    return found ? found[1] : "";
};

const chips = (list, key, cur) => html`<div class="rng wrap">${list.map(([v, l]) => html`<button class="tab chip" data-obset="${key}" data-v="${v}" aria-pressed="${String(cur === v)}">${l}</button>`)}</div>`;

/* Start or edit the questionnaire; skip the intro step (0) when a profile already exists. */
export function obStart() {
    ob = {
        step: state.profile ? 1 : 0,
        a: Object.assign(defaultProfile(), state.profile ? JSON.parse(JSON.stringify(state.profile)) : {})
    };
    ui.view = "guide";
}

/* Save the completed draft to state, switch to the Plan tab, and clear ob before commit() redraws. */
export function finishOb(onComplete) {
    const answers = ob.a;
    ob = null;
    ui.view = "guide";
    if (onComplete)
        {onComplete();}
    saveProfile(answers);      // commits, which redraws: screen state is already set
    window.scrollTo(0, 0);
    toast("Thank you. Here is a gentle starting plan. Add only what feels doable.");
}

import { onboardingProgressPct } from "#domain/engagement-cues.js";

/* ---- questionnaire steps: one function per step, indexed by ob.step; anything past the last step is the summary */
const obDots = st => {
    const pctVal = onboardingProgressPct(st, 6);
    return html`<div class="ob-dots" role="progressbar" aria-label="Setup progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pctVal}">${[0, 1, 2, 3, 4, 5, 6].map(i => i <= st ? html`<i class="on"></i>` : html`<i></i>`)}<span class="meta">${pctVal}%</span></div>`;
};

const obNav = (st, next, label) => html`
    <div class="row wrap" style="margin-top:14px">
        ${st > 0 ? html`<button class="btn" data-obback>Back</button>` : ""}
        ${next ? html`<button class="add" data-obnext>${label || "Next"}</button>` : ""}
        <button class="link" data-obquit>${st === 0 ? "Not now" : "Stop for now"}</button>
    </div>`;

const focusChip = (a, [v, l, i]) => html`<button class="tab chip" data-obfocus="${v}" aria-pressed="${String(a.focus.includes(v))}">${i} ${l}${a.focus.includes(v) ? " (" + (a.focus.indexOf(v) + 1) + ")" : ""}</button>`;

const toneButton = (a, [v, l, s]) => html`<button class="tonebtn" data-obset="tone" data-v="${v}" aria-pressed="${String(a.tone === v)}"><b>${l}</b><small>${s}</small></button>`;

const OB_STEPS = [
    (a, st) => html`<h2>Let me get to know you</h2><p>I will ask a few short questions so my suggestions fit where you are in life. Everything you tell me stays on this device. You can skip any question and change your answers whenever you like.</p><p class="meta">I give general well-being suggestions. I am not a doctor, lawyer or financial adviser.</p>${obNav(st, true, "Start")}`,
    (a, st) => html`<h2>First, a little about you</h2><label class="note" for="obn">What should I call you? (optional)</label><input id="obn" maxlength="30" value="${a.name}" placeholder="Your name or nickname" autocomplete="off"><label class="note">Your age range</label>${chips(AGES, "age", a.age)}${obNav(st, true)}`,
    (a, st) => html`<h2>What is life like right now?</h2><p class="meta">Choose the one that fits best today. It can change later, and so can your answer.</p>${chips(ROLES, "role", a.role)}${obNav(st, true)}`,
    (a, st) => html`<h2>What would you like help with?</h2><p class="meta">Choose up to five, starting with the most important. (${a.focus.length} of 5 chosen)</p><div class="rng wrap">${FOCUS.map(f => focusChip(a, f))}</div>${obNav(st, true)}`,
    (a, st) => html`<h2>A little more (all optional)</h2><p class="meta">This only helps me pick suggestions that fit. Tap again to clear an answer.</p><label class="note">Relationship</label>${chips(RELS, "rel", a.rel)}<label class="note">Children</label>${chips(KIDS, "kids", a.kids)}<label class="note">Money right now</label>${chips(MONEYS, "money", a.money)}${obNav(st, true)}`,
    (a, st) => html`<h2>How should I talk to you?</h2>${TONES.map(t => toneButton(a, t))}${obNav(st, true)}`
];

const obSummary = a => html`
    <h2>Here is what I heard</h2>
    <ul class="nl">
        <li><b>Name:</b> ${a.name || "not shared"}</li>
        <li><b>Age range:</b> ${labelFor(AGES, a.age) || "not shared"}</li>
        <li><b>Life right now:</b> ${labelFor(ROLES, a.role) || "not shared"}</li>
        <li><b>Help with:</b> ${a.focus.map(f => labelFor(FOCUS, f)).join(", ") || "I will start with movement, sleep and calm"}</li>
        <li><b>More:</b> ${[labelFor(RELS, a.rel), labelFor(KIDS, a.kids), labelFor(MONEYS, a.money)].filter(Boolean).join(", ") || "not shared"}</li>
        <li><b>Voice:</b> ${labelFor(TONES, a.tone)}</li>
    </ul>
    <p class="meta">Next you will see a gentle starting plan. Nothing is added until you choose it.</p>
    <div class="row wrap" style="margin-top:14px">
        <button class="btn" data-obback>Back</button>
        <button class="add" data-obfinish>Build my plan</button>
        <button class="link" data-obquit>Stop for now</button>
    </div>`;

export function obView() {
    const a = ob.a, st = ob.step;
    return html`${obDots(st)}<div class="gcard" data-ob-swipe>${(OB_STEPS[st] || obSummary)(a, st)}</div>`;
}

/* ---- questionnaire event handlers */
onAction("data-obstart", () => { obStart(); render(); window.scrollTo(0, 0); });
onAction("data-obnext", () => { ob.step = Math.min(6, ob.step + 1); render(); window.scrollTo(0, 0); });
onAction("data-obback", () => { ob.step = Math.max(0, ob.step - 1); render(); });
onSwipe("[data-ob-swipe]", {
    onLeft: () => { if (ob && ob.step > 0 && ob.step < 6) { ob.step = ob.step + 1; render(); window.scrollTo(0, 0); } },
    onRight: () => { if (ob && ob.step > 0) { ob.step = ob.step - 1; render(); } },
});
onAction("data-obquit", () => { ob = null; dismissQuestionnaire(); });

/* Single choice: tapping the chosen option again clears it for optional questions. */
onAction("data-obset", el => {
    const key = el.dataset.obset, value = el.dataset.v;
    ob.a[key] = (ob.a[key] === value && ["rel", "kids", "money"].includes(key)) ? "" : value;
    render();
});

/* Up to five focus areas, ordered by priority. */
onAction("data-obfocus", el => {
    const focus = ob.a.focus, i = focus.indexOf(el.dataset.obfocus);
    if (i >= 0)
        {focus.splice(i, 1);}
    else if (focus.length < 5)
        {focus.push(el.dataset.obfocus);}
    else
        {toast("Choose up to five. You can change them later.");}
    render();
});

onInput("obn", el => { ob.a.name = el.value.trim().slice(0, 30); });
