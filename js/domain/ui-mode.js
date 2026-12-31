/* ui-mode.js: Pure domain helper for the temporary, non-destructive "simple" vs. "full"
   presentation mode across all 5 primary screens (home, plan, discover, palace, guide).
   Both modes read and write the exact same data slices; no schema migration is required. */

export const PRIMARY_SCREENS = Object.freeze(["home", "plan", "discover", "palace", "guide"]);
const PRIMARY_SCREEN_SET = new Set(PRIMARY_SCREENS);

/**
 * Normalize global UI mode. Existing profiles without an explicit flag stay on "full"
 * so returning users are never surprised; brand-new empty profiles can opt into "simple".
 * @param {unknown} raw
 * @returns {"simple" | "full"}
 */
export function normalizeUiMode(raw) {
    return raw === "simple" ? "simple" : "full";
}

/**
 * Normalize per-screen unlock flags (only valid primary screens are preserved).
 * @param {unknown} raw
 * @returns {Record<string, boolean>}
 */
export function normalizeUnlockedScreens(raw) {
    const out = {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) { return out; }
    for (const id of PRIMARY_SCREENS) {
        if (raw[id] === true) { out[id] = true; }
    }
    return out;
}

/**
 * Return true when a primary screen should render its beginner-friendly simple layer.
 * @param {Record<string, any> | null | undefined} settings
 * @param {string} screen
 * @returns {boolean}
 */
export function isSimpleScreen(settings, screen) {
    if (!PRIMARY_SCREEN_SET.has(screen)) { return false; }
    if (normalizeUiMode(settings?.uiMode) !== "simple") { return false; }
    return settings?.unlockedScreens?.[screen] !== true;
}

/**
 * Return a shallow copy of settings with global uiMode updated.
 * @param {Record<string, any> | null | undefined} settings
 * @param {"simple" | "full"} mode
 * @returns {Record<string, any>}
 */
export function withUiMode(settings, mode) {
    const base = settings && typeof settings === "object" ? settings : {};
    const nextMode = normalizeUiMode(mode);
    return {
        ...base,
        uiMode: nextMode,
        unlockedScreens: normalizeUnlockedScreens(base.unlockedScreens),
    };
}

/**
 * Return a shallow copy of settings with one primary screen switched between "simple" and "full".
 * @param {Record<string, any> | null | undefined} settings
 * @param {string} screen
 * @param {"simple" | "full"} mode
 * @returns {Record<string, any>}
 */
export function withScreenMode(settings, screen, mode) {
    const base = settings && typeof settings === "object" ? settings : {};
    if (!PRIMARY_SCREEN_SET.has(screen)) { return { ...base }; }
    const nextUnlocked = normalizeUnlockedScreens(base.unlockedScreens);
    if (mode === "full") {
        nextUnlocked[screen] = true;
    } else {
        delete nextUnlocked[screen];
    }
    return {
        ...base,
        uiMode: normalizeUiMode(base.uiMode),
        unlockedScreens: nextUnlocked,
    };
}

/**
 * Pure heuristic for when a screen may quietly offer its full view based on real usage.
 * Matches docs/plans/simple-mode-plan.md thresholds.
 * @param {string} screen
 * @param {Record<string, any> | null | undefined} state
 * @returns {boolean}
 */
export function shouldSuggestFullView(screen, state) {
    if (!state || typeof state !== "object" || !PRIMARY_SCREEN_SET.has(screen)) { return false; }
    if (screen === "home") {
        const loggedDays = new Set();
        for (const h of Array.isArray(state.habits) ? state.habits : []) {
            if (!h || !h.log || typeof h.log !== "object") { continue; }
            for (const [d, v] of Object.entries(h.log)) {
                if (v) { loggedDays.add(d); }
            }
        }
        return loggedDays.size >= 3;
    }
    if (screen === "plan") {
        const habits = (Array.isArray(state.habits) ? state.habits : []).filter(Boolean).length;
        const tasks = (Array.isArray(state.tasks) ? state.tasks : []).filter(Boolean).length;
        const goals = (Array.isArray(state.settings?.goals) ? state.settings.goals : []).filter(Boolean).length;
        const promises = (Array.isArray(state.promises) ? state.promises : []).filter(Boolean).length;
        return (habits + tasks + goals + promises) >= 3;
    }
    if (screen === "discover") {
        const catalog = Array.isArray(state.settings?.discoverCatalog) ? state.settings.discoverCatalog : [];
        return catalog.filter(Boolean).length >= 5;
    }
    if (screen === "palace") {
        let pins = 0;
        for (const p of Array.isArray(state.memoryPalaces) ? state.memoryPalaces : []) {
            for (const r of Array.isArray(p?.rooms) ? p.rooms : []) {
                pins += (Array.isArray(r?.loci) ? r.loci : []).filter(Boolean).length;
            }
        }
        return pins >= 2;
    }
    if (screen === "guide") {
        const msgs = Array.isArray(state.friendMessages) ? state.friendMessages : [];
        return msgs.filter(m => m && m.role === "user").length >= 2;
    }
    return false;
}
