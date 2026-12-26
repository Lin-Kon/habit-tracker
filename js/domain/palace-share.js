/* palace-share.js: Offline-first Nostalgia Palace Pack export, validation, import, and creator attribution.
   Pure, browser-free domain module. Strips private Knowledge Bank links & personal recall stats on export,
   and preserves the original creator's attribution immutably on import for family sharing & organic growth. */

import { PROP_BOUNDS } from "./memory-palace.js";

export const PALACE_PACK_FORMAT = "life-os-palace-pack";
export const PALACE_PACK_VERSION = 1;

const freshId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/**
 * Build an offline-ready shareable Nostalgia Palace Pack JSON object.
 * Strips private `knowledgeId` links and resets personal SM-2 stats so family members get a clean copy.
 */
export function buildPalacePack(palace, { creatorName = "", creatorHandle = "", note = "", includeFacts = true } = {}) {
    if (!palace || typeof palace !== "object" || !palace.name) {
        return { ok: false, error: "Valid palace is required to export." };
    }
    const existingAttr = palace.attribution || {};
    const resolvedName = String(existingAttr.creatorName || creatorName || "").trim() || "Family Creator";
    const resolvedHandle = String(existingAttr.creatorHandle || creatorHandle || "").trim();
    const exportedAt = new Date().toISOString();

    const rooms = (palace.rooms || []).map(room => {
        const rawProps = Array.isArray(room.props) ? room.props : [];
        const propIndexById = new Map(rawProps.map((p, i) => [p?.id, i]));
        return {
            name: String(room.name || "Room").trim(),
            ...(room.color ? { color: String(room.color).trim() } : {}),
            props: rawProps.map(p => ({
                kind: String(p.kind || "photo").trim(),
                label: String(p.label || p.kind || "").trim(),
                ...(p.variant ? { variant: String(p.variant).trim().toLowerCase() } : {}),
                ...(p.templateId ? { templateId: String(p.templateId).trim() } : {}),
                x: Number(p.x) || 200,
                y: Number(p.y) || 120,
            })),
            loci: Array.isArray(room.loci)
                ? room.loci.map(l => {
                    const hasX = l.x !== null && l.x !== undefined && l.x !== "" && Number.isFinite(Number(l.x));
                    const hasY = l.y !== null && l.y !== undefined && l.y !== "" && Number.isFinite(Number(l.y));
                    const propIdx = l.propId && propIndexById.has(l.propId) ? propIndexById.get(l.propId) : undefined;
                    return {
                        anchor: String(l.anchor || "").trim(),
                        cue: String(l.cue || "").trim(),
                        fact: includeFacts ? String(l.fact || "").trim() : "Add your own family memory here.",
                        ...(hasX ? { x: Number(l.x) } : {}),
                        ...(hasY ? { y: Number(l.y) } : {}),
                        ...(propIdx !== undefined ? { propIndex: propIdx } : {}),
                    };
                })
                : [],
        };
    });

    return {
        ok: true,
        pack: {
            format: PALACE_PACK_FORMAT,
            version: PALACE_PACK_VERSION,
            exportedAt,
            appCredit: "Created with Life OS — Offline Memory Palace",
            attribution: {
                creatorName: resolvedName,
                creatorHandle: resolvedHandle,
                sourcePalaceId: existingAttr.sourcePalaceId || palace.id || null,
                createdAt: existingAttr.createdAt || palace.createdAt || exportedAt.slice(0, 10),
                exportedAt,
                originApp: existingAttr.originApp || "Life OS",
                note: String(note || existingAttr.note || "").trim(),
            },
            palace: {
                name: String(palace.name).trim(),
                theme: String(palace.theme || "home").trim(),
                subtitle: String(palace.subtitle || "").trim(),
                era: String(palace.era || "").trim(),
                location: String(palace.location || "").trim(),
                story: String(palace.story || "").trim(),
                rooms,
            },
        },
    };
}

/**
 * Parse and validate a raw JSON string or object as a Nostalgia Palace Pack.
 */
export function parsePalacePack(rawInput) {
    let data = rawInput;
    if (typeof rawInput === "string") {
        const trimmed = rawInput.trim();
        if (!trimmed) {
            return { ok: false, error: "Paste a palace pack JSON or choose a file." };
        }
        try {
            data = JSON.parse(trimmed);
        } catch {
            return { ok: false, error: "Invalid JSON. Make sure you pasted the full palace pack." };
        }
    }
    if (!data || typeof data !== "object") {
        return { ok: false, error: "Palace pack must be a JSON object." };
    }
    if (data.format !== PALACE_PACK_FORMAT) {
        return { ok: false, error: `Unsupported file format (expected ${PALACE_PACK_FORMAT}).` };
    }
    if (!data.palace || typeof data.palace !== "object" || !String(data.palace.name || "").trim()) {
        return { ok: false, error: "Palace pack is missing a valid palace name." };
    }
    return { ok: true, pack: data };
}

/**
 * Convert a validated Nostalgia Palace Pack into an offline-ready local palace,
 * generating fresh IDs while preserving the original creator's attribution immutably.
 */
export function importPalacePack(rawInput, { today = new Date().toISOString().slice(0, 10) } = {}) {
    const parsed = parsePalacePack(rawInput);
    if (!parsed.ok) { return parsed; }
    const { pack } = parsed;
    const src = pack.palace;
    const srcAttr = pack.attribution || {};
    const importedAt = new Date().toISOString();

    const rooms = (Array.isArray(src.rooms) ? src.rooms : []).map(r => {
        const props = Array.isArray(r?.props)
            ? r.props.filter(p => p && p.kind).map(p => ({
                id: freshId("prop"),
                kind: String(p.kind).trim().toLowerCase(),
                label: String(p.label || p.kind).trim(),
                ...(p.variant ? { variant: String(p.variant).trim().toLowerCase() } : {}),
                ...(p.templateId ? { templateId: String(p.templateId).trim() } : {}),
                x: Math.min(PROP_BOUNDS.maxX, Math.max(PROP_BOUNDS.minX, Number(p.x) || 200)),
                y: Math.min(PROP_BOUNDS.maxY, Math.max(PROP_BOUNDS.minY, Number(p.y) || 120)),
            }))
            : [];
        return {
            id: freshId("rm"),
            name: String(r?.name || "Room").trim(),
            ...(r?.color ? { color: String(r.color).trim() } : {}),
            props,
            loci: Array.isArray(r?.loci)
                ? r.loci.filter(l => l && l.anchor).map(l => {
                    const hasX = l.x !== null && l.x !== undefined && l.x !== "" && Number.isFinite(Number(l.x));
                    const hasY = l.y !== null && l.y !== undefined && l.y !== "" && Number.isFinite(Number(l.y));
                    const rawIdx = Number.isInteger(l.propIndex) ? l.propIndex : -1;
                    const mappedPropId = rawIdx >= 0 && rawIdx < props.length ? props[rawIdx].id : null;
                    return {
                        id: freshId("loc"),
                        anchor: String(l.anchor).trim(),
                        cue: String(l.cue || "").trim(),
                        fact: String(l.fact || "Shared family memory.").trim(),
                        knowledgeId: null,
                        propId: mappedPropId,
                        x: hasX ? Math.min(PROP_BOUNDS.maxX, Math.max(PROP_BOUNDS.minX, Math.round(Number(l.x)))) : null,
                        y: hasY ? Math.min(PROP_BOUNDS.maxY, Math.max(PROP_BOUNDS.minY, Math.round(Number(l.y)))) : null,
                        intervalDays: 1,
                        ease: 2.5,
                        reps: 0,
                        nextReview: today,
                        lastReview: null,
                        attempts: 0,
                    };
                })
                : [],
        };
    });

    const palace = {
        id: freshId("mp"),
        name: String(src.name).trim(),
        theme: String(src.theme || "home").trim(),
        subtitle: String(src.subtitle || "").trim(),
        era: String(src.era || "").trim(),
        location: String(src.location || "").trim(),
        story: String(src.story || "").trim(),
        visibility: "family",
        attribution: {
            creatorName: String(srcAttr.creatorName || "Family Creator").trim(),
            creatorHandle: String(srcAttr.creatorHandle || "").trim(),
            sourcePalaceId: srcAttr.sourcePalaceId || null,
            createdAt: srcAttr.createdAt || today,
            exportedAt: srcAttr.exportedAt || pack.exportedAt || importedAt,
            importedAt,
            isSharedCopy: true,
            originApp: srcAttr.originApp || "Life OS",
            note: String(srcAttr.note || "").trim(),
        },
        rooms,
        createdAt: today,
    };

    return { ok: true, palace };
}

/**
 * Generate a warm family-sharing message crediting the original creator and Life OS.
 */
export function buildShareCardText(palace) {
    if (!palace || !palace.name) { return ""; }
    const creator = palace.attribution?.creatorName || "I";
    const handle = palace.attribution?.creatorHandle ? ` (${palace.attribution.creatorHandle})` : "";
    const meta = [palace.era, palace.location].filter(Boolean).join(" · ");
    const roomCount = (palace.rooms || []).length;
    const locusCount = (palace.rooms || []).reduce((sum, r) => sum + (r.loci || []).length, 0);
    const intro = creator === "I"
        ? `I recreated "${palace.name}" as an interactive Memory Palace`
        : `${creator}${handle} shared "${palace.name}" as an interactive Memory Palace`;
    const parts = [
        `${intro}${meta ? ` (${meta})` : ""}.`,
        palace.story ? `"${palace.story}"` : "",
        `Explore ${roomCount} room${roomCount === 1 ? "" : "s"} & ${locusCount} memor${locusCount === 1 ? "y" : "ies"} completely offline by importing the .json pack into Life OS (Memory Palace -> Import Pack).`,
    ].filter(Boolean);
    return parts.join("\n\n");
}
