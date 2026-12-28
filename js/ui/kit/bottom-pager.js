import { state } from "#domain/state.js";
import { commit } from "#application/commit.js";
import { html, markup } from "./template.js";
import { onChange, render } from "./ui-kit.js";

/* bottom-pager.js: Universal thumb-zone sibling pager bar for detail pages and multi-item views.
   Default ON (state.settings.showBottomPager !== false) for ergonomic mobile reach and WCAG parity
   with horizontal swipe; users can toggle it off in Settings. */

export function isBottomPagerEnabled() {
    return state.settings?.showBottomPager !== false;
}

export function setBottomPagerEnabled(enabled) {
    state.settings = state.settings || {};
    state.settings.showBottomPager = Boolean(enabled);
    commit();
}

/**
 * Render a universal thumb-friendly bottom prev/next sibling pager bar.
 * @param {{
 *   label?: string,
 *   index: number,
 *   total: number,
 *   prevAttrs?: string,
 *   nextAttrs?: string,
 *   prevTitle?: string,
 *   nextTitle?: string,
 *   hasPrev?: boolean,
 *   hasNext?: boolean,
 *   force?: boolean,
 * }} opts
 */
export function bottomPager({
    label = "items",
    index = 0,
    total = 0,
    prevAttrs = "",
    nextAttrs = "",
    prevTitle = "",
    nextTitle = "",
    hasPrev = false,
    hasNext = false,
    force = false,
} = {}) {
    if (total < 2) { return ""; }
    if (!force && !isBottomPagerEnabled()) { return ""; }
    const pAttr = prevAttrs ? markup(` ${prevAttrs.trim()}`) : "";
    const nAttr = nextAttrs ? markup(` ${nextAttrs.trim()}`) : "";
    return html`
      <nav class="los-card pd-footer-nav" aria-label="Browse ${label}">
        <button type="button" class="btn-ghost pd-fn-btn is-prev"${pAttr}${hasPrev ? "" : " disabled"}>
          <span class="pd-fn-dir">‹ Previous</span>
          ${prevTitle ? html`<span class="pd-fn-title">${prevTitle}</span>` : ""}
        </button>
        <span class="meta mp-tabular pd-fn-count">${index + 1} / ${total}</span>
        <button type="button" class="btn-ghost pd-fn-btn is-next"${nAttr}${hasNext ? "" : " disabled"}>
          <span class="pd-fn-dir">Next ›</span>
          ${nextTitle ? html`<span class="pd-fn-title">${nextTitle}</span>` : ""}
        </button>
      </nav>`;
}

export function bottomPagerPrefRow() {
    const enabled = isBottomPagerEnabled();
    return html`
      <label class="los-pref-row">
        <span class="los-pref-copy"><b>Bottom prev/next bar</b><small>Show thumb-friendly sibling navigation at the bottom of detail pages and zones.</small></span>
        <input type="checkbox" data-pref-bottom-pager="1"${enabled ? " checked" : ""} aria-label="Show bottom prev/next bar">
      </label>`;
}

onChange("data-pref-bottom-pager", el => {
    setBottomPagerEnabled(Boolean(el.checked));
    render();
});
