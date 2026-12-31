import { state } from "#domain/state.js";
import { catalogTypeMeta, normalizeDiscoverCatalog } from "#domain/discover-catalog.js";
import { blockedByOppositeTag, matchLikingsForFeeling } from "#domain/mood.js";
import { TODAY, formatDate } from "#domain/time-math.js";
import { getVault } from "#application/ports.js";
import { dateStrip } from "#ui/kit/date-strip.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { html, markup } from "#ui/kit/template.js";
import { discoverIcon } from "./discover-icons.js";
import { planIcon } from "./plan-icons.js";

/* feeling-detail-sections.js: Rich cross-feature sections & inline SVG trend chart
   for the Feeling Details page (feeling-detail.js). */

export const MOOD_EMOJIS = ["", "😞", "😕", "😐", "🙂", "😄"];
export const MOOD_LABELS = ["", "Low", "Down", "Okay", "Good", "Great"];
export const ENERGY_LABELS = ["", "Drained", "Low", "Steady", "Energized", "Peak"];
export const SHOCK_OPTIONS = [
    ["none", "Normal day"],
    ["rush", "Sudden rush"],
    ["free_day", "Free day"],
    ["breakup", "Breakup"],
    ["grief", "Grief"],
    ["illness", "Illness"],
];
export const SHOCK_TAGS = ["rush", "free_day", "breakup", "grief", "illness"];
export const ENV_EMOTION_TAGS = [
    ["hot", "Hot"],
    ["humid", "Humid"],
    ["rain", "Rain"],
    ["cold", "Cold"],
    ["calm", "Calm"],
    ["anxious", "Anxious"],
    ["tired", "Tired"],
];
export const LIKING_CATEGORIES = [
    ["general", "General"],
    ["music", "Music"],
    ["comfort", "Comfort"],
    ["reward", "Reward"],
    ["place", "Place"],
    ["interest", "Interest"],
];
export const MOOD_TRIGGER_PRESETS = [
    ["any", "Any mood", []],
    ["low", "Low / Down", [1, 2]],
    ["okay", "Okay", [3]],
    ["good", "Good / Great", [4, 5]],
];
export const STRESS_TAGS = ["anxious", "tired", "breakup", "grief", "illness"];

export function parseMoodPreset(val) {
    const hit = MOOD_TRIGGER_PRESETS.find(([id]) => id === val);
    return hit ? [...hit[2]] : [];
}

export function moodPresetFromMoods(moods) {
    const arr = Array.isArray(moods)
        ? [...new Set(moods.map(Number).filter(n => Number.isFinite(n) && n >= 1 && n <= 5))].sort((a, b) => a - b)
        : [];
    if (!arr.length) { return "any"; }
    const key = arr.join(",");
    if (key === "1,2" || key === "1" || key === "2") { return "low"; }
    if (key === "3") { return "okay"; }
    if (key === "4,5" || key === "4" || key === "5") { return "good"; }
    return "any";
}

function formatMoodPresetLabel(moods) {
    const preset = moodPresetFromMoods(moods);
    if (preset === "any") { return ""; }
    const hit = MOOD_TRIGGER_PRESETS.find(([id]) => id === preset);
    return hit ? hit[1] : "";
}

export function formatLikingPrompt(liking, moodVal = 3) {
    const custom = typeof liking?.prompt === "string" ? liking.prompt.trim() : "";
    if (custom) { return custom; }
    const label = liking?.label ? String(liking.label).trim() : "something gentle";
    if (Number(moodVal) <= 2) { return `Take a gentle pause for ${label}.`; }
    if (Number(moodVal) === 3) { return `A little boost right now: ${label}.`; }
    return `Keep the good energy going — enjoy ${label}.`;
}

const isoDay = val => (typeof val === "string" ? val.slice(0, 10) : "");

/**
 * 14-day inline SVG sparkline comparing Mood (solid) and Energy (dashed),
 * highlighting the active date.
 */
export function moodTrendSvg(sortedEntries, activeDate) {
    const windowDays = [...sortedEntries].slice(0, 14).reverse();
    if (windowDays.length < 2) { return ""; }
    const w = 220;
    const h = 58;
    const padX = 8;
    const padY = 8;
    const stepX = (w - padX * 2) / Math.max(1, windowDays.length - 1);
    const yOf = val => {
        const clamped = Math.max(1, Math.min(5, Number(val) || 3));
        return Math.round(padY + ((5 - clamped) / 4) * (h - padY * 2));
    };
    const xOf = idx => Math.round(padX + idx * stepX);
    const moodPts = windowDays.map((e, i) => `${xOf(i)},${yOf(e.mood)}`).join(" ");
    const energyPts = windowDays.map((e, i) => `${xOf(i)},${yOf(e.energy ?? e.mood)}`).join(" ");
    const activeIdx = windowDays.findIndex(e => e.date === activeDate);
    const activeDot = activeIdx >= 0
        ? `<circle cx="${xOf(activeIdx)}" cy="${yOf(windowDays[activeIdx].mood)}" r="5.5" fill="var(--moss)" fill-opacity="0.22"/><circle cx="${xOf(activeIdx)}" cy="${yOf(windowDays[activeIdx].mood)}" r="3.2" fill="var(--moss)"/>`
        : "";
    const gridLines = [1, 3, 5].map(v => `<line x1="${padX}" y1="${yOf(v)}" x2="${w - padX}" y2="${yOf(v)}" stroke="var(--line)" stroke-width="1"/>`).join("");
    const label = `14-day mood and energy trend across ${windowDays.length} logged days`;
    return html`
      <div style="margin:6px 0 2px">
        ${markup(`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" style="width:100%;height:auto;display:block;overflow:visible">
          ${gridLines}
          <polyline fill="none" stroke="var(--mute)" stroke-width="1.5" stroke-dasharray="3 3" stroke-linecap="round" stroke-linejoin="round" points="${energyPts}"/>
          <polyline fill="none" stroke="var(--moss)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${moodPts}"/>
          ${activeDot}
        </svg>`)}
        <div class="row wrap" style="justify-content:space-between;gap:6px;margin-top:2px">
          <span class="meta" style="font-size:11px"><span style="color:var(--moss)">●</span> Mood · <span style="color:var(--mute)">---</span> Energy</span>
          <span class="meta" style="font-size:11px">${windowDays.length}d window</span>
        </div>
      </div>`;
}

/**
 * Interactive 7-day feeling strip allowing 1-tap jumps between recent days.
 */
export function weekStripCard(sortedEntries, activeDate) {
    const byDate = new Map(sortedEntries.map(e => [e.date, e]));
    const anchor = activeDate > TODAY() ? activeDate : TODAY();
    return html`
      <section class="los-card pd-card" aria-label="7-day feeling strip">
        ${dateStrip({
            activeDate,
            anchorDate: anchor,
            before: 6,
            after: 0,
            attr: "data-feeling-detail",
            label: "7-day feeling strip",
            className: "feeling-date-strip",
            formatLabel: (_d, { isToday, weekday }) => (isToday ? "Today" : weekday),
            formatSub: d => {
                const e = byDate.get(d);
                if (!e) { return "·"; }
                const m = Math.max(1, Math.min(5, Number(e.mood) || 3));
                return MOOD_EMOJIS[m];
            },
            getDayMeta: d => {
                const e = byDate.get(d);
                const m = e ? Math.max(1, Math.min(5, Number(e.mood) || 3)) : 0;
                return {
                    badge: d.slice(-2),
                    ariaLabel: `${formatDate(d)}: ${e ? MOOD_LABELS[m] : "Not logged"}`,
                };
            },
        })}
      </section>`;
}

/**
 * Tailored technique cards from buildLifeOsViewModel(date).techniques.
 */
export function suggestedTechniquesMiniCard(vm, moodVal) {
    const tips = Array.isArray(vm.techniques) ? vm.techniques.slice(0, 3) : [];
    if (!tips.length) { return ""; }
    const heading = moodVal <= 2 ? "Gentle recovery ideas" : "Suggested techniques";
    return html`
      <section class="los-card pd-card" aria-label="${heading}">
        <div class="los-plan-card-head" style="margin-bottom:8px">
          <span class="meta"><b>${heading}</b></span>
          <button type="button" class="btn-ghost" data-view="guide">Coach →</button>
        </div>
        <ul class="los-list" style="margin:0">
          ${tips.map(t => html`
            <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:2px">
              <b>${t.name}</b>
              <span class="meta" style="margin:0">${t.summary}</span>
            </li>`)}
        </ul>
      </section>`;
}

/**
 * Single top matched comfort booster card with custom prompt, helped count,
 * one primary action ("I'll do this"), quiet "Another idea", and "✕" dismiss.
 */
export function suggestedComfortCard(moodVal, tags = [], { index = 0, dismissed = false } = {}) {
    if (dismissed) { return ""; }
    const matched = matchLikingsForFeeling(state.likings, { mood: moodVal, tags });
    if (!matched.length) { return ""; }
    const safeIdx = ((Number(index) || 0) % matched.length + matched.length) % matched.length;
    const lk = matched[safeIdx];
    const helped = Math.max(0, Math.round(Number(lk.helpedCount) || 0));
    const heading = moodVal <= 2 ? "A gentle idea for right now" : "Comfort suggestion";
    return html`
      <section class="los-card pd-card" aria-label="${heading}">
        <div class="los-plan-card-head" style="margin-bottom:6px">
          <span class="meta"><b>${heading}</b></span>
          <button type="button" class="btn-ghost" data-fd-lk-dismiss="1" aria-label="Dismiss suggestion" title="Dismiss" style="padding:2px 6px">✕</button>
        </div>
        <p style="margin:0 0 6px;overflow-wrap:anywhere">${formatLikingPrompt(lk, moodVal)}</p>
        <div class="row wrap" style="gap:6px;align-items:center;margin-bottom:10px">
          <span class="los-badge">${lk.label}</span>
          <span class="los-badge">${lk.category}</span>
          ${helped > 0 ? html`<span class="los-badge">Helped ${helped}×</span>` : ""}
        </div>
        <div class="row wrap" style="gap:8px;align-items:center">
          <button type="button" class="btn primary" data-fd-lk-done="${lk.id}">I'll do this</button>
          ${matched.length > 1 ? html`<button type="button" class="btn-ghost" data-fd-lk-next="1">Another idea</button>` : ""}
        </div>
      </section>`;
}

/**
 * Comfort & Recovery Boosters integrated with state.likings.
 */
export function comfortLikingsCard(likingsPage, showAddForm, moodVal, tags = [], editingId = "") {
    const likings = matchLikingsForFeeling(state.likings, { mood: moodVal, tags });
    const editing = editingId ? likings.find(l => l.id === editingId) : null;
    const formOpen = Boolean(showAddForm || editing);
    const pageSize = 5;
    const totalPages = Math.max(1, Math.ceil(likings.length / pageSize));
    const safePage = Math.max(1, Math.min(totalPages, likingsPage));
    const slice = likings.slice((safePage - 1) * pageSize, safePage * pageSize);
    const title = moodVal <= 2 ? "Comfort & mood boosters" : "Personal likings";
    const curPreset = editing ? moodPresetFromMoods(editing.moods) : "any";
    const curTags = editing && Array.isArray(editing.tags) ? editing.tags.join(", ") : "";
    const curPrompt = editing && typeof editing.prompt === "string" ? editing.prompt : "";
    const curWeight = editing ? Math.max(1, Math.min(5, Number(editing.weight) || 4)) : 4;
    return html`
      <section class="los-card pd-card" aria-label="${title}">
        <div class="los-plan-card-head" style="margin-bottom:8px">
          <span class="meta"><b>${title}</b> (${likings.length})</span>
          <button type="button" class="btn-ghost" data-fd-liking-toggle="1">${formOpen ? "Cancel" : "+ Add booster"}</button>
        </div>
        ${formOpen ? html`
          <form id="fd-liking-form" class="reflection-form" style="margin-bottom:8px;display:flex;flex-direction:column;gap:6px">
            ${editing ? html`<input type="hidden" name="id" value="${editing.id}">` : ""}
            <div class="row wrap" style="gap:6px">
              <input name="label" required value="${editing ? editing.label : ""}" placeholder="Song, walk, tea, friend, or reward…" aria-label="Booster label" style="flex:1;min-width:150px">
              <select name="category" aria-label="Category">
                ${LIKING_CATEGORIES.map(([v, l]) => html`<option value="${v}"${(editing ? editing.category : "general") === v ? " selected" : ""}>${l}</option>`)}
              </select>
              <select name="weight" aria-label="Weight">
                ${[1, 2, 3, 4, 5].map(n => html`<option value="${n}"${n === curWeight ? " selected" : ""}>${n}/5</option>`)}
              </select>
            </div>
            <div class="row wrap" style="gap:6px">
              <select name="moodPreset" aria-label="Mood trigger">
                ${MOOD_TRIGGER_PRESETS.map(([id, lbl]) => html`<option value="${id}"${curPreset === id ? " selected" : ""}>${lbl}</option>`)}
              </select>
              <input name="tags" value="${curTags}" placeholder="Trigger tags (e.g. anxious, tired, rain)" aria-label="Trigger tags" style="flex:1;min-width:150px">
            </div>
            <div class="row wrap" style="gap:6px">
              <input name="prompt" maxlength="180" value="${curPrompt}" placeholder="Gentle message (e.g. Take your tea, dear.)" aria-label="Custom gentle prompt" style="flex:1;min-width:180px">
              <button type="submit" class="btn primary">${editing ? "Update" : "Save"}</button>
            </div>
          </form>` : ""}
        ${likings.length ? html`
          <ul class="los-list" style="margin:0">
            ${slice.map(lk => {
                const presetLbl = formatMoodPresetLabel(lk.moods);
                const helped = Math.max(0, Math.round(Number(lk.helpedCount) || 0));
                const lkTags = Array.isArray(lk.tags) ? lk.tags.filter(Boolean) : [];
                return html`
              <li class="los-list-item" style="gap:6px;flex-wrap:wrap;justify-content:space-between">
                <div style="min-width:0;flex:1">
                  <div class="row wrap" style="gap:6px;align-items:center">
                    <b>${lk.label}</b>
                    <span class="los-badge">${lk.category} · ${lk.weight}/5</span>
                    ${presetLbl ? html`<span class="los-badge">${presetLbl}</span>` : ""}
                    ${helped > 0 ? html`<span class="los-badge">Helped ${helped}×</span>` : ""}
                  </div>
                  ${lk.prompt ? html`<div class="meta" style="margin-top:2px">${lk.prompt}</div>` : ""}
                  ${lkTags.length ? html`<div class="meta" style="margin-top:2px">${lkTags.map(t => `#${t}`).join(" ")}</div>` : ""}
                </div>
                <div class="row" style="gap:4px;align-items:center">
                  <button type="button" class="btn-ghost" data-fd-liking-edit="${lk.id}" aria-label="Edit ${lk.label}">Edit</button>
                  <button type="button" class="btn-ghost" data-fd-liking-rm="${lk.id}" aria-label="Remove ${lk.label}" title="Remove" style="padding:2px 6px">✕</button>
                </div>
              </li>`;
            })}
          </ul>
          ${paginationBar({ page: safePage, totalPages, total: likings.length, attr: "data-fd-lk-page", label: "Boosters pages" })}`
            : html`<p class="meta" style="margin:0">Save small things that lift your mood or help you recover on tough days.</p>`}
      </section>`;
}

/**
 * Deep cross-feature same-day activity across Habits, Tasks, Promises,
 * Discover Library, Reflections, and Plans — every row clickable.
 */
export function sameDayActivityCard(date, activityPage, filter) {
    const vault = getVault();
    const habits = (state.habits || []).filter(h => h && !h.archived && !h.arch && h.log && h.log[date])
        .map(h => ({ group: "plan", icon: planIcon("hab"), label: h.name, badge: "Habit", action: "plan", kind: "hab", id: h.id }));
    const tasks = (state.tasks || []).filter(t => t && (isoDay(t.completedAt) === date || (t.dueDate === date && t.status === "open")))
        .map(t => ({ group: "plan", icon: planIcon("tasks"), label: t.title || "Task", badge: t.status === "completed" ? "Task done" : "Task due", action: "plan", kind: "tasks", id: t.id }));
    const promises = (state.promises || []).filter(p => p && (isoDay(p.keptAt) === date || isoDay(p.createdAt) === date))
        .map(p => ({ group: "plan", icon: planIcon("promises"), label: p.title || "Promise", badge: p.status === "kept" ? "Promise kept" : "Promise", action: "plan", kind: "promises", id: p.id }));
    const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog)
        .filter(it => isoDay(it.addedAt) === date || isoDay(it.updatedAt) === date || (Array.isArray(it.history) && it.history.some(h => isoDay(h.at) === date)))
        .map(it => ({ group: "library", icon: discoverIcon(it.type), label: it.title, badge: catalogTypeMeta(it.type).singular, action: "disc", id: it.id }));
    const reflections = (state.periodReflections || []).filter(r => r && isoDay(r.at || r.createdAt || r.date) === date)
        .map(r => {
            const locked = vault.fieldLocked(r, "text");
            const preview = locked ? "🔒 Locked reflection" : (vault.fieldGet(r, "text", vault.periodReflFieldKey(r, "text")) || "").slice(0, 80);
            return { group: "reflect", icon: "", label: `${r.period || "Daily"} reflection`, sub: preview, badge: "Reflection", action: "none" };
        });
    const plans = (state.periodPlans || []).filter(p => p && isoDay(p.createdAt || p.updatedAt) === date)
        .map(p => ({ group: "reflect", icon: "", label: p.title || "Period plan", badge: `${p.period || "plan"} · ${p.status || "draft"}`, action: "none" }));

    const allItems = [...habits, ...tasks, ...promises, ...catalog, ...reflections, ...plans];
    if (!allItems.length) { return ""; }

    const filtered = filter === "all" ? allItems : allItems.filter(it => it.group === filter);
    const pageSize = 6;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.max(1, Math.min(totalPages, activityPage));
    const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    const tabs = [
        ["all", `All (${allItems.length})`],
        habits.length + tasks.length + promises.length ? ["plan", `Plan (${habits.length + tasks.length + promises.length})`] : null,
        catalog.length ? ["library", `Library (${catalog.length})`] : null,
        reflections.length + plans.length ? ["reflect", `Journal (${reflections.length + plans.length})`] : null,
    ].filter(Boolean);

    return html`
      <section class="los-card pd-card" aria-label="Same-day activity">
        <div class="los-plan-card-head" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
          <span class="meta"><b>Same-day activity</b> (${allItems.length})</span>
          ${tabs.length > 2 ? html`
            <div class="row wrap" role="group" aria-label="Filter same-day activity" style="gap:4px">
              ${tabs.map(([id, lbl]) => html`<button type="button" class="nb chip" data-fd-act-filter="${id}" aria-pressed="${String(filter === id)}">${lbl}</button>`)}
            </div>` : ""}
        </div>
        ${slice.length ? html`
          <ul class="los-list" style="margin:0">
            ${slice.map(it => html`
              <li class="los-list-item mh" style="flex-wrap:wrap;gap:6px">
                <div style="min-width:0;flex:1">
                  ${it.action === "plan" ? html`
                    <button type="button" class="btn-ghost pd-link-btn" data-fd-open-plan="${it.kind}" data-fd-plan-id="${it.id}">
                      ${it.icon}<b>${it.label}</b> →
                    </button>`
                      : it.action === "disc" ? html`
                        <button type="button" class="btn-ghost pd-link-btn" data-disc-detail="${it.id}">
                          ${it.icon}<b>${it.label}</b> →
                        </button>`
                          : html`<div><b>${it.label}</b>${it.sub ? html`<div class="meta" style="margin-top:2px">${it.sub}</div>` : ""}</div>`}
                </div>
                <span class="los-badge">${it.badge}</span>
              </li>`)}
          </ul>
          ${paginationBar({ page: safePage, totalPages, total: filtered.length, attr: "data-fd-act-page", label: "Same-day activity pages" })}`
            : html`<p class="meta" style="margin:0">No items in this category for ${formatDate(date)}.</p>`}
      </section>`;
}

export function moodEntriesByDate() {
    const logs = Array.isArray(state.moodLogs) ? state.moodLogs.filter(e => e && e.date) : [];
    const byDate = new Map();
    for (const entry of logs) {
        if (!byDate.has(entry.date)) { byDate.set(entry.date, entry); }
    }
    return [...byDate.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

export function entryForDate(date) {
    const logs = Array.isArray(state.moodLogs) ? state.moodLogs.filter(e => e && e.date === date) : [];
    return logs.length > 0 ? { ...logs[0], logged: true } : { date, mood: 3, energy: 3, tags: [], note: "", checkIns: [], logged: false };
}

export function siblingStep(sortedEntries, date) {
    const dates = sortedEntries.map(e => e.date);
    if (dates.length < 2) { return null; }
    const idx = dates.indexOf(date);
    if (idx < 0) { return null; }
    return { index: idx, total: dates.length, prevDate: idx > 0 ? dates[idx - 1] : "", nextDate: idx < dates.length - 1 ? dates[idx + 1] : "" };
}

export function fmtCheckInTime(raw) {
    if (!raw) { return ""; }
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : String(raw);
}

export function readMoodNote(entry) {
    const vault = getVault();
    if (vault.fieldLocked(entry, "note")) { return { locked: true, text: "" }; }
    const text = vault.fieldGet(entry, "note", vault.moodNoteKey(entry));
    return { locked: false, text: typeof text === "string" ? text : (typeof entry.note === "string" ? entry.note : "") };
}

export const isRoughDay = date => Boolean(state.rough && state.rough[date]);
export const isRestDay = date => Boolean(state.rest && state.rest[date]);

export function initFeelingDraft(date, entry) {
    return {
        date,
        mood: Math.max(1, Math.min(5, Number(entry.mood) || 3)),
        energy: Math.max(1, Math.min(5, Number(entry.energy) || Number(entry.mood) || 3)),
        tags: Array.isArray(entry.tags) ? [...entry.tags.filter(Boolean)] : [],
    };
}

export function isFeelingDraftDirty(draft, entry) {
    if (!entry.logged) { return true; }
    const savedMood = Math.max(1, Math.min(5, Number(entry.mood) || 3));
    const savedEnergy = Math.max(1, Math.min(5, Number(entry.energy) || savedMood));
    const savedTags = [...new Set((Array.isArray(entry.tags) ? entry.tags : []).filter(Boolean))].sort().join(",");
    const draftTags = [...new Set((draft.tags || []).filter(Boolean))].sort().join(",");
    return draft.mood !== savedMood || draft.energy !== savedEnergy || draftTags !== savedTags;
}

/**
 * Shared draft-based Feeling check-in form used by both the homepage dialog
 * modal and the Feeling Details page.
 */
export function feelingCheckInForm(date, entry, draft, { compact = false, showCancel = false } = {}) {
    const dirty = isFeelingDraftDirty(draft, entry);
    const tagSet = new Set(draft.tags || []);
    const activeShock = (draft.tags || []).find(t => SHOCK_TAGS.includes(t)) || "none";
    const customTags = (draft.tags || []).filter(t => !SHOCK_TAGS.includes(t) && !ENV_EMOTION_TAGS.some(([k]) => k === t));
    const statusText = !entry.logged ? "Select your options, then tap Log feeling" : (dirty ? "Unsaved changes" : "Saved");
    const inner = html`
        <div class="los-plan-card-head" style="margin-bottom:8px">
          ${compact
              ? html`<span class="los-badge${dirty ? " los-badge-active" : ""}">${entry.logged ? (dirty ? "Unsaved" : "Saved") : "Draft"}</span>`
              : html`<span class="meta"><b>${entry.logged ? "How you felt" : "Log how you felt"}</b></span>`}
          ${compact
              ? html`<button type="button" class="btn-ghost" data-feeling-detail="${date}" aria-label="Open feeling details">Details →</button>`
              : html`<span class="los-badge${dirty ? " los-badge-active" : ""}">${entry.logged ? (dirty ? "Unsaved" : "Saved") : "Draft"}</span>`}
        </div>
        <div class="los-mood-grid" role="group" aria-label="Rate mood for ${formatDate(date)}">
          ${[1, 2, 3, 4, 5].map(n => html`
            <button type="button" class="btn los-mood-btn${draft.mood === n ? " primary" : ""}" data-fd-mood="${n}" data-fd-date="${date}" aria-pressed="${String(draft.mood === n)}">
              <span class="los-mood-emoji">${MOOD_EMOJIS[n]}</span>
              <span>${MOOD_LABELS[n]}</span>
            </button>`)}
        </div>
        <div class="row wrap" style="gap:10px;align-items:center;margin-top:10px">
          <div class="row" style="gap:6px;align-items:center">
            <label for="fd-energy" class="meta">Energy:</label>
            <select id="fd-energy" data-fd-energy="${date}" aria-label="Energy level">
              ${[1, 2, 3, 4, 5].map(n => html`<option value="${n}"${draft.energy === n ? " selected" : ""}>${n} · ${ENERGY_LABELS[n]}</option>`)}
            </select>
          </div>
          <div class="row" style="gap:6px;align-items:center">
            <label for="fd-shock" class="meta">Context:</label>
            <select id="fd-shock" data-fd-shock="${date}" aria-label="Day context">
              ${SHOCK_OPTIONS.map(([val, lbl]) => html`<option value="${val}"${activeShock === val ? " selected" : ""}>${lbl}</option>`)}
            </select>
          </div>
        </div>
        <div class="row wrap" style="gap:6px;margin-top:10px" role="group" aria-label="Environment and feeling tags">
          ${ENV_EMOTION_TAGS.map(([tag, lbl]) => { const blockedBy = blockedByOppositeTag(draft.tags || [], tag); return html`
            <button type="button" class="nb chip" data-fd-envtag="${tag}" data-fd-date="${date}" aria-pressed="${String(tagSet.has(tag))}"${blockedBy ? html` disabled title="Unselect ${blockedBy} first"` : ""}>${lbl}</button>`; })}
        </div>
        <form id="fd-tag-form" class="row wrap" data-fd-date="${date}" style="gap:6px;margin-top:10px">
          <input name="tag" maxlength="24" placeholder="Add custom tag (e.g. walk, family, focus)" aria-label="Add custom feeling tag" style="flex:1;min-width:160px">
          <button type="submit" class="nb chip">+ Tag</button>
        </form>
        ${customTags.length ? html`
          <div class="disc-tags" style="margin-top:8px">
            ${customTags.map(t => html`
              <span class="row" style="gap:2px;align-items:center">
                <button type="button" class="nb chip" data-tag-open="${t}">#${t}</button>
                <button type="button" class="btn-ghost" data-fd-tag-rm="${t}" data-fd-date="${date}" aria-label="Remove tag ${t}" style="padding:2px 4px">×</button>
              </span>`)}
          </div>` : ""}
        <div class="row wrap" style="gap:8px;justify-content:space-between;align-items:center;margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">
          <span class="meta">${statusText}</span>
          <div class="row wrap" style="gap:6px">
            ${showCancel ? html`<button type="button" class="nb" data-fd-edit-cancel="${date}">Cancel</button>` : ""}
            ${entry.logged && dirty ? html`<button type="button" class="nb" data-fd-draft-reset="${date}">Reset</button>` : ""}
            <button type="button" class="btn primary" data-fd-draft-save="${date}"${entry.logged && !dirty ? " disabled" : ""}>${entry.logged ? "Save changes" : "Log feeling"}</button>
          </div>
        </div>`;
    if (compact) {
        return html`<div class="fd-checkin-form" aria-label="Mood and context">${inner}</div>`;
    }
    return html`
      <section class="los-card pd-card" aria-label="Mood and context">
        ${inner}
      </section>`;
}
