/* quiet-mode.js: minimal, reversible Blank / Quiet Mode overlay with offline
   Step Away prompts. Hides UI chrome without tracking streaks, timers, or XP.
   Exit anytime via Esc, tap/click on backdrop, or Return. */

import { state } from "#domain/state.js";
import { STEP_AWAY_CATEGORIES, pickStepAwayPrompt } from "#domain/step-away-catalog.js";
import { dispatch } from "#application/dispatcher.js";

const OVERLAY_ID = "los-quiet-mode";
const BODY_CLASS = "is-quiet-mode";
const DEFAULT_LINE = "Leave your phone here. Come back whenever you're ready.";
const CATEGORY_LABELS = new Map(STEP_AWAY_CATEGORIES.map(c => [c.id, c.label]));

let lastFocused = null;
let onKeyDown = null;

export function isQuietModeOpen() {
    return typeof document !== "undefined" && Boolean(document.getElementById(OVERLAY_ID));
}

export function closeQuietMode() {
    if (typeof document === "undefined") { return false; }
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) { return false; }
    overlay.remove();
    document.body.classList.remove(BODY_CLASS);
    if (onKeyDown) {
        document.removeEventListener("keydown", onKeyDown, true);
        onKeyDown = null;
    }
    const prev = lastFocused;
    lastFocused = null;
    if (prev && typeof prev.focus === "function" && document.contains(prev)) {
        prev.focus();
    }
    return true;
}

export function openQuietMode({ line = "" } = {}) {
    if (typeof document === "undefined") { return false; }
    if (isQuietModeOpen()) { return true; }

    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let current = line ? null : pickStepAwayPrompt();

    const overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.className = "los-quiet-mode";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Quiet mode");
    overlay.setAttribute("tabindex", "-1");

    const inner = document.createElement("div");
    inner.className = "los-quiet-mode-inner";

    const kicker = document.createElement("span");
    kicker.className = "los-quiet-mode-kicker";

    const msg = document.createElement("p");
    msg.className = "los-quiet-mode-line";

    const sub = document.createElement("p");
    sub.className = "los-quiet-mode-sub";
    sub.textContent = DEFAULT_LINE;

    const renderPrompt = () => {
        if (current) {
            kicker.textContent = CATEGORY_LABELS.get(current.category) || "Step away";
            kicker.hidden = false;
            msg.textContent = current.prompt;
            sub.hidden = false;
        } else {
            kicker.hidden = true;
            msg.textContent = line || DEFAULT_LINE;
            sub.hidden = true;
        }
    };
    renderPrompt();

    const actions = document.createElement("div");
    actions.className = "los-quiet-mode-actions";

    const anotherBtn = document.createElement("button");
    anotherBtn.type = "button";
    anotherBtn.className = "btn-ghost los-quiet-mode-action";
    anotherBtn.textContent = "Another";
    anotherBtn.addEventListener("click", e => {
        e.stopPropagation();
        current = pickStepAwayPrompt({ excludeId: current?.id || null });
        renderPrompt();
    });

    const focusBtn = document.createElement("button");
    focusBtn.type = "button";
    focusBtn.className = "btn-ghost los-quiet-mode-action";
    const syncFocusLabel = () => {
        const active = Boolean(state.focusMode?.active);
        focusBtn.setAttribute("aria-pressed", String(active));
        focusBtn.textContent = active ? "Alerts silenced" : "Silence alerts";
    };
    syncFocusLabel();
    focusBtn.addEventListener("click", e => {
        e.stopPropagation();
        const next = !state.focusMode?.active;
        dispatch("focus/set", { active: next });
        syncFocusLabel();
    });

    const returnBtn = document.createElement("button");
    returnBtn.type = "button";
    returnBtn.className = "btn-ghost los-quiet-mode-return";
    returnBtn.textContent = "Return";
    returnBtn.addEventListener("click", e => {
        e.stopPropagation();
        closeQuietMode();
    });

    actions.append(anotherBtn, focusBtn, returnBtn);
    inner.append(kicker, msg, sub, actions);
    overlay.append(inner);
    overlay.addEventListener("click", () => closeQuietMode());

    onKeyDown = e => {
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            closeQuietMode();
        }
    };
    document.addEventListener("keydown", onKeyDown, true);
    document.body.classList.add(BODY_CLASS);
    document.body.append(overlay);
    returnBtn.focus();
    return true;
}

export function toggleQuietMode(opts) {
    return isQuietModeOpen() ? !closeQuietMode() : openQuietMode(opts);
}
