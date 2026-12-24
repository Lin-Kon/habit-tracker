import { html } from "./template.js";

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
export function toast(text, undo = false, opts = {}) {
    if (typeof document === "undefined" || !document.body) {
        return;
    }
    const stack = getStack();
    stack.hidden = false;

    const kids = stack.children;
    if (kids) {
        let activeCount = 0;
        for (let i = 0; i < kids.length; i++) {
            const k = kids[i];
            if (!k?.dataset?.closing) { activeCount++; }
        }
        if (activeCount >= MAX_TOASTS) {
            for (let i = kids.length - 1; i >= 0 && activeCount >= MAX_TOASTS; i--) {
                const oldest = kids[i];
                if (oldest && !oldest.dataset?.closing) {
                    dismissItem(stack, oldest);
                    activeCount--;
                }
            }
        }
    }

    const tone = opts.tone || (typeof text === "string" && /\bfailed\b|\bcould not\b|\binvalid\b/i.test(text) ? "err" : "");
    const hasUndo = Boolean(undo || opts.onUndo);
    const duration = opts.duration || (hasUndo ? 10000 : 3800);

    const item = document.createElement("div");
    item.className = "toast-item" + (tone ? ` toast-item--${tone}` : "");
    const undoBtn = opts.onUndo
        ? html`<button type="button" class="toast-undo">Undo</button>`
        : undo
            ? html`<button type="button" class="toast-undo" data-undo>Undo</button>`
            : "";

    item.innerHTML = html`<span class="toast-dot" aria-hidden="true"></span><span class="toast-txt">${text}</span><div class="toast-actions">${undoBtn}<button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button></div><div class="toast-bar" style="animation-duration:${duration}ms"></div>`;

    if (typeof stack.prepend === "function") {
        stack.prepend(item);
    } else if (typeof stack.appendChild === "function") {
        stack.appendChild(item);
    }

    if (item.classList && typeof item.classList.add === "function") {
        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => requestAnimationFrame(() => item.classList.add("show")));
        } else {
            item.classList.add("show");
        }
    }

    let closed = false;
    let remaining = duration;
    let startTime = Date.now();
    let timer;

    const dismiss = () => {
        if (closed) { return; }
        closed = true;
        clearTimeout(timer);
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

    if (typeof item.addEventListener === "function") {
        item.addEventListener("mouseenter", pause);
        item.addEventListener("mouseleave", resume);
    }

    if (typeof item.querySelector === "function") {
        const closeBtn = item.querySelector(".toast-close");
        if (closeBtn && typeof closeBtn.addEventListener === "function") {
            closeBtn.addEventListener("click", dismiss);
        }
        const undoEl = item.querySelector(".toast-undo");
        if (undoEl && typeof undoEl.addEventListener === "function") {
            undoEl.addEventListener("click", () => {
                if (typeof opts.onUndo === "function") {
                    opts.onUndo();
                }
                dismiss();
            });
        }
    }

    resume();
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
