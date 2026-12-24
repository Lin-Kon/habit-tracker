import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { ds } from "#domain/dates.js";
import { formatDate } from "#domain/time-math.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { pulseConfirm } from "#ui/kit/celebrate.js";

/* mood-card.js: Adaptive Day context & mood check-in card for Home. */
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
const SHOCK_TAGS = ["rush", "free_day", "breakup", "grief", "illness"];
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
          <div class="row" style="gap:6px;align-items:center">
            <label for="los-shock" class="meta">Context:</label>
            <select id="los-shock" data-los-shock="1">
              ${SHOCK_OPTIONS.map(([val, lbl]) => html`
                <option value="${val}"${vm.activeShock === val ? " selected" : ""}>${lbl}</option>`)}
            </select>
          </div>
          <span class="meta">${vm.schedule.slots.length} slot(s) · ${vm.moodSummary.count} check-in(s)</span>
        </div>
        ${envTagRow(vm.latestMood.tags || [])}
        ${recent.length > 0 ? html`
          <details class="los-disclosure">
            <summary><b>Mood history</b> (${recent.length} recent)</summary>
            ${renderRecentMoodItems(recent, shockLabels)}
          </details>` : ""}
      </section>`;
}

onAction("data-los-mood", el => {
  const mood = Number(el.dataset.losMood) || 3;
  const vm = buildLifeOsViewModel();
  const prevEnv = (vm.latestMood.tags || []).filter(t => !SHOCK_TAGS.includes(t));
  const tags = vm.activeShock !== "none" ? [vm.activeShock, ...prevEnv] : prevEnv;
  const res = dispatch("mood/log", { mood, energy: mood, tags });
  if (res && res.ok) { pulseConfirm(el); }
  reportResult(res, `${MOOD_EMOJIS[mood]} Mood: ${MOOD_LABELS[mood]}`);
});

onChange("data-los-shock", el => {
  const shock = el.value || "none";
  const vm = buildLifeOsViewModel();
  const prevEnv = (vm.latestMood.tags || []).filter(t => !SHOCK_TAGS.includes(t));
  const tags = shock !== "none" ? [shock, ...prevEnv] : prevEnv;
  const shockLabel = (SHOCK_OPTIONS.find(([v]) => v === shock) || [shock, shock])[1];
  const res = dispatch("mood/log", {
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
  const vm = buildLifeOsViewModel();
  const cur = new Set(vm.latestMood.tags || []);
  if (cur.has(tag)) { cur.delete(tag); } else { cur.add(tag); }
  const res = dispatch("mood/log", {
    mood: vm.latestMood.mood,
    energy: vm.latestMood.energy,
    tags: [...cur],
    recordCheckIn: false,
  });
  reportResult(res, cur.has(tag) ? `Tag added: ${tag}` : `Tag removed: ${tag}`);
});
