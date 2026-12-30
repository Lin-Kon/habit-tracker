import { state } from "#domain/state.js";
import { normalizeNarrativeState } from "#domain/narrative-mentors.js";
import { normalizeCompanionUnlockState } from "#domain/companion-unlocks.js";
import { evaluateMentorPresence, PRESENCE_STAGES } from "#domain/mentor-presence.js";
import { computeEcologySnapshot } from "#domain/garden-ecology.js";
import { estimatePersonalState } from "#domain/intelligence/state-estimator.js";
import { TODAY } from "#domain/time-math.js";
import {
    resetMentorPresenceExpression,
    restoreMentorPresenceExpression,
    setMentorPresencePaused,
} from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* mentor-presence-card.js: Mentor visual presence that grows gradually with bond (MENTOR-008).
   Uses semantic tokens only so contrast holds across light/dark/surface modes. Pausing or
   resetting visual expression never erases bond data. */

export function mentorPresenceCard() {
    const nav = normalizeNarrativeState(state.settings.narrative);
    const unlocks = normalizeCompanionUnlockState(state.settings.companionUnlocks);
    const mentorId = nav.selectedPersona || unlocks.selectedMentorId || "companion";
    const bondCloseness = unlocks.bonds[mentorId]?.closeness ?? state.mentorState?.closeness ?? 1;
    const today = TODAY();
    const est = estimatePersonalState(state, { today });
    const eco = computeEcologySnapshot(state.garden, {
        country: state.settings?.place?.country || "BD",
        isRestDay: state.rough?.[today] === 2,
        regime: est.regime,
    });
    const p = evaluateMentorPresence(mentorId, bondCloseness, state.settings.mentorPresence, {
        seasonKey: eco.season.key,
        regime: est.regime,
        gardenStage: eco.stage,
    });

    return html`
        <section class="los-card" aria-label="Mentor Visual Presence">
            <div class="los-card-head">
                <div>
                    <h3>Mentor Visual Presence</h3>
                    <p class="muted">${p.mentorName} · ${p.paused ? "Expression paused (bond still grows)" : p.hasReset ? "Expression reset to Seed (bond preserved)" : p.displayStage.description}</p>
                </div>
                <span class="los-badge los-badge-active">${p.displayStage.label}</span>
            </div>
            <div class="presence-row">
                <div class="presence-emblem" data-presence-stage="${p.displayStage.id}" role="img" aria-label="${p.ariaLabel}">
                    <span class="presence-glyph" aria-hidden="true">${p.glyph}</span>
                </div>
                <div class="grow">
                    <b>${p.displayStage.label} stage</b>
                    <span class="meta"> · Bond ${p.bondCloseness.toFixed(1)}/10 (${p.bondStage.label})</span>
                    <p class="muted">${p.detail}${p.gardenResonance ? ` ${p.gardenResonance}` : ""}</p>
                    <div class="los-bar" aria-label="Bond growth progress"><div class="los-bar-fill" style="width:${p.progressPct}%"></div></div>
                </div>
            </div>
            <div class="row wrap" style="gap:8px;margin-top:8px">
                <button type="button" class="btn" data-presence-pause="${p.paused ? "0" : "1"}" data-presence-cur="${p.displayStage.id}" aria-pressed="${String(p.paused)}">${p.paused ? "Resume expression" : "Pause expression"}</button>
                <button type="button" class="btn" data-presence-reset="1" data-presence-bond="${p.bondCloseness}">Reset expression</button>
                ${p.hasReset ? html`<button type="button" class="link" data-presence-restore="1">Sync to bond</button>` : ""}
            </div>
            <details class="los-disclosure" style="margin-top:8px">
                <summary>All 5 growth stages</summary>
                <ul class="los-list">
                    ${PRESENCE_STAGES.map(s => html`
                        <li class="los-list-item">
                            <span><b>${s.label}</b> — <span class="meta">${s.description}</span></span>
                            <span class="los-badge${p.displayStage.id === s.id ? " los-badge-active" : ""}">Bond ${s.minCloseness}+</span>
                        </li>`)}
                </ul>
            </details>
        </section>`;
}

onAction("data-presence-pause", el => {
    const paused = el.dataset.presencePause === "1";
    const curStage = el.dataset.presenceCur || "seed";
    setMentorPresencePaused(paused, curStage);
    toast(paused ? "Visual expression paused. Bond data is preserved." : "Visual expression resumed.", false, { tone: "ok", duration: 2200 });
});

onAction("data-presence-reset", el => {
    const bond = Number(el.dataset.presenceBond) || 1;
    resetMentorPresenceExpression(bond);
    toast("Visual expression reset to Seed. Bond data is preserved.", false, { tone: "ok", duration: 2200 });
});

onAction("data-presence-restore", () => {
    restoreMentorPresenceExpression();
    toast("Visual expression synced back to your current bond.", false, { tone: "ok", duration: 2200 });
});
