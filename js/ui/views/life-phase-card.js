import { state } from "#domain/state.js";
import { PHASE_PRESETS, buildPhaseWorkspaceSummary } from "#domain/life-phase-workspace.js";
import { setLifePhase } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* life-phase-card.js: Optional life-phase view over shared Life OS capabilities (PHASE-002).
   Switching phases never creates duplicate trackers or hides existing history. */

export function lifePhaseCard() {
    const s = buildPhaseWorkspaceSummary(state);
    return html`
        <section class="los-card" aria-label="Life Phase Workspace">
            <div class="los-card-head">
                <div>
                    <h3>Life Phase (Shared Tools)</h3>
                    <p class="muted">${s.hasPhase
                        ? `Active phase: ${s.lifePhase}. All goals, habits, tasks, notes, and reviews stay in one shared workspace.`
                        : "Optional label that highlights relevant items across your shared Life OS tools."}</p>
                </div>
                <span class="los-badge${s.hasPhase ? " los-badge-active" : ""}">${s.hasPhase ? s.lifePhase : "No phase set"}</span>
            </div>
            <div class="row wrap" style="gap:6px;margin-bottom:8px" role="group" aria-label="Quick life phase presets">
                ${PHASE_PRESETS.map(p =>
                    html`<button type="button" class="nb chip" data-lp-set="${p.label}" aria-pressed="${String(s.lifePhase === p.label)}">${p.label}</button>`
                )}
                ${s.hasPhase ? html`<button type="button" class="link" data-lp-set="">Clear phase</button>` : ""}
            </div>
            <ul class="los-list">
                ${s.capabilities.map(c => html`
                    <li class="los-list-item">
                        <span class="grow">${c.label}</span>
                        <span class="los-badge">${s.hasPhase && c.phaseMatched > 0 ? `${c.phaseMatched} matched · ` : ""}${c.total} shared</span>
                    </li>`)}
            </ul>
        </section>`;
}

onAction("data-lp-set", el => {
    const label = el.dataset.lpSet ?? "";
    setLifePhase(label);
    toast(label ? `Life phase set to ${label} (shared tools preserved).` : "Life phase cleared.", false, { tone: "ok", duration: 1800 });
});
