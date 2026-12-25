/* memory-palace.js: Spatial loci rooms, vivid cues, and spaced-repetition recall (MEM-001).
   Pure, browser-free domain module. Tracks effort-first recall attempts and schedules
   next review dates using SM-2-inspired intervals without punishing missed days. */

const addDaysIso = (isoDate, days) => {
    const d = new Date(isoDate + "T00:00:00Z");
    if (Number.isNaN(d.getTime())) { return isoDate; }
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
};

/**
 * Create a new memory palace with optional starter rooms/loci.
 */
export function createPalace({ id, name, theme = "home", rooms = [] } = {}) {
    if (!name || typeof name !== "string" || !name.trim()) {
        return { ok: false, error: "Palace name is required." };
    }
    return {
        ok: true,
        palace: {
            id: id || `mp_${Date.now()}`,
            name: name.trim(),
            theme: String(theme || "home").trim(),
            rooms: Array.isArray(rooms) ? rooms.map(r => ({ id: r.id, name: r.name, loci: r.loci || [] })) : [],
            createdAt: new Date().toISOString().slice(0, 10),
        },
    };
}

/**
 * Add a room (e.g. "Front Door", "Kitchen", "Study") to a palace.
 */
export function addRoom(palace, { id, name } = {}) {
    if (!palace || typeof palace !== "object") {
        return { ok: false, error: "Valid palace is required." };
    }
    if (!name || typeof name !== "string" || !name.trim()) {
        return { ok: false, error: "Room name is required." };
    }
    const room = {
        id: id || `rm_${Date.now()}`,
        name: name.trim(),
        loci: [],
    };
    return {
        ok: true,
        room,
        palace: { ...palace, rooms: [...(palace.rooms || []), room] },
    };
}

/**
 * Anchor a vivid cue at a specific locus inside a room.
 */
export function addLocus(palace, roomId, {
    id,
    anchor,
    cue,
    fact,
    knowledgeId = null,
    today = new Date().toISOString().slice(0, 10),
} = {}) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    if (!anchor || !fact) {
        return { ok: false, error: "Anchor and fact are required." };
    }
    let found = false;
    const locus = {
        id: id || `loc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        anchor: String(anchor).trim(),
        cue: String(cue || "").trim(),
        fact: String(fact).trim(),
        knowledgeId: knowledgeId ? String(knowledgeId).trim() : null,
        intervalDays: 1,
        ease: 2.5,
        reps: 0,
        nextReview: today,
        lastReview: null,
        attempts: 0,
    };
    const rooms = palace.rooms.map(r => {
        if (r.id !== roomId) { return r; }
        found = true;
        return { ...r, loci: [...(r.loci || []), locus] };
    });
    if (!found) {
        return { ok: false, error: `Room not found: ${roomId}` };
    }
    return { ok: true, locus, palace: { ...palace, rooms } };
}

/**
 * Update a locus after a recall attempt.
 * quality: 0 (blanked) .. 5 (instant vivid recall).
 * Effort-first: every attempt increments `attempts` even when recall misses.
 */
export function recordRecall(locus, quality, today = new Date().toISOString().slice(0, 10)) {
    const q = Math.min(5, Math.max(0, Math.round(Number(quality) || 0)));
    const prevInterval = Math.max(1, Number(locus.intervalDays) || 1);
    const prevEase = Math.max(1.3, Number(locus.ease) || 2.5);
    const prevReps = Math.max(0, Number(locus.reps) || 0);

    let reps;
    let intervalDays;
    let ease = prevEase + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    ease = Number(Math.max(1.3, ease).toFixed(2));

    if (q < 3) {
        reps = 0;
        intervalDays = 1;
    } else {
        reps = prevReps + 1;
        if (reps === 1) { intervalDays = 1; }
        else if (reps === 2) { intervalDays = 3; }
        else { intervalDays = Math.max(4, Math.round(prevInterval * ease)); }
    }

    return {
        ...locus,
        reps,
        ease,
        intervalDays,
        lastReview: today,
        nextReview: addDaysIso(today, intervalDays),
        attempts: (Number(locus.attempts) || 0) + 1,
    };
}

/**
 * List all loci due for review on or before `today`.
 */
export function getDueLoci(palace, today = new Date().toISOString().slice(0, 10)) {
    if (!palace || !Array.isArray(palace.rooms)) { return []; }
    const due = [];
    for (const room of palace.rooms) {
        for (const locus of room.loci || []) {
            if (!locus.nextReview || locus.nextReview <= today) {
                due.push({
                    palaceId: palace.id,
                    palaceName: palace.name,
                    roomId: room.id,
                    roomName: room.name,
                    locus,
                });
            }
        }
    }
    return due.sort((a, b) => (a.locus.nextReview || "").localeCompare(b.locus.nextReview || ""));
}
