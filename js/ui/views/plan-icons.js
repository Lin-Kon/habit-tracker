import { html } from "#ui/kit/template.js";

/* Canonical plan icons copied directly from the Plan homepage (view-plan.js).
   Reuse these everywhere instead of creating new icons or Unicode glyphs. */
const HAB_ICON = html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`;
const TASK_ICON = html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m9 12 2 2 4-4"/></svg>`;
const GOAL_ICON = html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>`;
const PROMISE_ICON = html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4 9l8 12 8-12-8-9Z"/></svg>`;
const CAL_ICON = html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`;
const PLUS_ICON = html`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;
const CHECK_ICON = html`<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>`;

export const PLAN_ICONS = Object.freeze({
    hab: HAB_ICON,
    habit: HAB_ICON,
    tasks: TASK_ICON,
    task: TASK_ICON,
    goals: GOAL_ICON,
    goal: GOAL_ICON,
    promises: PROMISE_ICON,
    promise: PROMISE_ICON,
    cal: CAL_ICON,
    plus: PLUS_ICON,
    check: CHECK_ICON,
});

export function planIcon(key, className = "los-plan-icon") {
    const svg = PLAN_ICONS[key];
    if (!svg) { return ""; }
    return html`<span class="${className}" aria-hidden="true" style="display:inline-flex;align-items:center;vertical-align:-2px;margin-right:5px;flex:0 0 auto">${svg}</span>`;
}
