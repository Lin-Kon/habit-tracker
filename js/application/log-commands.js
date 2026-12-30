import { state } from "#domain/state.js";
import { dismissKey } from "#domain/coach.js";
import { dayVal, isDone, setVal, undoGrace, unitMins, useGrace } from "#domain/habits.js";
import { addEntry, tmValue } from "#domain/stats.js";
import { commit } from "./commit.js";
import { applyGardenEvidence } from "./evidence-seam.js";
import { microRepPayload, normalizeAnchorPact } from "#domain/anchor-pacts.js";

/* log-commands.js: what a person can do on the Log, as functions. No screen, no element, no toast: each one changes the data, commits, and returns a plain result.
   The result is { ok }. A change to a habit's value also returns the habit and `was`, whether it was already done that day before the change: the coach's line
   after logging depends on it (see logMessage in coach.js). A habit that does not exist is left alone and gives { ok: false }.
   Private notes are not here: they go through the vault, which is outside the application layer. */
const find = id => state.habits.find(x => x.id === id);

/* ---- a habit's value for a day */
/* The check button: done or not done. For a habit with sessions, the button of one session (slot). */
export function toggleDone(id, date, slot) {
    const h = find(id);
    if (!h) { return { ok: false }; }
    const was = isDone(h, date);
    if (slot) { setVal(h, date, slot, (h.done[date] || {})[slot] ? 0 : 1); }
    else { setVal(h, date, null, h.done[date] ? 0 : 1); }
    if (!was && isDone(h, date)) {
        applyGardenEvidence(null, { kind: "water", amount: 1, reason: `Completed habit: ${h.name}`, sourceKind: "habit", sourceId: h.id, dateKey: date, actionKind: "complete" });
    }
    commit();
    return { ok: true, habit: h, was };
}
/* A typed amount. For one value a day, anything that is not above zero is kept as zero (which removes it). For a session, whatever number was typed is kept, and
   what is not a number is zero. */
export function setAmount(id, date, text, slot) {
    const h = find(id);
    if (!h) { return { ok: false }; }
    const was = isDone(h, date);
    if (slot) { setVal(h, date, slot, parseFloat(text) || 0); }
    else {
        const v = parseFloat(text);
        setVal(h, date, null, v > 0 ? v : 0);
    }
    commit();
    return { ok: true, habit: h, was };
}
/* A time of day typed for a habit such as waking up. An empty text clears it. */
export function setTimeOfDay(id, date, text) {
    const h = find(id);
    if (!h) { return { ok: false }; }
    const was = isDone(h, date);
    setVal(h, date, null, text);
    commit();
    return { ok: true, habit: h, was };
}
/* The small step of a number habit: counts as done. For a habit measured by its timer, the step is added as a timer entry of that many minutes. */
export function takeSmallStep(id, date, amount) {
    const h = find(id);
    const amt = amount != null ? +amount : h && h.tiny;
    if (!h || !amt) { return { ok: false }; }
    const was = isDone(h, date);
    if (tmValue(h)) { addEntry(h, date, { t: "", d: Math.round(amt * unitMins(h) * 60), man: 1 }); }
    else { setVal(h, date, null, (dayVal(h, date) || 0) + amt); }
    if (!was && isDone(h, date)) {
        applyGardenEvidence(null, { kind: "water", amount: 1, reason: `Small step: ${h.name}`, sourceKind: "habit", sourceId: h.id, dateKey: date, actionKind: "small_step" });
    }
    commit();
    return { ok: true, habit: h, was };
}
/* Fluid 60-second minimum-viable check-in for busy days (ENGAGE-004). */
export function logMicroRep(id, date) {
    const h = find(id);
    if (!h) { return { ok: false }; }
    const was = isDone(h, date);
    const payload = microRepPayload(h);
    h.microReps = h.microReps || {};
    h.microReps[date] = 1;
    if (tmValue(h)) {
        addEntry(h, date, { t: "", d: payload.seconds, man: 1 });
    } else if (h.type === "num") {
        setVal(h, date, null, Math.max(dayVal(h, date) || 0, payload.amount));
    } else {
        setVal(h, date, null, 1);
    }
    if (!was && isDone(h, date)) {
        applyGardenEvidence(null, { kind: "water", amount: 1, reason: `60s micro-rep: ${h.name}`, sourceKind: "habit", sourceId: h.id, dateKey: date, actionKind: "micro_rep" });
    }
    commit();
    return { ok: true, habit: h, was, microRep: payload };
}
/* Lock or clear a rigid anchor pact on a core habit (ENGAGE-004). */
export function setAnchorPact(id, opts) {
    const h = find(id);
    if (!h) { return { ok: false }; }
    const pact = normalizeAnchorPact(opts);
    if (pact) { h.anchorPact = pact; }
    else { delete h.anchorPact; }
    commit();
    return { ok: true, habit: h, pact };
}
/* Skipping a day takes the habit out of that day's count and removes any value already logged for it; skipping again brings it back. */
export function toggleSkip(id, date) {
    const h = find(id);
    if (!h) { return { ok: false }; }
    h.skip = h.skip || {};
    if (h.skip[date]) { delete h.skip[date]; }
    else {
        h.skip[date] = 1;
        delete h.done[date];
    }
    commit();
    return { ok: true };
}

/* ---- grace days keep a streak through one missed day, a limited number in each 66 days */
/* status: "ok", "none" (no grace days left in this window) or "already" (that day has one). */
export function useGraceDay(date, reason) {
    const status = useGrace(date, reason);
    commit();
    return { ok: true, status };
}
export function undoGraceDay(date) {
    undoGrace(date);
    commit();
    return { ok: true };
}

/* ---- what the Log shows */
/* A category (its id) or a group ("g" and its id) folded away or shown. */
export function toggleSectionCollapsed(key) {
    state.settings.collapsed[key] = !state.settings.collapsed[key];
    commit();
}
export function toggleHideDone() {
    state.settings.hideDone = !state.settings.hideDone;
    commit();
}
/* A "got it" prompt: hidden for the rest of the day. */
export function dismissPrompt(key) {
    state.settings.dismissed = state.settings.dismissed || {};
    state.settings.dismissed[dismissKey(key)] = 1;
    commit();
}
