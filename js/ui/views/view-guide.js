import { state } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { coachNote, coachOn, FOCUS, phaseInfo, TONES, buildPlan, weekLetter, wisdomToday } from "#domain/coach.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { act, isDone, isDue, isWeekly, vis } from "#domain/habits.js";
import { normName } from "#domain/schedule-rules.js";
import { TODAY, fmt, weekStartOf } from "#domain/time-math.js";

import { addAllPlanSteps, addPlanStep, skipPlanStep, unskipPlanStep } from "#application/guide-commands.js";
import { setCoachTone, toggleCoach } from "#application/settings-commands.js";
import { getAI, getVault } from "#application/ports.js";

import { segmentedTabs } from "#ui/kit/segmented-tabs.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { onAction, onChange, onInput, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { html } from "#ui/kit/template.js";
import { mentor } from "../mentor.js";
import { ic } from "./view-day.js";
import { finishOb, ob, obView } from "./view-guide-ob.js";
import { mentorBoundariesCard, mentorToneCard, suggestedTechniquesCard } from "./mentor-cards.js";
import { momentCoachCard } from "./moment-coach-card.js";
import { mentorRecommendationsCard } from "./mentor-recommendations-card.js";
import { mentorOutcomesCard } from "./mentor-outcomes-card.js";
import { lifePhaseCard } from "./life-phase-card.js";

/* view-guide.js: the Coach / Guide tab (Today, My plan, Explore, This week, Settings).
   Uses calm editorial spacing, a 2-column desktop bento grid, and 1-level sibling tabs:
   - Today: mentor note, one small step, current phase, moment coach, techniques
   - My plan: starter habit suggestions in a clean 2-col grid
   - Explore: mentor-shaped recommendations with filters & topic tuning
   - This week: weekly letter, encrypted reflection, and usefulness outcomes
   - Settings: Coach privacy/tone, mentor voice/boundaries, life phase & AI status. */

export let guideTab = "today", showHidden = false, showGuideSettings = false;

export const disclaimer = html`<p class="legend">Guidance here is general and written to be gentle and safe for most people. It is not medical, legal or financial advice. If you have a health condition, are in pain, or feel unwell or very low for more than a couple of weeks, please talk to a doctor or someone you trust.</p>`;

const hasStepHabit = s => state.habits.some(h => h.step === s.id || normName(h.name) === normName(s.name));

function toneLabelOf(toneId) {
    const found = TONES.find(t => t[0] === toneId);
    return found ? found[1] : "Gentle";
}

function aiModeSummary() {
    const mode = String(getAI().getAIMode?.() || "proxy").toLowerCase();
    if (mode === "local") { return "Local server"; }
    if (mode === "byok" || mode === "google") { return "BYOK (API key)"; }
    if (mode === "proxy") { return "Cloud proxy"; }
    return "Offline fallback";
}

function guideHero() {
    const p = state.profile;
    const m = mentor();
    const ph = phaseInfo(p);
    const on = coachOn();
    const statusBadge = on
        ? html`<span class="los-badge los-badge-active">${toneLabelOf(p?.tone)}</span>`
        : html`<span class="los-badge">Paused</span>`;
    return html`
      <div class="los-card los-section-header">
        <div class="los-sh-top">
          <div class="row wrap" style="gap:8px;align-items:center;min-width:0">
            <h2 class="los-sh-title">Coach</h2>
            ${statusBadge}
          </div>
          <div class="los-sh-actions">
            <button type="button" class="btn primary" data-chat-coach aria-label="Open Coach chat">✨ Chat</button>
            ${overflowMenu({
                label: "More options for Coach",
                items: [
                    { label: on ? "Pause coach notes" : "Turn coach notes on", attr: "data-coachtoggle", pressed: !on },
                    { label: "Update answers", attr: "data-obstart" },
                    { label: "Settings", attr: "data-guide-toggle-settings" },
                ],
            })}
          </div>
        </div>
        <p class="meta" style="margin:0"><span aria-hidden="true">${m.emoji}</span> ${m.name} · ${ph.title}</p>
      </div>`;
}

/* ---- Today: calm mentor note banner, 2-col step & phase grid, moment coach, techniques */
export function guideToday() {
    const p = state.profile, ph = phaseInfo(p), t = TODAY(), m = mentor();
    const active = act().filter(h => h.type !== "group");
    const due = active.filter(h => vis(h, t) && (isWeekly(h) || isDue(h, t)));
    const doneCount = due.filter(h => isDone(h, t)).length;
    const left = due.filter(h => !isDone(h, t));
    const next = left.find(y => y.tiny) || left[0];
    const progressPct = due.length ? Math.round((doneCount / due.length) * 100) : 0;
    const step = !due.length
        ? "You have nothing scheduled yet. Open My plan and add one small habit that feels easy."
        : !left.length
            ? "Everything scheduled is done. Rest well."
            : html`<b>${ic(next)}${next.name}</b>${next.tiny ? ". On a hard day, even " + next.tiny + " " + (next.unit || "") + " counts." : ". Start with the smallest version you can."}`;
    const los = buildLifeOsViewModel(t);
    return html`
      <div class="los-plan-overview">
        ${coachOn() ? html`
        <article class="los-coach-note" aria-label="Coach note for today">
          <div class="los-coach-note-head">
            <span class="los-coach-avatar" aria-hidden="true">${m.emoji}</span>
            <div class="los-coach-note-who">
              <b>${m.name}</b>
              <span class="meta">${toneLabelOf(p?.tone)} tone · today's note</span>
            </div>
          </div>
          <p class="los-coach-note-text">${coachNote()}</p>
          <p class="los-coach-wisdom">“${wisdomToday()}”</p>
        </article>` : html`
        <article class="los-coach-note los-coach-note-paused" aria-label="Coach notes paused">
          <div class="los-coach-note-head">
            <span class="los-coach-avatar" aria-hidden="true">${m.emoji}</span>
            <div class="los-coach-note-who grow">
              <b>${m.name}</b>
              <span class="meta">Coach notes are paused</span>
            </div>
            <button type="button" class="btn" data-coachtoggle>Resume notes</button>
          </div>
          <p class="meta" style="margin:0">Daily reflections and quotes are hidden until you turn them back on. Your plan and chat still work normally.</p>
        </article>`}
        <div class="los-coach-grid">
          <section class="los-card los-plan-card" aria-label="One small step today">
            <div class="los-plan-card-head">
              <b>One small step today</b>
              ${due.length ? html`<span class="meta" style="font-variant-numeric:tabular-nums">${doneCount}/${due.length} done</span>` : ""}
            </div>
            ${due.length ? html`<div class="los-bar"><div class="los-bar-fill" style="width:${progressPct}%"></div></div>` : ""}
            <p class="meta" style="margin:0">${step}</p>
            <div class="row wrap" style="gap:6px;margin-top:auto">
              ${!due.length
                  ? html`<button type="button" class="btn primary" data-gtab="plan">Browse plan →</button><button type="button" class="btn-ghost" data-view="day">Open Log →</button>`
                  : html`<button type="button" class="btn-ghost" data-view="day">Open Log →</button>`}
            </div>
          </section>
          <section class="los-card los-plan-card" aria-label="Life stage">
            <div class="los-plan-card-head">
              <div>
                <span class="meta" style="display:block;font-size:11.5px">Life stage</span>
                <b>${ph.title}</b>
              </div>
              <button type="button" class="btn-ghost" data-obstart>Update</button>
            </div>
            <p class="meta" style="margin:0">${ph.text}</p>
          </section>
        </div>
        ${momentCoachCard()}
        ${suggestedTechniquesCard(los)}
      </div>`;
}

/* ---- My plan: personalized habit suggestions in a clean 2-col desktop grid */
export function stepCard(s) {
    const have = hasStepHabit(s);
    const freq = s.fr === "d" ? "daily" : s.fr === "wd" ? "weekdays" : s.fr.slice(1) + " days a week";
    const goal = s.type === "num" ? (s.target ? s.target + " " + s.unit : "no fixed goal") : s.type === "time" ? "by " + (s.target || "") : "yes or no";
    return html`
      <article class="los-card los-plan-card step" style="gap:6px">
        <div class="mh" style="gap:8px">
          <b>${s.icon} ${s.name}</b>
          <span class="meta">${freq} · ${goal}${s.tiny ? " · small step " + s.tiny + " " + (s.unit || "") : ""}</span>
        </div>
        <p class="why" style="margin:0">${s.why}</p>
        <div class="row wrap" style="gap:6px;margin-top:auto">
          ${have
              ? html`<span class="los-badge los-badge-active">✓ In your habits</span>`
              : html`<button type="button" class="btn" data-stepadd="${s.id}">+ Add habit</button><button type="button" class="btn-ghost" data-stepskip="${s.id}">Not for me</button>`}
        </div>
      </article>`;
}

const planArea = (areaId, shown) => {
    const items = shown.filter(s => s.area === areaId);
    if (!items.length)
        {return "";}
    const focus = FOCUS.find(x => x[0] === areaId);
    return html`
      <section class="los-plan-overview" style="gap:8px">
        <h3 class="cat static" style="margin:6px 0 0">${focus[2]} ${focus[1]}</h3>
        ${areaId === "food" ? html`<p class="meta" style="margin:0">These are gentle eating habits that suit most people. A personal diet plan, with calories, weight goals or medical needs, is best made with a doctor or dietitian.</p>` : ""}
        ${areaId === "fun" ? html`<p class="meta" style="margin:0">Play is part of a good life. The aim is to keep it a choice, so decide when you play and when you stop.</p>` : ""}
        <div class="los-coach-step-grid">${items.map(stepCard)}</div>
      </section>`;
};

export function guidePlan() {
    const p = state.profile, plan = buildPlan(p);
    const shown = plan.filter(s => state.plan[s.id] !== "skip");
    const hid = plan.filter(s => state.plan[s.id] === "skip");
    const addedCount = shown.filter(hasStepHabit).length;
    const remainingCount = shown.length - addedCount;
    const progressPct = shown.length ? Math.round((addedCount / shown.length) * 100) : 0;
    const summaryBar = shown.length ? html`
      <section class="los-card los-plan-card" aria-label="Starter plan progress">
        <div class="los-plan-card-head">
          <span class="meta" style="font-variant-numeric:tabular-nums"><b>${addedCount}/${shown.length}</b> suggestions added</span>
          ${remainingCount > 0 ? html`<button type="button" class="btn" data-stepall>Add remaining (${remainingCount})</button>` : html`<span class="los-badge los-badge-active">All added</span>`}
        </div>
        <div class="los-bar"><div class="los-bar-fill" style="width:${progressPct}%"></div></div>
        <small class="meta">Start with one or two; small and steady wins. Every habit you add can be changed or archived later.</small>
      </section>` : "";
    const hidden = hid.length
        ? html`
          <div class="los-plan-overview" style="gap:6px">
            <button type="button" class="btn-ghost" data-showhidden style="justify-self:start">${showHidden ? "Hide" : "Show"} hidden suggestions (${hid.length})</button>
            ${showHidden ? hid.map(s => html`<div class="los-card row" style="justify-content:space-between;align-items:center;gap:8px"><b>${s.icon} ${s.name}</b><button type="button" class="btn-ghost" data-stepun="${s.id}">Show again</button></div>`) : ""}
          </div>`
        : "";
    const areas = p.focus && p.focus.length ? p.focus : ["move", "sleep", "mind"];
    return html`
      <div class="los-plan-overview">
        ${summaryBar}
        ${areas.map(a => planArea(a, shown))}
        ${hidden}
        ${plan.length ? "" : html`<p class="empty">No suggestions yet. Update your answers to get some.</p>`}
      </div>`;
}

/* ---- Explore: mentor-shaped recommendations kept out of Today so Today stays calm */
export function guideExplore() {
    return html`<div class="los-plan-overview">${mentorRecommendationsCard()}</div>`;
}

/* ---- This week: editorial weekly letter, encrypted reflections, and usefulness log */
const lockNote = html`<p class="meta">🔒 Locked. Unlock in Settings, under Private reflections, to read and write.</p>`;

export function guideWeek() {
    const t = TODAY(), ws = weekStartOf(t), locked = getVault().vaultLocked();
    const past = Object.keys(state.reflections).filter(k => k !== ws).sort().reverse().slice(0, 4);
    const curRefl = locked ? "" : (getVault().reflGet(ws) || "");
    return html`
      <div class="los-plan-overview">
        <section class="los-card los-plan-card los-coach-letter letter" aria-label="A note on your week">
          <b>A note on your week</b>
          ${weekLetter().map(x => html`<p>${x}</p>`)}
        </section>
        <section class="los-card los-plan-card" aria-label="Your weekly reflection">
          <div class="los-plan-card-head">
            <b>Your reflection</b>
            ${!locked ? html`<span class="meta" style="font-variant-numeric:tabular-nums">${curRefl.length}/600</span>` : ""}
          </div>
          ${locked
              ? lockNote
              : html`
                  <p class="meta" style="margin:0">What are you proud of this week? What would make next week a little easier?</p>
                  <textarea data-refl="${ws}" maxlength="600" rows="4" placeholder="Write a few words. Only you can see this.">${curRefl}</textarea>
                  <small class="meta">Saved locally inside your encrypted reflections vault.</small>`}
        </section>
        ${past.length ? html`
          <section class="los-card los-plan-card" aria-label="Earlier reflections">
            <b>Earlier reflections</b>
            <ul class="los-list" style="margin:0">
              ${past.map(k => html`<li class="los-list-item"><span class="meta"><b>Week of ${fmt(k, { day: "numeric", month: "short" })}:</b> ${locked ? "🔒 locked" : getVault().reflGet(k)}</span></li>`)}
            </ul>
          </section>` : ""}
        ${mentorOutcomesCard()}
      </div>`;
}

/* ---- Settings: unified Coach, Mentor voice/boundaries, Life Phase & AI Engine status */
const coachSettingsCard = () => html`
    <details data-sec="coach"${openSec.coach !== false ? " open" : ""}>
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
                    </div>
                    <small class="meta">Removing your profile only clears questionnaire answers; your habits and logs stay untouched.</small>`
                : html`<button type="button" class="btn" data-obstart>Take the questionnaire</button>`}
        </div>
    </details>`;

function aiEngineStatusCard() {
    return html`
      <section class="los-card los-plan-card" aria-label="AI Engine">
        <div class="los-coach-ai-row">
          <div>
            <b>AI Engine</b>
            <p class="meta" style="margin:2px 0 0">Optional plugin for Coach chat. Core guidance works offline without AI.</p>
          </div>
          <span class="los-badge">${aiModeSummary()}</span>
        </div>
        <div class="row wrap" style="gap:6px">
          <button type="button" class="btn-ghost" data-view="set">Configure AI in Settings (AI section) →</button>
        </div>
      </section>`;
}

function guideSettingsView() {
    const p = state.profile;
    const on = coachOn();
    return html`
      <section class="los-section-header" aria-label="Coach Settings">
        <div class="los-card los-section-header">
          <div class="los-sh-top">
            <div class="row wrap" style="gap:8px;align-items:center">
              <h2 class="los-sh-title">Coach settings</h2>
              ${p ? (on ? html`<span class="los-badge los-badge-active">${toneLabelOf(p.tone)}</span>` : html`<span class="los-badge">Paused</span>`) : ""}
            </div>
            <div class="los-sh-actions">
              <button type="button" class="btn-ghost" data-guide-toggle-settings>← Back to Coach</button>
            </div>
          </div>
          <p class="muted" style="margin:0">Configure coach tone, mentor honesty &amp; boundaries, life phase, privacy, and AI engine.</p>
        </div>
        ${coachSettingsCard()}
        ${mentorToneCard(undefined, { compact: false })}
        ${mentorBoundariesCard()}
        ${lifePhaseCard()}
        ${aiEngineStatusCard()}
        ${disclaimer}
      </section>`;
}

export function guideView() {
    if (ob)
        {return obView();}
    if (showGuideSettings)
        {return guideSettingsView();}
    if (!state.profile) {
        return html`
          <section class="los-card los-section-header" aria-label="Coach setup">
            <div class="los-sh-top">
              <div>
                <h2 class="los-sh-title">Guidance that fits your life</h2>
                <p class="meta" style="margin:2px 0 0">Answer a few short questions about your age range, what life is like now, and what you want help with. You get small, doable steps and a coach who cheers for small wins. Everything stays on this device.</p>
              </div>
              <div class="los-sh-actions">
                ${overflowMenu({
                    label: "More options for Coach",
                    items: [
                        { label: "Settings", attr: "data-guide-toggle-settings" },
                    ],
                })}
              </div>
            </div>
            <div class="row wrap" style="gap:8px">
              <button type="button" class="btn primary" data-obstart>Take the questionnaire</button>
              <button type="button" class="btn-ghost" data-chat-coach>✨ Open chat</button>
            </div>
          </section>`;
    }
    const plan = buildPlan(state.profile);
    const shown = plan.filter(s => state.plan[s.id] !== "skip");
    const pendingPlanCount = shown.filter(s => !hasStepHabit(s)).length;
    const tabs = segmentedTabs({
        tabs: [
            { id: "today", label: "Today" },
            { id: "plan", label: pendingPlanCount ? `My plan (${pendingPlanCount})` : "My plan" },
            { id: "explore", label: "Explore" },
            { id: "week", label: "This week" },
        ],
        activeId: guideTab,
        attr: "data-gtab",
        label: "Coach sections",
    });
    const body = { today: guideToday, plan: guidePlan, explore: guideExplore, week: guideWeek }[guideTab] || guideToday;
    return html`<div class="los-section-header">${guideHero()}${tabs}${body()}${disclaimer}</div>`;
}

/* ---- Guide tab and starter-plan event handlers */
onAction("data-gtab", el => { guideTab = el.dataset.gtab; showGuideSettings = false; render(); });
onAction("data-guide-toggle-settings", () => { showGuideSettings = !showGuideSettings; render(); });
onAction("data-coachtoggle", () => toggleCoach());
onInput("tonesel", el => setCoachTone(el.value));
onAction("data-obfinish", () => finishOb(() => { guideTab = "plan"; showGuideSettings = false; }));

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
