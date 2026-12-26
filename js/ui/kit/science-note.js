/* science-note.js: Reusable inline callout linking a Life OS practice to peer-reviewed research.
   Each note tracks independently: clicking "Got it" pauses only that note (14d, or 30d if the
   user opened the paper) so other areas remain active like a treasure hunt. */

import { isScienceNoteVisible, resolveResearchContext } from "#domain/science-notes.js";
import { state } from "#domain/state.js";
import { markSingleScienceNoteRead, snoozeSingleScienceNote } from "#application/settings-commands.js";
import { html } from "./template.js";
import { toast } from "./toast.js";
import { onAction } from "./ui-kit.js";

if (typeof document !== "undefined" && !document.documentElement.dataset.snReadBound) {
    document.documentElement.dataset.snReadBound = "1";
    document.addEventListener("click", e => {
        const link = e.target?.closest?.("[data-sn-read]");
        if (link && link.dataset.snRead) {
            markSingleScienceNoteRead(link.dataset.snRead);
        }
    });
}

onAction("data-sn-got-it", el => {
    const paperId = el.dataset.snGotIt;
    if (!paperId) { return; }
    const res = snoozeSingleScienceNote(paperId);
    if (res?.ok) {
        toast(`Got it — paused just this note until ${res.until}. Other research notes stay active.`, false, { tone: "info" });
    }
});

/**
 * Render a concise, independently snoozable science note for a research key in SCIENCE_PAPERS.
 * Returns "" when that specific note (or the global temporary focus pause) is active.
 */
export function scienceNote(key, { label = "Why this works", compact = false, locale = "" } = {}) {
    const ctx = resolveResearchContext(key, { locale: locale || state.settings?.place?.country || "" });
    if (!ctx) { return ""; }
    const { paper, scopeLabel } = ctx;
    if (!isScienceNoteVisible(state.settings, paper.id)) { return ""; }
    return html`
      <aside class="mp-science-note${compact ? " compact" : ""}" aria-label="${label}: ${paper.shortCite}">
        <p class="mp-sn-text"><b>${label}:</b> ${paper.why}</p>
        <div class="mp-sn-foot">
          <span class="mp-sn-cite">${scopeLabel} · ${paper.shortCite}</span>
          <span class="mp-sn-actions">
            <a class="mp-sn-link" href="${paper.url}" target="_blank" rel="noopener noreferrer" data-sn-read="${paper.id}" title="${paper.title}">Read paper ↗</a>
            <button type="button" class="mp-sn-btn" data-sn-got-it="${paper.id}" title="Pause only this note for 14–30 days">Got it</button>
          </span>
        </div>
      </aside>`;
}
