import { PET_PROFILES, PROACTIVE_PET_LINES, USER_CARE_LINES } from "./dialogue/pet-dialogue.js";
export { PET_PROFILES };

const ACTION_MOODS = {
    feed: "content",
    play: "playful",
    pet: "petting",
    rest: "sleeping",
};

function pickVariant(list, seed = 0, recentLines = []) {
    if (!Array.isArray(list) || !list.length) { return ""; }
    const start = Math.abs(Math.floor(seed)) % list.length;
    const blocked = new Set(recentLines.filter(Boolean));
    for (let offset = 0; offset < list.length; offset++) {
        const candidate = list[(start + offset) % list.length];
        if (!blocked.has(candidate)) {
            return candidate;
        }
    }
    return list[start];
}

function resolvePetType(garden, preferredType) {
    if (PET_PROFILES[preferredType]) { return preferredType; }
    if (PET_PROFILES[garden?.pet?.type]) { return garden.pet.type; }
    return "cat";
}

function savePetToGarden(garden, nextPet, extra = {}) {
    const memories = garden?.petMemories && typeof garden.petMemories === "object"
        ? { ...garden.petMemories }
        : {};
    memories[nextPet.type] = nextPet;
    return {
        ...garden,
        ...extra,
        pet: nextPet,
        petMemories: memories,
    };
}

export function petBondLabel(careCount = 0) {
    const n = Math.max(0, Number(careCount) || 0);
    if (n >= 15) { return "Old friend"; }
    if (n >= 6) { return "Comfortable company"; }
    if (n >= 2) { return "Warming up"; }
    return "Just met";
}

export function describePetCare(type = "cat", action = "rest", careCount = 1, recentLines = []) {
    const profile = PET_PROFILES[type] || PET_PROFILES.cat;
    const pool = profile.care[action] || profile.care.rest;
    const line = pickVariant(pool, Math.floor(careCount - 1), recentLines);
    const mood = ACTION_MOODS[action] || "sleeping";
    return { name: profile.name, emoji: profile.emoji, mood, line, bond: petBondLabel(careCount) };
}

export function getPetState(garden = {}, type) {
    const targetType = resolvePetType(garden, type);
    const profile = PET_PROFILES[targetType];
    const memories = garden?.petMemories && typeof garden.petMemories === "object" ? garden.petMemories : {};
    const saved = memories[targetType] || (garden?.pet?.type === targetType ? garden.pet : null);

    if (saved) {
        const careCount = Math.max(0, Number(saved.careCount || 0));
        return {
            type: targetType,
            name: profile.name,
            emoji: profile.emoji,
            mood: saved.mood || "resting",
            line: saved.line || profile.intro,
            careCount,
            bond: petBondLabel(careCount),
            lastCareAt: saved.lastCareAt || null,
            history: Array.isArray(saved.history) ? [...saved.history] : [],
        };
    }

    return {
        type: targetType,
        name: profile.name,
        emoji: profile.emoji,
        mood: "resting",
        line: profile.intro,
        careCount: 0,
        bond: petBondLabel(0),
        lastCareAt: null,
        history: [],
    };
}

export const PET_UNLOCK_REQUIREMENTS = {
    cat: 0,
    dog: 3,
    bird: 6,
    snake: 10,
};

export function getUnlockedPetTypes(garden = {}) {
    const unlocked = new Set(["cat"]);
    if (Array.isArray(garden?.unlockedPets)) {
        for (const t of garden.unlockedPets) {
            if (PET_PROFILES[t]) { unlocked.add(t); }
        }
    }
    if (garden?.petMemories && typeof garden.petMemories === "object") {
        for (const t of Object.keys(garden.petMemories)) {
            if (PET_PROFILES[t]) { unlocked.add(t); }
        }
    }
    if (PET_PROFILES[garden?.pet?.type]) {
        unlocked.add(garden.pet.type);
    }
    return [...unlocked];
}

export function isPetUnlocked(garden = {}, type) {
    if (!PET_PROFILES[type]) { return false; }
    return getUnlockedPetTypes(garden).includes(type);
}

export function unlockPet(garden = {}, type) {
    if (!PET_PROFILES[type]) { return { ok: false, error: "Unknown pet type." }; }
    const currentBond = Math.max(0, Number(garden?.petBondPoints || 0));
    const needed = PET_UNLOCK_REQUIREMENTS[type] ?? 0;
    const unlocked = getUnlockedPetTypes(garden);
    if (unlocked.includes(type)) {
        return { ok: true, alreadyUnlocked: true, pet: getPetState(garden, type), garden };
    }
    if (currentBond < needed) {
        return {
            ok: false,
            error: `Care for your pets ${needed - currentBond} more time${needed - currentBond === 1 ? "" : "s"} to welcome ${PET_PROFILES[type].name}.`,
            needed,
            current: currentBond,
        };
    }
    const nextUnlocked = [...new Set([...unlocked, type])];
    const base = { ...garden, unlockedPets: nextUnlocked };
    const nextPet = getPetState(base, type);
    return {
        ok: true,
        alreadyUnlocked: false,
        pet: nextPet,
        garden: savePetToGarden(base, nextPet, { unlockedPets: nextUnlocked, petBondPoints: currentBond }),
    };
}

export function selectPet(garden = {}, type) {
    if (!PET_PROFILES[type]) { return { ok: false, error: "Unknown pet type." }; }
    const memories = garden?.petMemories && typeof garden.petMemories === "object" ? { ...garden.petMemories } : {};
    const currentType = PET_PROFILES[garden?.pet?.type] ? garden.pet.type : null;
    if (currentType && !memories[currentType]) {
        memories[currentType] = getPetState(garden, currentType);
    }
    const base = { ...garden, petMemories: memories };
    const nextPet = getPetState(base, type);
    return {
        ok: true,
        pet: nextPet,
        garden: savePetToGarden(base, nextPet, {
            petBondPoints: Math.max(0, Number(garden?.petBondPoints || 0)),
        }),
    };
}

export function careForPet(garden = {}, action = "rest", now = new Date().toISOString(), customUserLine = "") {
    const cleanAction = ACTION_MOODS[action] ? action : "rest";
    const type = resolvePetType(garden);
    const current = getPetState(garden, type);
    const careCount = current.careCount + 1;

    const recentPetLines = current.history.slice(0, 2).map(h => h.line);
    const recentUserLines = current.history.slice(0, 2).map(h => h.userLine);
    const info = describePetCare(type, cleanAction, careCount, recentPetLines);

    const userPool = USER_CARE_LINES[cleanAction] || USER_CARE_LINES.pet;
    const userLine = String(customUserLine || "").trim() || pickVariant(userPool, Math.floor(careCount - 1), recentUserLines);
    const history = [{ action: cleanAction, mood: info.mood, userLine, line: info.line, at: now }, ...current.history].slice(0, 8);

    const nextPet = {
        ...current,
        type,
        name: info.name,
        emoji: info.emoji,
        mood: info.mood,
        line: info.line,
        bond: info.bond,
        careCount,
        lastCareAt: now,
        history,
    };

    const petBondPoints = Math.max(0, Number(garden?.petBondPoints || 0)) + 1;
    return {
        ok: true,
        pet: nextPet,
        garden: savePetToGarden(garden, nextPet, { petBondPoints }),
    };
}

export function proactivePetMessage(garden = {}, now = new Date().toISOString()) {
    const type = resolvePetType(garden);
    const current = getPetState(garden, type);
    const pool = PROACTIVE_PET_LINES[type] || PROACTIVE_PET_LINES.cat;
    const recentLines = new Set(current.history.slice(0, 2).map(h => h.line));

    const start = Math.abs(current.history.length + current.careCount) % pool.length;
    let pick = pool[start];
    for (let offset = 0; offset < pool.length; offset++) {
        const candidate = pool[(start + offset) % pool.length];
        if (!recentLines.has(candidate.line)) {
            pick = candidate;
            break;
        }
    }

    const entry = {
        action: "proactive",
        mood: pick.mood,
        userLine: "",
        line: pick.line,
        at: now,
    };
    const nextPet = {
        ...current,
        mood: pick.mood,
        line: pick.line,
        history: [entry, ...current.history].slice(0, 8),
    };

    return {
        ok: true,
        pet: nextPet,
        entry,
        garden: savePetToGarden(garden, nextPet),
    };
}

/**
 * Derive a calm, non-contradictory ambient pet presence note aligned with
 * the Living Garden season and State Estimator regime.
 */
export function contextualPetLine(garden = {}, { seasonKey = "summer", regime = "steady" } = {}) {
    const pet = getPetState(garden);
    if (regime === "burnout_risk" || seasonKey === "solstice_rest") {
        return {
            mood: "resting",
            line: `${pet.name} curls up quietly nearby — resting keeps everything safe.`,
        };
    }
    if (seasonKey === "spring") {
        return {
            mood: pet.mood === "sleeping" ? "content" : pet.mood,
            line: `${pet.name} noses at the new shoots waking gently after rest.`,
        };
    }
    if (seasonKey === "autumn") {
        return {
            mood: "content",
            line: `${pet.name} sits patiently beneath the warm leaves keeping watch.`,
        };
    }
    return { mood: pet.mood, line: pet.line };
}
