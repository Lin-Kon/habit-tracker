/* palace-props.js: Furniture prop kinds, bounds, normalization, and room prop CRUD
   for Memory Palace (MEM-001). Pure, browser-free domain module. */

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

export function clampPropCoord(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) { return fallback; }
    return Math.min(max, Math.max(min, Math.round(n)));
}

export function normalizeProps(props) {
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
