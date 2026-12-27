import { html, markup } from "./template.js";

/* overflow-menu.js: Reusable accessible ⋮ overflow menu using native <details>.
   Matches calm Life OS styling with .los-more-menu* classes. */

/**
 * Render a ⋮ action menu popover.
 * Each item: `{ label, attr, value?, active?, pressed?, expanded?, disabled? }`.
 * @param {{
 *   label?: string,
 *   title?: string,
 *   items: Array<{
 *     label: string,
 *     attr: string,
 *     value?: string,
 *     active?: boolean,
 *     pressed?: boolean,
 *     expanded?: boolean,
 *     disabled?: boolean,
 *   }>,
 *   className?: string,
 * }} opts
 */
export function overflowMenu({
    label = "More options",
    title = "More options",
    items = [],
    className = "",
} = {}) {
    const visible = items.filter(Boolean);
    if (!visible.length) { return ""; }
    const cls = className ? `los-more-menu ${className}` : "los-more-menu";
    return html`
      <details class="${cls}">
        <summary class="btn-ghost los-menu-btn" aria-label="${label}" title="${title}">⋮</summary>
        <div class="los-menu-pop" role="menu">
          ${visible.map(it => {
              const safeAttr = /^[a-z0-9-]+$/i.test(String(it.attr || "")) ? String(it.attr) : "data-action";
              const attrMarkup = it.value !== undefined && it.value !== null
                  ? html` ${markup(safeAttr)}="${it.value}"`
                  : html` ${markup(safeAttr)}`;
              const pressedMarkup = typeof it.pressed === "boolean" ? html` aria-pressed="${String(it.pressed)}"` : "";
              const expandedMarkup = typeof it.expanded === "boolean" ? html` aria-expanded="${String(it.expanded)}"` : "";
              const disabledMarkup = it.disabled ? html` disabled aria-disabled="true"` : "";
              return html`<button type="button" role="menuitem" class="los-menu-item${it.active ? " on" : ""}"${attrMarkup}${pressedMarkup}${expandedMarkup}${disabledMarkup}>${it.label}</button>`;
          })}
        </div>
      </details>`;
}
