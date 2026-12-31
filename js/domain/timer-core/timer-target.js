/**
 * Opaque target helpers for the zero-dependency @lin-kon/timer core.
 *
 * Targets are treated as opaque snapshots so the core never depends on host entity models:
 * { kind, id, label, color?, icon?, meta? }
 */

/**
 * Create a freeform custom target from a user label.
 * @param {string} label
 * @param {{ color?: string, icon?: string, meta?: Record<string, any> }} [extras]
 */
export function createCustomTarget(label, extras = {}) {
    const clean = String(label ?? "").trim() || "Custom timer";
    /** @type {any} */
    const target = {
        kind: "custom",
        id: null,
        label: clean,
    };
    if (extras.color !== undefined) { target.color = String(extras.color); }
    if (extras.icon !== undefined) { target.icon = String(extras.icon); }
    if (extras.meta && typeof extras.meta === "object") { target.meta = { ...extras.meta }; }
    return target;
}

/**
 * Normalize a target object or freeform label into an opaque TimerTarget.
 * Returns null if the reference is empty/invalid.
 * @param {any} ref
 */
export function normalizeTarget(ref) {
    if (ref == null) { return null; }
    if (typeof ref === "string") {
        const trimmed = ref.trim();
        return trimmed ? createCustomTarget(trimmed) : null;
    }
    if (typeof ref !== "object") { return null; }

    const rawKind = typeof ref.kind === "string" && ref.kind.trim() ? ref.kind.trim() : "custom";
    const isCustom = rawKind === "custom";
    const rawId = ref.id != null && String(ref.id).trim() !== "" ? String(ref.id).trim() : null;
    const rawLabel = typeof ref.label === "string" ? ref.label.trim() : "";

    if (!isCustom && !rawId && !rawLabel) { return null; }

    /** @type {any} */
    const out = {
        kind: isCustom ? "custom" : rawKind,
        id: isCustom ? null : rawId,
        label: rawLabel || (rawId ?? "Custom timer"),
    };
    if (typeof ref.color === "string" && ref.color.trim()) { out.color = ref.color.trim(); }
    if (typeof ref.icon === "string" && ref.icon.trim()) { out.icon = ref.icon.trim(); }
    if (ref.meta && typeof ref.meta === "object") { out.meta = { ...ref.meta }; }
    return out;
}

/**
 * Stable key for deduplicating running timers and aggregating overlap pairs.
 * Format: "<kind>:<id>" for entities, or "custom:<lowercased-label>" for custom timers.
 * @param {any} target
 * @returns {string}
 */
export function targetKey(target) {
    const t = normalizeTarget(target);
    if (!t) { return ""; }
    if (t.kind === "custom" || !t.id) {
        return `custom:${t.label.toLowerCase().replace(/\s+/g, " ").trim()}`;
    }
    return `${t.kind}:${t.id}`;
}

/**
 * Display label for any opaque target.
 * @param {any} target
 * @returns {string}
 */
export function formatTargetLabel(target) {
    const t = normalizeTarget(target);
    return t ? t.label : "";
}
