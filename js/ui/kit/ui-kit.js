export { avatarSize, openSec } from "#domain/core.js";
export { PAL } from "#domain/habits.js";
export { TODAY, fmt, pct, r1 } from "#domain/time-math.js";

import { html, markup } from "./template.js";

/* ui-kit.js: shared building blocks for every screen.
   - ring(): one progress ring used everywhere, with a smooth animation when its value changes.
   - onAction() / onInput(): register a handler for a data attribute or an element id. A feature adds its own
     handlers here instead of growing the main click listener in app.js.
   - chipRow(): one row of selectable chips. */
export const clamp100 = n => Math.min(100, Math.max(0, Math.round(n)));
/* Last shown value of each ring, so the next render can animate from it. Keys look like "day", "g:<id>", "o:<id>". */
export const ringMemory = new Map();
/* A progress ring with the percentage centred in tabular numerals. key (optional) enables the animation. */
export function ring(p, colour, size, key = "") {
    const to = clamp100(p), r = size / 2 - 4, c = 2 * Math.PI * r, mid = size / 2;
    const from = key && ringMemory.has(key) ? ringMemory.get(key) : to;
    const offset = v => (c * (1 - v / 100)).toFixed(2);
    return html`<div class="tring" style="--c:${colour};width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="tr-bg" cx="${mid}" cy="${mid}" r="${r}"/><circle class="tr-fg" cx="${mid}" cy="${mid}" r="${r}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset(from)}" data-key="${key}" data-from="${from}" data-to="${to}" data-c="${c.toFixed(2)}" transform="rotate(-90 ${mid} ${mid})"/></svg><b class="tnum">${to}%</b></div>`;
}
/* Call after a render. Moves each changed ring from its old value to its new one. */
export function mountRings(root) {
    root.querySelectorAll(".tr-fg").forEach(el => {
        const { key, from, to, c } = el.dataset;
        if (key) { ringMemory.set(key, +to); }
        if (from === to) { return; }
        requestAnimationFrame(() => requestAnimationFrame(() => {
            el.style.strokeDashoffset = (c * (1 - to / 100)).toFixed(2);
        }));
    });
}
/* ---- handlers. Each returns true when it handled the event. */
export const ACTION_HANDLERS = [];
export const INPUT_HANDLERS = new Map();
/* attr: a data attribute name such as "data-tsort". fn(element, event) runs when a matching element is clicked. Return false to pass the click on. */
export function onAction(attr, fn) { ACTION_HANDLERS.push([attr, fn]); }
/* id: an element id. fn(element, event) runs when that field changes. */
export function onInput(id, fn) { INPUT_HANDLERS.set(id, fn); }
export function dispatchAction(e) {
    for (const [attr, fn] of ACTION_HANDLERS) {
        const el = e.target.closest && e.target.closest("[" + attr + "]");
        if (el && fn(el, e) !== false) { return true; }
    }
    return false;
}
/* attr: a data attribute. fn(element, event) runs when a field carrying it changes. Return false to pass the field on. */
export const CHANGE_HANDLERS = [];
export function onChange(attr, fn) { CHANGE_HANDLERS.push([attr, fn]); }
export function dispatchChange(e) {
    for (const [attr, fn] of CHANGE_HANDLERS) {
        if (e.target.hasAttribute && e.target.hasAttribute(attr) && fn(e.target, e) !== false) { return true; }
    }
    return false;
}
export function dispatchInput(e) {
    const fn = INPUT_HANDLERS.get(e.target.id);
    if (!fn) { return false; }
    fn(e.target, e);
    return true;
}
/* A select from a list of [value, label] pairs; cur is the selected value (compared as text, so 6 and "6" match). */
export const selectBox = (id, list, cur) => html`<select id="${id}">${list.map(([x, l]) => html`<option value="${x}"${String(cur) === String(x) ? " selected" : ""}>${l}</option>`)}</select>`;
/* A row of chips. attr is the data attribute name each chip carries; active is the selected value; text of a chip is plain text or a template result. */
export function chipRow(attr, items, active, label) {
    return html`<div class="tchips" role="group" aria-label="${label}">${items.map(([value, text]) => html`<button class="tab chip" ${markup(attr)}="${value}" aria-pressed="${String(value === active)}">${text}</button>`)}</div>`;
}
/* One listener per event type. Handlers registered above run first, and they only match their own attributes or ids. */
if (typeof document !== "undefined") {
    document.addEventListener("click", dispatchAction);
    document.addEventListener("change", e => { dispatchInput(e) || dispatchChange(e); });
}
/* ---- render: the screen is drawn by ui.js, which registers itself here at start-up.
   Every other module calls render() from this file, so none of them imports the screen table. */
export let rendererFn = () => { };
export function setRenderer(fn) { rendererFn = fn; }
export function render() { rendererFn(); }

/** Run a DOM update inside the View Transitions API when supported and motion is allowed. */
export function withViewTransition(updateFn) {
    if (typeof updateFn !== "function") { return; }
    const reduced = typeof window !== "undefined"
        && typeof window.matchMedia === "function"
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && typeof document !== "undefined" && typeof document.startViewTransition === "function") {
        try {
            return document.startViewTransition(() => updateFn());
        } catch {
            // Fall through to synchronous update if transition API rejects.
        }
    }
    return updateFn();
}
/* true while a LAN sync is live (set by lan-sync.js) */

/* Functions to run when the sync overlay closes. lan-sync.js registers its cleanup here. */
export const overlayClosers = [];
export function onOverlayClose(fn) { overlayClosers.push(fn); }
export function runOverlayClosers() { overlayClosers.forEach(fn => fn()); }
/* ---- forms. Every form submit is prevented, then handed to the handler registered for the form's id. */
export const SUBMIT_HANDLERS = new Map();
export function onSubmit(formId, fn) { SUBMIT_HANDLERS.set(formId, fn); }
if (typeof document !== "undefined") {
    document.addEventListener("submit", e => {
        e.preventDefault();
        const fn = SUBMIT_HANDLERS.get(e.target.id);
        if (fn) { fn(e.target, e); }
    });
}
/* Show a message under the habit form, or clear it when m is empty. */
export function formErr(m) {
    const e = document.getElementById("ferr");
    if (e) {
        e.textContent = m;
        e.hidden = !m;
    }
    if (m) {
        const n = document.getElementById("n");
        if (n) { n.focus(); }
    }
}
/* Show a message under the category form, or clear it when m is empty. */
export function catErr(m) {
    const e = document.getElementById("cerr");
    if (e) {
        e.textContent = m;
        e.hidden = !m;
    }
}

const cardDensityObserver = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(entries => {
        for (const entry of entries) {
            const w = entry.contentBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
            if (w > 0) {
                entry.target.dataset.density = w < 420 ? "compact" : "default";
            }
        }
    })
    : null;

export function observeCardDensity(root = document) {
    if (!cardDensityObserver) {
        return;
    }
    root.querySelectorAll(".habit.sm").forEach(card => {
        if (card.dataset.bound === "density") {
            return;
        }
        card.dataset.bound = "density";
        cardDensityObserver.observe(card);
    });
}

/** Disable a button (or a form's submit button) and mark aria-busy while an async action runs. */
export async function runBusy(el, fn) {
    const btn = el && el.tagName === "FORM" && typeof el.querySelector === "function"
        ? el.querySelector('button[type="submit"]')
        : el;
    if (btn) {
        if (btn.disabled) { return; }
        btn.disabled = true;
        btn.setAttribute?.("aria-busy", "true");
    }
    try {
        await fn();
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.removeAttribute?.("aria-busy");
        }
    }
}

/** Shared surface-aware page hero modeled on Home's hero card. */
export function pageHero({
    visual = "",
    icon = "",
    title = "",
    titleId = "",
    meta = "",
    topAction = "",
    next = "",
    note = "",
    cta = "",
    empty = false,
    doneAll = false,
    ariaLabel = "",
} = {}) {
    const cls = `page-hero${empty ? " page-hero-empty" : ""}${doneAll ? " done-all" : ""}`;
    const lead = empty
        ? html`<span class="page-hero-icon" aria-hidden="true">${icon || "＋"}</span>`
        : visual;
    return html`<section class="${cls}"${titleId ? html` aria-labelledby="${titleId}"` : ariaLabel ? html` aria-label="${ariaLabel}"` : ""}>
        ${lead}
        <div class="page-hero-body">
            <div class="page-hero-top">
                <b${titleId ? html` id="${titleId}"` : ""}>${title}</b>
                ${meta ? html`<span class="meta">${meta}</span>` : ""}
                ${topAction}
            </div>
            ${next ? html`<div class="meta page-hero-next">${next}</div>` : ""}
            ${note ? html`<p class="meta page-hero-note">${note}</p>` : ""}
        </div>
        ${cta}
    </section>`;
}
