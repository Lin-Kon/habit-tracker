import { html, markup } from "./template.js";

/* item-grid.js: Reusable DRY media-card / compact-grid / list-row kit.
   Canonical card flow: media -> title + badge -> description/meta -> tags -> extra -> actions.
   Use alongside list-toolbar.js and pagination.js for any browsable collection. */

/**
 * Wrap rendered `itemCard()` elements in the layout container matching `viewMode`.
 * @param {{ items: string[], viewMode?: "cards" | "compact" | "list", className?: string }} opts
 */
export function itemGrid({ items = [], viewMode = "cards", className = "" } = {}) {
    const baseCls = viewMode === "list"
        ? "los-gal-list"
        : (viewMode === "compact" ? "los-gal-grid is-compact" : "los-gal-grid");
    const cls = className ? `${baseCls} ${className}` : baseCls;
    return html`<div class="${cls}">${items}</div>`;
}

/**
 * Render a single item in either card/compact mode or horizontal list-row mode.
 * Set `expanded: true` when `extra` holds an open form/panel so it spans full width in grids.
 * Pass `hitAttrs` (raw attribute string, e.g. `data-plan-jump="tasks" data-plan-item="1"`) to make the main body clickable without a separate Open button.
 * @param {{
 *   viewMode?: "cards" | "compact" | "list",
 *   className?: string,
 *   style?: string,
 *   media?: string,
 *   title: string,
 *   badge?: string,
 *   meta?: string,
 *   description?: string,
 *   tags?: string,
 *   extra?: string,
 *   actions?: string,
 *   expanded?: boolean,
 *   hitAttrs?: string,
 *   ariaLabel?: string,
 * }} opts
 */
function itemListRow({ cls, styleAttr, title, meta, badge, description, extra, actions, hitAttrs, ariaLabel }) {
    const main = html`
        <span class="los-gal-row-main">
          <b>${title}${meta ? html` <span class="meta">· ${meta}</span>` : ""}${badge ? html` ${badge}` : ""}</b>
          ${description ? html`<small class="muted">${description}</small>` : ""}
          ${extra ? html`<div class="los-gal-extra">${extra}</div>` : ""}
        </span>`;
    return html`
      <article class="${cls}"${styleAttr}>
        ${hitAttrs ? html`<button type="button" class="los-gal-row-hit"${hitAttrs} aria-label="${ariaLabel}">${main}</button>` : main}
        ${actions ? html`<div class="los-gal-row-actions">${actions}</div>` : ""}
      </article>`;
}

function itemGridCardButton({ media, title, badge, meta, description, tags, extra, hitAttrs, ariaLabel }) {
    return html`
        <button type="button" class="los-gal-card-hit"${hitAttrs} aria-label="${ariaLabel}">
          ${media ? html`<span class="los-gal-thumb">${media}</span>` : ""}
          <span class="los-gal-body">
            <span class="los-gal-title-row">
              <b class="los-gal-name">${title}</b>
              ${badge || (meta ? html`<span class="meta mp-tabular">${meta}</span>` : "")}
            </span>
            ${description ? html`<span class="muted los-gal-sub">${description}</span>` : ""}
            ${tags ? html`<span class="los-gal-tags">${tags}</span>` : ""}
            ${extra ? html`<span class="los-gal-extra">${extra}</span>` : ""}
          </span>
        </button>`;
}

function itemGridCardStatic({ media, title, badge, meta, description, tags, extra }) {
    return html`
        ${media ? html`<div class="los-gal-thumb">${media}</div>` : ""}
        <div class="los-gal-body">
          <div class="los-gal-title-row">
            <b class="los-gal-name">${title}</b>
            ${badge || (meta ? html`<span class="meta mp-tabular">${meta}</span>` : "")}
          </div>
          ${description ? html`<p class="muted los-gal-sub">${description}</p>` : ""}
          ${tags ? html`<div class="los-gal-tags">${tags}</div>` : ""}
          ${extra ? html`<div class="los-gal-extra">${extra}</div>` : ""}
        </div>`;
}

function itemGridCard(props) {
    const body = props.hitAttrs ? itemGridCardButton(props) : itemGridCardStatic(props);
    return html`
      <article class="${props.cls}"${props.styleAttr}>
        ${body}
        ${props.actions ? html`<div class="los-gal-actions">${props.actions}</div>` : ""}
      </article>`;
}

export function itemCard(opts = {}) {
    const {
        viewMode = "cards",
        className = "",
        style = "",
        expanded = false,
        hitAttrs = "",
        ariaLabel = "",
    } = opts;
    const styleAttr = style ? html` style="${style}"` : "";
    const expCls = expanded ? " is-expanded" : "";
    const baseCls = viewMode === "list" ? "los-card los-gal-row" : "los-card los-gal-card";
    const cls = className ? `${baseCls} ${className}${expCls}` : `${baseCls}${expCls}`;
    const label = ariaLabel || `Open ${opts.title || "item"}`;
    const props = { ...opts, cls, styleAttr, hitAttrs: hitAttrs ? markup(` ${hitAttrs.trim()}`) : "", ariaLabel: label };
    return viewMode === "list"
        ? itemListRow(props)
        : itemGridCard(props);
}
