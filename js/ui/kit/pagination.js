import { html, markup } from "./template.js";

/* pagination.js: Reusable accessible pagination bar for any paginated list or grid.
   Matches the calm styling of list-toolbar.js using .los-pager* classes. */

/**
 * Render a universal pagination control bar with optional items-per-page selector.
 * Stays visible whenever `totalPages > 1` or when `total` exceeds the smallest positive
 * page size option so users can always adjust back down after increasing page size.
 * @param {{
 *   page: number,
 *   totalPages: number,
 *   total?: number,
 *   summary?: string,
 *   attr?: string,
 *   label?: string,
 *   className?: string,
 *   prevLabel?: string,
 *   nextLabel?: string,
 *   pageSize?: number,
 *   pageSizeOptions?: Array<number | { value: number, label: string }>,
 *   pageSizeAttr?: string,
 *   pageSizeId?: string,
 *   pageSizeLabel?: string,
 * }} opts
 */
export function paginationBar({
    page = 1,
    totalPages = 1,
    total = 0,
    summary = "",
    attr = "data-page",
    label = "Pagination",
    className = "",
    prevLabel = "‹ Prev",
    nextLabel = "Next ›",
    pageSize = 0,
    pageSizeOptions = [],
    pageSizeAttr = "data-page-size",
    pageSizeId = "",
    pageSizeLabel = "Items per page",
} = {}) {
    const safeTotal = Math.max(1, Number(totalPages) || 1);
    const validOptions = Array.isArray(pageSizeOptions)
        ? pageSizeOptions
            .map(opt => (opt && typeof opt === "object"
                ? { value: Number(opt.value), label: String(opt.label) }
                : { value: Number(opt), label: `${Number(opt)} / page` }))
            .filter(opt => Number.isFinite(opt.value) && opt.value >= 0)
        : [];
    const positiveVals = validOptions.map(o => o.value).filter(v => v > 0);
    const minPositive = positiveVals.length ? Math.min(...positiveVals) : Infinity;
    const showSizePicker = validOptions.length > 1 && (total > minPositive || safeTotal > 1);
    if (safeTotal <= 1 && !showSizePicker) { return ""; }

    const safePage = Math.max(1, Math.min(safeTotal, Number(page) || 1));
    const cls = className ? `los-pager ${className}` : "los-pager";
    const safeAttr = /^[a-z0-9-]+$/i.test(String(attr || "")) ? String(attr) : "data-page";
    const safeSizeAttr = /^[a-z0-9-]+$/i.test(String(pageSizeAttr || "")) ? String(pageSizeAttr) : "data-page-size";

    return html`
      <nav class="${cls}" aria-label="${label}">
        ${summary ? html`<span class="los-pager-summary muted">${summary}</span>` : html`<span></span>`}
        <div class="los-pager-controls">
          ${showSizePicker ? html`
            <select${pageSizeId ? html` id="${pageSizeId}"` : ""} class="los-pager-size" ${markup(safeSizeAttr)} aria-label="${pageSizeLabel}">
              ${validOptions.map(o => html`<option value="${o.value}"${Number(pageSize) === o.value ? " selected" : ""}>${o.label}</option>`)}
            </select>` : ""}
          ${safeTotal > 1 ? html`
            <button type="button" class="btn-ghost los-pager-btn" ${markup(safeAttr)}="${safePage - 1}"${safePage <= 1 ? " disabled" : ""}>${prevLabel}</button>
            <span class="los-pager-lbl">${safePage} / ${safeTotal}</span>
            <button type="button" class="btn-ghost los-pager-btn" ${markup(safeAttr)}="${safePage + 1}"${safePage >= safeTotal ? " disabled" : ""}>${nextLabel}</button>` : ""}
        </div>
      </nav>`;
}
