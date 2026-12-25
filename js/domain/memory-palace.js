/* memory-palace.js: Spatial loci rooms, nostalgic scenes, furniture props, and SM-2 recall (MEM-001).
   Pure, browser-free domain module. Tracks effort-first recall attempts and schedules
   next review dates using SM-2-inspired intervals without punishing missed days. */

const addDaysIso = (isoDate, days) => {
    const d = new Date(isoDate + "T00:00:00Z");
    if (Number.isNaN(d.getTime())) { return isoDate; }
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
};

export const VALID_PROP_KINDS = [
    "bookshelf",
    "lamp",
    "chair",
    "table",
    "plant",
    "photo",
    "clock",
    "radio",
    "kettle",
    "piano",
    "rug",
    "skylight",
];

export const PROP_BOUNDS = { minX: 35, maxX: 365, minY: 54, maxY: 162 };

function clampPropCoord(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) { return fallback; }
    return Math.min(max, Math.max(min, Math.round(n)));
}

function normalizeProps(props) {
    if (!Array.isArray(props)) { return []; }
    return props
        .filter(p => p && typeof p === "object" && p.kind)
        .map(p => ({
            id: p.id || `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: String(p.kind).trim().toLowerCase(),
            label: String(p.label || p.kind).trim(),
            x: clampPropCoord(p.x, PROP_BOUNDS.minX, PROP_BOUNDS.maxX, 200),
            y: clampPropCoord(p.y, PROP_BOUNDS.minY, PROP_BOUNDS.maxY, 120),
        }));
}

function normalizeAttribution(attr) {
    if (!attr || typeof attr !== "object") { return null; }
    const creatorName = String(attr.creatorName || "").trim();
    const creatorHandle = String(attr.creatorHandle || "").trim();
    if (!creatorName && !creatorHandle && !attr.sourcePalaceId) { return null; }
    return {
        creatorName: creatorName || "Anonymous Creator",
        creatorHandle,
        sourcePalaceId: attr.sourcePalaceId ? String(attr.sourcePalaceId).trim() : null,
        createdAt: attr.createdAt || null,
        exportedAt: attr.exportedAt || null,
        importedAt: attr.importedAt || null,
        isSharedCopy: Boolean(attr.isSharedCopy),
        originApp: attr.originApp || "Life OS",
        note: attr.note ? String(attr.note).trim() : "",
    };
}

/**
 * Create a new memory palace with optional starter rooms, nostalgia story, and creator attribution.
 */
export function createPalace({
    id,
    name,
    theme = "home",
    rooms = [],
    subtitle = "",
    era = "",
    location = "",
    story = "",
    visibility = "private",
    creatorName = "",
    creatorHandle = "",
    attribution = null,
} = {}) {
    if (!name || typeof name !== "string" || !name.trim()) {
        return { ok: false, error: "Palace name is required." };
    }
    const createdAt = new Date().toISOString().slice(0, 10);
    const resolvedAttribution = normalizeAttribution(attribution) || (
        (creatorName || creatorHandle)
            ? normalizeAttribution({ creatorName, creatorHandle, createdAt, isSharedCopy: false, originApp: "Life OS" })
            : null
    );
    return {
        ok: true,
        palace: {
            id: id || `mp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            name: name.trim(),
            theme: String(theme || "home").trim(),
            subtitle: String(subtitle || "").trim(),
            era: String(era || "").trim(),
            location: String(location || "").trim(),
            story: String(story || "").trim(),
            visibility: visibility === "family" ? "family" : "private",
            attribution: resolvedAttribution,
            rooms: Array.isArray(rooms)
                ? rooms.map(r => ({
                    id: r.id,
                    name: r.name,
                    ...(r.color ? { color: r.color } : {}),
                    props: normalizeProps(r.props),
                    loci: r.loci || [],
                }))
                : [],
            createdAt,
        },
    };
}

/**
 * Update palace nostalgia metadata, visibility, or creator details without stripping existing attribution on shared copies.
 */
export function updatePalaceMeta(palace, patch = {}) {
    if (!palace || typeof palace !== "object") {
        return { ok: false, error: "Valid palace is required." };
    }
    const nextName = patch.name !== undefined ? String(patch.name).trim() : palace.name;
    if (!nextName) {
        return { ok: false, error: "Palace name is required." };
    }
    const isSharedCopy = Boolean(palace.attribution?.isSharedCopy);
    let nextAttribution = palace.attribution || null;
    if (!isSharedCopy && (patch.creatorName !== undefined || patch.creatorHandle !== undefined)) {
        const creatorName = patch.creatorName !== undefined
            ? String(patch.creatorName).trim()
            : (palace.attribution?.creatorName || "");
        const creatorHandle = patch.creatorHandle !== undefined
            ? String(patch.creatorHandle).trim()
            : (palace.attribution?.creatorHandle || "");
        nextAttribution = (creatorName || creatorHandle)
            ? normalizeAttribution({
                ...(palace.attribution || {}),
                creatorName,
                creatorHandle,
                createdAt: palace.createdAt || new Date().toISOString().slice(0, 10),
                isSharedCopy: false,
                originApp: "Life OS",
            })
            : null;
    }
    return {
        ok: true,
        palace: {
            ...palace,
            name: nextName,
            theme: patch.theme !== undefined ? String(patch.theme || "home").trim() : (palace.theme || "home"),
            subtitle: patch.subtitle !== undefined ? String(patch.subtitle).trim() : (palace.subtitle || ""),
            era: patch.era !== undefined ? String(patch.era).trim() : (palace.era || ""),
            location: patch.location !== undefined ? String(patch.location).trim() : (palace.location || ""),
            story: patch.story !== undefined ? String(patch.story).trim() : (palace.story || ""),
            visibility: patch.visibility !== undefined
                ? (patch.visibility === "family" ? "family" : "private")
                : (palace.visibility || "private"),
            attribution: nextAttribution,
        },
    };
}

/**
 * Add a room (e.g. "Front Door", "Kitchen", "Study") to a palace.
 */
export function addRoom(palace, { id, name, color } = {}) {
    if (!palace || typeof palace !== "object") {
        return { ok: false, error: "Valid palace is required." };
    }
    if (!name || typeof name !== "string" || !name.trim()) {
        return { ok: false, error: "Room name is required." };
    }
    const room = {
        id: id || `rm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: name.trim(),
        ...(color ? { color: String(color).trim() } : {}),
        props: [],
        loci: [],
    };
    return {
        ok: true,
        room,
        palace: { ...palace, rooms: [...(palace.rooms || []), room] },
    };
}

/**
 * Add a decorative/nostalgic furniture prop into a room scene.
 */
export function addRoomProp(palace, roomId, { id, kind, label, x, y } = {}) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    const cleanKind = String(kind || "").trim().toLowerCase();
    if (!VALID_PROP_KINDS.includes(cleanKind)) {
        return { ok: false, error: `Unknown prop kind: ${cleanKind || "(empty)"}` };
    }
    let found = false;
    const prop = {
        id: id || `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: cleanKind,
        label: String(label || cleanKind).trim(),
        x: clampPropCoord(x, PROP_BOUNDS.minX, PROP_BOUNDS.maxX, 75 + Math.round(Math.random() * 250)),
        y: clampPropCoord(y, PROP_BOUNDS.minY, PROP_BOUNDS.maxY, 92 + Math.round(Math.random() * 58)),
    };
    const rooms = palace.rooms.map(r => {
        if (r.id !== roomId) { return r; }
        found = true;
        return { ...r, props: [...(r.props || []), prop] };
    });
    if (!found) {
        return { ok: false, error: `Room not found: ${roomId}` };
    }
    return { ok: true, prop, palace: { ...palace, rooms } };
}

/**
 * Reposition or relabel a furniture prop inside a room scene.
 */
export function updateRoomProp(palace, roomId, propId, patch = {}) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    if (!propId) {
        return { ok: false, error: "Prop not found." };
    }
    let updatedProp = null;
    const rooms = palace.rooms.map(r => {
        if (r.id !== roomId) { return r; }
        const props = (r.props || []).map(p => {
            if (p.id !== propId) { return p; }
            const nextLabel = patch.label !== undefined ? String(patch.label).trim() : "";
            updatedProp = {
                ...p,
                label: nextLabel || p.label,
                x: patch.x !== undefined ? clampPropCoord(patch.x, PROP_BOUNDS.minX, PROP_BOUNDS.maxX, p.x) : p.x,
                y: patch.y !== undefined ? clampPropCoord(patch.y, PROP_BOUNDS.minY, PROP_BOUNDS.maxY, p.y) : p.y,
            };
            return updatedProp;
        });
        return updatedProp ? { ...r, props } : r;
    });
    if (!updatedProp) {
        return { ok: false, error: "Prop not found." };
    }
    return { ok: true, prop: updatedProp, palace: { ...palace, rooms } };
}

/**
 * Remove a furniture prop from a room.
 */
export function removeRoomProp(palace, roomId, propId) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    let removed = false;
    const rooms = palace.rooms.map(r => {
        if (r.id !== roomId) { return r; }
        const prev = r.props || [];
        const next = prev.filter(p => p.id !== propId);
        if (next.length !== prev.length) { removed = true; }
        const loci = (r.loci || []).map(l => l.propId === propId ? { ...l, propId: null } : l);
        return { ...r, props: next, loci };
    });
    if (!removed) {
        return { ok: false, error: "Prop not found." };
    }
    return { ok: true, palace: { ...palace, rooms } };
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
    propId = null,
    x = null,
    y = null,
    today = new Date().toISOString().slice(0, 10),
} = {}) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    if (!anchor || !fact) {
        return { ok: false, error: "Anchor and fact are required." };
    }
    let found = false;
    const hasX = x !== null && x !== undefined && x !== "" && Number.isFinite(Number(x));
    const hasY = y !== null && y !== undefined && y !== "" && Number.isFinite(Number(y));
    const locus = {
        id: id || `loc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        anchor: String(anchor).trim(),
        cue: String(cue || "").trim(),
        fact: String(fact).trim(),
        knowledgeId: knowledgeId ? String(knowledgeId).trim() : null,
        propId: propId ? String(propId).trim() : null,
        x: hasX ? clampPropCoord(x, PROP_BOUNDS.minX, PROP_BOUNDS.maxX, null) : null,
        y: hasY ? clampPropCoord(y, PROP_BOUNDS.minY, PROP_BOUNDS.maxY, null) : null,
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
 * Update a locus's anchor, cue, fact, prop pin, or explicit SVG coordinates inside a room.
 */
export function updateLocus(palace, roomId, locusId, patch = {}) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    if (!locusId) {
        return { ok: false, error: "Locus not found." };
    }
    let updatedLocus = null;
    const rooms = palace.rooms.map(r => {
        if (r.id !== roomId) { return r; }
        const loci = (r.loci || []).map(l => {
            if (l.id !== locusId) { return l; }
            const nextAnchor = patch.anchor !== undefined ? String(patch.anchor).trim() : l.anchor;
            const nextFact = patch.fact !== undefined ? String(patch.fact).trim() : l.fact;
            if (!nextAnchor || !nextFact) { return l; }
            const nextPropId = patch.propId !== undefined
                ? (patch.propId ? String(patch.propId).trim() : null)
                : (l.propId || null);
            const nextX = patch.x !== undefined
                ? (patch.x === null || patch.x === "" ? null : clampPropCoord(patch.x, PROP_BOUNDS.minX, PROP_BOUNDS.maxX, l.x ?? null))
                : (l.x ?? null);
            const nextY = patch.y !== undefined
                ? (patch.y === null || patch.y === "" ? null : clampPropCoord(patch.y, PROP_BOUNDS.minY, PROP_BOUNDS.maxY, l.y ?? null))
                : (l.y ?? null);
            const factChanged = patch.fact !== undefined && nextFact !== l.fact;
            updatedLocus = {
                ...l,
                anchor: nextAnchor,
                cue: patch.cue !== undefined ? String(patch.cue).trim() : (l.cue || ""),
                fact: nextFact,
                ...(factChanged ? { factCustomized: true } : {}),
                propId: nextPropId,
                x: nextX,
                y: nextY,
            };
            return updatedLocus;
        });
        return updatedLocus ? { ...r, loci } : r;
    });
    if (!updatedLocus) {
        return { ok: false, error: "Locus not found or anchor/fact empty." };
    }
    return { ok: true, locus: updatedLocus, palace: { ...palace, rooms } };
}

/**
 * Delete a locus from a room.
 */
export function deleteLocus(palace, roomId, locusId) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    let removedLocus = null;
    const rooms = palace.rooms.map(r => {
        if (r.id !== roomId) { return r; }
        const prev = r.loci || [];
        const target = prev.find(l => l.id === locusId);
        if (!target) { return r; }
        removedLocus = target;
        return { ...r, loci: prev.filter(l => l.id !== locusId) };
    });
    if (!removedLocus) {
        return { ok: false, error: "Locus not found." };
    }
    return { ok: true, locus: removedLocus, palace: { ...palace, rooms } };
}

/**
 * Delete a room (and its props/loci) from a palace.
 */
export function deleteRoom(palace, roomId) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    const removedRoom = palace.rooms.find(r => r.id === roomId);
    if (!removedRoom) {
        return { ok: false, error: "Room not found." };
    }
    return {
        ok: true,
        room: removedRoom,
        palace: { ...palace, rooms: palace.rooms.filter(r => r.id !== roomId) },
    };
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
