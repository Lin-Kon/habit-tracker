import { html } from "./template.js";

/* dialog.js: Reusable accessible native <dialog> shell for mounting existing inline forms
   in-place from ⌘K or distant buttons without duplicating form markup or redirecting pages.
   Modeled on confirm.js (showModal, Escape, backdrop click, focus restoration). */

let activeClose = null;

export function closeActiveFormDialog() {
    if (activeClose) {
        activeClose();
    }
}

/**
 * Open a modal <dialog> wrapping existing form markup.
 * @param {{ title: string, bodyHtml: string, focusSelector?: string, onClose?: () => void }} opts
 * @returns {() => void} Close handle.
 */
function teardownFormDialog(dialog, prevFocus, onClose) {
    if (!dialog.isConnected) { return; }
    const shouldRestoreFocus = !document.activeElement || document.activeElement === document.body || dialog.contains(document.activeElement);
    dialog.remove();
    if (shouldRestoreFocus && prevFocus && typeof prevFocus.focus === "function" && prevFocus.isConnected !== false) {
        try { prevFocus.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    if (typeof onClose === "function") { onClose(); }
}

function focusFormDialogInitial(dialog, focusSelector, closeBtn) {
    const target = (focusSelector && dialog.querySelector(focusSelector))
        || dialog.querySelector("input, textarea, select")
        || closeBtn;
    dialog.classList.add("show");
    if (target && typeof target.focus === "function") {
        try { target.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
}

export function openFormDialog({
    title = "",
    bodyHtml = "",
    focusSelector = "",
    onClose = null,
} = {}) {
    if (typeof document === "undefined" || !document.body) {
        return () => {};
    }
    if (activeClose) { activeClose(); }
    document.querySelectorAll?.("dialog.los-form-dialog.leaving").forEach(el => el.remove());

    const prevFocus = document.activeElement;
    const dialog = document.createElement("dialog");
    dialog.className = "los-confirm-backdrop los-dialog los-form-dialog";
    dialog.setAttribute("aria-labelledby", "los-form-dialog-title");
    dialog.innerHTML = html`
      <div class="los-confirm-card">
        <div class="row wrap" style="justify-content:space-between;align-items:center;margin-bottom:8px">
          <h3 id="los-form-dialog-title" class="los-confirm-title" style="margin:0">${title}</h3>
          <button type="button" class="btn-ghost los-form-dialog-close" aria-label="Close dialog">×</button>
        </div>
        <div class="los-form-dialog-body">${bodyHtml}</div>
      </div>`;

    document.body.appendChild(dialog);
    const useNativeModal = typeof dialog.showModal === "function";
    const closeBtn = dialog.querySelector(".los-form-dialog-close");
    let done = false;

    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); finish(); } };
    const finish = () => {
        if (done) { return; }
        done = true;
        if (activeClose === finish) { activeClose = null; }
        if (!useNativeModal) { document.removeEventListener("keydown", onKey); }
        dialog.classList.remove("show");
        dialog.classList.add("leaving");
        if (useNativeModal && dialog.open) {
            try { dialog.close(); } catch { /* ignore */ }
        }
        setTimeout(() => teardownFormDialog(dialog, prevFocus, onClose), 180);
    };

    activeClose = finish;
    if (useNativeModal) {
        dialog.addEventListener("cancel", e => { e.preventDefault(); finish(); });
        dialog.showModal();
    } else {
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
        document.addEventListener("keydown", onKey);
    }
    dialog.addEventListener("click", e => { if (e.target === dialog) { finish(); } });
    closeBtn?.addEventListener("click", () => finish());

    const focus = () => focusFormDialogInitial(dialog, focusSelector, closeBtn);
    if (typeof requestAnimationFrame === "function") { requestAnimationFrame(focus); } else { focus(); }

    return finish;
}
