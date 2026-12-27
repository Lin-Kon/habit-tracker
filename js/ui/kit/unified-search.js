import { html, markup } from "./template.js";

/* unified-search.js: Reusable grouped search results view with scope filter pills
   (e.g. All (12), Palaces (2), Scenarios (4)), section counts, optional dividers,
   and "See all N →" expansion links. */

/**
 * Render grouped multi-section search results with scope filter pill buttons.
 * Each section:
 *   {
 *     id: string,
 *     title: string,
 *     pillLabel?: string,
 *     count: number,
 *     owned?: boolean,
 *     dividerBefore?: string,
 *     previewLimit?: number,
 *     render: (isExpanded: boolean) => string,
 *   }
 */
export function unifiedSearchView({
    query = "",
    activeScope = "all",
    scopeAttr = "data-usearch-scope",
    expandAttr = "data-usearch-expand",
    label = "Search results",
    pillsLabel = "Filter search results by category",
    emptyText = "",
    sections = [],
} = {}) {
    const safeScopeAttr = /^[a-z0-9-]+$/i.test(String(scopeAttr || "")) ? String(scopeAttr) : "data-usearch-scope";
    const safeExpandAttr = /^[a-z0-9-]+$/i.test(String(expandAttr || "")) ? String(expandAttr) : "data-usearch-expand";
    const list = sections.filter(Boolean);
    const totalAll = list.reduce((sum, s) => sum + (Number(s.count) || 0), 0);

    if (totalAll === 0) {
        return html`<p class="muted los-empty-hint">${emptyText || `No results match “${query}”.`}</p>`;
    }

    const pills = [
        { id: "all", label: `All (${totalAll})` },
        ...list.map(s => ({ id: s.id, label: `${s.pillLabel || s.title} (${s.count})` })),
    ];
    const showSec = id => activeScope === "all" || activeScope === id;
    let shownAnyOwned = false;

    return html`
      <div class="los-usearch" role="region" aria-label="${label}">
        <div class="los-usearch-pills" role="group" aria-label="${pillsLabel}">
          ${pills.map(p => {
              const active = activeScope === p.id;
              return html`<button type="button" class="los-usearch-pill${active ? " on" : ""}" aria-pressed="${String(active)}" ${markup(safeScopeAttr)}="${p.id}">${p.label}</button>`;
          })}
        </div>
        ${list.map(sec => {
            if (!showSec(sec.id) || !sec.count) { return ""; }
            const isExpanded = activeScope === sec.id;
            const canExpand = !isExpanded && Number.isFinite(sec.previewLimit) && sec.count > sec.previewLimit;
            const divider = sec.dividerBefore && shownAnyOwned && activeScope === "all"
                ? html`<div class="los-usearch-divider" role="separator"><span>${sec.dividerBefore}</span></div>`
                : "";
            if (sec.owned) { shownAnyOwned = true; }
            return html`
              ${divider}
              <section class="los-usearch-sec">
                <div class="los-usearch-head">
                  <h3 class="los-usearch-title${sec.owned ? " is-owned" : ""}">${sec.title} (${sec.count})</h3>
                  ${canExpand ? html`<button type="button" class="link-btn" ${markup(safeExpandAttr)}="${sec.id}">See all ${sec.count} →</button>` : ""}
                </div>
                ${typeof sec.render === "function" ? sec.render(isExpanded) : ""}
              </section>`;
        })}
      </div>`;
}
