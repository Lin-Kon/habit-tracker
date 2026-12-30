import { state } from "#domain/state.js";
import { normalizeNarrativeState } from "#domain/narrative-mentors.js";
import {
    CORRECTION_TOPICS,
    RECOMMENDATION_CATEGORIES,
    recommendForMentor,
} from "#domain/mentor-recommendations.js";
import {
    dismissRecommendation,
    restoreDismissedRecommendations,
    setRecommendationInterests,
    setRecommendationTopicCorrection,
    toggleSavedRecommendation,
} from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, render } from "#ui/kit/ui-kit.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { toast } from "#ui/kit/toast.js";

/* mentor-recommendations-card.js: Enriched mentor-shaped interest & learning picks (MENTOR-009).
   Covers hobbies, films, sports, books, and techniques shaped by the active mentor plus
   user-stated interests, life phase, and habit topics. Explains why each fits, supports
   saving, dismissal, and topic corrections, and never invents user knowledge or availability. */

let activeCategory = "all";
let recPage = 1;
let recPageSize = 6;
const REC_PAGE_OPTIONS = [6, 12, 24, { value: 0, label: "All" }];

function habitKeywordsFromState() {
    const names = (state.habits || []).map(h => h.name || "");
    const cats = (state.cats || []).map(c => c.name || "");
    return [...names, ...cats].filter(Boolean);
}

function renderRecommendationItem(item) {
    const cat = RECOMMENDATION_CATEGORIES.find(c => c.id === item.category);
    const primaryTag = item.tags[0] || "";
    return html`
        <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:6px">
            <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                <b class="grow">${cat ? `${cat.emoji} ` : ""}${item.title}</b>
                <span class="los-badge">${item.effortLevel}</span>
                <span class="los-badge">${cat ? cat.label : item.category}</span>
            </div>
            <span class="meta">${item.creatorOrType}</span>
            <p class="muted" style="margin:0">${item.summary}</p>
            <blockquote style="margin:0">${item.mentorNote}</blockquote>
            <p class="meta" style="margin:0">${item.whyItFits}</p>
            <div class="row wrap" style="gap:6px;margin-top:2px">
                <button type="button" class="nb chip" data-rec-save="${item.id}" aria-pressed="${String(item.saved)}">${item.saved ? "Saved" : "Save"}</button>
                <button type="button" class="nb chip" data-disc-to-plan="${item.title}" aria-label="Add ${item.title} to Plan">+ Plan</button>
                <button type="button" class="nb chip" data-disc-to-brain="${item.title}" data-disc-summary="${item.summary || item.creatorOrType || ""}" aria-label="Save ${item.title} to Knowledge Bank">Save note</button>
                <button type="button" class="nb chip" data-rec-dismiss="${item.id}">Dismiss</button>
                ${primaryTag ? html`<button type="button" class="nb chip" data-rec-mute="${primaryTag}">Less "${primaryTag}"</button>` : ""}
            </div>
        </li>`;
}

function renderTopicCorrections(prefs) {
    const boosted = new Set(prefs.boostedTopics);
    const muted = new Set(prefs.mutedTopics);
    return html`
        <details class="los-disclosure" style="margin-bottom:8px">
            <summary>Tune or correct topics (${boosted.size} boosted · ${muted.size} muted)</summary>
            <p class="meta">Tap a topic to boost it, tap again to mute it, or clear to reset.</p>
            <div class="row wrap" style="gap:6px">
                ${CORRECTION_TOPICS.map(topic => {
                    const mode = boosted.has(topic) ? "boost" : muted.has(topic) ? "mute" : "neutral";
                    const nextMode = mode === "neutral" ? "boost" : mode === "boost" ? "mute" : "clear";
                    const prefix = mode === "boost" ? "+ " : mode === "mute" ? "− " : "";
                    return html`<button type="button" class="nb chip" data-rec-topic="${topic}:${nextMode}" data-topic-mode="${mode}" aria-pressed="${String(mode !== "neutral")}">${prefix}${topic}</button>`;
                })}
            </div>
        </details>`;
}

export function mentorRecommendationsCard() {
    const nav = normalizeNarrativeState(state.settings.narrative);
    const res = recommendForMentor({
        mentorId: nav.selectedPersona || "companion",
        lifePhase: state.settings.lifePhase || "",
        habitKeywords: habitKeywordsFromState(),
        category: activeCategory,
        prefs: state.settings.mentorRecommendations,
    });
    const totalRecs = res.items.length;
    const effRecSize = recPageSize > 0 ? recPageSize : Math.max(1, totalRecs);
    const totalRecPages = Math.max(1, Math.ceil(totalRecs / effRecSize));
    recPage = Math.max(1, Math.min(totalRecPages, recPage));
    const recStart = (recPage - 1) * effRecSize;
    const visibleItems = recPageSize > 0 ? res.items.slice(recStart, recStart + effRecSize) : res.items;
    const recPager = paginationBar({
        page: recPage,
        totalPages: totalRecPages,
        total: totalRecs,
        summary: totalRecs ? `${recStart + 1}–${Math.min(totalRecs, recStart + visibleItems.length)} of ${totalRecs}` : "",
        attr: "data-rec-page",
        label: "Curated picks pagination",
        pageSize: recPageSize,
        pageSizeOptions: REC_PAGE_OPTIONS,
        pageSizeAttr: "data-rec-page-size",
        pageSizeLabel: "Picks per page",
    });

    return html`
        <section class="los-card" aria-label="Mentor-shaped Recommendations">
            <div class="los-card-head">
                <div>
                    <h3>Curated Recommendations</h3>
                    <p class="muted">Hobbies, films, sports, books &amp; techniques from ${res.mentorName}'s perspective.</p>
                </div>
                <span class="los-badge los-badge-active">${res.mentorName}</span>
            </div>
            <label class="note" for="rec-interests">Your stated interests (never assumed)</label>
            <input id="rec-interests" data-rec-interests="1" value="${res.prefs.interestsText}" placeholder="e.g. reading, rest, movement, craft, nature" autocomplete="off" style="margin-bottom:4px">
            <small class="meta" style="display:block;margin-bottom:8px">Press Enter or tap outside to save.</small>
            <div class="row wrap" style="gap:6px;margin-bottom:8px" role="group" aria-label="Filter recommendation category">
                <button type="button" class="nb chip" data-rec-cat="all" aria-pressed="${String(activeCategory === "all")}">All (${res.totalShown})</button>
                ${RECOMMENDATION_CATEGORIES.map(c =>
                    html`<button type="button" class="nb chip" data-rec-cat="${c.id}" aria-pressed="${String(activeCategory === c.id)}">${c.emoji} ${c.label}</button>`
                )}
            </div>
            ${renderTopicCorrections(res.prefs)}
            ${visibleItems.length ? html`
                <ul class="los-list">${visibleItems.map(renderRecommendationItem)}</ul>
                ${recPager}
            ` : html`<p class="muted">No recommendations match those filters right now. Try clearing muted topics or restoring dismissed picks.</p>`}
            <div class="row wrap" style="gap:8px;margin-top:8px;align-items:center">
                ${res.dismissedCount > 0 ? html`<button type="button" class="link" data-rec-restore="1">Restore dismissed (${res.dismissedCount})</button>` : ""}
            </div>
            ${res.savedItems.length ? html`
                <details class="los-disclosure" style="margin-top:8px">
                    <summary>Saved picks (${res.savedItems.length})</summary>
                    <ul class="los-list">
                        ${res.savedItems.map(s => html`
                            <li class="los-list-item">
                                <span class="grow"><b>${s.title}</b> <span class="meta">— ${s.creatorOrType}</span></span>
                                <button type="button" class="nb chip" data-rec-save="${s.id}">Remove</button>
                            </li>`)}
                    </ul>
                </details>` : ""}
        </section>`;
}

onAction("data-rec-cat", el => {
    activeCategory = el.dataset.recCat || "all";
    recPage = 1;
    render();
});

onAction("data-rec-page", el => {
    recPage = Math.max(1, Number(el.dataset.recPage) || 1);
    render();
});

onChange("data-rec-page-size", el => {
    recPageSize = Number(el.value);
    recPage = 1;
    render();
});

onChange("data-rec-interests", el => {
    setRecommendationInterests(el.value || "");
    toast("Interests saved.", false, { tone: "ok", duration: 1600 });
});

onAction("data-rec-save", el => {
    const id = el.dataset.recSave;
    if (!id) { return; }
    const res = toggleSavedRecommendation(id);
    if (res.ok) {
        toast(res.saved ? "Saved recommendation." : "Removed from saved picks.", false, { tone: "ok", duration: 1800 });
    }
});

onAction("data-rec-dismiss", el => {
    const id = el.dataset.recDismiss;
    if (!id) { return; }
    dismissRecommendation(id);
    toast("Dismissed. You can restore it anytime.", false, { tone: "ok", duration: 1800 });
});

onAction("data-rec-restore", () => {
    restoreDismissedRecommendations();
    toast("Dismissed recommendations restored.", false, { tone: "ok", duration: 1800 });
});

onAction("data-rec-mute", el => {
    const topic = el.dataset.recMute;
    if (!topic) { return; }
    setRecommendationTopicCorrection(topic, "mute");
    toast(`Muted "${topic}" recommendations.`, false, { tone: "ok", duration: 1800 });
});

onAction("data-rec-topic", el => {
    const raw = el.dataset.recTopic || "";
    const [topic, mode] = raw.split(":");
    if (!topic || !mode) { return; }
    setRecommendationTopicCorrection(topic, mode);
});
