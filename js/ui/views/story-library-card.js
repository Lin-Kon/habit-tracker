import { STORY_CATEGORIES, filterStoryLibrary } from "#domain/story-library.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, onInput, render } from "#ui/kit/ui-kit.js";

/* story-library-card.js: Offline Story Library browser (MENTOR-004).
   Filter 18 habit-category vignettes and 4 character journey arcs locally.
   Dark-mode story safeguards stay optional and non-blocking. */

const libState = {
    kind: "all",
    category: "all",
    query: "",
    includeDarkMode: true,
};

function renderVignetteItem(v) {
    const catMeta = STORY_CATEGORIES.find(c => c.id === v.category);
    return html`
        <li class="los-list-item">
            <details class="los-disclosure grow">
                <summary>
                    <b>${catMeta ? `${catMeta.emoji} ` : ""}${v.title}</b>
                    <span class="meta"> — ${v.character}</span>
                    ${v.darkMode ? html` <span class="los-badge">Dark theme</span>` : ""}
                </summary>
                <p class="muted">${v.summary}</p>
                <p class="meta"><b>Takeaway:</b> ${v.lesson}</p>
            </details>
        </li>`;
}

function renderArcItem(a) {
    return html`
        <li class="los-list-item">
            <details class="los-disclosure grow">
                <summary>
                    <b>📖 ${a.title}</b>
                    <span class="meta"> — ${a.character}</span>
                    ${a.darkMode ? html` <span class="los-badge">Dark theme</span>` : ""}
                </summary>
                <p class="muted">${a.startingPoint} ${a.conflict}</p>
                <p class="meta"><b>Turning point:</b> ${a.turningPoint}</p>
                <p class="meta"><b>Arc:</b> ${a.arc}</p>
            </details>
        </li>`;
}

export function storyLibraryCard() {
    const res = filterStoryLibrary(libState);
    return html`
        <section class="los-card" aria-label="Story Library">
            <div class="los-card-head">
                <div>
                    <h3>Story Library</h3>
                    <p class="muted">18 habit vignettes &amp; 4 character arcs — browsable offline.</p>
                </div>
                <span class="los-badge">${res.totalCount} shown</span>
            </div>
            <div class="row wrap" style="gap:6px;margin-bottom:8px" role="group" aria-label="Filter story type">
                ${[["all", "All"], ["vignettes", "Vignettes"], ["arcs", "Character Arcs"]].map(([id, lbl]) =>
                    html`<button type="button" class="nb chip" data-story-kind="${id}" aria-pressed="${String(libState.kind === id)}">${lbl}</button>`
                )}
            </div>
            ${libState.kind !== "arcs" ? html`
            <div class="row wrap" style="gap:6px;margin-bottom:8px" role="group" aria-label="Filter story category">
                <button type="button" class="nb chip" data-story-cat="all" aria-pressed="${String(libState.category === "all")}">All topics</button>
                ${STORY_CATEGORIES.map(c =>
                    html`<button type="button" class="nb chip" data-story-cat="${c.id}" aria-pressed="${String(libState.category === c.id)}">${c.emoji} ${c.label}</button>`
                )}
            </div>` : ""}
            <div class="row wrap" style="gap:8px;align-items:center;margin-bottom:8px">
                <input id="story-search" type="search" value="${libState.query}" placeholder="Search stories or characters…" aria-label="Search Story Library" style="flex:1;min-width:160px">
                <label class="chkrow"><input type="checkbox" data-story-dark="1"${libState.includeDarkMode ? " checked" : ""}> Include darker themes</label>
            </div>
            ${res.totalCount ? html`
                <ul class="los-list">
                    ${res.vignettes.map(renderVignetteItem)}
                    ${res.arcs.map(renderArcItem)}
                </ul>` : html`<p class="muted">No stories match those filters. Try clearing your search or enabling darker themes.</p>`}
        </section>`;
}

onAction("data-story-kind", el => {
    libState.kind = el.dataset.storyKind || "all";
    render();
});

onAction("data-story-cat", el => {
    libState.category = el.dataset.storyCat || "all";
    render();
});

onChange("data-story-dark", el => {
    libState.includeDarkMode = Boolean(el.checked);
    render();
});

onInput("story-search", el => {
    libState.query = el.value || "";
    render();
});
