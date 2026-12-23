import { state, ui } from "#domain/state.js";
import { TODAY } from "#domain/time-math.js";
import { buildLifeOsViewModel } from "#domain/lifeos-logic.js";
import { detectHomeAbsence, gardenProgress, gardenSeason, gardenStageLabel, summarizeGardenEvidence } from "#domain/garden.js";
import { getPetState } from "#domain/pets.js";
import { dispatch } from "#application/dispatcher.js";
import { getPeerDiscovery } from "#application/ports.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* view-lifeos.js: Interactive Life OS Hub view.
   Reads ONLY via buildLifeOsViewModel() (never imports core.js directly).
   Writes ONLY via dispatch() (single command entry point). */

const TONE_LABELS = {
  compassionate: "Compassionate",
  neutral: "Neutral",
  strict: "Strict",
  dark_humor: "Witty dark humor",
};
let knowledgeMatches = [];
let reflectionSuggestions = [];

const SHOCK_OPTIONS = [
  ["none", "Normal day"],
  ["rush", "Sudden rush"],
  ["free_day", "Free day"],
  ["breakup", "Breakup"],
  ["grief", "Grief"],
  ["illness", "Illness"],
];

let reviewSlideIdx = 0;

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg); }
  } else if (res && res.error) {
    toast(res.error);
  }
}

export function wrappedReviewsCard() {
  const vm = buildLifeOsViewModel();
  return html`
      <section class="los-card" aria-label="Wrapped Reviews">
        <div class="los-card-head">
          <div>
            <h3>Wrapped Reviews</h3>
            <p class="muted">A calm look back at wins, blind spots, and 1-click plan adjustments.</p>
          </div>
        </div>
        <div class="los-stats-row">
          <button type="button" class="btn primary" data-los-review="weekly">Weekly Review</button>
          <button type="button" class="btn" data-los-review="monthly">Monthly Review</button>
          <button type="button" class="btn" data-los-review="yearly">Yearly Review</button>
        </div>
        ${vm.latestReview && !vm.latestReview.dismissed ? (() => {
      const rev = vm.latestReview;
      const slide = Math.max(0, Math.min(3, reviewSlideIdx));
      return html`
          <div class="los-wrapped-overlay">
            <div class="los-wrapped-steps">
              ${[0, 1, 2, 3].map(i => html`<i${i <= slide ? ' class="on"' : ""}></i>`)}
            </div>
            <div class="los-wrapped-row">
              <span class="los-badge los-badge-active los-wrapped-kicker">${rev.period} wrapped · ${slide + 1}/4</span>
              <button type="button" class="btn" data-los-review-dismiss="${rev.id}">Dismiss</button>
            </div>

            ${slide === 0 ? html`
              <div class="los-wrapped-slide">
                <h4>${rev.headline}</h4>
                <div class="los-stats-row">
                  <span class="los-badge">Check-ins: <b>${rev.totalCompletions}</b></span>
                  ${rev.avgMood !== null ? html`<span class="los-badge">Avg mood: <b>${rev.avgMood}/5</b></span>` : ""}
                  ${rev.roughDays ? html`<span class="los-badge">Rough days protected: <b>${rev.roughDays}</b></span>` : ""}
                </div>
              </div>` : ""}

            ${slide === 1 ? html`
              <div class="los-wrapped-slide">
                <h4>Top Wins Podium</h4>
                ${(rev.wins || []).length ? rev.wins.map((w, idx) => html`
                  <div>
                    <div class="los-wrapped-row">
                      <span><b>#${idx + 1} ${w.name}</b></span>
                      <span class="meta">${Math.round(w.rate * 100)}%</span>
                    </div>
                    <div class="los-bar">
                      <div class="los-bar-fill" style="width:${Math.round(w.rate * 100)}%"></div>
                    </div>
                  </div>`) : html`<p class="muted">Log a few check-ins to unlock your top wins podium.</p>`}
              </div>` : ""}

            ${slide === 2 ? html`
              <div class="los-wrapped-slide">
                <h4>Blind Spots &amp; Gentle Insights</h4>
                ${(rev.blindSpots || []).length ? rev.blindSpots.map(b => html`
                  <div class="los-wrapped-row">
                    <span>${b.name}</span>
                    <span class="los-badge">${Math.round(b.rate * 100)}%</span>
                  </div>`) : html`<p class="muted">No blind spots flagged this period.</p>`}
              </div>` : ""}

            ${slide === 3 ? html`
              <div class="los-wrapped-slide">
                <h4>1-Click Plan Revisions</h4>
                ${(rev.proposals || []).length ? rev.proposals.map(p => html`
                  <div class="los-wrapped-prop">
                    <div class="los-wrapped-row"><b>${p.title}</b> <span class="los-badge">${p.status}</span></div>
                    <div class="muted">${p.reason}</div>
                    ${p.status === "pending" ? html`
                      <div class="los-stats-row">
                        <button type="button" class="btn primary" data-los-prop-apply="${rev.id}" data-los-prop-id="${p.id}">Apply 1-Click Revision</button>
                        <button type="button" class="btn" data-los-prop-rev="${rev.id}" data-los-prop-id="${p.id}" data-los-prop-dec="dismissed">Dismiss</button>
                      </div>` : ""}
                  </div>`) : html`<p class="muted">Your current plan is balanced — no revisions needed.</p>`}
              </div>` : ""}

            <div class="los-wrapped-nav">
              ${slide > 0 ? html`<button type="button" class="btn" data-los-review-slide="-1">← Prev</button>` : html`<span></span>`}
              ${slide < 3 ? html`<button type="button" class="btn primary" data-los-review-slide="1">Next →</button>` : html`<span></span>`}
            </div>
          </div>`;
    })() : html`<p class="muted">Generate a review to launch your interactive Wrapped story &amp; 1-click plan revisions.</p>`}
      </section>`;
}

const MOOD_EMOJIS = ["", "😞", "😕", "😐", "🙂", "😄"];
const MOOD_LABELS = ["", "Low", "Down", "Okay", "Good", "Great"];

function fmtMoodWhen(entry) {
  const raw = entry && (entry.at || entry.date);
  if (!raw) { return ""; }
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) { return String(raw); }
  const dt = new Date(ms);
  const now = new Date();
  const isSameDay = dt.getFullYear() === now.getFullYear()
    && dt.getMonth() === now.getMonth()
    && dt.getDate() === now.getDate();
  if (isSameDay && entry.at) {
    const diffSec = Math.max(0, Math.round((now.getTime() - ms) / 1000));
    if (diffSec < 60) { return "Just now"; }
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) { return `${diffMin}m ago`; }
    const diffHr = Math.floor(diffMin / 60);
    return `${diffHr}h ago`;
  }
  const dayStr = dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (!entry.at) { return dayStr; }
  const timeStr = dt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${dayStr} · ${timeStr}`;
}

function renderRecentMoodItems(recent, shockLabels) {
  return html`<ul class="los-list">
      ${recent.map(entry => {
    const m = Math.max(1, Math.min(5, Number(entry.mood) || 3));
    const shockTag = (entry.tags || []).find(t => ["rush", "free_day", "breakup", "grief", "illness"].includes(t)) || "none";
    const when = fmtMoodWhen(entry);
    return html`
            <li class="los-list-item home-mood-item">
              <div class="home-mood-item-main">
                <span class="home-mood-item-emoji" aria-hidden="true">${MOOD_EMOJIS[m]}</span>
                <b>${MOOD_LABELS[m]}</b>
                ${shockTag !== "none" ? html`<span class="los-badge">${shockLabels[shockTag] || shockTag}</span>` : ""}
              </div>
              <span class="home-mood-item-time">${when}</span>
            </li>`;
  })}
    </ul>`;
}

export function adaptiveDayCard(vm = buildLifeOsViewModel(), { compact = false } = {}) {
  const recent = Array.isArray(vm.recentMoods) ? vm.recentMoods : [];
  const shockLabels = Object.fromEntries(SHOCK_OPTIONS);
  if (compact) {
    return html`
      <section id="los-adaptive-day" class="los-card home-mood" aria-label="Adaptive Day and Mood">
        <div class="home-mood-head">
          <div class="home-mood-title">
            <span class="home-mood-label">How are you feeling?</span>
            ${vm.schedule.mode !== "normal" || vm.activeShock !== "none"
        ? html`<span class="los-badge los-badge-active">${vm.schedule.mode} · ${vm.schedule.factor}x</span>`
        : ""}
          </div>
          <select id="los-shock" class="home-mood-select" data-los-shock="1" aria-label="Day context">
            ${SHOCK_OPTIONS.map(([val, lbl]) => html`
              <option value="${val}"${vm.activeShock === val ? " selected" : ""}>${lbl}</option>`)}
          </select>
        </div>
        <div class="los-mood-grid" role="group" aria-label="Rate your mood">
          ${[1, 2, 3, 4, 5].map(n => html`
            <button type="button" class="btn los-mood-btn${vm.latestMood.mood === n ? " primary" : ""}" data-los-mood="${n}" aria-pressed="${String(vm.latestMood.mood === n)}">
              <span class="los-mood-emoji">${MOOD_EMOJIS[n]}</span>
              <span>${MOOD_LABELS[n]}</span>
            </button>`)}
        </div>
        ${recent.length > 0 ? html`
          <details class="los-disclosure">
            <summary><b>Recent check-ins</b> (${recent.length})</summary>
            ${renderRecentMoodItems(recent, shockLabels)}
          </details>` : ""}
      </section>`;
  }
  return html`
      <section id="los-adaptive-day" class="los-card" aria-label="Adaptive Day and Mood">
        <div class="los-card-head">
          <div>
            <h3>Adaptive Day &amp; Mood</h3>
            <p class="muted">${vm.schedule.reason}</p>
          </div>
          <span class="los-badge los-badge-active">${vm.schedule.mode} · ${vm.schedule.factor}x</span>
        </div>
        <div class="los-mood-grid" role="group" aria-label="Rate your mood">
          ${[1, 2, 3, 4, 5].map(n => html`
            <button type="button" class="btn los-mood-btn${vm.latestMood.mood === n ? " primary" : ""}" data-los-mood="${n}" aria-pressed="${String(vm.latestMood.mood === n)}">
              <span class="los-mood-emoji">${MOOD_EMOJIS[n]}</span>
              <span>${MOOD_LABELS[n]}</span>
            </button>`)}
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between">
          <div class="row" style="gap:6px;align-items:center">
            <label for="los-shock" class="meta">Context:</label>
            <select id="los-shock" data-los-shock="1">
              ${SHOCK_OPTIONS.map(([val, lbl]) => html`
                <option value="${val}"${vm.activeShock === val ? " selected" : ""}>${lbl}</option>`)}
            </select>
          </div>
          <span class="meta">${vm.schedule.slots.length} slot(s) · ${vm.moodSummary.count} check-in(s)</span>
        </div>
        ${recent.length > 0 ? html`
          <details class="los-disclosure">
            <summary><b>Mood history</b> (${recent.length} recent)</summary>
            ${renderRecentMoodItems(recent, shockLabels)}
          </details>` : ""}
      </section>`;
}

export function focusModeCard(vm = buildLifeOsViewModel()) {
  return html`
      <section class="los-card" aria-label="Focus Mode and Alerts">
        <div class="los-card-head">
          <div>
            <h3>Focus Mode &amp; Alerts</h3>
            <p class="muted">${vm.focusActive ? "Non-urgent alerts are paused while you focus." : "All reminders and alerts are active."}</p>
          </div>
          <span class="los-badge${vm.focusActive ? " los-badge-active" : ""}">${vm.focusActive ? "🔕 Active" : "🔔 Off"}</span>
        </div>
        <div class="los-stats-row">
          <span class="los-badge">Deferred: <b>${vm.deferredCount}</b></span>
          <span class="los-badge">Queued: <b>${vm.notificationsCount}</b></span>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button type="button" class="btn${vm.focusActive ? " primary" : ""}" data-los-focus="${vm.focusActive ? "0" : "1"}">
            ${vm.focusActive ? "End Focus Mode" : "Start Focus Mode"}
          </button>
        </div>
      </section>`;
}

export function suggestedTechniquesCard(vm = buildLifeOsViewModel()) {
  const appliedIdeas = (state.knowledgeBank || []).filter(item => item.appliedAt).slice(-3).reverse();
  return html`
      <section class="los-card" aria-label="Suggested Techniques">
        <div class="los-card-head">
          <div>
            <h3>Suggested Techniques</h3>
            <p class="muted">Matched to your current day context and energy.</p>
          </div>
          <span class="los-badge">${vm.techniques.length} tips</span>
        </div>
        <ul class="los-list">
          ${vm.techniques.map(t => html`
            <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:2px">
              <b>${t.name}</b>
              <span class="muted" style="margin:0">${t.summary}</span>
            </li>`)}
        </ul>
        <form id="knowledge-search-form" class="reflection-form"><input name="query" required placeholder="Ask about a saved idea or topic" aria-label="Search Knowledge Bank"><button type="submit" class="btn">Find saved ideas</button></form>
        ${knowledgeMatches.length ? html`<div class="knowledge-recall">${knowledgeMatches.map(match => html`<div class="knowledge-match"><div><b>${match.item.title}</b><span class="meta">${match.reason}</span></div><button type="button" class="nb" data-knowledge-apply="${match.item.id}">Mark applied</button></div>`)}</div>` : ""}
        ${appliedIdeas.length ? html`<div class="knowledge-recall"><b>Ideas you have used</b>${appliedIdeas.map(item => html`<div class="meta">${item.title}</div>`)}</div>` : ""}
      </section>`;
}

export function mentorToneCard(vm = buildLifeOsViewModel(), { compact = false } = {}) {
  return html`
      <section class="los-card" aria-label="Mentor Tone and Honesty">
        <div class="los-card-head">
          <div>
            <h3>Mentor Tone &amp; Honesty</h3>
            <p class="muted">${compact ? `Tone: ${TONE_LABELS[vm.mentorState.tone] || vm.mentorState.tone} · Adjust in Settings` : "Shape how your mentor speaks to you."}</p>
          </div>
          <div class="los-stats-row">
            <span class="los-badge">Closeness ${vm.mentorState.closeness}/10</span>
            <span class="los-badge los-badge-active">${Math.round(vm.mentorState.honesty * 100)}% honest</span>
          </div>
        </div>
        ${compact ? "" : html`
          <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
            <label for="los-tone" class="meta">Tone:</label>
            <select id="los-tone" data-los-tone="1">
              ${vm.mentorTones.map(t => html`
                <option value="${t}"${vm.mentorState.tone === t ? " selected" : ""}>${TONE_LABELS[t] || t}</option>`)}
            </select>
            <button type="button" class="btn" data-los-react="want_direct">More direct</button>
            <button type="button" class="btn" data-los-react="too_harsh">Gentler</button>
          </div>
        `}
        <blockquote>"${vm.mentorSample.text}"</blockquote>
      </section>`;
}

export function baseProgressionCard(vm = buildLifeOsViewModel()) {
  const unlocks = vm.unlocks || [];
  const nextUnlock = unlocks.find(u => !u.unlocked);
  const pct = nextUnlock
    ? Math.min(100, Math.round((vm.base.xp / Math.max(1, nextUnlock.minXp)) * 100))
    : 100;
  return html`
      <section class="los-card" aria-label="Base Progression and Unlocks">
        <div class="los-card-head">
          <div>
            <h3>XP, Level &amp; Unlocks</h3>
            <p class="muted">${nextUnlock ? `Next: ${nextUnlock.label} (${nextUnlock.minXp - vm.base.xp} XP to go)` : "All unlocks achieved!"}</p>
          </div>
          <span class="los-badge los-badge-active">Lv ${vm.base.level} · ${vm.base.xp} XP</span>
        </div>
        <p class="meta" style="margin:0">Earn XP by logging micro-wins, completing habits, and keeping promises. XP levels you up, unlocks app features, and buys upgrades below.</p>
        <div class="los-bar" aria-label="XP progress to next unlock">
          <div class="los-bar-fill" style="width:${pct}%"></div>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button type="button" class="btn primary" data-los-xp="15">✨ Log Micro-Win (+15 XP)</button>
        </div>
        <ul class="los-list">
          ${unlocks.map(u => html`
            <li class="los-list-item">
              <span>${u.unlocked ? "✅" : "🔒"} ${u.label}</span>
              <span class="los-badge${u.unlocked ? " los-badge-active" : ""}">${u.minXp} XP</span>
            </li>`)}
        </ul>
        ${(vm.upgrades || []).length > 0 ? html`
          <div class="row" style="gap:8px;flex-wrap:wrap">
            ${vm.upgrades.map(u => html`
              <button type="button" class="btn${u.owned ? "" : u.canAfford ? " primary" : ""}" data-los-upgrade="${u.id}"${u.owned || !u.canAfford ? " disabled" : ""}>
                ${u.owned ? "Owned: " : ""}${u.label} (${u.cost} XP)
              </button>`)}
          </div>` : ""}
      </section>`;
}

export function gardenCard() {
  const g = state.garden || {};
  const trees = { oak: ["🌳", "Oak"], cherry: ["🌸", "Cherry"], willow: ["🌿", "Willow"], pine: ["🌲", "Pine"] };
  const [tree, species] = trees[g.species] || trees.oak;
  const season = gardenSeason(g);
  const prog = gardenProgress(g);
  const history = Array.isArray(g.history) ? g.history : [];
  const evidence = summarizeGardenEvidence(g);
  const kindLabels = { water: "💧 Water", sunlight: "☀️ Sunlight", nutrients: "🧠 Nutrients", roots: "🌱 Roots" };
  const pet = getPetState(g);
  const bond = pet.bond;
  const petBondPoints = Math.max(0, Number(g.petBondPoints || 0));

  const evidenceSummaryItems = Object.entries(kindLabels)
    .filter(([key]) => evidence.counts[key] > 0)
    .map(([key, label]) => {
      const reasons = evidence.recentReasons[key];
      const detail = reasons.length ? `: ${reasons.join(", ")}` : "";
      return html`<span><b>${label} (${evidence.counts[key]})</b>${detail}</span>`;
    });

  return html`<section class="los-card garden-card" aria-label="Living garden"><div class="mp-head"><div><h3>${tree} Living garden</h3><p class="muted">${species} · ${gardenStageLabel(prog.stage)} · ${g.lastReason || "Your seed is waiting"}</p></div><div class="row wrap"><span class="los-badge">${season.label}</span><span class="los-badge">Care: ${prog.totalCare}</span></div></div><div class="los-bar" aria-label="Progress to next garden stage"><div class="los-bar-fill" style="width:${prog.pct}%"></div></div><div class="meta">${prog.progressIntoStage}/5 care to next stage · ${prog.rootsNote}</div><div class="meta">${season.description} This space grows from habits, tasks, learning, and recovery. You can visit without completing anything.</div><div class="row wrap" aria-label="Choose tree species">${Object.entries(trees).map(([key, val]) => html`<button type="button" class="nb${key === (g.species || "oak") ? " on" : ""}" data-garden-species="${key}">${val[0]} ${val[1]}</button>`)}</div><div class="garden-pet"><span>${pet.emoji || "🐾"} ${pet.name || "Pet"} the ${pet.type || "cat"} is ${pet.mood}.</span> <span class="los-badge">${bond}</span> <span class="los-badge">All pets: ${petBondPoints}</span> <button type="button" class="nb" data-pet-care="feed">Feed</button> <button type="button" class="nb" data-pet-care="play">Play</button> <button type="button" class="nb" data-pet-care="rest">Rest</button></div>${history.length ? html`<details><summary>Garden evidence history (${history.length})</summary>${evidenceSummaryItems.length ? html`<div class="garden-metrics" aria-label="Care evidence breakdown">${evidenceSummaryItems}</div>` : ""}<ul class="nl">${history.map(item => html`<li><span class="los-badge">${kindLabels[item.kind] || item.kind} +${item.amount || 1}</span> ${item.reason}${item.at ? html` <small class="meta">(${new Date(item.at).toLocaleString()})</small>` : ""}</li>`)}</ul></details>` : ""}</section>`;
}

export function gardenMetricsCard() {
  const g = state.garden || {};
  return html`<div class="garden-metrics" aria-label="Garden foundations"><span>💧 Water <b>${g.water || 0}</b></span><span>☀️ Sunlight <b>${g.sunlight || 0}</b></span><span>🧠 Nutrients <b>${g.nutrients || 0}</b></span><span>🌱 Roots <b>${g.roots || 0}</b></span></div>`;
}

export function periodReflectionCard() {
  const latest = (state.periodReflections || [])[0];
  return html`<section class="los-card period-reflection" aria-label="Reflection"><div class="los-card-head"><div><h3>Reflection</h3><p class="muted">Notice what mattered. No task completion required.</p></div></div><form id="period-reflection-form" class="reflection-form"><select name="period" aria-label="Reflection period"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select><textarea name="text" rows="3" required placeholder="What is present for you right now?"></textarea><div class="row wrap"><input name="whatMattered" placeholder="What mattered?" aria-label="What mattered"><input name="learned" placeholder="What did you learn?" aria-label="What did you learn"><button type="submit" class="btn primary">Save reflection</button></div></form>${latest ? html`<p class="meta">Last ${latest.period} reflection: ${latest.text}</p><div class="row wrap"><button type="button" class="btn" data-reflection-plan="${latest.id}">Create draft plan</button><button type="button" class="btn" data-reflection-suggest="${latest.id}">Suggest next directions</button></div>${reflectionSuggestions.length ? html`<ul class="nl">${reflectionSuggestions.map(item => html`<li>${item.text}</li>`)}</ul>` : ""}` : ""}</section>`;
}

export function periodPlanCard() {
  const latest = (state.periodPlans || [])[0];
  const goals = (state.goals || []).filter(g => !g.archived).slice(0, 6);
  const tasks = (state.tasks || []).filter(t => t.status !== "done").slice(0, 6);
  const habits = (state.habits || []).filter(h => !h.archived && !h.arch).slice(0, 6);
  const ideas = (state.knowledgeBank || []).slice(-6).reverse();
  const hasLinks = goals.length || tasks.length || habits.length || ideas.length;
  return html`<section class="los-card period-plan" aria-label="Period plan"><div class="los-card-head"><div><h3>Plan a horizon</h3><p class="muted">Draft direction before changing your routines.</p></div></div><form id="period-plan-form" class="reflection-form"><select name="period" aria-label="Plan period"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select><input name="title" placeholder="What matters for this period?" aria-label="Plan title"><textarea name="notes" rows="2" placeholder="Priorities, learning, recovery, or a gentle next direction"></textarea>${hasLinks ? html`<details><summary class="meta">Link existing records (optional)</summary><div class="row wrap">${goals.map(g => html`<label class="meta"><input type="checkbox" name="goalIds" value="${g.id}"> Goal: ${g.title || g.name || g.id}</label>`)}${tasks.map(t => html`<label class="meta"><input type="checkbox" name="taskIds" value="${t.id}"> Task: ${t.title || t.id}</label>`)}${habits.map(h => html`<label class="meta"><input type="checkbox" name="habitIds" value="${h.id}"> Habit: ${h.name || h.id}</label>`)}${ideas.map(k => html`<label class="meta"><input type="checkbox" name="knowledgeIds" value="${k.id}"> Idea: ${k.title}</label>`)}</div></details>` : ""}<button type="submit" class="btn primary">Save draft plan</button></form>${latest ? html`<div class="meta">Latest ${latest.status}: ${latest.title} · ${((latest.goalIds || []).length + (latest.taskIds || []).length + (latest.habitIds || []).length + (latest.knowledgeIds || []).length)} linked records</div><div class="row wrap"><button type="button" class="nb" data-plan-status="approved" data-plan-id="${latest.id}">Approve draft</button><button type="button" class="nb" data-plan-status="archived" data-plan-id="${latest.id}">Archive</button></div>` : ""}</section>`;
}

export function knowledgeBankCard() {
  const items = state.knowledgeBank || [];
  return html`<section class="los-card knowledge-bank" aria-label="Knowledge Bank"><div class="los-card-head"><div><h3>Knowledge Bank</h3><p class="muted">Keep ideas you want to remember or apply.</p></div><span class="los-badge">${items.length} saved</span></div><form id="knowledge-create-form" class="reflection-form"><input name="title" required placeholder="Idea, technique, or principle" aria-label="Knowledge title"><textarea name="summary" rows="2" placeholder="What does it mean to you?" aria-label="Knowledge summary"></textarea><button type="submit" class="btn primary">Save idea</button></form>${items.slice(-5).reverse().map(item => html`<div class="knowledge-item"><div><b>${item.title}</b><p class="muted">${item.summary || item.notes || "No summary yet."}</p>${item.appliedAt ? html`<small class="meta">Applied ${new Date(item.appliedAt).toLocaleDateString()}</small>` : ""}${item.palaceLink ? html`<small class="meta"> · Placed in Memory Palace</small>` : ""}</div><div class="row wrap"><button type="button" class="nb" data-knowledge-apply="${item.id}">Mark applied</button><button type="button" class="nb" data-knowledge-delete="${item.id}">Delete</button></div></div>`)}</section>`;
}

export function knowledgeEditCard() {
  const item = (state.knowledgeBank || []).at(-1);
  if (!item) { return "" };
  const tagsText = Array.isArray(item.tags) ? item.tags.join(", ") : "";
  const goals = (state.goals || []).filter(g => !g.archived);
  const tasks = (state.tasks || []).filter(t => t.status !== "done");
  return html`<section class="los-card" aria-label="Edit latest knowledge item"><h3>Refine latest idea</h3><form id="knowledge-edit-form" class="reflection-form" data-knowledge-id="${item.id}"><input name="title" value="${item.title}" required aria-label="Edit knowledge title"><textarea name="summary" rows="2" aria-label="Edit knowledge summary">${item.summary || ""}</textarea><textarea name="notes" rows="2" placeholder="Notes (optional)" aria-label="Edit notes">${item.notes || ""}</textarea><input name="source" value="${item.source || ""}" placeholder="Source (optional)" aria-label="Edit source"><input name="tags" value="${tagsText}" placeholder="Tags, comma-separated" aria-label="Edit tags">${goals.length || tasks.length ? html`<div class="row wrap">${goals.length ? html`<select name="goalId" aria-label="Link goal"><option value="">No linked goal</option>${goals.map(g => html`<option value="${g.id}"${item.goalId === g.id ? " selected" : ""}>Goal: ${g.title || g.name || g.id}</option>`)}</select>` : ""}${tasks.length ? html`<select name="taskId" aria-label="Link task"><option value="">No linked task</option>${tasks.map(t => html`<option value="${t.id}"${item.taskId === t.id ? " selected" : ""}>Task: ${t.title || t.id}</option>`)}</select>` : ""}</div>` : ""}<button type="submit" class="btn">Save changes</button></form>${item.palaceLink ? html`<button type="button" class="btn" data-view="palace">Open Memory Palace</button>` : ""}</section>`;
}

export function friendTranscriptCard() {
  const id = state.settings.selectedFriendId || "mira";
  const friend = (state.friends || []).find(item => item.id === id);
  const messages = (state.friendMessages || []).filter(message => message.friendId === id).slice(-8);
  if (!friend || !messages.length) { return "" };
  return html`<details class="los-card friend-transcript"><summary><b>Recent conversation with ${friend.name}</b><span class="meta">${messages.length} messages</span></summary><div class="transcript-list">${messages.map(message => html`<div class="transcript-message"><b>${message.from === "user" ? "You" : friend.name}</b><span>${message.text}</span><small class="meta">${new Date(message.at).toLocaleString()}</small></div>`)}</div></details>`;
}

export function reflectionSuggestionActions() {
  if (!reflectionSuggestions.length) { return "" };
  return html`<section class="los-card" aria-label="Coach suggestions"><h3>Possible next directions</h3><div class="knowledge-recall">${reflectionSuggestions.map(item => html`<div class="knowledge-match"><span>${item.text}</span><button type="button" class="nb" data-suggestion-plan="${item.text}">Use in draft plan</button></div>`)}</div></section>`;
}

onSubmit("period-reflection-form", async form => {
  const fd = new FormData(form);
  const res = await dispatch("reflections/createPeriod", { period: fd.get("period"), text: fd.get("text"), whatMattered: fd.get("whatMattered"), learned: fd.get("learned") });
  if (res?.ok) { toast("Reflection saved."); form.reset(); render(); }
});
onAction("data-reflection-plan", async el => { const res = await dispatch("plans/createFromReflection", { reflectionId: el.dataset.reflectionPlan }); if (res?.ok) { toast("Draft plan created."); render(); } });
onAction("data-reflection-suggest", async el => { const res = await dispatch("plans/suggestRevision", { reflectionId: el.dataset.reflectionSuggest }); reflectionSuggestions = res?.suggestions || []; render(); });
onAction("data-suggestion-plan", async el => { const res = await dispatch("plans/createFromSuggestion", { text: el.dataset.suggestionPlan, period: "weekly" }); if (res?.ok) { toast("Draft plan created."); render(); } });
onSubmit("knowledge-search-form", async form => { const fd = new FormData(form); const res = await dispatch("knowledge/findRelevant", { query: fd.get("query"), limit: 3 }); knowledgeMatches = res?.matches || []; render(); });
onSubmit("period-plan-form", async form => {
  const fd = new FormData(form);
  const res = await dispatch("plans/createPeriod", {
    period: fd.get("period"),
    title: fd.get("title"),
    notes: fd.get("notes"),
    goalIds: fd.getAll("goalIds").map(String),
    taskIds: fd.getAll("taskIds").map(String),
    habitIds: fd.getAll("habitIds").map(String),
    knowledgeIds: fd.getAll("knowledgeIds").map(String),
  });
  if (res?.ok) { toast("Draft plan saved."); form.reset(); render(); }
});
onSubmit("knowledge-create-form", async form => { const fd = new FormData(form); const res = await dispatch("knowledge/create", { title: fd.get("title"), summary: fd.get("summary"), origin: "user" }); if (res?.ok) { toast("Idea saved."); form.reset(); render(); } });
onSubmit("knowledge-edit-form", async form => {
  const fd = new FormData(form);
  const tags = String(fd.get("tags") || "").split(",").map(t => t.trim()).filter(Boolean);
  const goalId = String(fd.get("goalId") || "") || null;
  const taskId = String(fd.get("taskId") || "") || null;
  const res = await dispatch("knowledge/update", { id: form.dataset.knowledgeId, title: fd.get("title"), summary: fd.get("summary"), notes: fd.get("notes"), source: fd.get("source"), tags, goalId, taskId });
  if (res?.ok) { toast("Idea updated."); render(); }
});
onAction("data-knowledge-delete", async el => {
  if (typeof confirm === "function" && !confirm("Delete this knowledge item?")) { return; }
  const res = await dispatch("knowledge/delete", { id: el.dataset.knowledgeDelete });
  if (res?.ok) { toast("Idea deleted."); render(); }
});
onAction("data-knowledge-apply", async el => { const res = await dispatch("knowledge/recordApplication", { id: el.dataset.knowledgeApply, note: "Applied from Today" }); if (res?.ok) { toast("Application recorded."); render(); } });
onAction("data-plan-status", async el => { const res = await dispatch("plans/setStatus", { id: el.dataset.planId, status: el.dataset.planStatus }); if (res?.ok) { toast(`Plan ${res.plan.status}.`); render(); } });

onAction("data-garden-species", el => dispatch("garden/setSpecies", { species: el.dataset.gardenSpecies }));
onAction("data-pet-care", el => dispatch("garden/petCare", { action: el.dataset.petCare }));

export function peerDiscoveryCard() {
  const optedIn = getPeerDiscovery().isPeerOptedIn();
  return html`
      <section class="los-card" aria-label="Peer Discovery">
        <div class="los-card-head">
          <div>
            <h3>Peer Discovery (Opt-in)</h3>
            <p class="muted">Nothing is ever shared unless you explicitly opt in.</p>
          </div>
          <span class="los-badge${optedIn ? " los-badge-active" : ""}">${optedIn ? "🟢 Opted in" : "🔒 Local only"}</span>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button type="button" class="btn${optedIn ? " primary" : ""}" data-los-peer-opt="${optedIn ? "0" : "1"}">
            ${optedIn ? "Turn Off Discovery" : "Opt In to Discovery"}
          </button>
          <button type="button" class="btn" data-los-peer-scan="1"${optedIn ? "" : " disabled"}>
            Scan Similar Peers
          </button>
        </div>
      </section>`;
}

const PROMISE_PRESETS = [
  { label: "📖 Read 10m", title: "Read 10 minutes", target: 5, periodDays: 7, consequenceType: "timer_freeze" },
  { label: "🏃 Move 20m", title: "Move 20 minutes", target: 4, periodDays: 7, consequenceType: "habit_cooldown" },
  { label: "🧘 Meditate", title: "Meditate 5 minutes", target: 7, periodDays: 7, consequenceType: "timer_freeze" },
  { label: "💧 Hydrate", title: "Drink 2L water", target: 5, periodDays: 7, consequenceType: "habit_cooldown" },
];

const PERIOD_PILLS = [3, 7, 14, 30];

let promiseFilter = "all";

export function promisesCard(vm = buildLifeOsViewModel()) {
  const active = vm.activePromises || [];
  const past = vm.pastPromises || [];
  const filtered = promiseFilter === "all"
    ? active
    : active.filter(p => p.consequenceType === promiseFilter);
  const filteredPast = promiseFilter === "all"
    ? past
    : past.filter(p => p.consequenceType === promiseFilter);

  const daysLeft = (endDate) => {
    if (!endDate || !vm.today) { return null; }
    const ms = new Date(endDate + "T00:00:00Z") - new Date(vm.today + "T00:00:00Z");
    return Math.ceil(ms / 86400000);
  };

  return html`
      <section class="los-card" aria-label="Evidence-Gated Promises" style="gap:14px">
        <div class="los-card-head">
          <div>
            <h3>Evidence-Gated Promises</h3>
            <p class="muted">
              Commit only to what your recent effort supports. Rough, grief, or illness days are always protected.
            </p>
          </div>
          <div class="los-stats-row">
            <span class="los-badge los-badge-active">Active: <b>${active.length}</b></span>
            ${vm.habitCooldownActive ? html`<span class="los-badge los-badge-warn">⏸️ Habit cooldown</span>` : ""}
            ${vm.timerFreezeActive ? html`<span class="los-badge los-badge-warn">🧊 Timer freeze</span>` : ""}
          </div>
        </div>

        <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
          <span class="meta" style="margin-right:2px">Quick templates:</span>
          ${PROMISE_PRESETS.map((preset, idx) => html`
            <button type="button" class="nb" data-los-preset="${idx}" style="font-size:.82rem;padding:4px 10px">${preset.label}</button>`)}
        </div>

        <form id="los-promise-form" class="los-form-panel">
          <div style="display:grid;gap:4px">
            <label for="los-promise-title" class="meta">Promise</label>
            <input id="los-promise-title" name="title" type="text" placeholder="e.g. Read 10 min before bed" required>
          </div>

          <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
            <div style="display:grid;gap:4px">
              <label for="los-promise-target" class="meta">Target count</label>
              <input id="los-promise-target" name="target" type="number" min="1" step="1" value="1" style="width:96px" aria-label="Target">
            </div>
            <div style="display:grid;gap:4px">
              <label for="los-promise-period" class="meta">Window (days)</label>
              <div class="row" style="gap:4px;align-items:center">
                <input id="los-promise-period" name="periodDays" type="number" min="1" max="30" value="7" style="width:76px" aria-label="Period days">
                ${PERIOD_PILLS.map(d => html`
                  <button type="button" class="nb" data-los-period="${d}" style="font-size:.78rem;padding:4px 8px">${d}d</button>`)}
              </div>
            </div>
            <div style="display:grid;gap:4px;flex:1;min-width:190px">
              <label for="los-promise-consequence" class="meta">Bounded consequence</label>
              <select id="los-promise-consequence" name="consequenceType" aria-label="Consequence">
                <option value="habit_cooldown">1-week new-habit cooldown</option>
                <option value="timer_freeze">1-day timer freeze</option>
              </select>
            </div>
          </div>

          <label class="row" style="gap:8px;align-items:center;cursor:pointer">
            <input name="consent" type="checkbox">
            <span class="meta">I accept the bounded consequence if missed (never applies on rough, grief, breakup, or illness days).</span>
          </label>

          <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="meta">Evidence-gated: targets above your recent baseline are automatically blocked.</span>
            <button type="submit" class="btn primary">Create Promise</button>
          </div>
        </form>

        <div style="display:grid;gap:8px">
          <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="meta"><b>Active Commitments</b> (${filtered.length})</span>
            ${active.length > 0 ? html`
              <div class="row" style="gap:4px">
                <button type="button" class="nb" data-los-pfilter="all" aria-pressed="${String(promiseFilter === "all")}" style="font-size:.78rem;padding:3px 9px">All</button>
                <button type="button" class="nb" data-los-pfilter="habit_cooldown" aria-pressed="${String(promiseFilter === "habit_cooldown")}" style="font-size:.78rem;padding:3px 9px">Cooldown</button>
                <button type="button" class="nb" data-los-pfilter="timer_freeze" aria-pressed="${String(promiseFilter === "timer_freeze")}" style="font-size:.78rem;padding:3px 9px">Timer Freeze</button>
              </div>` : ""}
          </div>

          ${filtered.length === 0 ? html`
            <p class="muted" style="margin:4px 0">
              ${active.length === 0
        ? "No active promises yet. Pick a quick template above or craft a custom commitment."
        : "No promises match this filter."}
            </p>` : filtered.map(p => {
          const progress = Number(p.progress || 0);
          const target = Math.max(1, Number(p.target || 1));
          const pct = Math.min(100, Math.round((progress / target) * 100));
          const rem = daysLeft(p.endDate);
          const remLabel = rem === null ? `due ${p.endDate}` : rem <= 0 ? "due today" : `${rem}d left`;
          const cLabel = p.consequenceType === "timer_freeze" ? "🧊 1d timer freeze" : "⏸️ 7d habit cooldown";
          const isFull = progress >= target;
          const loggedToday = Number(p.periodDays || 1) > 1 && target <= Number(p.periodDays || 1) && p.lastLoggedDate === vm.today;
          const logDisabled = isFull || loggedToday;
          const logLabel = isFull ? "Full" : loggedToday ? "Logged today" : "+1 Log";
          return html`
                  <div class="los-list-item" style="flex-direction:column;align-items:stretch;gap:8px">
                    <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                      <div>
                        <b>${p.title}</b>
                        <div class="meta" style="margin-top:2px">${progress}/${target} completed · ${remLabel} · ${cLabel}</div>
                      </div>
                      <div class="row" style="gap:6px">
                        <button type="button" class="btn primary" data-los-log-promise="${p.id}"${logDisabled ? " disabled" : ""}>${logLabel}</button>
                        <button type="button" class="btn" data-los-eval-promise="${p.id}">${isFull ? "Complete" : "Evaluate"}</button>
                      </div>
                    </div>
                    <div class="los-bar">
                      <div class="los-bar-fill" style="width:${pct}%"></div>
                    </div>
                  </div>`;
        })}
        </div>

        ${filteredPast.length > 0 ? html`
          <div style="display:grid;gap:8px;margin-top:4px;padding-top:10px;border-top:1px solid var(--line)">
            <span class="meta"><b>Past Commitments</b> (${filteredPast.length})</span>
            ${filteredPast.slice().reverse().map(p => {
          const statusBadge = p.status === "kept" ? "✅ Kept" : p.status === "forgiven" ? "🛡️ Forgiven" : "⚠️ Missed";
          return html`
                  <div class="los-list-item">
                    <div>
                      <b>${p.title}</b>
                      <div class="meta">${p.progress || 0}/${p.target} · ended ${p.endDate}</div>
                    </div>
                    <span class="los-badge">${statusBadge}</span>
                  </div>`;
        })}
          </div>` : ""}
      </section>`;
}

const feedUi = { cat: "", items: [], cursor: null, reportedIds: new Set(), loaded: false, busy: false, error: "" };

export function communityFeedCard() {
  if (!state.account?.enabled) { return ""; }
  return html`
    <section class="los-card" aria-label="Community Habit Feed">
      <div class="los-card-head">
        <div>
          <h3>Community Habit Feed</h3>
          <p class="muted">Optional public habit templates &amp; streaks — clone any habit as private on your device.</p>
        </div>
        <div class="row wrap" style="gap:6px">
          <select id="feed-cat" data-feed-cat="1" aria-label="Filter community feed by category">
            <option value=""${feedUi.cat === "" ? " selected" : ""}>All categories</option>
            ${(state.cats || []).map(c => html`<option value="${c.id}"${feedUi.cat === c.id ? " selected" : ""}>${c.name}</option>`)}
          </select>
          <button type="button" class="btn" data-feed-refresh="1"${feedUi.busy ? " disabled" : ""}>${feedUi.busy ? "Loading..." : "Refresh feed"}</button>
        </div>
      </div>
      ${feedUi.error ? html`<p class="err">${feedUi.error}</p>` : ""}
      ${!feedUi.items.length
      ? html`<p class="meta">${feedUi.loaded ? "No public habits in this category yet." : "Click Refresh feed to browse shared habit templates."}</p>`
      : html`
          <ul class="los-list">
            
            ${feedUi.items.map((item, idx) => feedUi.reportedIds.has(item.id || item.habitId) ? "" : html`
              <li class="los-list-item">
                <div>
                  <b>${item.name}</b>
                  <span class="muted"> · @${item.authorHandle || "anonymous"} · ${item.streak || 0}d streak</span>
                </div>
                <div class="row" style="gap:6px">
                  <button type="button" class="btn primary" data-feed-clone="${idx}">Clone habit</button>
                  <button type="button" class="nb" data-feed-report="${idx}" aria-label="Report ${item.name}">Report</button>
                </div>
              </li>
            `)}
          </ul>
          ${feedUi.cursor ? html`
            <div style="margin-top:8px">
              <button type="button" class="btn" data-feed-more="1"${feedUi.busy ? " disabled" : ""}>${feedUi.busy ? "Loading..." : "Load more"}</button>
            </div>
          ` : ""}
        `}
    </section>
  `;
}

export function welcomeReturnCard() {
  const today = TODAY();
  if (ui.welcomeDismissedDate === today) { return ""; }
  const g = state.garden || {};
  const extraTimestamps = [
    ...(Array.isArray(state.periodReflections) ? state.periodReflections.map(r => r?.at || r?.createdAt) : []),
    ...(Array.isArray(state.friendMessages) ? state.friendMessages.map(m => m?.at) : []),
    ...(Array.isArray(state.friends) ? state.friends.map(f => f?.lastSeenAt) : []),
  ];
  const absence = detectHomeAbsence(g, {
    paused: Boolean(state.settings?.presencePaused),
    extraTimestamps,
  });
  if (!absence.absent) { return ""; }

  return html`<section class="los-card welcome-return-card" aria-label="Welcome back">
    <div class="los-card-head">
      <div>
        <h3>🌿 ${absence.headline}</h3>
        <p class="muted">${absence.subtext}</p>
      </div>
      <span class="los-badge">${absence.daysAway}d away</span>
    </div>
    <div class="row" style="gap:8px;flex-wrap:wrap">
      ${absence.choices.map(c => html`
        <button type="button" class="nb${c.id === "continue" ? " on" : ""}" data-return-choice="${c.id}" title="${c.description}">
          ${c.label}
        </button>`)}
    </div>
  </section>`;
}

export function guidanceCirclesCard() {
  if (!state.account?.enabled) { return ""; }
  const members = state.circles?.members || [];
  const pending = (state.circles?.incomingSuggestions || []).filter(s => s.status === "pending");
  const shareableHabits = (state.habits || []).filter(h => !h.archived && !h.arch && (h.visibility === "partners" || h.visibility === "public"));

  return html`
    <section class="los-card" aria-label="Family and Friend Guidance Circles">
      <div class="los-card-head">
        <div>
          <h3>Family &amp; Friend Guidance Circles</h3>
          <p class="muted">Create editable starter entries or invites for loved ones. Nothing is ever forced — you always approve suggestions.</p>
        </div>
        <button type="button" class="btn" data-circ-sync="1">Refresh circle</button>
      </div>

      <form id="circ-invite-form" class="los-form-panel">
        <div class="cols">
          <div>
            <label class="note" for="circ-name">Name</label>
            <input id="circ-name" name="name" maxlength="40" placeholder="e.g. Amina or Cousin Tariq" required>
          </div>
          <div>
            <label class="note" for="circ-rel">Relationship</label>
            <select id="circ-rel" name="relationship">
              <option value="friend">Friend</option>
              <option value="partner">Partner</option>
              <option value="child">Child</option>
              <option value="cousin">Cousin</option>
              <option value="parent">Parent</option>
              <option value="sibling">Sibling</option>
            </select>
          </div>
        </div>
        <input name="notes" maxlength="240" placeholder="Optional starter note (recipient can freely edit)">
        <button type="submit" class="btn primary">Create starter invite</button>
      </form>

      ${members.length > 0 ? html`
        <ul class="los-list">
          ${members.map(m => html`
            <li class="los-list-item">
              <div>
                <b>${m.name}</b> <span class="los-badge">${m.relationship}</span>
                ${m.notes ? html`<div class="meta">${m.notes}</div>` : ""}
              </div>
              <button type="button" class="link danger" data-circ-rm="${m.id}">Remove</button>
            </li>
          `)}
        </ul>
      ` : html`<p class="meta">No circle members yet.</p>`}

      ${shareableHabits.length > 0 ? html`
        <div class="row wrap" style="gap:6px;align-items:center">
          <select id="circ-checkin-habit" aria-label="Habit to share check-in">
            ${shareableHabits.map(h => html`<option value="${h.id}">${h.name}</option>`)}
          </select>
          <button type="button" class="btn" data-circ-checkin="1">Share voluntary check-in</button>
        </div>
      ` : ""}

      ${pending.length > 0 ? html`
        <div style="display:grid;gap:6px;padding-top:8px;border-top:1px solid var(--line)">
          <span class="meta"><b>Incoming Habit Suggestions (Your Approval Required)</b></span>
          ${pending.map(s => html`
            <div class="los-list-item">
              <div>
                <b>${s.name}</b> <span class="muted">from ${s.fromName}</span>
                ${s.note ? html`<div class="meta">${s.note}</div>` : ""}
              </div>
              <div class="row" style="gap:6px">
                <button type="button" class="btn primary" data-circ-sug="${s.id}" data-circ-dec="accept">Accept as private</button>
                <button type="button" class="btn" data-circ-sug="${s.id}" data-circ-dec="decline">Decline</button>
              </div>
            </div>
          `)}
        </div>
      ` : ""}
    </section>
  `;
}

onSubmit("circ-invite-form", async form => {
  const fd = new FormData(form);
  const out = dispatch("account/inviteCircleMember", {
    name: String(fd.get("name") || ""),
    relationship: String(fd.get("relationship") || "friend"),
    notes: String(fd.get("notes") || "")
  });
  const res = await out?.result;
  reportResult(res, res?.member ? `Created editable circle entry for ${res.member.name}.` : "");
  if (res?.ok) { form.reset(); render(); }
});

onAction("data-circ-rm", el => {
  dispatch("account/removeCircleMember", { memberId: el.dataset.circRm });
  toast("Removed from circle.");
  render();
});

onAction("data-circ-checkin", async () => {
  const habitId = document.getElementById("circ-checkin-habit")?.value || "";
  const out = dispatch("account/shareCircleCheckIn", { habitId });
  const res = await out?.result;
  reportResult(res, "Voluntary progress check-in shared.");
});

onAction("data-circ-sync", async () => {
  const out = dispatch("account/syncCircleUpdates");
  const res = await out?.result;
  reportResult(res, "Circle updates refreshed.");
  render();
});

onAction("data-circ-sug", el => {
  const out = dispatch("account/respondCircleSuggestion", {
    suggestionId: el.dataset.circSug,
    decision: el.dataset.circDec
  });
  const res = out?.result;
  reportResult(res, res?.decision === "accepted" ? `Added "${res.habit.name}" to your private habits.` : "Suggestion declined.");
  render();
});

onAction("data-los-mood", el => {
  const mood = Number(el.dataset.losMood) || 3;
  const vm = buildLifeOsViewModel();
  const tags = vm.activeShock !== "none" ? [vm.activeShock] : [];
  const res = dispatch("mood/log", { mood, energy: mood, tags });
  reportResult(res, `${MOOD_EMOJIS[mood]} Mood: ${MOOD_LABELS[mood]}`);
});

onChange("data-los-shock", el => {
  const shock = el.value || "none";
  const vm = buildLifeOsViewModel();
  const tags = shock !== "none" ? [shock] : [];
  const shockLabel = (SHOCK_OPTIONS.find(([v]) => v === shock) || [shock, shock])[1];
  const res = dispatch("mood/log", {
    mood: vm.latestMood.mood,
    energy: vm.latestMood.energy,
    tags,
    recordCheckIn: false,
  });
  reportResult(res, `Day context: ${shockLabel}`);
});

onSubmit("los-promise-form", form => {
  const fd = new FormData(form);
  const res = dispatch("promises/create", {
    title: String(fd.get("title") || ""),
    target: Number(fd.get("target") || 1),
    periodDays: Number(fd.get("periodDays") || 7),
    consequenceType: String(fd.get("consequenceType") || "habit_cooldown"),
    consentAcknowledged: fd.get("consent") === "on",
  });
  reportResult(res, "Promise created");
  if (res && res.ok) { form.reset(); }
});

onAction("data-los-log-promise", el => {
  const vm = buildLifeOsViewModel();
  const res = dispatch("promises/progress", {
    id: el.dataset.losLogPromise,
    delta: 1,
    today: vm.today,
  });
  const p = res?.promise;
  const msg = p && p.progress >= p.target
    ? `Target reached (${p.progress}/${p.target})! Click Complete to finish.`
    : `Progress logged (${p?.progress ?? "?"}/${p?.target ?? "?"})`;
  reportResult(res, msg);
});

onAction("data-los-eval-promise", el => {
  const vm = buildLifeOsViewModel();
  const res = dispatch("promises/evaluate", {
    id: el.dataset.losEvalPromise,
    today: vm.today,
    context: vm.activeShock,
  });
  reportResult(res, res.message || "Promise evaluated");
});

onAction("data-los-preset", el => {
  const preset = PROMISE_PRESETS[Number(el.dataset.losPreset)];
  const form = document.getElementById("los-promise-form");
  if (!preset || !form) { return; }
  if (form.elements.title) { form.elements.title.value = preset.title; }
  if (form.elements.target) { form.elements.target.value = String(preset.target); }
  if (form.elements.periodDays) { form.elements.periodDays.value = String(preset.periodDays); }
  if (form.elements.consequenceType) { form.elements.consequenceType.value = preset.consequenceType; }
});

onAction("data-los-period", el => {
  const form = document.getElementById("los-promise-form");
  if (form && form.elements.periodDays) {
    form.elements.periodDays.value = String(Number(el.dataset.losPeriod) || 7);
  }
});

onAction("data-los-pfilter", el => {
  promiseFilter = el.dataset.losPfilter || "all";
  render();
});

onAction("data-los-quick-palace", () => {
  const res = dispatch("palace/create", { name: "Home Palace", theme: "home" });
  reportResult(res, "Starter Memory Palace created");
});

onSubmit("los-room-form", form => {
  const vm = buildLifeOsViewModel();
  const palace = vm.palaces[0];
  if (!palace) { return; }
  const fd = new FormData(form);
  const res = dispatch("palace/addRoom", { palaceId: palace.id, name: String(fd.get("name") || "") });
  reportResult(res, "Room added");
  if (res && res.ok) { form.reset(); }
});

onSubmit("los-locus-form", form => {
  const vm = buildLifeOsViewModel();
  const palace = vm.palaces[0];
  const room = palace && palace.rooms && palace.rooms[0];
  if (!palace || !room) { return; }
  const fd = new FormData(form);
  const res = dispatch("palace/addLocus", {
    palaceId: palace.id,
    roomId: room.id,
    anchor: String(fd.get("anchor") || ""),
    cue: String(fd.get("cue") || ""),
    fact: String(fd.get("fact") || ""),
  });
  reportResult(res, "Locus added");
  if (res && res.ok) { form.reset(); }
});

onAction("data-los-recall-l", el => {
  const res = dispatch("palace/recall", {
    palaceId: el.dataset.losRecallP,
    roomId: el.dataset.losRecallR,
    locusId: el.dataset.losRecallL,
    quality: Number(el.dataset.losRecallQ) || 3,
  });
  reportResult(res, res.locus ? `Next review: ${res.locus.nextReview}` : "Recall recorded");
});

onAction("data-los-focus", el => {
  const active = el.dataset.losFocus === "1";
  const res = dispatch("focus/set", { active, label: active ? "Deep focus" : "" });
  reportResult(res, active ? "Focus Mode enabled" : `Focus Mode ended (${res.released || 0} released)`);
});

onAction("data-los-xp", el => {
  const amount = Number(el.dataset.losXp) || 10;
  const res = dispatch("base/awardXp", { amount });
  reportResult(res, `+${res.gained || amount} effort XP`);
});

onChange("data-los-tone", el => {
  const res = dispatch("mentor/configure", { tone: el.value });
  reportResult(res, `Mentor tone: ${TONE_LABELS[el.value] || el.value}`);
});

onAction("data-los-react", el => {
  const res = dispatch("mentor/react", { reaction: el.dataset.losReact });
  reportResult(res, "Mentor honesty calibrated");
});

onAction("data-los-upgrade", el => {
  const res = dispatch("base/purchaseUpgrade", { upgradeId: el.dataset.losUpgrade });
  reportResult(res, res.upgrade ? `Added ${res.upgrade.label}` : "");
});

onAction("data-los-review", el => {
  const period = el.dataset.losReview || "weekly";
  reviewSlideIdx = 0;
  const res = dispatch("GENERATE_REVIEW", { period });
  reportResult(res, `${period} review generated`);
  if (res && res.ok) { render(); }
});

onAction("data-los-review-slide", el => {
  const delta = Number(el.dataset.losReviewSlide) || 0;
  reviewSlideIdx = Math.max(0, Math.min(3, reviewSlideIdx + delta));
  render();
});

onAction("data-los-review-dismiss", el => {
  const res = dispatch("DISMISS_REVIEW", { reviewId: el.dataset.losReviewDismiss });
  reportResult(res, "Review dismissed");
  if (res && res.ok) { render(); }
});

onAction("data-los-prop-apply", el => {
  const res = dispatch("APPLY_REVIEW_PLAN_REVISION", {
    reviewId: el.dataset.losPropApply,
    proposalId: el.dataset.losPropId,
  });
  reportResult(res, "Plan revision applied");
  if (res && res.ok) { render(); }
});

onAction("data-los-prop-dec", el => {
  const res = dispatch("reviews/decideProposal", {
    reviewId: el.dataset.losPropRev,
    proposalId: el.dataset.losPropId,
    decision: el.dataset.losPropDec,
  });
  reportResult(res, `Proposal ${el.dataset.losPropDec}`);
  if (res && res.ok) { render(); }
});

onAction("data-los-peer-opt", el => {
  const enabled = el.dataset.losPeerOpt === "1";
  getPeerDiscovery().setPeerOptIn(enabled);
  toast(enabled ? "Peer discovery enabled (opt-in)" : "Peer discovery turned off");
  render();
});

onAction("data-los-peer-scan", async () => {
  const token = getPeerDiscovery().buildAnonymousToken({ goals: [], focusAreas: [] });
  const res = await getPeerDiscovery().discoverPeers({ goals: [], focusAreas: token.focusAreas });
  if (!res.ok) {
    toast(res.error);
    return;
  }
  toast(res.offline ? "Offline mode — no relay transport configured yet." : `Found ${res.peers.length} peer(s).`);
});

async function loadFeed({ append = false } = {}) {
  feedUi.busy = true;
  feedUi.error = "";
  render();
  const out = dispatch("account/fetchCommunityFeed", {
    cat: feedUi.cat,
    cursor: append ? feedUi.cursor : null
  });
  const res = await out?.result;
  feedUi.busy = false;
  feedUi.loaded = true;
  if (res?.ok) {
    feedUi.items = append ? [...feedUi.items, ...res.items] : res.items;
    feedUi.cursor = res.cursor ?? null;
  } else {
    feedUi.error = res?.error || "Could not load feed.";
  }
  render();
}

onChange("data-feed-cat", el => {
  feedUi.cat = el.value;
  feedUi.cursor = null;
  loadFeed();
});

onAction("data-feed-refresh", () => {
  loadFeed({ append: false });
});

onAction("data-feed-more", () => {
  if (feedUi.cursor && !feedUi.busy) { loadFeed({ append: true }); }
});

onAction("data-feed-clone", el => {
  const item = feedUi.items[Number(el.dataset.feedClone)];
  if (!item) { return; }
  const out = dispatch("account/cloneCommunityHabit", { item });
  const res = out?.result;
  toast(res?.ok ? `Cloned "${res.habit.name}" to your private habits.` : (res?.error || "Clone failed."));
  render();
});

onAction("data-feed-report", async el => {
  const item = feedUi.items[Number(el.dataset.feedReport)];
  const itemId = item?.id || item?.habitId;
  if (!itemId) { return; }
  const out = dispatch("account/reportItem", { itemId, reason: "user_flag" });
  const res = await out?.result;
  if (res?.ok) {
    feedUi.reportedIds.add(itemId);
  }
  toast(res?.ok ? "Reported and hidden from your feed." : (res?.error || "Could not report item."));
  render();
});
