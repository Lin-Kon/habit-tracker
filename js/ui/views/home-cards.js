import { state, ui } from "#domain/state.js";
import { TODAY } from "#domain/time-math.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { detectHomeAbsence, gardenProgress, gardenSeason, gardenStageLabel, summarizeGardenEvidence } from "#domain/garden.js";
import { getPetState } from "#domain/pets.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* home-cards.js: Home / Daily Companion, Garden, Reflection, Plan-a-Horizon & Knowledge Bank cards. */

let reflectionSuggestions = [];

const SHOCK_OPTIONS = [
  ["none", "Normal day"],
  ["rush", "Sudden rush"],
  ["free_day", "Free day"],
  ["breakup", "Breakup"],
  ["grief", "Grief"],
  ["illness", "Illness"],
];

const MOOD_EMOJIS = ["", "😞", "😕", "😐", "🙂", "😄"];
const MOOD_LABELS = ["", "Low", "Down", "Okay", "Good", "Great"];

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg); }
  } else if (res && res.error) {
    toast(res.error);
  }
}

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
  if (!item) { return ""; }
  const tagsText = Array.isArray(item.tags) ? item.tags.join(", ") : "";
  const goals = (state.goals || []).filter(g => !g.archived);
  const tasks = (state.tasks || []).filter(t => t.status !== "done");
  return html`<section class="los-card" aria-label="Edit latest knowledge item"><h3>Refine latest idea</h3><form id="knowledge-edit-form" class="reflection-form" data-knowledge-id="${item.id}"><input name="title" value="${item.title}" required aria-label="Edit knowledge title"><textarea name="summary" rows="2" aria-label="Edit knowledge summary">${item.summary || ""}</textarea><textarea name="notes" rows="2" placeholder="Notes (optional)" aria-label="Edit notes">${item.notes || ""}</textarea><input name="source" value="${item.source || ""}" placeholder="Source (optional)" aria-label="Edit source"><input name="tags" value="${tagsText}" placeholder="Tags, comma-separated" aria-label="Edit tags">${goals.length || tasks.length ? html`<div class="row wrap">${goals.length ? html`<select name="goalId" aria-label="Link goal"><option value="">No linked goal</option>${goals.map(g => html`<option value="${g.id}"${item.goalId === g.id ? " selected" : ""}>Goal: ${g.title || g.name || g.id}</option>`)}</select>` : ""}${tasks.length ? html`<select name="taskId" aria-label="Link task"><option value="">No linked task</option>${tasks.map(t => html`<option value="${t.id}"${item.taskId === t.id ? " selected" : ""}>Task: ${t.title || t.id}</option>`)}</select>` : ""}</div>` : ""}<button type="submit" class="btn">Save changes</button></form>${item.palaceLink ? html`<button type="button" class="btn" data-view="palace">Open Memory Palace</button>` : ""}</section>`;
}

export function reflectionSuggestionActions() {
  if (!reflectionSuggestions.length) { return ""; }
  return html`<section class="los-card" aria-label="Coach suggestions"><h3>Possible next directions</h3><div class="knowledge-recall">${reflectionSuggestions.map(item => html`<div class="knowledge-match"><span>${item.text}</span><button type="button" class="nb" data-suggestion-plan="${item.text}">Use in draft plan</button></div>`)}</div></section>`;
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

onSubmit("period-reflection-form", async form => {
  const fd = new FormData(form);
  const res = await dispatch("reflections/createPeriod", { period: fd.get("period"), text: fd.get("text"), whatMattered: fd.get("whatMattered"), learned: fd.get("learned") });
  if (res?.ok) { toast("Reflection saved."); form.reset(); render(); }
});
onAction("data-reflection-plan", async el => { const res = await dispatch("plans/createFromReflection", { reflectionId: el.dataset.reflectionPlan }); if (res?.ok) { toast("Draft plan created."); render(); } });
onAction("data-reflection-suggest", async el => { const res = await dispatch("plans/suggestRevision", { reflectionId: el.dataset.reflectionSuggest }); reflectionSuggestions = res?.suggestions || []; render(); });
onAction("data-suggestion-plan", async el => { const res = await dispatch("plans/createFromSuggestion", { text: el.dataset.suggestionPlan, period: "weekly" }); if (res?.ok) { toast("Draft plan created."); render(); } });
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
