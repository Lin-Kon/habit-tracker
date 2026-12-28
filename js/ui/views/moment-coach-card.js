import { state } from "#domain/state.js";
import { TODAY } from "#domain/time-math.js";
import { buildMomentGuidance } from "#domain/moment-coach.js";
import { normalizeNarrativeState } from "#domain/narrative-mentors.js";
import { logMentorOutcome } from "#application/settings-commands.js";
import { onAction } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { html } from "#ui/kit/template.js";

/* moment-coach-card.js: Compact, moment-aware Coach guidance disclosure (COACH-002).
   Shows current time window, quiet-hours/energy cues, grounded Life OS signals,
   feasible suggestions (flagging any domain writes for explicit confirmation),
   quick domain links, inline usefulness feedback, and clarifying questions. */

const DOMAIN_LINK = {
    habit: { view: "day", label: "Open Log →" },
    task: { view: "plan", label: "Open Plan →" },
    goal: { view: "plan", label: "Open Plan →" },
    promise: { view: "plan", label: "Open Plan →" },
    knowledge: { view: "palace", label: "Open Memory Palace →" },
};

let lastMomentFeedback = "";

export function momentCoachCard({ open = false } = {}) {
    const res = buildMomentGuidance({
        dateKey: TODAY(),
        habits: state.habits,
        tasks: state.tasks,
        goals: state.goals,
        promises: state.promises,
        moods: state.moods,
        knowledgeBank: state.knowledgeBank,
        settings: state.settings,
    });
    if (!res.suggestions.length && !res.uncertainties.length) { return ""; }

    return html`
        <details class="los-card los-disclosure" aria-label="Moment-aware Coach guidance"${open ? " open" : ""}>
            <summary>
                <b>Coach right now</b>
                <span class="meta"> — ${res.summaryLine}</span>
            </summary>
            <div class="row wrap" style="gap:6px;margin:8px 0">
                ${res.signalsUsed.slice(0, 6).map(sig => html`<span class="los-badge">${sig}</span>`)}
            </div>
            ${res.suggestions.length ? html`
                <ul class="los-list">
                    ${res.suggestions.map(s => {
                        const nav = DOMAIN_LINK[s.domain];
                        return html`
                            <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:4px">
                                <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                                    <b class="grow">${s.title}</b>
                                    <span class="los-badge">${s.domain}</span>
                                    ${s.requiresConfirmation ? html`<span class="los-badge">Confirm first</span>` : ""}
                                </div>
                                <span class="meta">${s.reason}</span>
                                ${nav ? html`<button type="button" class="link" data-view="${nav.view}">${nav.label}</button>` : ""}
                            </li>`;
                    })}
                </ul>` : ""}
            ${res.uncertainties.length ? html`
                <p class="meta" style="margin:8px 0 0"><b>Quick check-in:</b> ${res.uncertainties[0]}</p>` : ""}
            <div class="row wrap" style="gap:6px;align-items:center;margin-top:8px">
                <span class="meta">${lastMomentFeedback ? "Thanks for the feedback:" : "Was this helpful?"}</span>
                <button type="button" class="btn-ghost${lastMomentFeedback === "helpful" ? " primary" : ""}" data-mc-fb="helpful" aria-pressed="${String(lastMomentFeedback === "helpful")}"${lastMomentFeedback === "helpful" ? " disabled" : ""}>${lastMomentFeedback === "helpful" ? "✓ Helpful" : "Helpful"}</button>
                <button type="button" class="btn-ghost${lastMomentFeedback === "not_helpful" ? " primary" : ""}" data-mc-fb="not_helpful" aria-pressed="${String(lastMomentFeedback === "not_helpful")}"${lastMomentFeedback === "not_helpful" ? " disabled" : ""}>${lastMomentFeedback === "not_helpful" ? "✓ Not helpful" : "Not helpful"}</button>
            </div>
        </details>`;
}

onAction("data-mc-fb", el => {
    const kind = el.dataset.mcFb;
    if (kind !== "helpful" && kind !== "not_helpful") { return; }
    if (lastMomentFeedback === kind) { return; }
    lastMomentFeedback = kind;
    const nav = normalizeNarrativeState(state.settings.narrative);
    const mentorId = nav.selectedPersona || "companion";
    logMentorOutcome({
        mentorId,
        helpful: kind === "helpful",
        acted: false,
        goalReturn: false,
    });
    toast(kind === "helpful" ? "Thanks — marked helpful locally." : "Noted — marked not helpful locally.", false, { tone: "ok", duration: 1800 });
});
