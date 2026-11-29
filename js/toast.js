import { html } from "./template.js";

/* toast.js: the one place that shows a short message. Lives apart from app.js so the data layer can use it without importing the whole UI. */
export let toastT;
export function toast(text, undo) {
    let el = document.getElementById("toast");
    if (!el) {
        el = document.createElement("div");
        el.id = "toast";
        el.setAttribute("role", "status");
        document.body.appendChild(el);
    }
    el.innerHTML = html`<span>${text}</span>${undo ? html`<button data-undo>Undo</button>` : ""}`;
    el.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => { el.hidden = true; }, undo ? 10000 : 5000);
}
