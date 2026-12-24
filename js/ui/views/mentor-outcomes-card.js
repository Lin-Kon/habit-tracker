import { state } from "#domain/state.js";
import { normalizeNarrativeState } from "#domain/narrative-mentors.js";
import { summarizeMentorOutcomes } from "#domain/mentor-outcomes.js";
import { logMentorOutcome, resetMentorOutcomesState } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* mentor-outcomes-card.js: Local user-centered mentor usefulness outcomes (COACH-004).
   Logs optional helpfulness, chosen actions, and goal returns per mentor, always surfaces
   sample uncertainty, and never tracks app opens or time-in-app. */

function mentorOutcomeRow(m) {
    const helpfulLabel = m.helpfulnessPct === null ? "No votes yet" : `${m.helpfulnessPct}% helpful (${m.helpfulVotes}/${m.totalVotes})`;
    return html`
        <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:4px">
            <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                <b class="grow">${m.mentorName}</b>
                <span class="los-badge">${m.label}</span>
            </div>
            <span class="meta">${helpfulLabel} · ${m.actedCount} acted · ${m.goalReturnCount} goal return${m.goalReturnCount === 1 ? "" : "s"}</span>
            <span class="meta">${m.note}</span>
        </li>`;
}

export function mentorOutcomesCard() {
    const nav = normalizeNarrativeState(state.settings.narrative);
    const activeMentor = nav.selectedPersona || "companion";
    const s = summarizeMentorOutcomes(state.settings.mentorOutcomes);

    return html`
        <section class="los-card" aria-label="Mentor Usefulness Outcomes">
            <div class="los-card-head">
                <div>
                    <h3>Mentor Usefulness (Local Outcomes)</h3>
                    <p class="muted">${s.privacyNote}</p>
                </div>
                <span class="los-badge">${s.totalSamples} logged</span>
            </div>
            <p class="meta" style="margin:0 0 8px"><b>${s.label}:</b> ${s.note}</p>
            <div class="row wrap" style="gap:6px;margin-bottom:8px">
                <button type="button" class="nb chip" data-mo-log="${activeMentor}:helpful">Helpful</button>
                <button type="button" class="nb chip" data-mo-log="${activeMentor}:not_helpful">Not helpful</button>
                <button type="button" class="nb chip" data-mo-log="${activeMentor}:acted">Acted on suggestion</button>
                <button type="button" class="nb chip" data-mo-log="${activeMentor}:goal">Returned to a goal</button>
                ${s.totalSamples > 0 ? html`<button type="button" class="link" data-mo-reset="1">Reset metrics</button>` : ""}
            </div>
            ${s.byMentor.length ? html`
                <details class="los-disclosure">
                    <summary>Breakdown by mentor (${s.byMentor.length})</summary>
                    <ul class="los-list">${s.byMentor.map(mentorOutcomeRow)}</ul>
                </details>` : html`<p class="meta">Log optional feedback above to start building a transparent local record.</p>`}
        </section>`;
}

onAction("data-mo-log", el => {
    const [mentorId, kind] = (el.dataset.moLog || "").split(":");
    if (!mentorId || !kind) { return; }
    const payload = {
        mentorId,
        helpful: kind === "helpful" ? true : kind === "not_helpful" ? false : null,
        acted: kind === "acted",
        goalReturn: kind === "goal",
    };
    logMentorOutcome(payload);
    toast("Outcome logged locally.", false, { tone: "ok", duration: 1800 });
});

onAction("data-mo-reset", () => {
    resetMentorOutcomesState();
    toast("Mentor usefulness metrics cleared.", false, { tone: "ok", duration: 1800 });
});
