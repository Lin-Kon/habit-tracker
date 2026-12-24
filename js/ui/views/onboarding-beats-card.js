import { state } from "#domain/state.js";
import { evaluateOnboardingBeats, observeFirstWeekBehavior } from "#domain/onboarding-beats.js";
import { NARRATIVE_MENTORS } from "#domain/narrative-mentors.js";
import {
    resetOnboardingNarrative,
    setOnboardingNarrativeMuted,
    skipOnboardingBeat,
} from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction } from "#ui/kit/ui-kit.js";

/* onboarding-beats-card.js: Trigger-based first-week onboarding narrative beats (MENTOR-005).
   Fires from observed behavior rather than fixed calendar dates. Muting or skipping never
   affects habit setup or progress logs. */

function voicePreviewList(beat) {
    const entries = Object.entries(beat.voicePreview || {});
    if (!entries.length) { return ""; }
    return html`
        <details class="los-disclosure">
            <summary>Optional mentor voice previews</summary>
            <ul class="los-list">
                ${entries.map(([id, line]) => {
                    const m = NARRATIVE_MENTORS[id];
                    const label = m ? `${m.emoji} ${m.name}` : id;
                    return html`<li class="los-list-item"><span><b>${label}:</b> ${line}</span></li>`;
                })}
            </ul>
        </details>`;
}

function beatChecklistItem(b) {
    const badgeClass = b.active ? " los-badge-active" : "";
    const statusText = b.active ? "Active" : b.skipped ? "Skipped" : b.unlocked ? "Unlocked" : "Waiting";
    return html`
        <li class="los-list-item">
            <div class="grow">
                <b>${b.beatNumber}. ${b.title}</b>
                <p class="meta">${b.triggerLabel}</p>
            </div>
            <span class="los-badge${badgeClass}">${statusText}</span>
            ${b.unlocked && !b.skipped ? html`<button type="button" class="nb chip" data-ob-skip="${b.id}">Skip</button>` : ""}
        </li>`;
}

export function onboardingBeatsCard() {
    const obs = observeFirstWeekBehavior(state);
    const evalRes = evaluateOnboardingBeats(obs, state.settings.onboardingNarrative);
    const pct = Math.round((evalRes.unlockedCount / evalRes.totalBeats) * 100);
    const active = evalRes.activeBeat;

    return html`
        <section class="los-card" aria-label="First-week onboarding beats">
            <div class="los-card-head">
                <div>
                    <h3>First-Week Story Beats</h3>
                    <p class="muted">Triggered by your actual activity — never fixed calendar dates.</p>
                </div>
                <span class="los-badge">${evalRes.unlockedCount}/${evalRes.totalBeats} unlocked</span>
            </div>
            <div class="los-bar" aria-hidden="true"><div class="los-bar-fill" style="width:${pct}%"></div></div>
            ${evalRes.muted ? html`
                <p class="muted">Narrative beats are muted. Your habits and progress tracking are unaffected.</p>
            ` : active ? html`
                <div class="ob-active-beat">
                    <div class="row wrap" style="gap:6px;align-items:center">
                        <span class="los-badge los-badge-active">Beat ${active.beatNumber}</span>
                        <span class="meta">${active.triggerLabel}</span>
                    </div>
                    <h4>${active.title}</h4>
                    <p>${active.prompt}</p>
                    <p class="meta">${active.followUp}</p>
                    ${voicePreviewList(active)}
                </div>
            ` : html`
                <p class="muted">${evalRes.unlockedCount === 0
                    ? "Add a habit or record your first check-in to trigger your opening beat."
                    : "All currently unlocked beats have been skipped. New beats will appear as your week unfolds."}</p>
            `}
            <div class="row wrap" style="gap:8px;margin-top:8px">
                ${active ? html`<button type="button" class="btn" data-ob-skip="${active.id}">Skip beat</button>` : ""}
                <button type="button" class="btn" data-ob-mute="${evalRes.muted ? "0" : "1"}" aria-pressed="${String(evalRes.muted)}">${evalRes.muted ? "Unmute beats" : "Mute beats"}</button>
                <button type="button" class="link" data-ob-reset="1">Reset beats</button>
            </div>
            <details class="los-disclosure" style="margin-top:8px">
                <summary>All 7 behavioral beats (${evalRes.unlockedCount} unlocked, ${evalRes.skippedCount} skipped)</summary>
                <ul class="los-list">
                    ${evalRes.beats.map(beatChecklistItem)}
                </ul>
            </details>
        </section>`;
}

onAction("data-ob-skip", el => {
    const id = el.dataset.obSkip;
    if (id) { skipOnboardingBeat(id); }
});

onAction("data-ob-mute", el => {
    setOnboardingNarrativeMuted(el.dataset.obMute === "1");
});

onAction("data-ob-reset", () => {
    resetOnboardingNarrative();
});
