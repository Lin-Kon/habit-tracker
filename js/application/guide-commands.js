import { state } from "#domain/state.js";
import { STEPS, addStep, buildPlan } from "#domain/coach.js";
import { TODAY } from "#domain/time-math.js";
import { commit } from "./commit.js";

/* guide-commands.js: what a person can change from the Guide, as functions. No screen, no element, no toast: each one changes the data, commits, and returns a plain result.
   The result is { ok } and, when there is something to show: habit (the habit made, or null when the name was taken), added (how many habits addAllPlanSteps made).
   The questionnaire's draft answers (ob in view-guide.js) and the open tab are screen state and stay in the view. The weekly reflection goes through the vault
   (infrastructure) and stays in the view too. removeProfile does not commit: it runs inside destroy(), which saves, redraws and offers Undo. */

/* Default profile shape and tone, shared with the questionnaire draft in view-guide.js. */
export function defaultProfile() {
    return { name: "", age: "", role: "", focus: [], rel: "", kids: "", money: "", tone: "warm" };
}

/* The questionnaire is finished: keep the answers as the profile and turn the coach on. No focus chosen means movement, sleep and calm; no tone means warm. */
export function saveProfile(a) {
    const base = defaultProfile();
    state.settings.profile = {
        ...base,
        ...a,
        focus: a.focus.length ? a.focus : ["move", "sleep", "mind"],
        tone: a.tone || base.tone,
        at: TODAY()
    };
    state.settings.promptSeen = true;
    state.settings.coachOn = true;
    commit();
    return { ok: true };
}
/* "Stop for now" or "Not now" in the questionnaire: the first-run prompt is not shown again. */
export function dismissQuestionnaire() {
    state.settings.promptSeen = true;
    commit();
    return { ok: true };
}

/* ---- the starter plan */
/* Makes a habit from a suggestion. habit is null when the name is already used (the screen still redraws, as before). An unknown suggestion changes nothing. */
export function addPlanStep(stepId) {
    const s = STEPS.find(x => x.id === stepId);
    if (!s)
        {return { ok: false };}
    const habit = addStep(s);
    commit();
    return { ok: true, habit };
}
/* Adds every suggestion of the plan that was not hidden and has no habit yet. */
export function addAllPlanSteps() {
    let added = 0;
    buildPlan(state.settings.profile).forEach(s => {
        if (state.settings.plan[s.id] === "skip")
            {return;}
        if (!state.habits.some(h => h.step === s.id) && addStep(s))
            {added++;}
    });
    commit();
    return { ok: true, added };
}
export function skipPlanStep(stepId) {
    state.settings.plan[stepId] = "skip";
    commit();
    return { ok: true };
}
export function unskipPlanStep(stepId) {
    delete state.settings.plan[stepId];
    commit();
    return { ok: true };
}

/* ---- remove my profile: the state change only. The caller wraps it in destroy(). */
export function removeProfile() {
    state.settings.profile = null;
    state.settings.plan = {};
    state.settings.reflections = {};
    state.settings.rough = {};
    state.settings.rest = {};
}
