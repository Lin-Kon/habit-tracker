/* memory-palace.js: Spatial loci rooms, nostalgic scenes, furniture props, and SM-2 recall (MEM-001).
   Pure, browser-free domain module. Tracks effort-first recall attempts and schedules
   next review dates using SM-2-inspired intervals without punishing missed days. */

import { isValidMediaId } from "./media-refs.js";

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
 * Default per-palace SRS limits and queue ordering options.
 */
export const DEFAULT_SRS_CONFIG = { newPerDay: 20, maxReviewsPerDay: 200, queueOrder: "overdue" };

/**
 * Normalize per-palace SRS limits and queue ordering options.
 */
export function normalizeSrsConfig(cfg) {
    const src = cfg && typeof cfg === "object" ? cfg : {};
    const rawNew = src.newPerDay !== undefined ? Number(src.newPerDay) : DEFAULT_SRS_CONFIG.newPerDay;
    const rawMax = src.maxReviewsPerDay !== undefined ? Number(src.maxReviewsPerDay) : DEFAULT_SRS_CONFIG.maxReviewsPerDay;
    const order = ["overdue", "ease", "route"].includes(src.queueOrder) ? src.queueOrder : DEFAULT_SRS_CONFIG.queueOrder;
    return {
        newPerDay: Number.isFinite(rawNew) && rawNew >= 0 ? Math.round(rawNew) : DEFAULT_SRS_CONFIG.newPerDay,
        maxReviewsPerDay: Number.isFinite(rawMax) && rawMax >= 0 ? Math.round(rawMax) : DEFAULT_SRS_CONFIG.maxReviewsPerDay,
        queueOrder: order,
    };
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
 * Add a decorative/nostalgic furniture prop into a room scene.
 * @param {any} palace
 * @param {string} roomId
 * @param {any} [opts]
 */
export function addRoomProp(palace, roomId, { id, kind, label, variant, templateId, x, y } = {}) {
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
        ...(variant ? { variant: String(variant).trim().toLowerCase() } : {}),
        ...(templateId ? { templateId: String(templateId).trim() } : {}),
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
            const nextVariant = patch.variant !== undefined
                ? (String(patch.variant || "").trim().toLowerCase() || undefined)
                : p.variant;
            const nextTemplateId = patch.templateId !== undefined
                ? (String(patch.templateId || "").trim() || undefined)
                : p.templateId;
            updatedProp = {
                ...p,
                label: nextLabel || p.label,
                ...(nextVariant ? { variant: nextVariant } : {}),
                ...(nextTemplateId ? { templateId: nextTemplateId } : {}),
                x: patch.x !== undefined ? clampPropCoord(patch.x, PROP_BOUNDS.minX, PROP_BOUNDS.maxX, p.x) : p.x,
                y: patch.y !== undefined ? clampPropCoord(patch.y, PROP_BOUNDS.minY, PROP_BOUNDS.maxY, p.y) : p.y,
            };
            if (!nextVariant) { delete updatedProp.variant; }
            if (!nextTemplateId) { delete updatedProp.templateId; }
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
    const prevLapses = Math.max(0, Number(locus.lapses) || 0);

    let reps;
    let intervalDays;
    let lapses = prevLapses;
    let ease = prevEase + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    ease = Number(Math.max(1.3, ease).toFixed(2));

    if (q < 3) {
        reps = 0;
        intervalDays = 1;
        lapses = prevLapses + 1;
    } else {
        reps = prevReps + 1;
        if (reps === 1) { intervalDays = 1; }
        else if (reps === 2) { intervalDays = 3; }
        else { intervalDays = Math.max(4, Math.round(prevInterval * ease)); }
    }

    return {
        ...locus,
        reps,
        lapses,
        ease,
        intervalDays,
        lastReview: today,
        nextReview: addDaysIso(today, intervalDays),
        attempts: (Number(locus.attempts) || 0) + 1,
    };
}

/**
 * Determine whether a locus is a leech (repeatedly lapsed or persistently low ease).
 */
export function isLeechLocus(locus) {
    if (!locus || locus.suspended) { return false; }
    const lapses = Number(locus.lapses) || 0;
    const attempts = Number(locus.attempts) || 0;
    const ease = Number(locus.ease) || 2.5;
    return lapses >= 3 || (attempts >= 3 && ease < 2.0);
}

/**
 * Classify a locus's current SRS status relative to `today`.
 * @returns {"suspended" | "overdue" | "due" | "new" | "mastered" | "learning"}
 */
export function getLocusStatus(locus, today = new Date().toISOString().slice(0, 10)) {
    if (!locus) { return "new"; }
    if (locus.suspended) { return "suspended"; }
    if (locus.nextReview && locus.nextReview < today) { return "overdue"; }
    if (!locus.nextReview || locus.nextReview === today) { return (Number(locus.attempts) || 0) === 0 ? "new" : "due"; }
    if ((Number(locus.reps) || 0) >= 3) { return "mastered"; }
    return "learning";
}

/**
 * Compute queue breakdown stats across a list of loci.
 */
export function computeQueueStats(loci = [], today = new Date().toISOString().slice(0, 10)) {
    const stats = { total: 0, newCount: 0, learning: 0, due: 0, overdue: 0, mastered: 0, leeches: 0, suspended: 0 };
    for (const l of loci || []) {
        if (!l) { continue; }
        stats.total += 1;
        if (l.suspended) { stats.suspended += 1; continue; }
        if (isLeechLocus(l)) { stats.leeches += 1; }
        const attempts = Number(l.attempts) || 0;
        const reps = Number(l.reps) || 0;
        if (attempts === 0) { stats.newCount += 1; }
        else if (reps >= 3) { stats.mastered += 1; }
        else { stats.learning += 1; }
        if (l.nextReview && l.nextReview < today) { stats.overdue += 1; }
        else if (!l.nextReview || l.nextReview === today) { stats.due += 1; }
    }
    return stats;
}

/**
 * Compute a day-by-day upcoming review load forecast starting from `today`.
 */
export function computeReviewForecast(loci = [], today = new Date().toISOString().slice(0, 10), days = 7) {
    const span = Math.max(1, Math.min(30, Math.round(Number(days) || 7)));
    const buckets = new Map();
    const dates = [];
    for (let i = 0; i < span; i++) {
        const d = addDaysIso(today, i);
        dates.push(d);
        buckets.set(d, 0);
    }
    for (const l of loci || []) {
        if (!l || l.suspended) { continue; }
        const nr = l.nextReview || today;
        const key = nr <= today ? today : nr;
        if (buckets.has(key)) {
            buckets.set(key, buckets.get(key) + 1);
        }
    }
    return dates.map((date, idx) => ({ date, count: buckets.get(date) || 0, isToday: idx === 0 }));
}

function splitCsvLine(line, delimiter) {
    const cells = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') { cur += '"'; i += 1; }
            else { inQuotes = !inQuotes; }
        } else if (ch === delimiter && !inQuotes) {
            cells.push(cur.trim());
            cur = "";
        } else {
            cur += ch;
        }
    }
    cells.push(cur.trim());
    return cells;
}

function locusDupKey(anchor, fact) {
    return `${String(anchor || "").trim().toLowerCase()}||${String(fact || "").trim().toLowerCase()}`;
}

/**
 * Parse pasted or uploaded TSV, CSV, or Markdown pipe-delimited rows into `{ anchor, fact, cue }` entries,
 * detecting duplicates against `existingLoci` and within the same batch.
 */
export function parseBulkLociInput(rawText, { existingLoci = [] } = {}) {
    const text = String(rawText || "");
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const rows = [];
    const skipped = [];
    const duplicates = [];
    const existingMap = new Map();
    for (const loc of existingLoci || []) {
        if (loc && loc.anchor && loc.fact) {
            const k = locusDupKey(loc.anchor, loc.fact);
            if (!existingMap.has(k)) { existingMap.set(k, loc.id || true); }
        }
    }
    const seenInBatch = new Set();
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        if (/^\|?[\s:-]+(\|[\s:-]+)+\|?$/.test(line)) { continue; }
        let delimiter;
        if (line.includes("\t")) { delimiter = "\t"; }
        else if (line.includes("|")) {
            delimiter = "|";
            if (line.startsWith("|")) { line = line.slice(1); }
            if (line.endsWith("|")) { line = line.slice(0, -1); }
        } else if (line.includes(",")) {
            delimiter = ",";
        } else {
            skipped.push({ line: i + 1, raw: lines[i], reason: "No delimiter found (use Tab, |, or comma)" });
            continue;
        }
        const cols = splitCsvLine(line, delimiter);
        const anchor = (cols[0] || "").trim();
        const fact = (cols[1] || "").trim();
        const cue = (cols[2] || "").trim();
        if (rows.length === 0 && duplicates.length === 0 && /^anchor$/i.test(anchor) && /^fact/i.test(fact)) { continue; }
        if (!anchor || !fact) {
            skipped.push({ line: i + 1, raw: lines[i], reason: "Both Anchor and Fact are required" });
            continue;
        }
        const key = locusDupKey(anchor, fact);
        const existingId = existingMap.get(key) || null;
        const inBatch = seenInBatch.has(key);
        seenInBatch.add(key);
        if (existingId || inBatch) {
            duplicates.push({ anchor, fact, cue, line: i + 1, existingId: typeof existingId === "string" ? existingId : null, inBatch });
        }
        rows.push({ anchor, fact, cue });
    }
    return {
        rows,
        skipped,
        duplicates,
        newCount: Math.max(0, rows.length - duplicates.length),
        duplicateCount: duplicates.length,
    };
}

/**
 * Add multiple loci to a room in a single immutable update.
 * duplicateMode: "add" (insert all), "skip" (skip existing anchor+fact), or "update" (update cue on existing match).
 */
export function bulkAddLoci(palace, roomId, entries = [], { today = new Date().toISOString().slice(0, 10), duplicateMode = "add" } = {}) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    if (!Array.isArray(entries) || !entries.length) {
        return { ok: false, error: "No valid rows to import." };
    }
    const roomExists = palace.rooms.some(r => r.id === roomId);
    if (!roomExists) {
        return { ok: false, error: `Room not found: ${roomId}` };
    }
    const existingKeys = new Map();
    if (duplicateMode !== "add") {
        for (const r of palace.rooms) {
            for (const l of r.loci || []) {
                const k = locusDupKey(l.anchor, l.fact);
                if (!existingKeys.has(k)) { existingKeys.set(k, { roomId: r.id, locusId: l.id }); }
            }
        }
    }
    const stamp = Date.now();
    const created = [];
    const updates = new Map();
    let skippedCount = 0;
    const seenBatch = new Set();
    for (let i = 0; i < entries.length; i++) {
        const e = entries[i] || {};
        const anchor = String(e.anchor || "").trim();
        const fact = String(e.fact || "").trim();
        const cue = String(e.cue || "").trim();
        if (!anchor || !fact) { continue; }
        if (duplicateMode !== "add") {
            const k = locusDupKey(anchor, fact);
            const match = existingKeys.get(k);
            if (match) {
                if (duplicateMode === "update") {
                    updates.set(match.locusId, cue);
                } else {
                    skippedCount += 1;
                }
                continue;
            }
            if (seenBatch.has(k)) {
                skippedCount += 1;
                continue;
            }
            seenBatch.add(k);
        }
        created.push({
            id: e.id || `loc_${stamp}_${i}_${Math.random().toString(36).slice(2, 5)}`,
            anchor,
            cue,
            fact,
            knowledgeId: null,
            propId: null,
            x: null,
            y: null,
            intervalDays: 1,
            ease: 2.5,
            reps: 0,
            lapses: 0,
            suspended: false,
            nextReview: today,
            lastReview: null,
            attempts: 0,
        });
    }
    const updatedCount = updates.size;
    if (!created.length && !updatedCount) {
        return { ok: false, error: skippedCount ? `All ${skippedCount} rows were duplicates.` : "No valid rows with both Anchor and Fact." };
    }
    const rooms = palace.rooms.map(r => {
        let loci = (r.loci || []).map(l => updates.has(l.id) ? { ...l, cue: updates.get(l.id) } : l);
        if (r.id === roomId && created.length) { loci = [...loci, ...created]; }
        return { ...r, loci };
    });
    return { ok: true, count: created.length, updatedCount, skippedCount, loci: created, palace: { ...palace, rooms } };
}

/**
 * Move multiple loci (from any room in the same palace) into `targetRoomId`.
 */
export function moveLoci(palace, locusIds = [], targetRoomId) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    if (!palace.rooms.some(r => r.id === targetRoomId)) {
        return { ok: false, error: `Target zone not found: ${targetRoomId}` };
    }
    const idSet = new Set(locusIds);
    const moved = [];
    const stripped = palace.rooms.map(r => {
        const keep = [];
        for (const l of r.loci || []) {
            if (idSet.has(l.id)) { moved.push({ ...l, propId: null }); }
            else { keep.push(l); }
        }
        return { ...r, loci: keep };
    });
    if (!moved.length) {
        return { ok: false, error: "No matching stops found to move." };
    }
    const rooms = stripped.map(r => r.id === targetRoomId ? { ...r, loci: [...(r.loci || []), ...moved] } : r);
    return { ok: true, count: moved.length, palace: { ...palace, rooms } };
}

/**
 * Delete multiple loci across any room in a palace.
 */
export function deleteLociBulk(palace, locusIds = []) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    const idSet = new Set(locusIds);
    const removed = [];
    const rooms = palace.rooms.map(r => {
        const keep = [];
        for (const l of r.loci || []) {
            if (idSet.has(l.id)) { removed.push(l); }
            else { keep.push(l); }
        }
        return { ...r, loci: keep };
    });
    if (!removed.length) {
        return { ok: false, error: "No matching stops found to delete." };
    }
    return { ok: true, count: removed.length, removed, palace: { ...palace, rooms } };
}

/**
 * Suspend or resume multiple loci across a palace.
 */
export function setLociSuspended(palace, locusIds = [], suspended = true) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    const idSet = new Set(locusIds);
    let count = 0;
    const flag = Boolean(suspended);
    const rooms = palace.rooms.map(r => ({
        ...r,
        loci: (r.loci || []).map(l => {
            if (!idSet.has(l.id)) { return l; }
            count += 1;
            return { ...l, suspended: flag };
        }),
    }));
    if (!count) { return { ok: false, error: "No matching stops found." }; }
    return { ok: true, count, palace: { ...palace, rooms } };
}

/**
 * Reset SM-2 progress for multiple loci (useful before an exam).
 */
export function resetLociProgress(palace, locusIds = [], today = new Date().toISOString().slice(0, 10)) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    const idSet = new Set(locusIds);
    let count = 0;
    const rooms = palace.rooms.map(r => ({
        ...r,
        loci: (r.loci || []).map(l => {
            if (!idSet.has(l.id)) { return l; }
            count += 1;
            return { ...l, intervalDays: 1, ease: 2.5, reps: 0, lapses: 0, attempts: 0, lastReview: null, nextReview: today, suspended: false };
        }),
    }));
    if (!count) { return { ok: false, error: "No matching stops found." }; }
    return { ok: true, count, palace: { ...palace, rooms } };
}

/**
 * Restore a previously snapshotted locus (e.g. instant undo during Review).
 */
export function restoreLocus(palace, roomId, snapshot) {
    if (!palace || !Array.isArray(palace.rooms) || !snapshot || !snapshot.id) {
        return { ok: false, error: "Valid palace and locus snapshot are required." };
    }
    let restored = false;
    const rooms = palace.rooms.map(r => {
        if (r.id !== roomId) { return r; }
        return {
            ...r,
            loci: (r.loci || []).map(l => {
                if (l.id !== snapshot.id) { return l; }
                restored = true;
                return { ...snapshot };
            }),
        };
    });
    if (!restored) { return { ok: false, error: "Locus not found." }; }
    return { ok: true, locus: { ...snapshot }, palace: { ...palace, rooms } };
}

/**
 * List all non-suspended loci due for review on or before `today`.
 */
export function getDueLoci(palace, today = new Date().toISOString().slice(0, 10)) {
    if (!palace || !Array.isArray(palace.rooms)) { return []; }
    const due = [];
    for (const room of palace.rooms) {
        for (const locus of room.loci || []) {
            if (locus.suspended) { continue; }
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

/**
 * Build a prioritized, daily-capped SRS review queue.
 * queueOrder: "overdue" (Overdue -> Due -> New) | "ease" (Lowest ease first) | "route" (1 -> N).
 */
export function buildReviewQueue(items = [], {
    today = new Date().toISOString().slice(0, 10),
    newPerDay = DEFAULT_SRS_CONFIG.newPerDay,
    maxReviewsPerDay = DEFAULT_SRS_CONFIG.maxReviewsPerDay,
    queueOrder = DEFAULT_SRS_CONFIG.queueOrder,
    buriedIds = null,
    reviewedNewToday = 0,
    reviewedReviewsToday = 0,
    ignoreCaps = false,
} = {}) {
    const buried = buriedIds instanceof Set ? buriedIds : new Set(Array.isArray(buriedIds) ? buriedIds : []);
    const eligible = [];
    for (let i = 0; i < (items || []).length; i++) {
        const item = items[i];
        if (!item || !item.locus) { continue; }
        if (item.locus.suspended || buried.has(item.locus.id)) { continue; }
        eligible.push({ ...item, _routeIdx: i });
    }
    const sorted = [...eligible].sort((a, b) => {
        if (queueOrder === "route") { return a._routeIdx - b._routeIdx; }
        if (queueOrder === "ease") {
            const ed = (Number(a.locus.ease) || 2.5) - (Number(b.locus.ease) || 2.5);
            if (ed !== 0) { return ed; }
            return (a.locus.nextReview || "").localeCompare(b.locus.nextReview || "");
        }
        const sa = getLocusStatus(a.locus, today);
        const sb = getLocusStatus(b.locus, today);
        const rank = s => s === "overdue" ? 0 : s === "due" ? 1 : s === "new" ? 2 : 3;
        const rd = rank(sa) - rank(sb);
        if (rd !== 0) { return rd; }
        if (sa === "overdue" || sa === "due") {
            const nd = (a.locus.nextReview || "").localeCompare(b.locus.nextReview || "");
            if (nd !== 0) { return nd; }
        }
        return a._routeIdx - b._routeIdx;
    });
    const capNew = Number(newPerDay) || 0;
    const capRev = Number(maxReviewsPerDay) || 0;
    const remNew = ignoreCaps || capNew <= 0 ? Infinity : Math.max(0, capNew - Math.max(0, Number(reviewedNewToday) || 0));
    const remRev = ignoreCaps || capRev <= 0 ? Infinity : Math.max(0, capRev - Math.max(0, Number(reviewedReviewsToday) || 0));
    const queue = [];
    let usedNew = 0;
    let usedRev = 0;
    let skippedNew = 0;
    let skippedReviews = 0;
    for (const item of sorted) {
        const isNew = (Number(item.locus.attempts) || 0) === 0;
        if (isNew) {
            if (usedNew < remNew) { queue.push(item); usedNew += 1; }
            else { skippedNew += 1; }
        } else {
            if (usedRev < remRev) { queue.push(item); usedRev += 1; }
            else { skippedReviews += 1; }
        }
    }
    return {
        queue,
        totalEligible: eligible.length,
        skippedNew,
        skippedReviews,
        capped: skippedNew > 0 || skippedReviews > 0,
    };
}

function escapeDelimitedCell(value, delimiter) {
    const str = String(value ?? "");
    if (delimiter === "\t") { return str.replace(/[\t\r\n]+/g, " "); }
    if (/[",\r\n]/.test(str)) { return `"${str.replace(/"/g, '""')}"`; }
    return str;
}

/**
 * Serialize loci rows into RFC 4180 CSV or TSV for Excel / Sheets / Anki round-tripping.
 */
export function exportLociDelimited(rows = [], format = "csv") {
    const delim = format === "tsv" ? "\t" : ",";
    const header = ["Anchor", "Fact", "Cue", "Zone", "Palace", "Status", "IntervalDays", "Ease", "Reps", "Lapses", "NextReview", "Suspended"];
    const lines = [header.join(delim)];
    for (const r of rows || []) {
        const cells = [
            r.anchor || "",
            r.fact || "",
            r.cue || "",
            r.roomName || "",
            r.palaceName || "",
            r.status || "",
            r.intervalDays ?? 1,
            Number(r.ease || 2.5).toFixed(2),
            r.reps ?? 0,
            r.lapses ?? 0,
            r.nextReview || "",
            r.suspended ? "yes" : "no",
        ].map(c => escapeDelimitedCell(c, delim));
        lines.push(cells.join(delim));
    }
    return lines.join("\n");
}

const CLOZE_RE = /\{\{(?:c\d+::)?([^{}:]+?)(?:::([^{}]+?))?\}\}/gi;

/**
 * Return true if `text` contains at least one cloze deletion (`{{term}}` or `{{c1::term::hint}}`).
 */
export function hasCloze(text) {
    CLOZE_RE.lastIndex = 0;
    return CLOZE_RE.test(String(text || ""));
}

/**
 * Split text into safe segments for cloze rendering without raw HTML injection.
 * @returns {Array<{ text: string, isCloze: boolean, hint: string }>}
 */
export function parseClozeSegments(text) {
    const src = String(text || "");
    const parts = [];
    let last = 0;
    CLOZE_RE.lastIndex = 0;
    let m;
    while ((m = CLOZE_RE.exec(src)) !== null) {
        if (m.index > last) {
            parts.push({ text: src.slice(last, m.index), isCloze: false, hint: "" });
        }
        parts.push({ text: m[1].trim(), isCloze: true, hint: (m[2] || "").trim() });
        last = CLOZE_RE.lastIndex;
    }
    if (last < src.length) {
        parts.push({ text: src.slice(last), isCloze: false, hint: "" });
    }
    return parts.length ? parts : [{ text: src, isCloze: false, hint: "" }];
}
