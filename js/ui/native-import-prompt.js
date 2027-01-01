/* native-import-prompt.js: calm first-run PWA-to-native migration prompt.
   Shown once when running inside a native shell with an empty local store,
   reusing existing JSON import (importHabits) and QR transfer (profile receive). */

import { state, ui } from "#domain/state.js";
import { norm, save } from "#domain/core.js";
import { importHabits } from "#application/data-commands.js";
import { getPlatform, getVault } from "#application/ports.js";
import { closeActiveFormDialog, openFormDialog } from "#ui/kit/dialog.js";
import { navigateTo } from "#ui/kit/nav.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { render } from "#ui/kit/ui-kit.js";

export const NATIVE_IMPORT_DISMISSED_KEY = "lifeos-native-import-dismissed";

const DATA_ARRAY_KEYS = [
    "habits", "tasks", "memoryPalaces", "knowledgeBank",
    "reviews", "promises", "moodLogs", "reflections", "experiments",
];

/** @param {any} data */
export function hasAnyUserData(data) {
    if (!data || typeof data !== "object") { return false; }
    return DATA_ARRAY_KEYS.some(key => Array.isArray(data[key]) && data[key].length > 0);
}

/** @param {{ isNative?: boolean, data?: any, dismissed?: boolean }} [opts] */
export function shouldOfferNativeImport({ isNative = false, data = null, dismissed = false } = {}) {
    if (!isNative || dismissed) { return false; }
    return !hasAnyUserData(data);
}

function readDismissed() {
    try { return localStorage.getItem(NATIVE_IMPORT_DISMISSED_KEY) === "1"; } catch { return false; }
}

function markDismissed() {
    try { localStorage.setItem(NATIVE_IMPORT_DISMISSED_KEY, "1"); } catch { /* ignore */ }
}

/** @param {File} file */
async function importJsonFile(file) {
    let parsed;
    try {
        parsed = JSON.parse(await file.text());
    } catch {
        toast("Import failed: the file is not valid JSON.", false, { tone: "err" });
        return false;
    }
    const snap = JSON.stringify({ habits: state.habits, cats: state.cats, settings: state.settings });
    const res = importHabits(parsed);
    if (!res.ok) {
        toast(res.error || "Import failed.", false, { tone: "err" });
        return false;
    }
    try {
        ui.badgeQuiet = true;
        norm();
    } catch {
        const prev = JSON.parse(snap);
        state.habits = prev.habits;
        state.cats = prev.cats;
        state.settings = prev.settings;
        ui.badgeQuiet = false;
        toast("Import failed: data could not be normalized.", false, { tone: "err" });
        return false;
    }
    getVault().vaultLock();
    ui.vaultRecovery = "";
    save();
    ui.badgeQuiet = false;
    markDismissed();
    closeActiveFormDialog();
    render();
    toast(`Imported ${res.count} habit${res.count === 1 ? "" : "s"}.`, false, { tone: "ok" });
    return true;
}

export function maybeShowNativeImportPrompt() {
    if (typeof document === "undefined") { return false; }
    const ok = shouldOfferNativeImport({
        isNative: Boolean(getPlatform().isNative),
        data: state,
        dismissed: readDismissed(),
    });
    if (!ok) { return false; }

    openFormDialog({
        title: "Bring your data over?",
        focusSelector: "#native-import-json-btn",
        bodyHtml: html`
            <p class="note" style="margin-top:0">
                This app keeps its own local storage, separate from your browser. Import a JSON backup or receive your data via QR code.
            </p>
            <input id="native-import-file" type="file" accept=".json,application/json" hidden>
            <div class="row wrap" style="gap:8px;margin-top:12px">
                <button id="native-import-json-btn" type="button" class="add">Import JSON file</button>
                <button id="native-import-qr-btn" type="button" class="btn">Receive via QR code</button>
                <button id="native-import-skip-btn" type="button" class="btn-ghost">Start fresh</button>
            </div>
        `,
    });

    const fileInput = /** @type {HTMLInputElement | null} */ (document.getElementById("native-import-file"));
    document.getElementById("native-import-json-btn")?.addEventListener("click", () => {
        fileInput?.click();
    });
    fileInput?.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        if (file) { void importJsonFile(file); }
        fileInput.value = "";
    });
    document.getElementById("native-import-qr-btn")?.addEventListener("click", () => {
        markDismissed();
        closeActiveFormDialog();
        navigateTo("profile", { push: true });
        setTimeout(() => {
            const btn = /** @type {HTMLElement | null} */ (document.querySelector('[data-pa="receive"]'));
            btn?.click();
        }, 50);
    });
    document.getElementById("native-import-skip-btn")?.addEventListener("click", () => {
        markDismissed();
        closeActiveFormDialog();
    });
    return true;
}
