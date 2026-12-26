import { getAI } from "#application/ports.js";
import { html } from "./template.js";
import { toast } from "./toast.js";
import { onAction, runBusy } from "./ui-kit.js";

/* summarize-button.js: feature-detected progressive-enhancement button powered by
   browser built-in Summarizer API (or a registered custom on-device AI loader).
   Renders nothing on unsupported runtimes. */

/**
 * Render a compact Summarize button next to a textarea only when on-device summarization is available.
 * @param {string} fieldId
 * @param {string} [label]
 */
export function summarizeButton(fieldId, label = "Summarize text") {
    if (!fieldId || !getAI().detectOnDeviceCapabilities().any) { return ""; }
    return html`<button type="button" class="nb summarize-btn" data-summarize-target="${fieldId}" aria-label="${label}" title="${label}">✨ Summarize</button>`;
}

onAction("data-summarize-target", el => {
    const targetId = el.dataset.summarizeTarget;
    const field = typeof document !== "undefined" ? document.getElementById(targetId) : null;
    if (!field) { return; }
    const text = String(field.value || "").trim();
    if (!text) {
        toast("Write or dictate some text first.", false, { tone: "info", duration: 2000 });
        field.focus?.();
        return;
    }
    runBusy(el, async () => {
        const res = await getAI().summarizeOnDevice(text, { length: "short", type: "tl;dr" });
        if (!res.ok || !res.text) {
            toast(res.error || "Couldn't summarize on-device right now.", false, { tone: "warn", duration: 2400 });
            return;
        }
        field.value = res.text;
        if (typeof field.dispatchEvent === "function" && typeof Event === "function") {
            field.dispatchEvent(new Event("input", { bubbles: true }));
        }
        field.focus?.();
        toast("Summarized on-device.", false, { tone: "ok", duration: 2000 });
    });
});
