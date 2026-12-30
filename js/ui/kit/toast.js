import { html } from "./template.js";
import { evaluateComboEgg } from "#domain/easter-eggs.js";
import { getEasterEggs } from "#application/ports.js";

/* toast.js: unified, stackable toast queue for all confirmations and adjustments.
   Renders inside #toast (so existing selectors/E2E assertions continue to match).
   Positioning lives in styles/overlays.css: bottom-center above the nav bar on mobile,
   top-right on tablet/desktop. */
export let toastT;
const MAX_TOASTS = 4;

function getStack() {
    let stack = document.getElementById("toast");
    if (!stack) {
        stack = document.createElement("div");
        stack.id = "toast";
        stack.className = "toast-stack";
        stack.setAttribute("role", "status");
        stack.setAttribute("aria-live", "polite");
        document.body.appendChild(stack);
    } else if (stack.classList && !stack.classList.contains("toast-stack")) {
        stack.className = "toast-stack";
    }
    return stack;
}

function dismissItem(stack, item, after) {
    if (item.dataset && item.dataset.closing === "1") { return; }
    if (item.dataset) { item.dataset.closing = "1"; }
    if (item.classList && typeof item.classList.remove === "function") {
        item.classList.remove("show");
        item.classList.add("leaving");
    }
    setTimeout(() => {
        if (typeof item.remove === "function") {
            item.remove();
        }
        if (stack.children && !stack.children.length && typeof stack.remove === "function") {
            stack.remove();
        }
        if (typeof after === "function") {
            after();
        }
    }, 260);
}

/**
 * Show a brief animated toast inside the unified stack.
 * Supports both legacy `toast(text, true)` (global `data-undo`) and `opts.onUndo` callback.
 * @param {string} text
 * @param {boolean} [undo]
 * @param {{ tone?: "ok" | "warn" | "err" | "info", duration?: number, onUndo?: (() => void) | null }} [opts]
 */
function pruneToastStack(stack) {
    const kids = stack.children;
    if (!kids) { return; }
    let activeCount = 0;
    for (let i = 0; i < kids.length; i++) {
        if (!kids[i]?.dataset?.closing) { activeCount++; }
    }
    if (activeCount < MAX_TOASTS) { return; }
    for (let i = kids.length - 1; i >= 0 && activeCount >= MAX_TOASTS; i--) {
        const oldest = kids[i];
        if (oldest && !oldest.dataset?.closing) {
            dismissItem(stack, oldest);
            activeCount--;
        }
    }
}

const toastTimers = new WeakMap();

function wireToastLifecycle(stack, item, duration, onUndo) {
    let closed = false;
    let remaining = duration;
    let startTime = Date.now();
    let timer;

    const dismiss = () => {
        if (closed) { return; }
        closed = true;
        clearTimeout(timer);
        toastTimers.delete(item);
        dismissItem(stack, item);
    };
    const resume = () => {
        if (closed) { return; }
        startTime = Date.now();
        timer = setTimeout(dismiss, remaining);
        toastT = timer;
    };
    const pause = () => {
        if (closed) { return; }
        clearTimeout(timer);
        remaining = Math.max(0, remaining - (Date.now() - startTime));
    };
    const reset = (nextDuration = duration) => {
        if (closed) { return; }
        clearTimeout(timer);
        remaining = nextDuration;
        resume();
    };

    toastTimers.set(item, { reset });
    item.addEventListener?.("mouseenter", pause);
    item.addEventListener?.("mouseleave", resume);
    if (typeof item.querySelector === "function") {
        item.querySelector(".toast-close")?.addEventListener?.("click", dismiss);
        item.querySelector(".toast-undo")?.addEventListener?.("click", () => {
            if (typeof onUndo === "function") { onUndo(); }
            dismiss();
        });
    }
    resume();
}

function findMatchingToast(stack, key) {
    const kids = stack.children;
    if (!kids || !key) { return null; }
    for (let i = 0; i < kids.length; i++) {
        const el = kids[i];
        if (el && el.dataset?.closing !== "1" && el.dataset?.toastKey === key) {
            return el;
        }
    }
    return null;
}

function updateComboScoreboard(item, next) {
    const eggStore = getEasterEggs();
    const { nextState, isRecord, unlockedEgg, changed } = evaluateComboEgg(eggStore.loadEasterEggs(), next);
    if (changed) { eggStore.saveEasterEggs(nextState); }

    if (next >= 3 || nextState.unlocked["toast-combo-5"]) {
        let board = typeof item.querySelector === "function" ? item.querySelector(".toast-score") : null;
        if (!board && typeof document.createElement === "function") {
            board = document.createElement("span");
            board.className = "toast-score";
            item.appendChild?.(board);
        }
        if (board) {
            board.textContent = isRecord ? `New best ${nextState.comboBest}×` : `Best ${nextState.comboBest}×`;
            board.classList?.toggle("is-record", isRecord);
        }
    }

    if (unlockedEgg) {
        toast(unlockedEgg.line, false, { tone: unlockedEgg.tone || "ok", duration: 4800, skipCombo: true });
    }
    return isRecord;
}

function bumpToastCount(item, duration) {
    const next = (Number(item.dataset?.toastCount) || 1) + 1;
    if (item.dataset) { item.dataset.toastCount = String(next); }
    const isRecord = updateComboScoreboard(item, next);

    let badge = typeof item.querySelector === "function" ? item.querySelector(".toast-count") : null;
    if (!badge && typeof document.createElement === "function") {
        badge = document.createElement("span");
        badge.className = "toast-count";
        item.appendChild?.(badge);
    }
    if (badge) {
        badge.textContent = `×${next}`;
        badge.setAttribute?.("aria-label", `Repeated ${next} times`);
        if (badge.classList) {
            badge.classList.toggle("is-record", isRecord);
            badge.classList.remove("is-bump");
            void badge.offsetWidth;
            badge.classList.add("is-bump");
        }
    }
    if (item.classList) {
        item.classList.remove("is-pulse");
        void item.offsetWidth;
        item.classList.add("is-pulse");
    }
    const bar = typeof item.querySelector === "function" ? item.querySelector(".toast-bar") : null;
    if (bar && bar.style) {
        bar.style.animation = "none";
        void bar.offsetWidth;
        bar.style.animation = "";
        bar.style.animationDuration = `${duration}ms`;
    }
    toastTimers.get(item)?.reset(duration);
}

export function toast(text, undo = false, opts = {}) {
    if (typeof document === "undefined" || !document.body) { return; }
    const stack = getStack();
    stack.hidden = false;

    const tone = opts.tone || (typeof text === "string" && /\bfailed\b|\bcould not\b|\binvalid\b/i.test(text) ? "err" : "");
    const hasUndo = Boolean(undo || opts.onUndo);
    const duration = opts.duration || (hasUndo ? 10000 : 3800);
    const dedupeKey = (hasUndo || opts.skipCombo) ? "" : `${tone}|${String(text ?? "")}`;

    if (dedupeKey) {
        const existing = findMatchingToast(stack, dedupeKey);
        if (existing) {
            bumpToastCount(existing, duration);
            return;
        }
    }

    pruneToastStack(stack);

    const item = document.createElement("div");
    item.className = "toast-item" + (tone ? ` toast-item--${tone}` : "");
    if (item.dataset && dedupeKey) {
        item.dataset.toastKey = dedupeKey;
        item.dataset.toastCount = "1";
    }
    const undoBtn = opts.onUndo
        ? html`<button type="button" class="toast-undo">Undo</button>`
        : undo
            ? html`<button type="button" class="toast-undo" data-undo>Undo</button>`
            : "";

    item.innerHTML = html`<span class="toast-dot" aria-hidden="true"></span><span class="toast-txt">${text}</span><div class="toast-actions">${undoBtn}<button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button></div><div class="toast-bar" style="animation-duration:${duration}ms"></div>`;

    if (typeof stack.prepend === "function") { stack.prepend(item); }
    else if (typeof stack.appendChild === "function") { stack.appendChild(item); }

    if (typeof item.classList?.add === "function") {
        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => requestAnimationFrame(() => item.classList.add("show")));
        } else {
            item.classList.add("show");
        }
    }

    wireToastLifecycle(stack, item, duration, opts.onUndo);
}

/**
 * Compatibility wrapper for timer quick-adjust toasts. Delegates to the unified toast stack.
 * @param {string} msg
 * @param {{ isWarn?: boolean, duration?: number, onUndo?: (() => void) | null }} [opts]
 */
export function showAdjToast(msg, { isWarn = false, duration = 3200, onUndo = null } = {}) {
    toast(msg, false, {
        tone: isWarn ? "warn" : "ok",
        duration,
        onUndo,
    });
}
