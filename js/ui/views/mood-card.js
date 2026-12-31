import { state } from "#domain/state.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { ds } from "#domain/dates.js";
import { formatDate, TODAY } from "#domain/time-math.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { pulseConfirm } from "#ui/kit/celebrate.js";

/* mood-card.js: Adaptive Day context, mood/energy check-in, and personal likings card. */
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
const ENERGY_LABELS = ["", "Drained", "Low", "Steady", "Energized", "Peak"];
const SHOCK_TAGS = ["rush", "free_day", "breakup", "grief", "illness"];
const LIKING_CATEGORIES = [
  ["general", "General"],
  ["music", "Music"],
  ["comfort", "Comfort"],
  ["reward", "Reward"],
  ["place", "Place"],
  ["interest", "Interest"],
];
const ENV_EMOTION_TAGS = [
  ["hot", "Hot"],
  ["humid", "Humid"],
  ["rain", "Rain"],
  ["cold", "Cold"],
  ["calm", "Calm"],
  ["anxious", "Anxious"],
  ["tired", "Tired"],
];

function envTagRow(activeTags = []) {
  const set = new Set(activeTags);
  return html`<div class="row wrap" style="gap:6px;margin-top:8px" role="group" aria-label="Environment and feeling tags">${ENV_EMOTION_TAGS.map(([tag, lbl]) => html`<button type="button" class="nb chip" data-los-envtag="${tag}" aria-pressed="${String(set.has(tag))}">${lbl}</button>`)}</div>`;
}

const MOOD_PAGE_SIZE = 6;
let likingsPage = 1;
let recentMoodPage = 1;

function likingsSection() {
  const likings = Array.isArray(state.likings) ? state.likings.filter(Boolean) : [];
  const totalPages = Math.max(1, Math.ceil(likings.length / MOOD_PAGE_SIZE));
  likingsPage = Math.max(1, Math.min(totalPages, likingsPage));
  const slice = likings.slice((likingsPage - 1) * MOOD_PAGE_SIZE, likingsPage * MOOD_PAGE_SIZE);
  return html`
    <details class="los-disclosure">
      <summary><b>Personal likings</b> (${likings.length})</summary>
      <form id="los-liking-form" class="reflection-form">
        <div class="row wrap" style="gap:6px">
          <input name="label" required placeholder="Favorite song, comfort, reward, or place" aria-label="Personal liking label" style="flex:1;min-width:160px">
          <select name="category" aria-label="Liking category">
            ${LIKING_CATEGORIES.map(([val, lbl]) => html`<option value="${val}">${lbl}</option>`)}
          </select>
          <select name="weight" aria-label="Liking weight">
            ${[1, 2, 3, 4, 5].map(n => html`<option value="${n}"${n === 3 ? " selected" : ""}>${n}/5</option>`)}
          </select>
          <button type="submit" class="btn">Add</button>
        </div>
      </form>
      ${likings.length ? html`
        <ul class="los-list">
          ${slice.map(lk => html`
            <li class="los-list-item">
              <div class="row wrap" style="gap:6px;align-items:center">
                <b>${lk.label}</b>
                <span class="los-badge">${lk.category} · ${lk.weight}/5</span>
              </div>
              <button type="button" class="nb" data-los-liking-remove="${lk.id}" aria-label="Remove ${lk.label}">Remove</button>
            </li>`)}
        </ul>
        ${paginationBar({ page: likingsPage, totalPages, total: likings.length, attr: "data-likings-page", label: "Personal likings pages" })}` : html`<p class="meta">Save small things that lift your mood or help you recover.</p>`}
    </details>`;
}

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg, false, { tone: "ok", duration: 1800 }); }
  } else if (res && res.error) {
    toast(res.error, false, { tone: "err" });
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
  const dayStr = formatDate(ds(dt));
  if (!entry.at) { return dayStr; }
  const timeStr = dt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${dayStr} · ${timeStr}`;
}

function renderRecentMoodItems(recent, shockLabels) {
  const totalPages = Math.max(1, Math.ceil(recent.length / MOOD_PAGE_SIZE));
  recentMoodPage = Math.max(1, Math.min(totalPages, recentMoodPage));
  const slice = recent.slice((recentMoodPage - 1) * MOOD_PAGE_SIZE, recentMoodPage * MOOD_PAGE_SIZE);
  return html`<ul class="los-list">
      ${slice.map(entry => {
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
    </ul>
    ${paginationBar({ page: recentMoodPage, totalPages, total: recent.length, attr: "data-mood-hist-page", label: "Mood history pages" })}`;
}

export function adaptiveDayCard(vm = buildLifeOsViewModel(TODAY()), { compact = false } = {}) {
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
        ${envTagRow(vm.latestMood.tags || [])}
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
          <div class="row wrap" style="gap:8px;align-items:center">
            <div class="row" style="gap:6px;align-items:center">
              <label for="los-energy" class="meta">Energy:</label>
              <select id="los-energy" data-los-energy="1" aria-label="Energy level">
                ${[1, 2, 3, 4, 5].map(n => html`
                  <option value="${n}"${vm.latestMood.energy === n ? " selected" : ""}>${n} · ${ENERGY_LABELS[n]}</option>`)}
              </select>
            </div>
            <div class="row" style="gap:6px;align-items:center">
              <label for="los-shock" class="meta">Context:</label>
              <select id="los-shock" data-los-shock="1">
                ${SHOCK_OPTIONS.map(([val, lbl]) => html`
                  <option value="${val}"${vm.activeShock === val ? " selected" : ""}>${lbl}</option>`)}
              </select>
            </div>
          </div>
          <span class="meta">${vm.schedule.slots.length} slot(s) · ${vm.moodSummary.count} check-in(s)</span>
        </div>
        ${envTagRow(vm.latestMood.tags || [])}
        ${likingsSection()}
        ${recent.length > 0 ? html`
          <details class="los-disclosure">
            <summary><b>Mood history</b> (${recent.length} recent)</summary>
            ${renderRecentMoodItems(recent, shockLabels)}
          </details>` : ""}
      </section>`;
}

onAction("data-los-mood", el => {
  const today = TODAY();
  const mood = Number(el.dataset.losMood) || 3;
  const vm = buildLifeOsViewModel(today);
  const prevEnv = (vm.latestMood.tags || []).filter(t => !SHOCK_TAGS.includes(t));
  const tags = vm.activeShock !== "none" ? [vm.activeShock, ...prevEnv] : prevEnv;
  const res = dispatch("mood/log", { date: today, mood, energy: vm.latestMood.energy ?? mood, tags });
  if (res && res.ok) { pulseConfirm(el); }
  reportResult(res, `${MOOD_EMOJIS[mood]} Mood: ${MOOD_LABELS[mood]}`);
});

onChange("data-los-energy", el => {
  const today = TODAY();
  const energy = Number(el.value) || 3;
  const vm = buildLifeOsViewModel(today);
  const res = dispatch("mood/log", {
    date: today,
    mood: vm.latestMood.mood,
    energy,
    tags: vm.latestMood.tags || [],
    recordCheckIn: false,
  });
  reportResult(res, `Energy: ${ENERGY_LABELS[energy] || energy}`);
});

onChange("data-los-shock", el => {
  const today = TODAY();
  const shock = el.value || "none";
  const vm = buildLifeOsViewModel(today);
  const prevEnv = (vm.latestMood.tags || []).filter(t => !SHOCK_TAGS.includes(t));
  const tags = shock !== "none" ? [shock, ...prevEnv] : prevEnv;
  const shockLabel = (SHOCK_OPTIONS.find(([v]) => v === shock) || [shock, shock])[1];
  const res = dispatch("mood/log", {
    date: today,
    mood: vm.latestMood.mood,
    energy: vm.latestMood.energy,
    tags,
    recordCheckIn: false,
  });
  reportResult(res, `Day context: ${shockLabel}`);
});

onAction("data-los-envtag", el => {
  const tag = el.dataset.losEnvtag;
  if (!tag) { return; }
  const today = TODAY();
  const vm = buildLifeOsViewModel(today);
  const cur = new Set(vm.latestMood.tags || []);
  if (cur.has(tag)) { cur.delete(tag); } else { cur.add(tag); }
  const res = dispatch("mood/log", {
    date: today,
    mood: vm.latestMood.mood,
    energy: vm.latestMood.energy,
    tags: [...cur],
    recordCheckIn: false,
  });
  reportResult(res, cur.has(tag) ? `Tag added: ${tag}` : `Tag removed: ${tag}`);
});

onSubmit("los-liking-form", form => {
  const fd = new FormData(form);
  const res = dispatch("likings/add", {
    label: String(fd.get("label") || "").trim(),
    category: String(fd.get("category") || "general"),
    weight: Number(fd.get("weight")) || 3,
  });
  if (res && res.ok) { likingsPage = 1; form.reset(); }
  reportResult(res, "Personal liking saved");
});

onAction("data-los-liking-remove", el => {
  const id = el.dataset.losLikingRemove;
  if (!id) { return; }
  const res = dispatch("likings/remove", { id });
  reportResult(res, "Personal liking removed");
});

onAction("data-likings-page", el => {
  likingsPage = Math.max(1, Number(el.dataset.likingsPage) || 1);
  render();
});

onAction("data-mood-hist-page", el => {
  recentMoodPage = Math.max(1, Number(el.dataset.moodHistPage) || 1);
  render();
});
