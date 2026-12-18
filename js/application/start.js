import { norm } from "#domain/core.js";
import { state } from "#domain/state.js";
import { checkBadges } from "#domain/badges.js";

/* start.js: application-layer startup sequence (no DOM, no storage imports). */
export async function start({ load, persist } = {}) {
    const res = load ? await load() : {};
    const data = res && "data" in res ? res.data : res;
    const storeMode = res && res.storeMode !== undefined ? res.storeMode : "idb";
    const storeErr = res && res.storeErr !== undefined ? res.storeErr : "";
    if (data) {
        const a = Array.isArray(data) ? data : data.habits;
        state.habits = Array.isArray(a) ? a : [];
        if (data.settings)
            {Object.assign(state.settings, data.settings);}
        if (Array.isArray(data.cats))
            {state.cats = data.cats;}
    }
    if (!state.settings.v5) {
        state.settings.weekStart = 6;
        state.settings.v5 = 1;
    }
    norm();
    if (persist)
        {persist();}
    checkBadges(true);
    return { storeMode, storeErr };
}
