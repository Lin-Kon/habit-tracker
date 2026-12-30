import { state } from "#domain/state.js";
import { gl } from "#domain/goals-logic.js";
import { TODAY } from "#domain/time-math.js";
import { buildMomentGuidance } from "#domain/moment-coach.js";
import { normalizeNarrativeState } from "#domain/narrative-mentors.js";
import { normalizeIntensity } from "#domain/intensity.js";
import { estimatePersonalState } from "#domain/intelligence/state-estimator.js";
import { recordBanditOutcome, selectContextualLever } from "#domain/intelligence/lever-bandit.js";
import { logMentorOutcome } from "#application/settings-commands.js";
import { commit } from "#application/commit.js";
import { onAction } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { html } from "#ui/kit/template.js";

/* moment-coach-card.js: Moment-aware Coach guidance with routine-window effort tiers
   (Micro <=2m / Now / Deep / Rest), canonical state selectors, transparent why[] tags,
   and closed-loop feedback feeding both mentor outcomes and the contextual lever bandit. */

const DOMAIN_LINK = {
    habits: { view: "day", label: "Open Log →" },
    habit: { view: "day", label: "Open Log →" },
    tasks: { view: "plan", label: "Open Plan →" },
    task: { view: "plan", label: "Open Plan →" },
    goals: { view: "plan", label: "Open Plan →" },
    goal: { view: "plan", label: "Open Plan →" },
    promises: { view: "plan", label: "Open Plan →" },
    promise: { view: "plan", label: "Open Plan →" },
    learning: { view: "palace", label: "Open Memory Palace →" },
    knowledge: { view: "palace", label: "Open Memory Palace →" },
};

const TIER_LABELS = [
    ["micro", "Micro · ≤2m"],
    ["now", "Fits window"],
    ["deep", "Deep focus"],
    ["rest", "Rest"],
];

let lastMomentFeedback = "";

export function momentCoachCard({ open = false } = {}) {
    const today = TODAY();
    const res = buildMomentGuidance({
        dateKey: today,
        habits: state.habits,
        tasks: state.tasks,
        goals: gl(),
        promises: state.promises,
        moodLogs: state.moodLogs,
        knowledgeBank: state.knowledgeBank,
        memoryPalaces: state.memoryPalaces,
        routine: state.routine,
        settings: { ...state.settings, restToday: state.rough?.[today] === 2 },
    });
    const tiers = res.planner?.tiers || {};
    const tierEntries = TIER_LABELS
        .map(([key, label]) => ({ key, label, item: tiers[key] || null }))
        .filter(e => e.item);
    if (!tierEntries.length && !res.suggestions.length && !res.uncertainties.length) { return ""; }

    return html`
        <details class="los-card los-disclosure" aria-label="Moment-aware Coach guidance"${open ? " open" : ""}>
            <summary>
                <b>Coach right now</b>
                <span class="meta"> — ${res.summaryLine}</span>
            </summary>
            <div class="row wrap" style="gap:6px;margin:8px 0">
                ${res.signalsUsed.slice(0, 6).map(sig => html`<span class="los-badge">${sig}</span>`)}
            </div>
            ${tierEntries.length ? html`
                <div class="intel-tier-grid" role="list" aria-label="Feasible options by effort">
                    ${tierEntries.map(({ label, item }) => {
                        const nav = DOMAIN_LINK[item.domain];
                        return html`
                            <article class="intel-tier-card" role="listitem">
                                <div class="intel-row-head">
                                    <span class="los-badge">${label}</span>
                                    <span class="meta">${item.estMinutes}m</span>
                                </div>
                                <b>${item.title}</b>
                                <span class="meta">${item.reason}</span>
                                <div class="row wrap" style="gap:6px;align-items:center">
                                    ${item.requiresConfirmation ? html`<span class="los-badge">Confirm first</span>` : ""}
                                    ${nav ? html`<button type="button" class="link-btn" data-view="${nav.view}">${nav.label}</button>` : ""}
                                </div>
                            </article>`;
                    })}
                </div>` : ""}
            ${res.uncertainties.length ? html`
                <p class="meta intel-note"><b>Quick check-in:</b> ${res.uncertainties[0]}</p>` : ""}
            <div class="row wrap" style="gap:6px;align-items:center;margin-top:8px">
                <span class="meta">${lastMomentFeedback ? "Thanks for the feedback:" : "Was this helpful?"}</span>
                <button type="button" class="btn-ghost${lastMomentFeedback === "helpful" ? " is-on" : ""}" data-mc-fb="helpful" aria-pressed="${String(lastMomentFeedback === "helpful")}"${lastMomentFeedback === "helpful" ? " disabled" : ""}>${lastMomentFeedback === "helpful" ? "✓ Helpful" : "Helpful"}</button>
                <button type="button" class="btn-ghost${lastMomentFeedback === "not_helpful" ? " is-on" : ""}" data-mc-fb="not_helpful" aria-pressed="${String(lastMomentFeedback === "not_helpful")}"${lastMomentFeedback === "not_helpful" ? " disabled" : ""}>${lastMomentFeedback === "not_helpful" ? "✓ Not helpful" : "Not helpful"}</button>
            </div>
        </details>`;
}

onAction("data-mc-fb", el => {
    const kind = el.dataset.mcFb;
    if (kind !== "helpful" && kind !== "not_helpful") { return; }
    if (lastMomentFeedback === kind) { return; }
    lastMomentFeedback = kind;
    const today = TODAY();
    const nav = normalizeNarrativeState(state.settings.narrative);
    const mentorId = nav.selectedPersona || "companion";
    logMentorOutcome({
        mentorId,
        helpful: kind === "helpful",
        acted: false,
        goalReturn: false,
    });
    // Closed-loop update into discounted contextual lever bandit
    const est = estimatePersonalState(state, { today });
    const intensity = normalizeIntensity(state.settings);
    const ctx = { intensityTier: intensity.tier, energyBucket: est.energyBucket, regime: est.regime };
    const pick = selectContextualLever(state.settings?.intelligence?.leverBandit, {
        context: ctx,
        dateKey: today,
        isRestDay: state.rough?.[today] === 2,
    });
    state.settings.intelligence = state.settings.intelligence && typeof state.settings.intelligence === "object"
        ? state.settings.intelligence
        : {};
    state.settings.intelligence.leverBandit = recordBanditOutcome(state.settings.intelligence.leverBandit, {
        lever: pick.chosen.lever,
        converted: kind === "helpful",
        context: ctx,
        dateKey: today,
    });
    commit();
    toast(kind === "helpful" ? "Thanks — calibrated locally." : "Noted — framing updated locally.", false, { tone: "ok", duration: 1800 });
});
