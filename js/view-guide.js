import { TODAY, act, fmt, isDone, isDue, isWeekly, normName, openSec, vis, weekStartOf } from "./core.js";
import { state, ui } from "./state.js";
import { commit } from "./commit.js";
import { toast } from "./toast.js";
import { AGES, FOCUS, KIDS, MONEYS, RELS, ROLES, STEPS, TONES, addStep, buildPlan, coachNote, coachOn, phaseInfo, weekLetter, wisdomToday } from "./coach.js";
import { ic } from "./view-day.js";
import { reflGet, reflSet, vaultLocked } from "./vault.js";
import { badgesView } from "./view-badges.js";
import { html } from "./template.js";
import { onAction, onChange, onInput, render } from "./ui-kit.js";
import { setCoachTone, toggleCoach } from "./settings-commands.js";

/* view-guide.js: the Guide tab (questionnaire, today, my plan, this week, badges), drawn with html templates. */
export let guideTab = "today", ob = null, showHidden = false;
export const lab = (list, id) => { const x = list.find(y => y[0] === id); return x ? x[1] : ""; };
export const chips = (list, key, cur) => html`<div class="rng wrap">${list.map(([v, l]) => html`<button class="tab chip" data-obset="${key}" data-v="${v}" aria-pressed="${String(cur === v)}">${l}</button>`)}</div>`;
export const disclaimer = html`<p class="legend">Guidance here is general and written to be gentle and safe for most people. It is not medical, legal or financial advice. If you have a health condition, are in pain, or feel unwell or very low for more than a couple of weeks, please talk to a doctor or someone you trust.</p>`;
export function obStart() { ob = { step: state.settings.profile ? 1 : 0, a: Object.assign({ name: "", age: "", role: "", focus: [], rel: "", kids: "", money: "", tone: "warm" }, state.settings.profile ? JSON.parse(JSON.stringify(state.settings.profile)) : {}) }; ui.view = "guide"; }
export function finishOb() {
    const a = ob.a;
    state.settings.profile = { name: a.name, age: a.age, role: a.role, focus: a.focus.length ? a.focus : ["move", "sleep", "mind"], rel: a.rel, kids: a.kids, money: a.money, tone: a.tone || "warm", at: TODAY() };
    state.settings.promptSeen = 1;
    state.settings.coachOn = true;
    ob = null;
    ui.view = "guide";
    guideTab = "plan";
    commit();
    window.scrollTo(0, 0);
    toast("Thank you. Here is a gentle starting plan. Add only what feels doable.");
}

/* ---- the questionnaire: one function per step, indexed by ob.step; anything past the last step is the summary */
const obDots = st => html`<div class="ob-dots">${[0, 1, 2, 3, 4, 5, 6].map(i => i <= st ? html`<i class="on"></i>` : html`<i></i>`)}</div>`;
const obNav = (st, next, label) => html`<div class="row wrap" style="margin-top:14px">${st > 0 ? html`<button class="btn" data-obback>Back</button>` : ""}${next ? html`<button class="add" data-obnext>${label || "Next"}</button>` : ""}<button class="link" data-obquit>${st === 0 ? "Not now" : "Stop for now"}</button></div>`;
const focusChip = (a, [v, l, i]) => html`<button class="tab chip" data-obfocus="${v}" aria-pressed="${String(a.focus.includes(v))}">${i} ${l}${a.focus.includes(v) ? " (" + (a.focus.indexOf(v) + 1) + ")" : ""}</button>`;
const toneButton = (a, [v, l, s]) => html`<button class="tonebtn" data-obset="tone" data-v="${v}" aria-pressed="${String(a.tone === v)}"><b>${l}</b><small>${s}</small></button>`;
const OB_STEPS = [
    (a, st) => html`<h2>Let me get to know you</h2><p>I will ask a few short questions so my suggestions fit where you are in life. Everything you tell me stays on this device. You can skip any question and change your answers whenever you like.</p><p class="meta">I give general well-being suggestions. I am not a doctor, lawyer or financial adviser.</p>${obNav(st, true, "Start")}`,
    (a, st) => html`<h2>First, a little about you</h2><label class="note" for="obn">What should I call you? (optional)</label><input id="obn" maxlength="30" value="${a.name}" placeholder="Your name or nickname" autocomplete="off"><label class="note">Your age range</label>${chips(AGES, "age", a.age)}${obNav(st, true)}`,
    (a, st) => html`<h2>What is life like right now?</h2><p class="meta">Choose the one that fits best today. It can change later, and so can your answer.</p>${chips(ROLES, "role", a.role)}${obNav(st, true)}`,
    (a, st) => html`<h2>What would you like help with?</h2><p class="meta">Choose up to five, starting with the most important. (${a.focus.length} of 5 chosen)</p><div class="rng wrap">${FOCUS.map(f => focusChip(a, f))}</div>${obNav(st, true)}`,
    (a, st) => html`<h2>A little more (all optional)</h2><p class="meta">This only helps me pick suggestions that fit. Tap again to clear an answer.</p><label class="note">Relationship</label>${chips(RELS, "rel", a.rel)}<label class="note">Children</label>${chips(KIDS, "kids", a.kids)}<label class="note">Money right now</label>${chips(MONEYS, "money", a.money)}${obNav(st, true)}`,
    (a, st) => html`<h2>How should I talk to you?</h2>${TONES.map(t => toneButton(a, t))}${obNav(st, true)}`,
];
const obSummary = a => html`<h2>Here is what I heard</h2><ul class="nl"><li><b>Name:</b> ${a.name || "not shared"}</li><li><b>Age range:</b> ${lab(AGES, a.age) || "not shared"}</li><li><b>Life right now:</b> ${lab(ROLES, a.role) || "not shared"}</li><li><b>Help with:</b> ${a.focus.map(f => lab(FOCUS, f)).join(", ") || "I will start with movement, sleep and calm"}</li><li><b>More:</b> ${[lab(RELS, a.rel), lab(KIDS, a.kids), lab(MONEYS, a.money)].filter(Boolean).join(", ") || "not shared"}</li><li><b>Voice:</b> ${lab(TONES, a.tone)}</li></ul><p class="meta">Next you will see a gentle starting plan. Nothing is added until you choose it.</p><div class="row wrap" style="margin-top:14px"><button class="btn" data-obback>Back</button><button class="add" data-obfinish>Build my plan</button><button class="link" data-obquit>Stop for now</button></div>`;
export function obView() {
    const a = ob.a, st = ob.step;
    return html`${obDots(st)}<div class="gcard">${(OB_STEPS[st] || obSummary)(a, st)}</div>`;
}

/* ---- Today */
export function guideToday() {
    const p = state.settings.profile, ph = phaseInfo(p), t = TODAY(), A = act().filter(h => h.type !== "group"), due = A.filter(h => vis(h, t) && (isWeekly(h) || isDue(h, t))), left = due.filter(h => !isDone(h, t));
    const x = left.find(y => y.tiny) || left[0];
    const step = !due.length ? "You have nothing scheduled yet. Open My plan and add one small habit that feels easy." : !left.length ? "Everything scheduled is done. Rest well." : html`<b>${ic(x)}${x.name}</b>${x.tiny ? ". On a hard day, even " + x.tiny + " " + (x.unit || "") + " counts." : ". Start with the smallest version you can."}`;
    return html`<div class="coach">${coachNote()}</div><div class="gcard"><b>Your one small step today</b><p>${step}</p><button class="btn" data-view="day">Open my Log</button></div><div class="gcard"><b>Where you are: ${ph.title}</b><p>${ph.text}</p><button class="link" data-obstart>Update my answers</button></div><div class="gcard"><b>A thought for today</b><p>${wisdomToday()}</p></div>`;
}

/* ---- My plan */
export function stepCard(s) {
    const have = state.habits.some(h => h.step === s.id || normName(h.name) === normName(s.name)), fq = s.fr === "d" ? "daily" : s.fr === "wd" ? "weekdays" : s.fr.slice(1) + " days a week", goal = s.type === "num" ? (s.target ? s.target + " " + s.unit : "no fixed goal") : s.type === "time" ? "by " + (s.target || "") : "yes or no";
    return html`<div class="step"><div class="mh"><b>${s.icon} ${s.name}</b><span class="meta">${fq} · ${goal}${s.tiny ? " · small step " + s.tiny + " " + (s.unit || "") : ""}</span></div><p class="why">${s.why}</p>${have ? html`<span class="warnchip" style="background:#e5f4e4;border-color:#8bc48a;color:#1d5a2a">✓ In your habits</span>` : html`<div class="row wrap"><button class="add" data-stepadd="${s.id}">Add to my habits</button><button class="link" data-stepskip="${s.id}">Not for me</button></div>`}</div>`;
}
const planArea = (a, shown) => {
    const L = shown.filter(s => s.area === a);
    if (!L.length)
        return "";
    const f = FOCUS.find(x => x[0] === a);
    return html`<h2 class="cat static" style="margin-top:14px">${f[2]} ${f[1]}</h2>${a === "food" ? html`<p class="meta">These are gentle eating habits that suit most people. A personal diet plan, with calories, weight goals or medical needs, is best made with a doctor or dietitian.</p>` : ""}${a === "fun" ? html`<p class="meta">Play is part of a good life. The aim is to keep it a choice, so decide when you play and when you stop.</p>` : ""}${L.map(stepCard)}`;
};
export function guidePlan() {
    const p = state.settings.profile, plan = buildPlan(p), shown = plan.filter(s => state.settings.plan[s.id] !== "skip"), hid = plan.filter(s => state.settings.plan[s.id] === "skip");
    const addAll = shown.some(s => !state.habits.some(x => x.step === s.id || normName(x.name) === normName(s.name))) ? html`<p><button class="btn" data-stepall>Add everything below</button></p>` : "";
    const hidden = hid.length ? html`<p><button class="link" data-showhidden>${showHidden ? "Hide" : "Show"} suggestions I hid (${hid.length})</button></p>${showHidden ? hid.map(s => html`<div class="step"><b>${s.icon} ${s.name}</b> <button class="link" data-stepun="${s.id}">Show again</button></div>`) : ""}` : "";
    return html`<p class="meta">Suggestions chosen for you. Start with just one or two; small and steady wins. Every habit you add can be changed or archived later.</p>${addAll}${(p.focus && p.focus.length ? p.focus : ["move", "sleep", "mind"]).map(a => planArea(a, shown))}${hidden}${plan.length ? "" : html`<p class="empty">No suggestions yet. Update your answers to get some.</p>`}`;
}

/* ---- This week */
const lockNote = html`<p class="meta">🔒 Locked. Unlock in Settings, under Private reflections, to read and write.</p>`;
export function guideWeek() {
    const t = TODAY(), ws = weekStartOf(t), past = Object.keys(state.settings.reflections).filter(k => k !== ws).sort().reverse().slice(0, 4), locked = vaultLocked();
    return html`<div class="gcard letter"><b>A note on your week</b>${weekLetter().map(x => html`<p>${x}</p>`)}</div><div class="gcard"><b>Your reflection</b>${locked ? lockNote : html`<p class="meta">What are you proud of this week? What would make next week a little easier?</p><textarea data-refl="${ws}" maxlength="600" rows="4" placeholder="Write a few words. Only you can see this.">${reflGet(ws)}</textarea>`}</div>${past.length ? html`<div class="gcard"><b>Earlier reflections</b>${past.map(k => html`<p class="meta"><b>Week of ${fmt(k, { day: "numeric", month: "short" })}:</b> ${locked ? "🔒 locked" : reflGet(k)}</p>`)}</div>` : ""}`;
}

/* ---- the screen */
const coachSettingsCard = () => html`<details data-sec="coach"${openSec.coach ? " open" : ""}><summary><span class="set-sum"><span>Coach &amp; privacy settings</span><span class="set-badge">${coachOn() ? "On" : "Paused"}</span></span></summary><div class="set-body"><p class="note">Your answers (name, age range, situation, goals) are stored only in this browser and are included in your JSON export. Nothing is sent anywhere.</p>${state.settings.profile ? html`<label class="note" for="tonesel">How I talk to you</label><select id="tonesel">${TONES.map(t => html`<option value="${t[0]}"${state.settings.profile.tone === t[0] ? " selected" : ""}>${t[1]}</option>`)}</select><div class="row wrap"><button type="button" class="btn" data-coachtoggle>${coachOn() ? "Turn coach notes off" : "Turn coach notes on"}</button><button type="button" class="btn" data-obstart>Update my answers</button><button type="button" class="btn btn-danger" data-profreset>Remove my profile</button></div>` : html`<button type="button" class="btn" data-obstart>Take the questionnaire</button>`}</div></details>`;
const GUIDE_TABS = [["today", "Today"], ["plan", "My plan"], ["week", "This week"], ["badges", "Badges"]];
export function guideView() {
    if (ob)
        return obView();
    if (!state.settings.profile)
        return html`<div class="gcard"><h2>Guidance that fits your life</h2><p>Answer a few short questions about your age range, what life is like now and what you want help with. You get small, doable steps for where you are, and a coach who cheers for small wins. It takes about two minutes, you can skip anything, and everything stays on this device.</p><button class="add" data-obstart>Take the questionnaire</button></div>${badgesView()}`;
    const body = { today: guideToday, plan: guidePlan, week: guideWeek, badges: badgesView }[guideTab];
    return html`<div class="rng">${GUIDE_TABS.map(([v, l]) => html`<button class="tab" data-gtab="${v}" aria-pressed="${String(guideTab === v)}">${l}</button>`)}</div>${body()}${coachSettingsCard()}${disclaimer}`;
}
/* ---- guide: onboarding and the starter plan */
onAction("data-gtab", el => { guideTab = el.dataset.gtab; render(); });
onAction("data-coachtoggle", () => toggleCoach());
onInput("tonesel", el => setCoachTone(el.value));
onAction("data-obstart", () => { obStart(); render(); window.scrollTo(0, 0); });
onAction("data-obnext", () => { ob.step = Math.min(6, ob.step + 1); render(); window.scrollTo(0, 0); });
onAction("data-obback", () => { ob.step = Math.max(0, ob.step - 1); render(); });
onAction("data-obquit", () => { ob = null; state.settings.promptSeen = true; commit(); });
onAction("data-obfinish", () => finishOb());
/* a single choice: tapping the chosen one again clears it for the optional questions */
onAction("data-obset", el => {
    const key = el.dataset.obset, value = el.dataset.v;
    ob.a[key] = (ob.a[key] === value && ["rel", "kids", "money"].includes(key)) ? "" : value;
    render();
});
/* up to five focus areas */
onAction("data-obfocus", el => {
    const focus = ob.a.focus, i = focus.indexOf(el.dataset.obfocus);
    if (i >= 0)
        focus.splice(i, 1);
    else if (focus.length < 5)
        focus.push(el.dataset.obfocus);
    else
        toast("Choose up to five. You can change them later.");
    render();
});
onAction("data-stepadd", el => {
    const s = STEPS.find(x => x.id === el.dataset.stepadd), h = s && addStep(s);
    commit();
    toast(h ? "Added “" + h.name + "”. You will find it in your Log." : "That habit already exists.");
});
onAction("data-stepall", () => {
    let n = 0;
    buildPlan(state.settings.profile).forEach(s => {
        if (state.settings.plan[s.id] === "skip")
            return;
        if (!state.habits.some(h => h.step === s.id) && addStep(s))
            n++;
    });
    commit();
    toast(n ? "Added " + n + " habits. Start with one or two and archive the rest for later." : "Everything in your plan is already added.");
});
onAction("data-stepskip", el => { state.settings.plan[el.dataset.stepskip] = "skip"; commit(); });
onAction("data-stepun", el => { delete state.settings.plan[el.dataset.stepun]; commit(); });
onAction("data-showhidden", () => { showHidden = !showHidden; render(); });
/* the weekly reflection, and the name in the questionnaire */
onChange("data-refl", el => { const k = el.dataset.refl, v = el.value.trim().slice(0, 600); reflSet(k, v); });
onInput("obn", el => { ob.a.name = el.value.trim().slice(0, 30); });
