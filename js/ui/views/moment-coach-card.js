import { state } from "#domain/state.js";
import { TODAY } from "#domain/time-math.js";
import { buildMomentGuidance } from "#domain/moment-coach.js";
import { html } from "#ui/kit/template.js";

/* moment-coach-card.js: Compact, moment-aware Coach guidance disclosure (COACH-002).
   Shows current time window, quiet-hours/energy cues, grounded Life OS signals,
   feasible suggestions (flagging any domain writes for explicit confirmation), and
   clarifying questions when uncertainty matters. */

export function momentCoachCard() {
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
        <details class="los-card los-disclosure" aria-label="Moment-aware Coach guidance">
            <summary>
                <b>Coach right now</b>
                <span class="meta"> — ${res.summaryLine}</span>
            </summary>
            <div class="row wrap" style="gap:6px;margin:8px 0">
                ${res.signalsUsed.slice(0, 6).map(sig => html`<span class="los-badge">${sig}</span>`)}
            </div>
            ${res.suggestions.length ? html`
                <ul class="los-list">
                    ${res.suggestions.map(s => html`
                        <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:2px">
                            <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                                <b class="grow">${s.title}</b>
                                <span class="los-badge">${s.domain}</span>
                                ${s.requiresConfirmation ? html`<span class="los-badge">Confirm first</span>` : ""}
                            </div>
                            <span class="meta">${s.reason}</span>
                        </li>`)}
                </ul>` : ""}
            ${res.uncertainties.length ? html`
                <p class="meta" style="margin:8px 0 0"><b>Quick check-in:</b> ${res.uncertainties[0]}</p>` : ""}
        </details>`;
}
