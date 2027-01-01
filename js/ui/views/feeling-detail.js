import { ui } from "#domain/state.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { TODAY, formatDate } from "#domain/time-math.js";

import { bottomPager } from "#ui/kit/bottom-pager.js";
import { navigateTo } from "#ui/kit/nav.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { html } from "#ui/kit/template.js";
import { render } from "#ui/kit/ui-kit.js";
import {
  ENERGY_LABELS, MOOD_EMOJIS, MOOD_LABELS, SHOCK_OPTIONS, SHOCK_TAGS,
  comfortLikingsCard, entryForDate, feelingCheckInForm, fmtCheckInTime, isRestDay, isRoughDay,
  initFeelingDraft, moodEntriesByDate, moodTrendSvg,
  readMoodNote as readNote, sameDayActivityCard, siblingStep, suggestedComfortCard,
  suggestedTechniquesMiniCard, weekStripCard,
} from "./feeling-detail-sections.js";
import {
  closeFeelingCheckInDialog, getFeelingDialogDraft, isFeelingCheckInDialogOpen, refreshFeelingCheckInDialog,
} from "./mood-card.js";
import { registerFeelingDetailActions } from "./feeling-detail-actions.js";

/* feeling-detail.js: Level-3 Entity Detail Page for daily mood/feeling check-ins.
   Follows the .los-section-header + .pd-grid + .pd-side pattern from plan-detail.js,
   discover-detail.js, and tag-detail.js, with deep cross-feature integration. */

const DETAIL_PAGE_SIZE = 6;

const fdUi = {
  editingFeelingDate: "",
  editingNoteDate: "",
  showLikingForm: false,
  editingLikingId: "",
  suggestionIdx: 0,
  suggestionDismissed: false,
  daysFilter: "all",
  activityFilter: "all",
  checkInPage: 1,
  activityPage: 1,
  daysPage: 1,
  likingsPage: 1,
  draft: null,
};

const getDraft = (date, entry) => (!fdUi.draft || fdUi.draft.date !== date ? (fdUi.draft = initFeelingDraft(date, entry)) : fdUi.draft);
const getActiveDraft = (date, entry) => (isFeelingCheckInDialogOpen() ? getFeelingDialogDraft(date, entry) : getDraft(date, entry));
const refreshActiveForm = () => { if (isFeelingCheckInDialogOpen()) { refreshFeelingCheckInDialog(); } else { render(); } };


function headerMetaParts(isToday, entry, moodVal, energyVal, checkInCount, vm) {
  const avg = vm.moodSummary?.avgMood;
  const delta = entry.logged && avg != null ? Number((moodVal - avg).toFixed(1)) : null;
  return [
    isToday ? "Today" : "",
    entry.logged ? `Mood ${moodVal}/5` : "Not logged yet",
    entry.logged ? `Energy ${energyVal}/5` : "",
    delta != null && delta !== 0 ? `${delta > 0 ? "+" : ""}${delta} vs 7d avg` : "",
    checkInCount ? `${checkInCount} check-in${checkInCount === 1 ? "" : "s"}` : "",
    isToday && vm.schedule.mode !== "normal" ? `${vm.schedule.mode} · ${vm.schedule.factor}x` : "",
  ].filter(Boolean);
}

function headerOverflow(date, isToday, rough, rest) {
  return [
    !isToday ? { label: "Jump to Today", attr: "data-feeling-detail", value: TODAY() } : null,
    { label: "Copy day summary", attr: "data-fd-copy", value: date },
    isToday ? { label: rough ? "Clear rough day" : "Mark rough day", attr: "data-fd-rough-toggle", value: rough ? "0" : "1" } : null,
    isToday ? { label: rest ? "Undo rest day" : "Take rest day", attr: "data-fd-rest-toggle", value: rest ? "0" : "1" } : null,
    { label: "Open Coach", attr: "data-view", value: "guide" },
  ].filter(Boolean);
}

function detailHeader(date, entry, sortedEntries, vm) {
  const moodVal = Math.max(1, Math.min(5, Number(entry.mood) || 3));
  const energyVal = Math.max(1, Math.min(5, Number(entry.energy) || moodVal));
  const tags = Array.isArray(entry.tags) ? entry.tags.filter(Boolean) : [];
  const shockTag = tags.find(t => SHOCK_TAGS.includes(t)) || "none";
  const shockLabel = (SHOCK_OPTIONS.find(([v]) => v === shockTag) || ["none", "Normal day"])[1];
  const checkInCount = Array.isArray(entry.checkIns) && entry.checkIns.length > 0 ? entry.checkIns.length : (entry.at ? 1 : 0);
  const step = siblingStep(sortedEntries, date);
  const isToday = date === TODAY();
  const rough = isRoughDay(date);
  const rest = isRestDay(date);
  const metaParts = headerMetaParts(isToday, entry, moodVal, energyVal, checkInCount, vm);
  const overflowItems = headerOverflow(date, isToday, rough, rest);
  const stepper = step ? html`
      <div class="mp-stepper" role="group" aria-label="Navigate feeling days">
        <button type="button" class="btn-ghost" data-feeling-detail="${step.prevDate}"${step.prevDate ? "" : " disabled"} aria-label="Newer day" title="Newer day">‹</button>
        <span class="meta mp-tabular" style="padding:0 2px;white-space:nowrap">${step.index + 1}/${step.total}</span>
        <button type="button" class="btn-ghost" data-feeling-detail="${step.nextDate}"${step.nextDate ? "" : " disabled"} aria-label="Older day" title="Older day">›</button>
      </div>` : "";
  return html`
      <div class="los-card los-section-header" style="min-width:0;max-width:100%">
        <div class="los-sh-top" style="flex-wrap:wrap;gap:6px">
          <button type="button" class="btn-ghost" data-feeling-back="1" aria-label="Back">← Back</button>
          <div class="row wrap" style="gap:6px;align-items:center">
            ${stepper}
            <span class="los-badge los-badge-active">${MOOD_EMOJIS[moodVal]} ${MOOD_LABELS[moodVal]}</span>
            ${shockTag !== "none" ? html`<span class="los-badge">${shockLabel}</span>` : ""}
            ${rough ? html`<span class="los-badge">Rough day</span>` : ""}
            ${rest ? html`<span class="los-badge">Rest day</span>` : ""}
            ${overflowMenu({ label: "More options for this day", items: overflowItems })}
          </div>
        </div>
        <h2 class="los-sh-title has-icon" style="min-width:0;overflow-wrap:anywhere">
          <span class="los-icon-badge" aria-hidden="true">${MOOD_EMOJIS[moodVal]}</span>
          <span>${formatDate(date)}</span>
        </h2>
        <p class="meta" style="margin:0">${metaParts.join(" · ")}</p>
      </div>`;
}

function feelingSummaryCard(date, entry) {
  const moodVal = Math.max(1, Math.min(5, Number(entry.mood) || 3));
  const energyVal = Math.max(1, Math.min(5, Number(entry.energy) || moodVal));
  const tags = Array.isArray(entry.tags) ? entry.tags.filter(Boolean) : [];
  const shockTag = tags.find(t => SHOCK_TAGS.includes(t)) || "none";
  const shockLabel = (SHOCK_OPTIONS.find(([v]) => v === shockTag) || ["none", "Normal day"])[1];
  return html`
      <section class="los-card pd-card" aria-label="Mood and context summary">
        <div class="los-plan-card-head" style="margin-bottom:8px">
          <span class="meta"><b>How you felt</b></span>
          <button type="button" class="btn-ghost" data-fd-edit-toggle="${date}">Edit</button>
        </div>
        <div class="row wrap" style="gap:10px;align-items:center">
          <span style="font-size:20px;line-height:1" aria-hidden="true">${MOOD_EMOJIS[moodVal]}</span>
          <b style="font-size:16px">${MOOD_LABELS[moodVal]}</b>
          <span class="los-badge">Energy: ${ENERGY_LABELS[energyVal]} (${energyVal}/5)</span>
          ${shockTag !== "none" ? html`<span class="los-badge">${shockLabel}</span>` : ""}
        </div>
        ${tags.length ? html`
          <div class="disc-tags" style="margin-top:10px">
            ${tags.map(t => html`<button type="button" class="nb chip" data-tag-open="${t}">#${t}</button>`)}
          </div>` : ""}
      </section>`;
}

function checkInControlsCard(date, entry) {
  if (entry.logged && fdUi.editingFeelingDate !== date) {
    return feelingSummaryCard(date, entry);
  }
  const draft = getDraft(date, entry);
  return feelingCheckInForm(date, entry, draft, { compact: false, showCancel: entry.logged });
}

function noteCard(date, entry) {
  const { locked, text } = readNote(entry);
  const editing = fdUi.editingNoteDate === date;
  return html`
      <section class="los-card pd-card" aria-label="Daily feeling note">
        <div class="los-plan-card-head" style="margin-bottom:8px">
          <span class="meta"><b>Note &amp; reflection</b></span>
          <div class="row wrap" style="gap:6px">
            ${!locked && text ? html`<button type="button" class="btn-ghost" data-fd-to-reflection="${date}" title="Save this note into Reflect &amp; Plan">→ Reflection</button>` : ""}
            ${!locked ? html`<button type="button" class="btn-ghost" data-fd-note-toggle="${date}">${editing ? "Cancel" : (text ? "Edit" : "+ Add note")}</button>` : ""}
          </div>
        </div>
        ${locked
      ? html`<p class="meta" style="margin:0">🔒 Locked — unlock the Vault to read or edit private mood notes.</p>`
      : editing
        ? html`
                  <form id="fd-note-form" class="reflection-form" data-fd-date="${date}">
                    <textarea name="note" rows="3" maxlength="600" placeholder="What shaped how you felt on this day?" aria-label="Daily feeling note">${text}</textarea>
                    <div class="row wrap" style="gap:6px;justify-content:flex-end">
                      <button type="button" class="nb" data-fd-note-toggle="${date}">Cancel</button>
                      <button type="submit" class="btn primary">Save note</button>
                    </div>
                  </form>`
        : text
          ? html`<p style="margin:0;white-space:pre-wrap;overflow-wrap:anywhere">${text}</p>`
          : html`<p class="meta" style="margin:0">No note saved for this day yet.</p>`}
      </section>`;
}

function checkInsCard(entry) {
  const list = Array.isArray(entry.checkIns) ? [...entry.checkIns].reverse() : [];
  const totalPages = Math.max(1, Math.ceil(list.length / DETAIL_PAGE_SIZE));
  fdUi.checkInPage = Math.max(1, Math.min(totalPages, fdUi.checkInPage));
  const slice = list.slice((fdUi.checkInPage - 1) * DETAIL_PAGE_SIZE, fdUi.checkInPage * DETAIL_PAGE_SIZE);
  return html`
      <section class="los-card pd-card" aria-label="Check-in history">
        <div class="los-plan-card-head" style="margin-bottom:8px">
          <span class="meta"><b>Check-in log</b> (${list.length})</span>
        </div>
        ${list.length ? html`
          <ul class="los-list" style="margin:0">
            ${slice.map(ci => {
    const m = Math.max(1, Math.min(5, Number(ci.mood) || 3));
    const e = Math.max(1, Math.min(5, Number(ci.energy) || m));
    const ciTags = Array.isArray(ci.tags) ? ci.tags.filter(Boolean) : [];
    return html`
                  <li class="los-list-item home-mood-item" style="flex-wrap:wrap;gap:6px">
                    <div class="home-mood-item-main">
                      <span class="home-mood-item-emoji" aria-hidden="true">${MOOD_EMOJIS[m]}</span>
                      <b>${MOOD_LABELS[m]}</b>
                      <span class="los-badge">Energy ${e}/5</span>
                      ${ciTags.map(t => html`<button type="button" class="nb chip" data-tag-open="${t}">#${t}</button>`)}
                    </div>
                    <span class="home-mood-item-time">${fmtCheckInTime(ci.at)}</span>
                  </li>`;
  })}
          </ul>
          ${paginationBar({ page: fdUi.checkInPage, totalPages, total: list.length, attr: "data-fd-ci-page", label: "Check-in pages" })}`
      : html`<p class="meta" style="margin:0">Each time you save above, a timestamped check-in is recorded here.</p>`}
      </section>`;
}

function trendGlanceCard(date, moodVal, energyVal, sortedEntries, vm) {
  const avgMood = vm.moodSummary?.avgMood;
  const avgEnergy = vm.moodSummary?.avgEnergy;
  const isToday = date === TODAY();
  return html`
      <section class="los-card pd-card" aria-label="Trend and summary">
        <span class="meta" style="display:block;margin-bottom:4px"><b>Trend &amp; glance</b></span>
        ${moodTrendSvg(sortedEntries, date)}
        <div style="margin:6px 0 8px;display:flex;flex-direction:column;gap:6px">
          <div class="rt-mini-bar" role="img" aria-label="Mood ${moodVal} of 5">
            <span class="rt-seg rt-seg-fixed" style="width:${Math.round((moodVal / 5) * 100)}%"></span>
            <span class="rt-seg rt-seg-free" style="width:${Math.max(0, 100 - Math.round((moodVal / 5) * 100))}%"></span>
          </div>
          <div class="rt-mini-bar" role="img" aria-label="Energy ${energyVal} of 5">
            <span class="rt-seg rt-seg-flex" style="width:${Math.round((energyVal / 5) * 100)}%"></span>
            <span class="rt-seg rt-seg-free" style="width:${Math.max(0, 100 - Math.round((energyVal / 5) * 100))}%"></span>
          </div>
        </div>
        <div class="rt-cat-grid">
          <div class="rt-cat-chip"><span class="rt-cat-left">Mood</span><span class="rt-cat-val">${MOOD_EMOJIS[moodVal]} ${moodVal}/5</span></div>
          <div class="rt-cat-chip"><span class="rt-cat-left">Energy</span><span class="rt-cat-val">${energyVal}/5</span></div>
          ${avgMood != null ? html`<div class="rt-cat-chip"><span class="rt-cat-left">7d mood</span><span class="rt-cat-val">${avgMood}/5</span></div>` : ""}
          ${avgEnergy != null ? html`<div class="rt-cat-chip"><span class="rt-cat-left">7d energy</span><span class="rt-cat-val">${avgEnergy}/5</span></div>` : ""}
          ${vm.moodSummary?.lowDays ? html`<div class="rt-cat-chip"><span class="rt-cat-left">Low (7d)</span><span class="rt-cat-val">${vm.moodSummary.lowDays}</span></div>` : ""}
          ${isToday ? html`<div class="rt-cat-chip"><span class="rt-cat-left">Schedule</span><span class="rt-cat-val">${vm.schedule.mode} · ${vm.schedule.factor}x</span></div>` : ""}
        </div>
      </section>`;
}

function loggedDayRow(d, date) {
  const m = Math.max(1, Math.min(5, Number(d.mood) || 3));
  const e = Math.max(1, Math.min(5, Number(d.energy) || m));
  const dTags = Array.isArray(d.tags) ? d.tags.filter(Boolean) : [];
  const dShock = dTags.find(t => SHOCK_TAGS.includes(t)) || "none";
  const dShockLabel = (SHOCK_OPTIONS.find(([v]) => v === dShock) || ["none", ""])[1];
  const ciCount = Array.isArray(d.checkIns) && d.checkIns.length > 0 ? d.checkIns.length : (d.at ? 1 : 0);
  const noteState = readNote(d);
  const hasNote = Boolean(noteState.locked || noteState.text);
  const active = d.date === date;
  const subParts = [`${MOOD_LABELS[m]} · Energy ${e}/5`, ciCount > 1 ? `${ciCount} check-ins` : ""].filter(Boolean);
  const noteLbl = noteState.locked ? "Locked note" : "Has note";
  return html`
      <li class="los-list-item" style="gap:6px;align-items:flex-start;flex-direction:column">
        <div class="mh" style="width:100%;gap:6px">
          <button type="button" class="btn-ghost pd-link-btn${active ? " on" : ""}" data-feeling-detail="${d.date}"${active ? ' aria-current="date"' : ""} style="min-width:0">
            <span aria-hidden="true">${MOOD_EMOJIS[m]}</span><b>${d.date === TODAY() ? "Today" : formatDate(d.date)}</b>
          </button>
          <div class="row" style="gap:4px;align-items:center;flex-shrink:0">
            ${hasNote ? html`<span class="meta" aria-label="${noteLbl}" title="${noteLbl}">${noteState.locked ? "🔒" : "📝"}</span>` : ""}
            <span class="los-badge${active ? " los-badge-active" : ""}">${m}/5</span>
          </div>
        </div>
        <div class="row wrap" style="gap:6px;align-items:center;padding-left:2px">
          <span class="meta" style="font-size:11px;margin:0">${subParts.join(" · ")}</span>
          ${dShock !== "none" ? html`<span class="los-badge">${dShockLabel}</span>` : ""}
        </div>
      </li>`;
}

function loggedDaysCard(date, sortedEntries) {
  if (!sortedEntries.length) { return ""; }
  const f = fdUi.daysFilter;
  const filteredDays = sortedEntries.filter(d => {
    if (f === "low") { return Number(d.mood) <= 2; }
    if (f === "good") { return Number(d.mood) >= 4; }
    if (f === "shock") { return (d.tags || []).some(t => SHOCK_TAGS.includes(t)); }
    return true;
  });
  const totalDaysPages = Math.max(1, Math.ceil(filteredDays.length / DETAIL_PAGE_SIZE));
  fdUi.daysPage = Math.max(1, Math.min(totalDaysPages, fdUi.daysPage));
  const daysSlice = filteredDays.slice((fdUi.daysPage - 1) * DETAIL_PAGE_SIZE, fdUi.daysPage * DETAIL_PAGE_SIZE);
  return html`
      <section class="los-card pd-card" aria-label="Recent logged days">
        <span class="meta" style="display:block;margin-bottom:6px"><b>Logged days</b> (${filteredDays.length}/${sortedEntries.length})</span>
        <div class="row wrap" role="group" aria-label="Filter logged days" style="gap:4px;margin-bottom:8px">
          ${[["all", "All"], ["low", "Low"], ["good", "Good"], ["shock", "Context"]].map(([id, lbl]) =>
    html`<button type="button" class="nb chip" data-fd-days-filter="${id}" aria-pressed="${String(f === id)}">${lbl}</button>`)}
        </div>
        ${daysSlice.length ? html`
          <ul class="los-list" style="margin:0">${daysSlice.map(d => loggedDayRow(d, date))}</ul>
          ${paginationBar({ page: fdUi.daysPage, totalPages: totalDaysPages, total: filteredDays.length, attr: "data-fd-days-page", label: "Logged days pages" })}`
      : html`<p class="meta" style="margin:0">No logged days match this filter.</p>`}
      </section>`;
}

function sidebarCards(date, entry, sortedEntries, vm) {
  const moodVal = Math.max(1, Math.min(5, Number(entry.mood) || 3));
  const energyVal = Math.max(1, Math.min(5, Number(entry.energy) || moodVal));
  const tags = Array.isArray(entry.tags) ? entry.tags.filter(Boolean) : [];
  return html`
      <aside class="pd-side">
        ${trendGlanceCard(date, moodVal, energyVal, sortedEntries, vm)}
        ${tags.length ? html`
          <section class="los-card pd-card" aria-label="Tags for this day">
            <span class="meta" style="display:block;margin-bottom:8px"><b>Tags</b></span>
            <div class="disc-tags">${tags.map(t => html`<button type="button" class="nb chip" data-tag-open="${t}">#${t}</button>`)}</div>
          </section>` : ""}
        ${loggedDaysCard(date, sortedEntries)}
      </aside>`;
}

export function feelingDetailView(rawDate) {
  const date = rawDate || TODAY();
  const sortedEntries = moodEntriesByDate();
  const entry = entryForDate(date);
  const isEditing = !entry.logged || fdUi.editingFeelingDate === date;
  const draft = isEditing ? getDraft(date, entry) : null;
  const activeMood = isEditing ? draft.mood : Math.max(1, Math.min(5, Number(entry.mood) || 3));
  const activeTags = isEditing
    ? (Array.isArray(draft.tags) ? draft.tags : [])
    : (Array.isArray(entry.tags) ? entry.tags.filter(Boolean) : []);
  const vm = buildLifeOsViewModel(date);
  const step = siblingStep(sortedEntries, date);
  const pager = step ? bottomPager({
    prevLabel: step.prevDate ? `‹ ${formatDate(step.prevDate)}` : "",
    nextLabel: step.nextDate ? `${formatDate(step.nextDate)} ›` : "",
    prevAttr: "data-feeling-detail",
    nextAttr: "data-feeling-detail",
    prevVal: step.prevDate,
    nextVal: step.nextDate,
    label: `${step.index + 1} / ${step.total}`,
  }) : "";
  return html`
      <div class="los-section-header" data-fd-swipe="1" style="min-width:0">
        ${detailHeader(date, entry, sortedEntries, vm)}
        ${weekStripCard(sortedEntries, date)}
        <div class="pd-grid">
          <div class="pd-main">
            ${checkInControlsCard(date, entry)}
            ${suggestedComfortCard(activeMood, activeTags, { index: fdUi.suggestionIdx, dismissed: fdUi.suggestionDismissed })}
            ${noteCard(date, entry)}
            ${checkInsCard(entry)}
            ${suggestedTechniquesMiniCard(vm, activeMood)}
            ${comfortLikingsCard(fdUi.likingsPage, fdUi.showLikingForm, activeMood, activeTags, fdUi.editingLikingId)}
            ${sameDayActivityCard(date, fdUi.activityPage, fdUi.activityFilter)}
          </div>
          ${sidebarCards(date, entry, sortedEntries, vm)}
        </div>
        ${pager}
      </div>`;
}

function resetSuggestionState() {
  fdUi.suggestionIdx = 0;
  fdUi.suggestionDismissed = false;
}

function openFeeling(date) {
  const target = date || TODAY();
  if (isFeelingCheckInDialogOpen()) {
    closeFeelingCheckInDialog({ renderAfter: false });
  }
  if (ui.feelingDetailDate !== target) {
    fdUi.editingFeelingDate = "";
    fdUi.editingNoteDate = "";
    fdUi.editingLikingId = "";
    fdUi.showLikingForm = false;
    fdUi.draft = null;
    fdUi.checkInPage = 1;
    fdUi.activityPage = 1;
    resetSuggestionState();
  }
  ui.feelingDetailDate = target;
  ui.tagDetail = "";
  ui.discoverDetailId = "";
  navigateTo("home");
}

registerFeelingDetailActions({
  fdUi, openFeeling, getDraft, getActiveDraft, refreshActiveForm, resetSuggestionState,
});
