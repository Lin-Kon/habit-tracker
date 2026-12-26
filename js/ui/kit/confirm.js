import { html } from "./template.js";

/* confirm.js: lightweight in-app confirmation modal using semantic design tokens.
   Resolves to true when confirmed, false when cancelled (Escape, backdrop click, or Cancel). */

let activeClose = null;

/**
 * Show an accessible in-app confirmation dialog.
 * @param {string} message
 * @param {{ title?: string, confirmLabel?: string, cancelLabel?: string, tone?: "danger" | "warn" | "default" }} [opts]
 * @returns {Promise<boolean>}
 */
function createConfirmBackdrop(title, message, cancelLabel, confirmLabel, tone) {
    const dialog = document.createElement("dialog");
    dialog.className = "los-confirm-backdrop los-dialog";
    dialog.setAttribute("aria-labelledby", "los-confirm-title");
    dialog.setAttribute("aria-describedby", "los-confirm-msg");
    const btnClass = tone === "danger"
        ? "btn los-confirm-ok los-confirm-ok--danger"
        : tone === "warn"
            ? "btn los-confirm-ok los-confirm-ok--warn"
            : "btn primary los-confirm-ok";
    dialog.innerHTML = html`
      <div class="los-confirm-card">
        <h3 id="los-confirm-title" class="los-confirm-title">${title}</h3>
        <p id="los-confirm-msg" class="los-confirm-msg">${message}</p>
        <div class="los-confirm-actions">
          <button type="button" class="btn los-confirm-cancel">${cancelLabel}</button>
          <button type="button" class="${btnClass}">${confirmLabel}</button>
        </div>
      </div>`;
    return dialog;
}

export function confirmDialog(message, {
    title = "Please confirm",
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    tone = "default",
} = {}) {
    if (typeof document === "undefined" || !document.body) {
        return Promise.resolve(typeof confirm === "function" ? confirm(message) : true);
    }
    if (activeClose) { activeClose(false); }

    return new Promise(resolve => {
        const prevFocus = document.activeElement;
        const dialog = createConfirmBackdrop(title, message, cancelLabel, confirmLabel, tone);
        document.body.appendChild(dialog);
        const useNativeModal = typeof dialog.showModal === "function";

        const cancelBtn = dialog.querySelector(".los-confirm-cancel");
        const okBtn = dialog.querySelector(".los-confirm-ok");
        let done = false;

        const finish = result => {
            if (done) { return; }
            done = true;
            if (activeClose === finish) { activeClose = null; }
            if (!useNativeModal) {
                document.removeEventListener("keydown", onKey);
            }
            dialog.classList.remove("show");
            dialog.classList.add("leaving");
            setTimeout(() => {
                if (useNativeModal && dialog.open) {
                    try { dialog.close(); } catch { /* ignore */ }
                }
                dialog.remove();
                if (prevFocus && typeof prevFocus.focus === "function" && prevFocus.isConnected !== false) {
                    try { prevFocus.focus({ preventScroll: true }); } catch { /* ignore */ }
                }
                resolve(result);
            }, 180);
        };
        const onKey = e => {
            if (e.key === "Escape") { e.preventDefault(); finish(false); }
        };

        activeClose = finish;
        if (useNativeModal) {
            dialog.addEventListener("cancel", e => { e.preventDefault(); finish(false); });
            dialog.showModal();
        } else {
            dialog.setAttribute("role", "dialog");
            dialog.setAttribute("aria-modal", "true");
            document.addEventListener("keydown", onKey);
        }
        dialog.addEventListener("click", e => { if (e.target === dialog) { finish(false); } });
        cancelBtn?.addEventListener("click", () => finish(false));
        okBtn?.addEventListener("click", () => finish(true));

        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => { dialog.classList.add("show"); okBtn?.focus({ preventScroll: true }); });
        } else {
            dialog.classList.add("show");
            okBtn?.focus?.({ preventScroll: true });
        }
    });
}
