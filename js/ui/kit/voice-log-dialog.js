import { html } from "./template.js";

/* voice-log-dialog.js: 1-tap native <dialog> confirmation sheet for multi-domain voice logs. */

const DOMAIN_OPTIONS = [
    ["habit", "Habit"],
    ["task", "Task"],
    ["promise", "Promise"],
    ["goal", "Goal"],
    ["knowledge", "Brain / Idea"],
    ["reflection", "Reflection"],
    ["mood", "Mood"],
];

let activeClose = null;

function resolveInitialDomain(parsed) {
    if (parsed.domain) { return parsed.domain; }
    if (parsed.matchedHabitId || parsed.durationMin) { return "habit"; }
    return parsed.mood ? "mood" : "reflection";
}

function populateVoiceLogDialog(dialog, parsed, activeHabits, initialDomain) {
    dialog.innerHTML = html`
      <form method="dialog" class="los-confirm-card los-voice-log-card">
        <h3 id="los-voice-log-title" class="los-confirm-title">Confirm voice entry</h3>
        <p class="los-confirm-msg meta">“${parsed.raw}”</p>
        <div class="los-voice-log-fields">
          <label class="field">
            <span class="meta">Save to</span>
            <select name="domain" aria-label="Save to">
              ${DOMAIN_OPTIONS.map(([value, label]) => html`<option value="${value}"${value === initialDomain ? " selected" : ""}>${label}</option>`)}
            </select>
          </label>
          <label class="field" data-vl-row="habit">
            <span class="meta">Habit</span>
            <select name="habitId" aria-label="Habit">
              <option value="">(None selected)</option>
              ${activeHabits.map(h => html`<option value="${h.id}"${h.id === parsed.matchedHabitId ? " selected" : ""}>${h.name}</option>`)}
            </select>
          </label>
          <label class="field" data-vl-row="title">
            <span class="meta">Title</span>
            <input type="text" name="title" value="${parsed.title || parsed.note || ""}">
          </label>
          <label class="field" data-vl-row="duration">
            <span class="meta">Minutes</span>
            <input type="number" name="durationMin" min="0" max="1440" step="1" value="${parsed.durationMin ?? ""}" placeholder="Optional">
          </label>
          ${parsed.mood ? html`<div class="meta">Detected mood: <b>${parsed.mood.label}</b> (${parsed.mood.value}/5)</div>` : ""}
          <label class="field">
            <span class="meta">Note</span>
            <input type="text" name="note" value="${parsed.note || ""}">
          </label>
        </div>
        <div class="los-confirm-actions">
          <button type="button" class="btn los-confirm-cancel">Cancel</button>
          <button type="submit" class="btn primary los-confirm-ok">Save</button>
        </div>
      </form>`;
}

function syncDomainRows(form, fallbackDomain) {
    const domain = form?.querySelector('select[name="domain"]')?.value || fallbackDomain;
    const habitRow = form?.querySelector('[data-vl-row="habit"]');
    const titleRow = form?.querySelector('[data-vl-row="title"]');
    const durationRow = form?.querySelector('[data-vl-row="duration"]');
    if (habitRow) { habitRow.hidden = domain !== "habit"; }
    if (durationRow) { durationRow.hidden = domain !== "habit"; }
    if (titleRow) { titleRow.hidden = domain === "habit" || domain === "mood" || domain === "reflection"; }
}

function readVoiceLogPayload(form, initialDomain, mood) {
    const fd = new FormData(form);
    const rawMin = String(fd.get("durationMin") || "").trim();
    const durationMin = rawMin ? Math.max(0, Math.round(Number(rawMin))) : null;
    return {
        domain: String(fd.get("domain") || initialDomain),
        habitId: String(fd.get("habitId") || ""),
        title: String(fd.get("title") || "").trim(),
        durationMin: Number.isFinite(durationMin) && durationMin > 0 ? durationMin : null,
        mood: mood || null,
        note: String(fd.get("note") || "").trim(),
    };
}

function revealDialog(dialog, okBtn) {
    if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => { dialog.classList.add("show"); okBtn?.focus({ preventScroll: true }); });
        return;
    }
    dialog.classList.add("show");
    okBtn?.focus?.({ preventScroll: true });
}

function closeDialogElement(dialog, useNativeModal, prevFocus, resolve, result) {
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
    }, 140);
}

/**
 * Show a compact native <dialog> confirming parsed voice-log fields before saving.
 * Resolves to the confirmed payload or null when cancelled.
 * @param {{ domain?: string, title?: string, durationMin: number | null, habitQuery: string, matchedHabitId: string | null, matchedHabitName: string | null, mood: { value: number, label: string } | null, note: string, raw: string }} parsed
 * @param {Array<{ id: string, name: string }> | { habits?: Array<{ id: string, name: string }> }} [context]
 */
export function confirmVoiceLogDialog(parsed, context = []) {
    if (typeof document === "undefined" || !document.body || !parsed) {
        return Promise.resolve(null);
    }
    if (activeClose) { activeClose(null); }

    const rawHabits = Array.isArray(context) ? context : (context?.habits || []);
    const activeHabits = rawHabits.filter(h => h && h.type !== "group" && !h.archived);
    const initialDomain = resolveInitialDomain(parsed);

    return new Promise(resolve => {
        const prevFocus = document.activeElement;
        const dialog = document.createElement("dialog");
        dialog.className = "los-confirm-backdrop los-dialog";
        dialog.setAttribute("aria-labelledby", "los-voice-log-title");
        populateVoiceLogDialog(dialog, parsed, activeHabits, initialDomain);
        document.body.appendChild(dialog);

        const useNativeModal = typeof dialog.showModal === "function";
        const form = dialog.querySelector("form");
        const domainSel = form?.querySelector('select[name="domain"]');
        const okBtn = dialog.querySelector(".los-confirm-ok");

        syncDomainRows(form, initialDomain);
        domainSel?.addEventListener("change", () => syncDomainRows(form, initialDomain));

        let done = false;
        const closeOnly = () => finish(null);
        const finish = result => {
            if (done) { return; }
            done = true;
            if (activeClose === closeOnly) { activeClose = null; }
            closeDialogElement(dialog, useNativeModal, prevFocus, resolve, result);
        };
        activeClose = closeOnly;

        if (useNativeModal) {
            dialog.addEventListener("cancel", e => { e.preventDefault(); finish(null); });
            dialog.showModal();
        } else {
            dialog.setAttribute("role", "dialog");
            dialog.setAttribute("aria-modal", "true");
        }
        dialog.addEventListener("click", e => { if (e.target === dialog) { finish(null); } });
        dialog.querySelector(".los-confirm-cancel")?.addEventListener("click", () => finish(null));
        form?.addEventListener("submit", e => {
            e.preventDefault();
            finish(readVoiceLogPayload(form, initialDomain, parsed.mood));
        });
        revealDialog(dialog, okBtn);
    });
}
