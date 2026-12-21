import { html } from "./template.js";

/* toast.js: the one place that shows a short message. Lives apart from app.js so the data layer can use it without importing the whole UI. */
export let toastT;
export function toast(text, undo) {
    let el = document.getElementById("toast");
    if (!el) {
        el = document.createElement("div");
        el.id = "toast";
        el.className = "toast";
        el.setAttribute("role", "status");
        document.body.appendChild(el);
    }
    el.innerHTML = html`<span>${text}</span>${undo ? html`<button data-undo>Undo</button>` : ""}`;
    el.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => { el.hidden = true; }, undo ? 10000 : 5000);
}

export function showAdjToast(msg, { isWarn = false, duration = 3200, onUndo = null } = {}) {
    let stack = document.getElementById("adj-toast-stack");
    if (!stack) {
        stack = document.createElement("div");
        stack.id = "adj-toast-stack";
        stack.className = "adj-toast-stack";
        document.body.appendChild(stack);
    }

    while (stack.children.length >= 4) {
        stack.lastElementChild.remove();
    }

    const item = document.createElement("div");
    item.className = `adj-toast ${isWarn ? "warn" : ""}`;
    item.innerHTML = `
        <span class="adj-toast-txt">${msg}</span>
        <div class="adj-toast-actions">
            ${onUndo ? `<button type="button" class="adj-toast-undo">Undo</button>` : ""}
            <button type="button" class="adj-toast-close" aria-label="Dismiss notification">&times;</button>
        </div>
        <div class="adj-toast-bar" style="animation-duration:${duration}ms"></div>
    `;

    stack.prepend(item);
    requestAnimationFrame(() => item.classList.add("show"));

    let closed = false;
    let remaining = duration;
    let startTime = Date.now();
    let timer;

    const dismiss = () => {
        if (closed) {return;}
        closed = true;
        clearTimeout(timer);
        item.classList.remove("show");
        setTimeout(() => {
            item.remove();
            if (!stack.children.length) {stack.remove();}
        }, 200);
    };

    const resume = () => {
        if (closed) {return;}
        startTime = Date.now();
        timer = setTimeout(dismiss, remaining);
    };

    const pause = () => {
        if (closed) {return;}
        clearTimeout(timer);
        remaining = Math.max(0, remaining - (Date.now() - startTime));
    };

    item.addEventListener("mouseenter", pause);
    item.addEventListener("mouseleave", resume);
    item.querySelector(".adj-toast-close").addEventListener("click", dismiss);

    if (onUndo) {
        item.querySelector(".adj-toast-undo").addEventListener("click", () => {
            onUndo();
            dismiss();
        });
    }

    resume();
}
