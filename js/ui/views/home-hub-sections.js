import { state } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { formatDate } from "#domain/time-math.js";
import { html } from "#ui/kit/template.js";
import {
    hasActiveReflectionUi,
    knowledgeBankCard,
    knowledgeEditCard,
    periodPlanCard,
    periodReflectionCard,
    reflectionSuggestionActions,
} from "./home-cards.js";

/* home-hub-sections.js: Calm hub-and-spoke sections for Today's command view
   (single next action card, clickable cross-domain pulse strip, and folded secondary disclosures). */

export function renderCalmNextAction(action, t) {
    if (!action || action.kind === "idle" || action.kind === "done") { return ""; }
    let btn = "";
    if (action.kind === "habit" && action.habit) {
        const h = action.habit;
        btn = action.actionLabel === "Start"
            ? html`<button type="button" class="nb home-next-btn" data-xstart="${h.id}" aria-label="Start ${h.name}">▶ Start</button>`
            : h.type === "yes"
                ? html`<button type="button" class="nb home-next-btn chk" data-id="${h.id}" data-d="${t}" aria-label="Mark ${h.name} done">✓ Done</button>`
                : html`<button type="button" class="nb home-next-btn" data-nt="${h.id}" aria-label="Log ${h.name}">Log</button>`;
    } else if (action.kind === "task" && action.id) {
        btn = html`<button type="button" class="nb home-next-btn chk" data-home-task-done="${action.id}" aria-label="Complete ${action.title}">✓ Done</button>`;
    } else if (action.kind === "palace") {
        btn = html`<button type="button" class="nb home-next-btn" data-view="palace" aria-label="Review Memory Palace recall">Review →</button>`;
    } else if (action.kind === "promise") {
        btn = html`<button type="button" class="nb home-next-btn" data-view="plan" aria-label="Check in on ${action.title}">Check in →</button>`;
    } else if (action.kind === "reflection") {
        btn = html`<button type="button" class="nb home-next-btn" data-home-reflect-open aria-label="Open daily reflection">Reflect</button>`;
    } else if (action.kind === "break") {
        btn = html`<button type="button" class="nb home-next-btn" data-xend>End session</button>`;
    }
    return html`<section class="los-card today-calm-next" aria-label="Next action">
        <div class="row wrap today-calm-next-row">
            <span class="meta"><b>Next up:</b> ${action.title}${action.subtitle ? ` · ${action.subtitle}` : ""}</span>
            ${btn}
        </div>
    </section>`;
}

/* Compact cross-domain pulse strip linking to owning tabs (non-zero/actionable items emphasized). */
export function homeOverviewStrip(snap) {
    const habitsLeft = Math.max(0, snap.habits.total - snap.habits.done);
    const dueCount = snap.palaceDue?.count || 0;
    return html`<div class="los-stats-row" aria-label="Today overview">
        <button type="button" class="los-badge${habitsLeft > 0 ? " los-badge-active" : ""}" data-home-open-habits>Habits: ${snap.habits.done}/${snap.habits.total}</button>
        <button type="button" class="los-badge${snap.tasks.open > 0 ? " los-badge-active" : ""}" data-view="plan">Tasks: ${snap.tasks.open}</button>
        <button type="button" class="los-badge${snap.promises.active > 0 ? " los-badge-active" : ""}" data-view="plan">Promises: ${snap.promises.active}</button>
        <button type="button" class="los-badge${snap.goals.active > 0 ? " los-badge-active" : ""}" data-view="goals">Goals: ${snap.goals.active}</button>
        <button type="button" class="los-badge${dueCount > 0 ? " los-badge-active" : ""}" data-view="palace">Palace: ${dueCount} due</button>
    </div>`;
}

function coachInsightsDisclosure(los, coachOpen) {
    const moodAvg = los.moodSummary?.count ? Number(los.moodSummary.avgMood).toFixed(1) : "";
    const latestReview = los.latestReview;
    const reviewDate = latestReview?.createdAt || latestReview?.date || "";
    const reviewLabel = latestReview
        ? `${latestReview.period || "Review"}${reviewDate ? ` · ${formatDate(reviewDate)}` : ""}`
        : "";
    const topTechniques = Array.isArray(los.techniques) ? los.techniques.slice(0, 2) : [];
    const coachBadge = moodAvg ? `Mood ${moodAvg}/5` : (latestReview ? "Review ready" : "Pulse");

    return html`<details class="today-disclosure" data-sec="home-coach"${coachOpen ? " open" : ""}>
        <summary><span>Coach &amp; Insights</span><span class="los-badge">${coachBadge}</span></summary>
        <div class="today-disclosure-body">
            ${los.mentorSample ? html`<p class="meta">${los.mentorSample}</p>` : ""}
            ${moodAvg ? html`<p class="meta"><b>7-day mood:</b> ${moodAvg}/5 (${los.moodSummary.count} check-in${los.moodSummary.count === 1 ? "" : "s"})</p>` : ""}
            ${reviewLabel ? html`<p class="meta"><b>Latest review:</b> ${reviewLabel}</p>` : ""}
            ${topTechniques.length ? html`<p class="meta"><b>Try:</b> ${topTechniques.map(item => item.name || item.title).filter(Boolean).join(" · ")}</p>` : ""}
            <div class="row wrap">
                <button type="button" class="btn-ghost" data-view="guide">Coach →</button>
                <button type="button" class="btn-ghost" data-view="insights">Insights →</button>
                <button type="button" class="btn-ghost" data-view="discover">Discover →</button>
            </div>
        </div>
    </details>`;
}

/* Zone 3 secondary life systems folded by default to keep Today calm (Garden lives in Explore). */
export function homeSecondarySystems(los = {}) {
    const reflCount = (state.periodReflections || []).length;
    const planCount = (state.periodPlans || []).length;
    const kbCount = (state.knowledgeBank || []).length;
    const dueCount = Array.isArray(los.dueLoci) ? los.dueLoci.length : 0;
    const editCardHtml = knowledgeEditCard();
    const reflectOpen = openSec["home-reflect"] === true || hasActiveReflectionUi();
    const brainOpen = openSec["home-brain"] === true || Boolean(editCardHtml);
    const coachOpen = openSec["home-coach"] === true;

    return html`<div class="today-secondary" aria-label="More life systems">
        <details class="today-disclosure" data-sec="home-reflect"${reflectOpen ? " open" : ""}>
            <summary><span>Reflect &amp; Plan</span><span class="los-badge">${reflCount} refl · ${planCount} plan</span></summary>
            <div class="today-disclosure-body">
                ${periodReflectionCard()}
                ${reflectionSuggestionActions()}
                ${periodPlanCard()}
            </div>
        </details>
        <details class="today-disclosure" data-sec="home-brain"${brainOpen ? " open" : ""}>
            <summary><span>Brain</span><span class="los-badge">${kbCount} ideas${dueCount ? ` · ${dueCount} due` : ""}</span></summary>
            <div class="today-disclosure-body">
                ${dueCount ? html`<div class="row wrap"><button type="button" class="btn-ghost" data-view="palace">Review ${dueCount} due recall${dueCount === 1 ? "" : "s"} →</button></div>` : ""}
                ${knowledgeBankCard()}
                ${editCardHtml}
            </div>
        </details>
        ${coachInsightsDisclosure(los, coachOpen)}
    </div>`;
}
