import { state } from "#domain/state.js";
import {
    DEFAULT_MENTOR_ID,
    POINTS_PER_HABIT_LOG,
    POINTS_PER_KEPT_PROMISE,
    computeCompanionPoints,
    evaluateCompanionUnlocks,
} from "#domain/companion-unlocks.js";
import { selectUnlockedCompanion } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* companion-unlocks-card.js: Effort-based mentor and friend companion unlocks (MENTOR-006).
   Awards points from completed habits and kept promises, keeps unlocked companions and bond
   preserved across switches, and always allows immediate return to the Cooperative Companion
   default with no switching cooldown. */

function companionRow(item) {
    const statusText = item.active
        ? "Active"
        : item.unlocked
            ? "Select"
            : `${item.pointsRemaining} pts left`;
    return html`
        <li class="los-list-item">
            <div class="grow">
                <b>${item.emoji} ${item.name}</b>
                ${item.unlocked ? html` <span class="los-badge">Bond ${item.bond.closeness.toFixed(1)}</span>` : html` <span class="los-badge">🔒 ${item.minPoints} pts</span>`}
                <p class="meta">${item.note}</p>
            </div>
            ${item.unlocked
                ? html`<button type="button" class="btn${item.active ? " primary" : ""}" data-comp-pick="${item.kind}:${item.id}" aria-pressed="${String(item.active)}">${statusText}</button>`
                : html`<span class="los-badge">${statusText}</span>`}
        </li>`;
}

export function companionUnlocksCard() {
    const pts = computeCompanionPoints(state);
    const evalRes = evaluateCompanionUnlocks(pts, state.settings.companionUnlocks);
    const next = evalRes.nextUnlock;
    const pct = next ? Math.min(100, Math.round((evalRes.totalPoints / Math.max(1, next.minPoints)) * 100)) : 100;

    return html`
        <section class="los-card" aria-label="Mentor and Friend Companion Unlocks">
            <div class="los-card-head">
                <div>
                    <h3>Companions &amp; Unlocks</h3>
                    <p class="muted">${next ? `Next: ${next.emoji} ${next.name} (${next.pointsRemaining} pts to go)` : "All mentors and friend companions unlocked."}</p>
                </div>
                <span class="los-badge los-badge-active">${evalRes.totalPoints} pts</span>
            </div>
            <div class="los-bar" aria-label="Companion unlock progress"><div class="los-bar-fill" style="width:${pct}%"></div></div>
            <p class="meta">Earned from ${pts.completedHabits} completed habits (×${POINTS_PER_HABIT_LOG}) and ${pts.keptPromises} kept promises (×${POINTS_PER_KEPT_PROMISE}). Switching preserves bond and access.</p>
            ${evalRes.selectedMentorId !== DEFAULT_MENTOR_ID ? html`
                <div class="row wrap" style="gap:8px;margin-bottom:8px">
                    <button type="button" class="btn" data-comp-pick="mentor:${DEFAULT_MENTOR_ID}">Return to Cooperative Default</button>
                </div>` : ""}
            <details class="los-disclosure" open>
                <summary>Mentors (${evalRes.unlockedMentorIds.length}/${evalRes.mentors.length} unlocked)</summary>
                <ul class="los-list">${evalRes.mentors.map(companionRow)}</ul>
            </details>
            <details class="los-disclosure" style="margin-top:8px">
                <summary>Friend companions (${evalRes.unlockedFriendIds.length}/${evalRes.friends.length} unlocked)</summary>
                <ul class="los-list">${evalRes.friends.map(companionRow)}</ul>
            </details>
        </section>`;
}

onAction("data-comp-pick", el => {
    const raw = el.dataset.compPick || "";
    const [kind, id] = raw.split(":");
    if (!kind || !id) { return; }
    const res = selectUnlockedCompanion(kind, id);
    if (res.ok) {
        toast(`Switched ${kind} to ${id}. Bond and access preserved.`, false, { tone: "ok", duration: 2200 });
    } else if (res.error) {
        toast(res.error, false, { tone: "err" });
    }
});
