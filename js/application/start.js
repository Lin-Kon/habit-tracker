import { DOMAIN_SLICES, FEATURE_SLICES, STATE_VERSION, state } from "#domain/state.js";
import { migrateState, norm } from "#domain/core.js";
import { checkBadges } from "#domain/badges.js";
import { restoreCloudSession } from "./account-auth-commands.js";
import { getDiscover, registerInfra } from "./ports.js";

/* start.js: application-layer startup sequence (no DOM, no storage imports). */
/** @param {any} [opts] */
export function orchestrateStartup({ infra, boot, initPlugins } = {}) {
    if (infra && typeof infra === "object") {
        registerInfra(infra);
    }
    if (typeof boot === "function") {
        boot();
    }
    if (typeof initPlugins === "function") {
        initPlugins();
    }
    return {
        infraRegistered: Boolean(infra && typeof infra === "object"),
        booted: typeof boot === "function",
        pluginsInitialized: typeof initPlugins === "function",
    };
}

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function assignSafe(target, source) {
    for (const [k, v] of Object.entries(source)) {
        if (!DANGEROUS_KEYS.has(k)) {
            target[k] = v;
        }
    }
}

/** @param {any} [opts] */
export async function start({ load, persist } = {}) {
    const res = load ? await load() : {};
    const raw = res && "data" in res ? res.data : res;
    const data = raw ? migrateState(raw) : raw;
    const storeMode = res && res.storeMode !== undefined ? res.storeMode : "idb";
    const storeErr = res && res.storeErr !== undefined ? res.storeErr : "";
    if (data) {
        const a = Array.isArray(data) ? data : data.habits;
        state.habits = Array.isArray(a) ? a : [];
        if (data.settings && typeof data.settings === "object" && !Array.isArray(data.settings))
            {assignSafe(state.settings, data.settings);}
        if (Array.isArray(data.cats))
            {state.cats = data.cats;}
        for (const key of [...DOMAIN_SLICES, ...FEATURE_SLICES]) {
            if (data[key] !== undefined) {
                state[key] = data[key];
            }
        }
        state.v = STATE_VERSION;
    }
    if (!state.settings.v5) {
        state.settings.weekStart = 6;
        state.settings.v5 = 1;
    }
    norm();
    getDiscover().syncDiscoverAdapterFromSettings(state.settings);
    restoreCloudSession();
    if (persist)
        {persist();}
    checkBadges(true);
    return { storeMode, storeErr };
}
