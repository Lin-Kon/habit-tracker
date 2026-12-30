/* easter-eggs.js: pure domain registry for hidden, non-intrusive easter eggs.
   Browser-free and Node-testable; persistence lives in infrastructure/easter-egg-store.js. */

export const EASTER_EGGS = [
    {
        id: "toast-combo-5",
        title: "Five in a row",
        line: "Easter egg unlocked: 5× combo!",
        tone: "ok",
    },
    {
        id: "toast-combo-10",
        title: "Ten in a row",
        line: "Easter egg unlocked: 10× combo! Okay, we hear you.",
        tone: "ok",
    },
];

const EGG_MAP = new Map(EASTER_EGGS.map(egg => [egg.id, egg]));

export function getEasterEgg(id) {
    return EGG_MAP.get(id) || null;
}

export function createEmptyEasterEggState() {
    return {
        unlocked: {},
        comboBest: 0,
    };
}

export function normalizeEasterEggState(raw) {
    const out = createEmptyEasterEggState();
    if (!raw || typeof raw !== "object") { return out; }
    if (raw.unlocked && typeof raw.unlocked === "object" && !Array.isArray(raw.unlocked)) {
        for (const [id, meta] of Object.entries(raw.unlocked)) {
            if (!EGG_MAP.has(id) || !meta || typeof meta !== "object") { continue; }
            out.unlocked[id] = { at: typeof meta.at === "string" ? meta.at : "" };
        }
    }
    const best = Number(raw.comboBest);
    if (Number.isFinite(best) && best > 0) {
        out.comboBest = Math.floor(best);
    }
    return out;
}

/**
 * Pure transition for repeated toast combo counts.
 * Returns the updated state, whether the user beat a prior >= 5 record,
 * and any newly unlocked easter egg (only once ever).
 */
export function evaluateComboEgg(prevState, nextCount, now = new Date().toISOString()) {
    const state = normalizeEasterEggState(prevState);
    const count = Math.max(0, Math.floor(Number(nextCount) || 0));
    const prevBest = state.comboBest;
    let unlockedEgg = null;

    if (count >= 5 && !state.unlocked["toast-combo-5"]) {
        state.unlocked["toast-combo-5"] = { at: now };
        unlockedEgg = getEasterEgg("toast-combo-5");
    } else if (count >= 10 && !state.unlocked["toast-combo-10"]) {
        state.unlocked["toast-combo-10"] = { at: now };
        unlockedEgg = getEasterEgg("toast-combo-10");
    }

    let isRecord = false;
    if (count > state.comboBest) {
        state.comboBest = count;
        isRecord = prevBest >= 5;
    }

    const changed = Boolean(unlockedEgg) || state.comboBest !== prevBest;
    return { nextState: state, isRecord, unlockedEgg, changed };
}
