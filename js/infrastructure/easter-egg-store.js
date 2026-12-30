/* easter-egg-store.js: guarded localStorage adapter for hidden easter eggs.
   Migrates legacy lifeos_toast_combo_egg once if present. */

import {
    createEmptyEasterEggState,
    normalizeEasterEggState,
} from "#domain/easter-eggs.js";

const STORE_KEY = "lifeos_easter_eggs";
const LEGACY_COMBO_KEY = "lifeos_toast_combo_egg";

function migrateLegacyCombo() {
    try {
        const raw = localStorage.getItem(LEGACY_COMBO_KEY);
        if (!raw) { return null; }
        const p = JSON.parse(raw);
        if (!p || typeof p !== "object") { return null; }
        const migrated = createEmptyEasterEggState();
        migrated.comboBest = Math.max(0, Math.floor(Number(p.best) || 0));
        if (p.unlocked5) { migrated.unlocked["toast-combo-5"] = { at: "" }; }
        if (p.unlocked10) { migrated.unlocked["toast-combo-10"] = { at: "" }; }
        localStorage.setItem(STORE_KEY, JSON.stringify(migrated));
        localStorage.removeItem(LEGACY_COMBO_KEY);
        return migrated;
    } catch {
        return null;
    }
}

export function loadEasterEggs() {
    try {
        if (typeof localStorage === "undefined") { return createEmptyEasterEggState(); }
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) {
            return normalizeEasterEggState(JSON.parse(raw));
        }
        return migrateLegacyCombo() || createEmptyEasterEggState();
    } catch {
        return createEmptyEasterEggState();
    }
}

export function saveEasterEggs(data) {
    try {
        if (typeof localStorage === "undefined") { return; }
        localStorage.setItem(STORE_KEY, JSON.stringify(normalizeEasterEggState(data)));
    } catch { /* ignore storage quota or privacy-mode errors */ }
}
