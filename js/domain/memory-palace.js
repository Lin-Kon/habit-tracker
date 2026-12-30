/* memory-palace.js: Spatial loci rooms, nostalgic scenes, furniture props, and SM-2 recall (MEM-001).
   Pure, browser-free domain module. Tracks effort-first recall attempts and schedules
   next review dates using SM-2-inspired intervals without punishing missed days. */

import { isValidMediaId } from "./media-refs.js";
import { DEFAULT_SRS_CONFIG, normalizeSrsConfig } from "./palace-srs.js";
import { PROP_BOUNDS, VALID_PROP_KINDS, clampPropCoord, normalizeProps } from "./palace-props.js";

export {
    PROP_BOUNDS,
    VALID_PROP_KINDS,
    addRoomProp,
    removeRoomProp,
    updateRoomProp,
} from "./palace-props.js";

export {
    DEFAULT_SRS_CONFIG,
    buildReviewQueue,
    computeQueueStats,
    computeReviewForecast,
    getDueLoci,
    getLocusStatus,
    hasCloze,
    isLeechLocus,
    normalizeSrsConfig,
    parseClozeSegments,
    recordRecall,
} from "./palace-srs.js";

export {
    bulkAddLoci,
    deleteLociBulk,
    exportLociDelimited,
    moveLoci,
    parseBulkLociInput,
    resetLociProgress,
    restoreLocus,
    setLociSuspended,
} from "./palace-bulk.js";

export const DEFAULT_DEV_LOCALE = "BD";
export const PALACE_LOCALE_STYLES = ["bn-roman", "bn", "en"];
export const ALLOWED_MAX_PALACES = Object.freeze([3, 5, 10]);
export const ALLOWED_MAX_ZONES_PER_PALACE = Object.freeze([6, 12, 24, 0]);
export const ALLOWED_MAX_SHELVES = Object.freeze([5, 10, 20, 50, 0]);
export const ALLOWED_MAX_CATALOG_PER_TYPE = Object.freeze([0, 25, 50, 100, 250]);

export const PALACE_TEMPLATES = [
    { id: "home", icon: "🏠", label: "Home Study", description: "Warm desk, doorway, and bookshelf zones for daily recall.", accent: "indigo", starterZones: ["Entryway", "Study Desk", "Bookshelf"] },
    { id: "childhood", icon: "🏡", label: "Childhood Home", description: "Mango tree, veranda, and courtyard zones filled with memory.", accent: "amber", starterZones: ["Veranda", "Courtyard", "Doorway"] },
    { id: "kitchen", icon: "🍲", label: "Vintage Kitchen", description: "Stove, steaming kettle, and sunlit table zones.", accent: "pink", starterZones: ["Stove Area", "Kettle Counter", "Dining Table"] },
    { id: "library", icon: "📚", label: "Grand Library", description: "Tall shelves, stained glass, and quiet reading table.", accent: "indigo", starterZones: ["West Shelf", "Glass Arch", "Reading Table"] },
    { id: "nature", icon: "🌿", label: "Botanical Garden", description: "Fern canopy, koi pond, and stone pathway zones.", accent: "emerald", starterZones: ["Canopy", "Koi Pond", "Stone Path"] },
    { id: "observatory", icon: "🔭", label: "Observatory", description: "Star charts, brass astrolabe, and telescope deck.", accent: "moss", starterZones: ["Chart Desk", "Astrolabe", "Telescope Deck"] },
];

const BD_TEMPLATE_OVERRIDES = {
    "bn-roman": {
        home: { label: "Basha / Study Room", description: "Dorja, porar table, ar boi-er tak niye chena poribesh.", starterZones: ["Dorja", "Porar Table", "Boi-er Tak"] },
        childhood: { label: "Chhotobelar Bari", description: "Baranda, uthan, ar aam gach-er chena smriti.", starterZones: ["Baranda", "Uthan", "Aam Gach"] },
        kitchen: { label: "Rannaghor", description: "Chula, chayer kettle, ar khaoar table.", starterZones: ["Chula", "Chayer Kettle", "Khaoar Table"] },
        library: { label: "Boi-er Ghor", description: "Lomba tak, janala, ar nirob porar table.", starterZones: ["Boi-er Tak", "Janala", "Porar Table"] },
        nature: { label: "Bagan / Pukur Par", description: "Bagan, pukur par, ar chhotto rasta.", starterZones: ["Bagan", "Pukur Par", "Chhotto Rasta"] },
        observatory: { label: "Chhad / Akash", description: "Bari-r chhad, railing, ar khola akash.", starterZones: ["Chhad-er Dorja", "Railing", "Khola Akash"] },
    },
    bn: {
        home: { label: "বাসা / পড়ার ঘর", description: "দরজা, পড়ার টেবিল, আর বইয়ের তাক নিয়ে চেনা পরিবেশ।", starterZones: ["দরজা", "পড়ার টেবিল", "বইয়ের তাক"] },
        childhood: { label: "ছোটবেলার বাড়ি", description: "বারান্দা, উঠান, আর আমগাছের চেনা স্মৃতি।", starterZones: ["বারান্দা", "উঠান", "আমগাছ"] },
        kitchen: { label: "রান্নাঘর", description: "চুলা, চায়ের কেটলি, আর খাওয়ার টেবিল।", starterZones: ["চুলা", "চায়ের কেটলি", "খাওয়ার টেবিল"] },
        library: { label: "বইয়ের ঘর", description: "লম্বা তাক, জানালা, আর নীরব পড়ার টেবিল।", starterZones: ["বইয়ের তাক", "জানালা", "পড়ার টেবিল"] },
        nature: { label: "বাগান / পুকুর পাড়", description: "বাগান, পুকুর পাড়, আর ছোট্ট রাস্তা।", starterZones: ["বাগান", "পুকুর পাড়", "ছোট্ট রাস্তা"] },
        observatory: { label: "ছাদ / আকাশ", description: "বাড়ির ছাদ, রেলিং, আর খোলা আকাশ।", starterZones: ["ছাদের দরজা", "রেলিং", "খোলা আকাশ"] },
    },
};

function applyTemplateLocale(base, { country = DEFAULT_DEV_LOCALE, style = "bn-roman" } = {}) {
    const isBd = String(country || DEFAULT_DEV_LOCALE).trim().toUpperCase() === "BD";
    const resolvedStyle = PALACE_LOCALE_STYLES.includes(style) ? style : "en";
    if (!isBd || resolvedStyle === "en") { return base; }
    const ov = BD_TEMPLATE_OVERRIDES[resolvedStyle]?.[base.id];
    return ov ? { ...base, ...ov } : base;
}

/** Return template metadata for a palace theme ID localized when available (with "home" fallback). */
export function getPalaceTemplate(theme, opts = {}) {
    const key = theme === "garden" ? "nature" : String(theme || "home").trim().toLowerCase();
    const base = PALACE_TEMPLATES.find(t => t.id === key) || PALACE_TEMPLATES[0];
    return applyTemplateLocale(base, opts);
}

/** Return all palace templates localized for the requested country/style. */
export function getPalaceTemplatesForLocale(opts = {}) {
    return PALACE_TEMPLATES.map(t => applyTemplateLocale(t, opts));
}

/**
 * Build a minimal, privacy-scoped AI Coach prompt using only Memory Palace context.
 * Produces structured Anchor | Fact | Cue rows suitable for bulk import.
 */
export function buildCoachPalacePrompt({ palace = null, country = DEFAULT_DEV_LOCALE, style = "bn-roman" } = {}) {
    const langLabel = style === "bn"
        ? "Bangla script"
        : style === "bn-roman"
            ? "Romanized Bangla (e.g., Uthan, Baranda, Bagan)"
            : "English";
    const existingZones = (palace?.rooms || []).map(r => r.name).filter(Boolean);
    const lines = [
        `Draft sequential Memory Palace loci ready for bulk import (TSV or pipe-delimited).`,
        `Context: country=${country || DEFAULT_DEV_LOCALE}, naming style=${langLabel}.`,
        palace ? `Current palace: "${palace.name}" (theme: ${palace.theme || "home"}).` : "No palace created yet.",
        existingZones.length ? `Existing zones: ${existingZones.join(", ")}.` : "",
        `Output format: Anchor | Fact | Cue (one stop per line, no extra prose).`,
        `Include distinct physical anchors in route order, concise target facts, and optional retrieval cues (e.g. [Cloze], [Contrast], [Mechanism], [Source]).`,
    ].filter(Boolean);
    return lines.join("\n");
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
 * @param {any} [opts]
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
    srsConfig = null,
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
            srsConfig: normalizeSrsConfig(srsConfig),
            rooms: Array.isArray(rooms)
                ? rooms.map(r => ({
                    id: r.id,
                    name: r.name,
                    ...(r.color ? { color: r.color } : {}),
                    ...(r.compass ? { compass: r.compass } : {}),
                    ...(Number.isFinite(r.gridX) ? { gridX: r.gridX } : {}),
                    ...(Number.isFinite(r.gridY) ? { gridY: r.gridY } : {}),
                    props: normalizeProps(r.props),
                    loci: r.loci || [],
                }))
                : [],
            createdAt,
            updatedAt: new Date().toISOString(),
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
    let nextBgMediaId = palace.bgMediaId || null;
    let nextBackdrop = palace.backdropDataUrl || null;
    if (patch.bgMediaId !== undefined) {
        const rawId = patch.bgMediaId ? String(patch.bgMediaId).trim() : "";
        if (!rawId) {
            nextBgMediaId = null;
        } else if (isValidMediaId(rawId)) {
            nextBgMediaId = rawId;
            if (patch.backdropDataUrl === undefined) { nextBackdrop = null; }
        } else {
            return { ok: false, error: "Invalid room photo media reference." };
        }
    }
    if (patch.backdropDataUrl !== undefined) {
        const raw = patch.backdropDataUrl ? String(patch.backdropDataUrl).trim() : "";
        if (!raw) {
            nextBackdrop = null;
        } else if (/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw) && raw.length <= 500_000) {
            nextBackdrop = raw;
        } else {
            return { ok: false, error: "Room photo must be a compressed JPEG, PNG, or WebP image under 350 KB." };
        }
    }
    const nextSrsConfig = patch.srsConfig !== undefined
        ? normalizeSrsConfig({ ...normalizeSrsConfig(palace.srsConfig), ...(patch.srsConfig || {}) })
        : (palace.srsConfig ? normalizeSrsConfig(palace.srsConfig) : normalizeSrsConfig(null));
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
            bgMediaId: nextBgMediaId,
            backdropDataUrl: nextBackdrop,
            visibility: patch.visibility !== undefined
                ? (patch.visibility === "family" ? "family" : "private")
                : (palace.visibility || "private"),
            attribution: nextAttribution,
            srsConfig: nextSrsConfig,
        },
    };
}

/**
 * Add a room (e.g. "Front Door", "Kitchen", "Study") to a palace.
 * @param {any} palace
 * @param {any} [opts]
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
 * Anchor a vivid cue at a specific locus inside a room.
 * @param {any} palace
 * @param {string} roomId
 * @param {any} [opts]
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
        lapses: 0,
        suspended: false,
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
            const nextSuspended = patch.suspended !== undefined ? Boolean(patch.suspended) : Boolean(l.suspended);
            updatedLocus = {
                ...l,
                anchor: nextAnchor,
                cue: patch.cue !== undefined ? String(patch.cue).trim() : (l.cue || ""),
                fact: nextFact,
                ...(factChanged ? { factCustomized: true } : {}),
                suspended: nextSuspended,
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
 * Move a locus earlier (-1) or later (+1) along a room's walking route.
 */
export function reorderLocus(palace, roomId, locusId, direction) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    const step = Number(direction) < 0 ? -1 : Number(direction) > 0 ? 1 : 0;
    if (!step) {
        return { ok: false, error: "Reorder direction must be -1 or 1." };
    }
    let foundRoom = false;
    let moved = false;
    let outOfBounds = false;
    const rooms = palace.rooms.map(r => {
        if (r.id !== roomId) { return r; }
        foundRoom = true;
        const list = [...(r.loci || [])];
        const idx = list.findIndex(l => l.id === locusId);
        if (idx < 0) { return r; }
        const targetIdx = idx + step;
        if (targetIdx < 0 || targetIdx >= list.length) {
            outOfBounds = true;
            return r;
        }
        const [item] = list.splice(idx, 1);
        list.splice(targetIdx, 0, item);
        moved = true;
        return { ...r, loci: list };
    });
    if (!foundRoom) {
        return { ok: false, error: `Room not found: ${roomId}` };
    }
    if (outOfBounds) {
        return { ok: true, palace };
    }
    if (!moved) {
        return { ok: false, error: "Locus not found." };
    }
    return { ok: true, palace: { ...palace, rooms } };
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

