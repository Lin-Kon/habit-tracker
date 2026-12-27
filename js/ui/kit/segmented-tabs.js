import { html, markup } from "./template.js";

/* segmented-tabs.js: Reusable accessible single-level segmented tab switcher.
   Matches the calm pill styling of list-toolbar.js using .los-segmented* classes. */

/**
 * Render a pill-style tablist with optional one-line hint below it.
 * @param {{
 *   tabs: Array<{ id: string, label: string }>,
 *   activeId: string,
 *   attr?: string,
 *   label?: string,
 *   hint?: string,
 *   className?: string,
 * }} opts
 */
export function segmentedTabs({
    tabs = [],
    activeId = "",
    attr = "data-tab",
    label = "Sections",
    hint = "",
    className = "",
} = {}) {
    if (!tabs.length) { return ""; }
    const safeAttr = /^[a-z0-9-]+$/i.test(String(attr || "")) ? String(attr) : "data-tab";
    const cls = className ? `los-segmented ${className}` : "los-segmented";
    return html`
      <div class="los-tabs-wrap">
        <div class="${cls}" role="tablist" aria-label="${label}">
          ${tabs.map(t => {
              const active = t.id === activeId;
              return html`<button type="button" role="tab" class="los-seg-btn${active ? " on" : ""}" aria-selected="${String(active)}" ${markup(safeAttr)}="${t.id}">${t.label}</button>`;
          })}
        </div>
        ${hint ? html`<p class="los-mode-hint">${hint}</p>` : ""}
      </div>`;
}
