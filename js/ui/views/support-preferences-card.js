import { state } from "#domain/state.js";
import { CALIBRATION_QUESTIONS, summarizeSupportHypotheses } from "#domain/support-preferences.js";
import {
    answerSupportCalibration,
    recordSupportFeedback,
    resetSupportPreferences,
    setSupportAxisOverride,
} from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* support-preferences-card.js: Inspectable, correctable local support preferences (COACH-003).
   Shows tentative local hypotheses learned from feedback, optional calibration questions,
   and explicit corrections — never assigning fixed personality types. */

function axisRow(h) {
    const m = h.meta;
    const opts = [
        [m.lowChoice, m.lowLabel],
        [m.midChoice, m.midLabel],
        [m.highChoice, m.highLabel],
    ];
    return html`
        <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:6px">
            <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                <b class="grow">${h.label}</b>
                <span class="los-badge${h.confirmedByUser ? " los-badge-active" : ""}">${h.confidence}</span>
            </div>
            <div class="row wrap" style="gap:6px" role="group" aria-label="${h.label}">
                ${opts.map(([choice, lbl]) =>
                    html`<button type="button" class="nb chip" data-sup-axis="${h.id}:${choice}" aria-pressed="${String(h.choice === choice)}">${lbl}</button>`
                )}
            </div>
        </li>`;
}

export function supportPreferencesCard() {
    const s = summarizeSupportHypotheses(state.settings.supportPreferences);
    const answers = s.model.calibrationAnswers || {};

    return html`
        <section class="los-card" aria-label="Support Preferences">
            <div class="los-card-head">
                <div>
                    <h3>Support Preferences</h3>
                    <p class="muted">Tentative local hypotheses you can inspect, correct, or reset anytime — never personality types.</p>
                </div>
                <span class="los-badge">${s.calibrationCount}/${s.totalCalibrationQuestions} calibrated</span>
            </div>
            <ul class="los-list">
                ${s.hypotheses.map(axisRow)}
            </ul>
            <div class="row wrap" style="gap:6px;margin-top:8px">
                <button type="button" class="nb chip" data-sup-fb="directness:-0.5:too direct">Gentler feedback</button>
                <button type="button" class="nb chip" data-sup-fb="directness:0.5:too gentle">More direct</button>
                <button type="button" class="nb chip" data-sup-fb="structure:0.5:more structure">More step-by-step</button>
                <button type="button" class="nb chip" data-sup-fb="pace:-0.5:lighter pace">Lighter pace</button>
                <button type="button" class="link" data-sup-reset="1">Reset hypotheses</button>
            </div>
            <details class="los-disclosure" style="margin-top:8px">
                <summary>Optional calibration questions (${s.calibrationCount}/${s.totalCalibrationQuestions})</summary>
                <ul class="los-list">
                    ${CALIBRATION_QUESTIONS.map(q => html`
                        <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:6px">
                            <b>${q.prompt}</b>
                            <div class="row wrap" style="gap:6px">
                                ${q.options.map(opt =>
                                    html`<button type="button" class="nb chip" data-sup-cal="${q.id}:${q.axis}:${opt.choice}:${opt.delta}" aria-pressed="${String(answers[q.id] === opt.choice)}">${opt.label}</button>`
                                )}
                            </div>
                        </li>`)}
                </ul>
            </details>
        </section>`;
}

onAction("data-sup-axis", el => {
    const [axis, choice] = (el.dataset.supAxis || "").split(":");
    if (!axis || !choice) { return; }
    setSupportAxisOverride(axis, choice);
    toast("Support preference updated.", false, { tone: "ok", duration: 1800 });
});

onAction("data-sup-fb", el => {
    const [axis, rawDelta, note] = (el.dataset.supFb || "").split(":");
    if (!axis) { return; }
    recordSupportFeedback(axis, Number(rawDelta) || 0, note || "");
    toast("Hypothesis nudged from your feedback.", false, { tone: "ok", duration: 1800 });
});

onAction("data-sup-cal", el => {
    const [questionId, axis, choice, rawDelta] = (el.dataset.supCal || "").split(":");
    if (!questionId || !axis || !choice) { return; }
    answerSupportCalibration(questionId, axis, choice, Number(rawDelta) || 0);
    toast("Calibration saved.", false, { tone: "ok", duration: 1800 });
});

onAction("data-sup-reset", () => {
    resetSupportPreferences();
    toast("Support preferences reset to neutral defaults.", false, { tone: "ok", duration: 2000 });
});
