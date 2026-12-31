import { TODAY, WD, addDays, formatDate, parse } from "#domain/time-math.js";
import { html, markup } from "./template.js";

/* date-strip.js: Reusable horizontal/grid date-picker strip for any feature.
   Defaults to the last 7 days ending today using data-pickday so existing callers
   keep working unchanged, while accepting custom windows, explicit date lists,
   custom action attributes, bounds, relative labels, and per-day metadata. */

const SAFE_ATTR_RE = /^data-[a-z0-9-]+$/i;

/**
 * Resolve the ordered list of ISO date strings for the strip.
 * @param {{
 *   dates?: string[],
 *   anchorDate?: string,
 *   before?: number,
 *   after?: number,
 *   includeAnchor?: boolean,
 * }} opts
 * @returns {string[]}
 */
export function resolveDateStripDates({
    dates,
    anchorDate = TODAY(),
    before = 6,
    after = 0,
    includeAnchor = true,
} = {}) {
    if (Array.isArray(dates)) {
        return dates.filter(d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d));
    }
    const back = Math.max(0, Math.floor(Number(before) || 0));
    const ahead = Math.max(0, Math.floor(Number(after) || 0));
    const out = [];
    for (let i = -back; i <= ahead; i++) {
        if (i === 0 && !includeAnchor) { continue; }
        out.push(addDays(anchorDate, i));
    }
    return out;
}

/**
 * Render a reusable date strip.
 * Supports both `dateStrip(activeDate)` (backward compatible 7-day strip)
 * and `dateStrip(activeDate, options)` or `dateStrip(options)`.
 *
 * @param {string | {
 *   activeDate?: string,
 *   anchorDate?: string,
 *   dates?: string[],
 *   before?: number,
 *   after?: number,
 *   includeAnchor?: boolean,
 *   attr?: string,
 *   label?: string,
 *   className?: string,
 *   compact?: boolean,
 *   plain?: boolean,
 *   relativeLabels?: boolean,
 *   minDate?: string,
 *   maxDate?: string,
 *   formatLabel?: (iso: string, ctx: { isToday: boolean, isYesterday: boolean, isTomorrow: boolean, weekday: string }) => string,
 *   formatSub?: (iso: string, ctx: { dayOfMonth: number, shortDate: string }) => string | number,
 *   getDayMeta?: (iso: string) => { badge?: string, dot?: boolean, ariaLabel?: string, disabled?: boolean, className?: string } | null,
 * }} [activeOrOpts]
 * @param {{
 *   anchorDate?: string,
 *   dates?: string[],
 *   before?: number,
 *   after?: number,
 *   includeAnchor?: boolean,
 *   attr?: string,
 *   label?: string,
 *   className?: string,
 *   compact?: boolean,
 *   plain?: boolean,
 *   relativeLabels?: boolean,
 *   minDate?: string,
 *   maxDate?: string,
 *   formatLabel?: (iso: string, ctx: { isToday: boolean, isYesterday: boolean, isTomorrow: boolean, weekday: string }) => string,
 *   formatSub?: (iso: string, ctx: { dayOfMonth: number, shortDate: string }) => string | number,
 *   getDayMeta?: (iso: string) => { badge?: string, dot?: boolean, ariaLabel?: string, disabled?: boolean, className?: string } | null,
 * }} [maybeOpts]
 */
export function dateStrip(activeOrOpts = TODAY(), maybeOpts = {}) {
    const today = TODAY();
    const yesterday = addDays(today, -1);
    const tomorrow = addDays(today, 1);

    const opts = typeof activeOrOpts === "object" && activeOrOpts !== null
        ? activeOrOpts
        : { activeDate: activeOrOpts, ...maybeOpts };

    const activeDate = typeof opts.activeDate === "string" ? opts.activeDate : today;
    const days = resolveDateStripDates({
        dates: opts.dates,
        anchorDate: opts.anchorDate || today,
        before: opts.before,
        after: opts.after,
        includeAnchor: opts.includeAnchor,
    });
    if (!days.length) { return ""; }

    const safeAttr = SAFE_ATTR_RE.test(String(opts.attr || "")) ? String(opts.attr) : "data-pickday";
    const defaultLabel = !Array.isArray(opts.dates) && (opts.before ?? 6) === 6 && (opts.after ?? 0) === 0 && (opts.includeAnchor ?? true)
        ? "Last 7 days"
        : "Choose a date";
    const ariaLabel = typeof opts.label === "string" && opts.label.trim() ? opts.label.trim() : defaultLabel;

    const clsParts = ["date-strip"];
    if (opts.compact) { clsParts.push("date-strip--compact"); }
    if (opts.plain) { clsParts.push("date-strip--plain"); }
    if (opts.className) { clsParts.push(opts.className); }

    return html`<div class="${clsParts.join(" ")}" role="group" aria-label="${ariaLabel}">${days.map(d => {
        const dt = parse(d);
        const isToday = d === today;
        const isYesterday = d === yesterday;
        const isTomorrow = d === tomorrow;
        const isActive = d === activeDate;
        const weekday = WD[dt.getDay()];
        const dayOfMonth = dt.getDate();
        const shortDate = formatDate(d, "short");

        const topLabel = typeof opts.formatLabel === "function"
            ? opts.formatLabel(d, { isToday, isYesterday, isTomorrow, weekday })
            : opts.relativeLabels
                ? (isToday ? "Today" : isYesterday ? "Yesterday" : isTomorrow ? "Tomorrow" : weekday)
                : (isToday ? "Today" : weekday);

        const subLabel = typeof opts.formatSub === "function"
            ? opts.formatSub(d, { dayOfMonth, shortDate })
            : dayOfMonth;

        const meta = typeof opts.getDayMeta === "function" ? (opts.getDayMeta(d) || {}) : {};
        const outOfBounds = Boolean((opts.minDate && d < opts.minDate) || (opts.maxDate && d > opts.maxDate));
        const disabled = Boolean(outOfBounds || meta.disabled);

        const pillCls = ["date-pill"];
        if (isActive) { pillCls.push("active"); }
        if (meta.className) { pillCls.push(meta.className); }

        const pillAria = meta.ariaLabel
            ? html` aria-label="${meta.ariaLabel}"`
            : "";

        const hasSub = subLabel !== "" && subLabel !== null && subLabel !== undefined;
        return html`<button type="button" class="${pillCls.join(" ")}" ${markup(safeAttr)}="${d}" aria-pressed="${String(isActive)}"${pillAria}${disabled ? html` disabled` : ""}><span>${topLabel}</span>${hasSub ? html`<b>${subLabel}</b>` : ""}${meta.badge ? html`<small class="date-pill-badge">${meta.badge}</small>` : ""}${meta.dot ? html`<i class="date-pill-dot" aria-hidden="true"></i>` : ""}</button>`;
    })}</div>`;
}
