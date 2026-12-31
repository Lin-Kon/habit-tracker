/* feeling-detail-actions.js: event handlers for the daily feeling/mood detail view. */
import { state, ui } from "#domain/state.js";
import { blockedByOppositeTag, matchLikingsForFeeling, toggleEnvTag } from "#domain/mood.js";
import { TODAY, formatDate } from "#domain/time-math.js";
import { dispatch } from "#application/dispatcher.js";
import { clearRoughDay, setRoughDay, takeRestDay, undoRestDay } from "#application/home-commands.js";

import { pulseConfirm } from "#ui/kit/celebrate.js";
import { navigateTo } from "#ui/kit/nav.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import {
  MOOD_EMOJIS, MOOD_LABELS, SHOCK_TAGS, STRESS_TAGS,
  entryForDate, formatLikingPrompt, initFeelingDraft, moodEntriesByDate,
  parseMoodPreset, readMoodNote as readNote, siblingStep,
} from "./feeling-detail-sections.js";
import {
  closeFeelingCheckInDialog, dismissFeelingDialogSuggestion,
  isFeelingCheckInDialogOpen, nextFeelingDialogSuggestion,
  refreshFeelingCheckInDialog, resetFeelingDialogDraft,
} from "./mood-card.js";

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg, false, { tone: "ok", duration: 1800 }); }
  } else if (res && res.error) {
    toast(res.error, false, { tone: "err" });
  }
}

export function registerFeelingDetailActions({
  fdUi, openFeeling, getDraft, getActiveDraft, refreshActiveForm, resetSuggestionState,
}) {
  onAction("data-feeling-detail", el => { const d = el.dataset.feelingDetail; if (d) { openFeeling(d); } });
  onAction("data-feeling-back", () => {
    ui.feelingDetailDate = "";
    fdUi.editingFeelingDate = "";
    fdUi.editingNoteDate = "";
    fdUi.editingLikingId = "";
    fdUi.showLikingForm = false;
    fdUi.draft = null;
    resetSuggestionState();
    navigateTo("home");
  });

  onAction("data-fd-edit-toggle", el => {
    const d = el.dataset.fdEditToggle || TODAY();
    if (fdUi.editingFeelingDate === d) {
      fdUi.editingFeelingDate = "";
      fdUi.draft = null;
      resetSuggestionState();
    } else {
      fdUi.editingFeelingDate = d;
      fdUi.draft = initFeelingDraft(d, entryForDate(d));
    }
    render();
  });
  onAction("data-fd-edit-cancel", () => {
    if (isFeelingCheckInDialogOpen()) { closeFeelingCheckInDialog(); return; }
    fdUi.editingFeelingDate = "";
    fdUi.draft = null;
    resetSuggestionState();
    render();
  });

  onAction("data-fd-mood", el => { const d = el.dataset.fdDate || TODAY(); getActiveDraft(d, entryForDate(d)).mood = Math.max(1, Math.min(5, Number(el.dataset.fdMood) || 3)); refreshActiveForm(); });
  onChange("data-fd-energy", el => { const d = el.dataset.fdEnergy || TODAY(); getActiveDraft(d, entryForDate(d)).energy = Math.max(1, Math.min(5, Number(el.value) || 3)); refreshActiveForm(); });
  onChange("data-fd-shock", el => { const d = el.dataset.fdShock || TODAY(), s = el.value || "none", dr = getActiveDraft(d, entryForDate(d)), p = (dr.tags || []).filter(t => !SHOCK_TAGS.includes(t)); dr.tags = s !== "none" ? [s, ...p] : p; refreshActiveForm(); });
  onAction("data-fd-envtag", el => { const tag = el.dataset.fdEnvtag, d = el.dataset.fdDate || TODAY(); if (!tag) { return; } const dr = getActiveDraft(d, entryForDate(d)); if (blockedByOppositeTag(dr.tags, tag)) { return; } dr.tags = toggleEnvTag(dr.tags, tag); refreshActiveForm(); });
  onSubmit("fd-tag-form", form => { const d = form.dataset.fdDate || TODAY(), raw = String(new FormData(form).get("tag") || "").trim().toLowerCase().replace(/^#+/, ""); if (!raw) { return; } const dr = getActiveDraft(d, entryForDate(d)); if (!(dr.tags || []).includes(raw)) { dr.tags = toggleEnvTag(dr.tags, raw); } form.reset(); refreshActiveForm(); });
  onAction("data-fd-tag-rm", el => { const tag = el.dataset.fdTagRm, d = el.dataset.fdDate || TODAY(); if (!tag) { return; } const dr = getActiveDraft(d, entryForDate(d)); dr.tags = (dr.tags || []).filter(t => t !== tag); refreshActiveForm(); });

  onAction("data-fd-draft-reset", () => {
    if (isFeelingCheckInDialogOpen()) { resetFeelingDialogDraft(); refreshFeelingCheckInDialog(); return; }
    fdUi.draft = null;
    resetSuggestionState();
    render();
  });

  onAction("data-fd-draft-save", el => {
    const date = el.dataset.fdDraftSave || TODAY();
    const entry = entryForDate(date);
    const fromDialog = isFeelingCheckInDialogOpen();
    const draft = getActiveDraft(date, entry);
    const savedMood = draft.mood;
    const savedTags = [...draft.tags];
    const res = dispatch("mood/log", { date, mood: savedMood, energy: draft.energy, tags: savedTags, recordCheckIn: true });
    if (res && res.ok) {
      fdUi.draft = null;
      fdUi.editingFeelingDate = "";
      fdUi.checkInPage = 1;
      resetSuggestionState();
      if (fromDialog) { closeFeelingCheckInDialog({ renderAfter: false }); }
      pulseConfirm(el);
      const needsComfort = savedMood <= 2 || savedTags.some(t => STRESS_TAGS.includes(String(t || "").trim().toLowerCase()));
      const top = needsComfort ? matchLikingsForFeeling(state.likings, { mood: savedMood, tags: savedTags })[0] : null;
      if (top) {
        toast(formatLikingPrompt(top, savedMood), false, { tone: "info", duration: 4200 });
        render();
        return;
      }
    }
    reportResult(res, entry.logged ? "Feeling log updated" : `${MOOD_EMOJIS[savedMood]} Feeling logged`);
    if (res && res.ok) { render(); }
  });

  onAction("data-fd-note-toggle", el => { const d = el.dataset.fdNoteToggle || TODAY(); fdUi.editingNoteDate = fdUi.editingNoteDate === d ? "" : d; render(); });
  onSubmit("fd-note-form", form => {
    const date = form.dataset.fdDate || TODAY();
    const draft = getDraft(date, entryForDate(date));
    const note = String(new FormData(form).get("note") || "").trim();
    const res = dispatch("mood/log", { date, mood: draft.mood, energy: draft.energy, tags: [...draft.tags], note, recordCheckIn: false });
    if (res && res.ok) { fdUi.editingNoteDate = ""; reportResult(res, "Feeling note saved"); render(); } else { reportResult(res); }
  });

  onAction("data-fd-to-reflection", async el => {
    const date = el.dataset.fdToReflection || TODAY();
    const { text } = readNote(entryForDate(date));
    if (!text) { return; }
    const res = await dispatch("reflections/createPeriod", { period: "daily", text });
    reportResult(res, "Saved to Reflections.");
  });

  onAction("data-fd-liking-toggle", () => {
    const isOpen = Boolean(fdUi.showLikingForm || fdUi.editingLikingId);
    fdUi.showLikingForm = !isOpen;
    fdUi.editingLikingId = "";
    render();
  });
  onAction("data-fd-liking-edit", el => {
    const id = el.dataset.fdLikingEdit || "";
    if (!id) { return; }
    fdUi.editingLikingId = id;
    fdUi.showLikingForm = true;
    render();
  });
  onSubmit("fd-liking-form", form => {
    const fd = new FormData(form);
    const id = String(fd.get("id") || "").trim() || undefined;
    const moodPreset = String(fd.get("moodPreset") || "any");
    const tags = String(fd.get("tags") || "").split(",").map(t => t.trim().toLowerCase().replace(/^#+/, "")).filter(Boolean);
    const prompt = String(fd.get("prompt") || "").trim();
    const res = dispatch("likings/add", {
      id,
      label: String(fd.get("label") || "").trim(),
      category: String(fd.get("category") || "general"),
      weight: Number(fd.get("weight")) || 4,
      moods: parseMoodPreset(moodPreset),
      tags,
      prompt,
    });
    if (res && res.ok) {
      fdUi.showLikingForm = false;
      fdUi.editingLikingId = "";
      fdUi.likingsPage = 1;
      resetSuggestionState();
      form.reset();
    }
    reportResult(res, id ? "Comfort booster updated" : "Comfort booster saved");
  });
  onAction("data-fd-liking-rm", el => {
    const id = el.dataset.fdLikingRm;
    if (!id) { return; }
    if (fdUi.editingLikingId === id) { fdUi.editingLikingId = ""; fdUi.showLikingForm = false; }
    reportResult(dispatch("likings/remove", { id }), "Removed");
  });

  onAction("data-fd-lk-done", el => {
    const id = el.dataset.fdLkDone;
    if (!id) { return; }
    const res = dispatch("likings/helped", { id });
    if (res && res.ok) { pulseConfirm(el); }
    reportResult(res, "Take care — glad you're doing this");
  });
  onAction("data-fd-lk-next", () => {
    if (isFeelingCheckInDialogOpen()) { nextFeelingDialogSuggestion(); refreshFeelingCheckInDialog(); return; }
    fdUi.suggestionIdx += 1;
    render();
  });
  onAction("data-fd-lk-dismiss", () => {
    if (isFeelingCheckInDialogOpen()) { dismissFeelingDialogSuggestion(); refreshFeelingCheckInDialog(); return; }
    fdUi.suggestionDismissed = true;
    render();
  });

  onAction("data-fd-rough-toggle", el => { if (el.dataset.fdRoughToggle === "1") { setRoughDay(); } else { clearRoughDay(); } render(); });
  onAction("data-fd-rest-toggle", el => { if (el.dataset.fdRestToggle === "1") { takeRestDay(); toast("Rest day set."); } else { undoRestDay(); } render(); });

  onAction("data-fd-copy", async el => {
    const date = el.dataset.fdCopy || TODAY();
    const entry = entryForDate(date);
    const { locked, text } = readNote(entry);
    const tags = (Array.isArray(entry.tags) ? entry.tags : []).map(t => `#${t}`).join(" ");
    const summary = [`${formatDate(date)}: ${MOOD_EMOJIS[entry.mood]} ${MOOD_LABELS[entry.mood]} (${entry.mood}/5) · Energy ${entry.energy}/5`, tags, !locked && text ? text : ""].filter(Boolean).join("\n");
    try { await navigator.clipboard?.writeText(summary); toast("Day summary copied.", false, { tone: "ok" }); }
    catch { toast("Could not copy summary.", false, { tone: "warn" }); }
  });

  onAction("data-fd-open-plan", el => {
    const tab = el.dataset.fdOpenPlan || "hab";
    const id = el.dataset.fdPlanId || "";
    if (!id) { return; }
    ui.feelingDetailDate = "";
    ui.planTab = tab;
    ui.planDetail = { tab, id };
    navigateTo("plan", { push: true });
  });

  onAction("data-fd-days-filter", el => { fdUi.daysFilter = el.dataset.fdDaysFilter || "all"; fdUi.daysPage = 1; render(); });
  onAction("data-fd-act-filter", el => { fdUi.activityFilter = el.dataset.fdActFilter || "all"; fdUi.activityPage = 1; render(); });
  onAction("data-fd-ci-page", el => { fdUi.checkInPage = Math.max(1, Number(el.dataset.fdCiPage) || 1); render(); });
  onAction("data-fd-act-page", el => { fdUi.activityPage = Math.max(1, Number(el.dataset.fdActPage) || 1); render(); });
  onAction("data-fd-days-page", el => { fdUi.daysPage = Math.max(1, Number(el.dataset.fdDaysPage) || 1); render(); });
  onAction("data-fd-lk-page", el => { fdUi.likingsPage = Math.max(1, Number(el.dataset.fdLkPage) || 1); render(); });

  if (typeof document !== "undefined") {
    onSwipe("[data-fd-swipe]", dir => {
      if (!ui.feelingDetailDate) { return; }
      const step = siblingStep(moodEntriesByDate(), ui.feelingDetailDate);
      if (!step) { return; }
      const target = dir === "left" ? step.nextDate : step.prevDate;
      if (target) { openFeeling(target); }
    });
  }
}
