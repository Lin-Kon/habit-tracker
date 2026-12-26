/* palace-template-catalog.js: Scalable parametric SVG template catalog for Memory Palace.
   Generates 180+ distinct, searchable close-up SVG templates across 12 categories without
   bloating the repo with hardcoded SVG strings. Also supports user-created custom templates. */

export const TEMPLATE_CATEGORIES = [
    { id: "bookshelf", label: "Bookshelves", propKind: "bookshelf" },
    { id: "desk", label: "Desks", propKind: "bookshelf" },
    { id: "chair", label: "Seating", propKind: "chair" },
    { id: "bed", label: "Beds & Alcoves", propKind: "rug" },
    { id: "cabinet", label: "Cabinets", propKind: "bookshelf" },
    { id: "wall", label: "Boards & Walls", propKind: "photo" },
    { id: "kitchen", label: "Kitchen", propKind: "kettle" },
    { id: "music", label: "Music & Audio", propKind: "piano" },
    { id: "lighting", label: "Lighting", propKind: "lamp" },
    { id: "nature", label: "Botanical", propKind: "plant" },
    { id: "lab", label: "Study & Lab", propKind: "clock" },
    { id: "decor", label: "Decor & Rugs", propKind: "rug" },
];

export const TEMPLATE_STYLES = [
    { id: "warm", label: "Warm Wood", primary: "var(--amber)", accent: "var(--indigo)", trim: "var(--line)" },
    { id: "blueprint", label: "Blueprint", primary: "var(--indigo)", accent: "var(--emerald)", trim: "var(--indigo)" },
    { id: "minimal", label: "Minimal", primary: "var(--line)", accent: "var(--ink)", trim: "var(--line)" },
    { id: "vintage", label: "Vintage", primary: "var(--pink)", accent: "var(--amber)", trim: "var(--line)" },
    { id: "slate", label: "Slate", primary: "var(--ink)", accent: "var(--indigo)", trim: "var(--line)" },
    { id: "botanical", label: "Botanical", primary: "var(--moss)", accent: "var(--emerald)", trim: "var(--moss)" },
];

const CATEGORY_SEEDS = {
    bookshelf: {
        archetype: "bookshelf",
        names: ["Tall Study Bookcase", "Floating Wall Ledges", "Corner Library Rack", "Glass Archival Cabinet", "Modular Cube Shelf", "Ladder Book Stand"],
        layouts: [
            { id: "classic", rows: 4, cols: 5, label: "4-tier" },
            { id: "tall", rows: 5, cols: 4, label: "5-tier" },
            { id: "grid", rows: 3, cols: 3, label: "3x3 cube" },
        ],
        tags: ["books", "shelves", "spines", "library", "reading"],
    },
    desk: {
        archetype: "desk",
        names: ["Writing Desk", "Drafting Table", "Studio Workbench", "Executive Console", "Compact Study Desk", "Corner Workstation"],
        layouts: [
            { id: "standard", rows: 2, cols: 2, label: "2-drawer" },
            { id: "wide", rows: 2, cols: 4, label: "wide" },
            { id: "split", rows: 3, cols: 2, label: "pedestal" },
        ],
        tags: ["desk", "work", "drawers", "study", "surface"],
    },
    chair: {
        archetype: "chair",
        names: ["Tufted Armchair", "Mid-Century Chair", "Window Bench", "Reading Lounger", "Rocking Chair"],
        layouts: [
            { id: "tufted", rows: 1, cols: 1, label: "plush" },
            { id: "modern", rows: 1, cols: 1, label: "frame" },
            { id: "wide", rows: 1, cols: 2, label: "bench" },
        ],
        tags: ["chair", "seat", "lounge", "bench", "comfort"],
    },
    bed: {
        archetype: "bed",
        names: ["Platform Bed", "Canopy Alcove", "Daybed Frame", "Loft Bunk", "Guest Divan"],
        layouts: [
            { id: "standard", rows: 1, cols: 2, label: "queen" },
            { id: "bunk", rows: 2, cols: 1, label: "bunk" },
            { id: "canopy", rows: 1, cols: 1, label: "canopy" },
        ],
        tags: ["bed", "sleep", "pillow", "bedroom", "alcove"],
    },
    cabinet: {
        archetype: "cabinet",
        names: ["Apothecary Drawers", "Filing Bank", "Display Hutch", "Credenza Console", "Curio Wardrobe", "Map Chest"],
        layouts: [
            { id: "grid", rows: 4, cols: 3, label: "12-drawer" },
            { id: "tall", rows: 5, cols: 2, label: "10-drawer" },
            { id: "wide", rows: 2, cols: 4, label: "8-bay" },
        ],
        tags: ["cabinet", "drawers", "storage", "archive", "doors"],
    },
    wall: {
        archetype: "wall",
        names: ["Cork Pinboard", "Chalkboard", "Gallery Frame Wall", "Pegboard Organizer", "World Map Frame"],
        layouts: [
            { id: "grid", rows: 2, cols: 3, label: "6-slot" },
            { id: "wide", rows: 2, cols: 2, label: "4-slot" },
            { id: "tall", rows: 3, cols: 2, label: "vertical" },
        ],
        tags: ["wall", "board", "notes", "frames", "pin"],
    },
    kitchen: {
        archetype: "kitchen",
        names: ["Spice Rack", "Tea Station", "Pantry Shelf", "Prep Counter", "Kettle Stand"],
        layouts: [
            { id: "standard", rows: 3, cols: 4, label: "rack" },
            { id: "wide", rows: 2, cols: 5, label: "bar" },
            { id: "compact", rows: 2, cols: 3, label: "caddy" },
        ],
        tags: ["kitchen", "tea", "spice", "pantry", "counter"],
    },
    music: {
        archetype: "music",
        names: ["Upright Piano", "Vinyl Console", "Retro Radio", "Turntable Deck", "Sheet Music Stand"],
        layouts: [
            { id: "classic", rows: 1, cols: 7, label: "keys" },
            { id: "shelf", rows: 2, cols: 5, label: "vinyl" },
            { id: "dial", rows: 1, cols: 2, label: "audio" },
        ],
        tags: ["music", "piano", "vinyl", "radio", "sound"],
    },
    lighting: {
        archetype: "lighting",
        names: ["Banker Lamp", "Pendant Cluster", "Brass Lantern", "Floor Arc Lamp", "Glass Skylight"],
        layouts: [
            { id: "single", rows: 1, cols: 1, label: "single" },
            { id: "cluster", rows: 1, cols: 3, label: "trio" },
            { id: "frame", rows: 2, cols: 2, label: "grid" },
        ],
        tags: ["lamp", "light", "lantern", "glow", "skylight"],
    },
    nature: {
        archetype: "nature",
        names: ["Potted Fern", "Herb Box", "Terrarium Shelf", "Bonsai Stand", "Conservatory Basin"],
        layouts: [
            { id: "single", rows: 1, cols: 1, label: "solo" },
            { id: "tiered", rows: 3, cols: 3, label: "stand" },
            { id: "row", rows: 1, cols: 4, label: "planter box" },
        ],
        tags: ["plant", "garden", "fern", "herb", "green"],
    },
    lab: {
        archetype: "lab",
        names: ["Specimen Rack", "Glassware Shelf", "Wall Clock Face", "Instrument Tray", "Star Chart Stand"],
        layouts: [
            { id: "grid", rows: 3, cols: 4, label: "rack" },
            { id: "wide", rows: 2, cols: 5, label: "tray" },
            { id: "dial", rows: 1, cols: 1, label: "dial" },
        ],
        tags: ["lab", "science", "clock", "specimen", "chart"],
    },
    decor: {
        archetype: "decor",
        names: ["Medallion Rug", "Photo Frame", "Treasure Chest", "Mantlepiece", "Entry Mat"],
        layouts: [
            { id: "diamond", rows: 1, cols: 1, label: "medallion" },
            { id: "bordered", rows: 2, cols: 2, label: "framed" },
            { id: "striped", rows: 3, cols: 1, label: "runner" },
        ],
        tags: ["rug", "photo", "chest", "mantle", "decor"],
    },
};

function buildCatalog() {
    const out = [];
    for (const cat of TEMPLATE_CATEGORIES) {
        const seed = CATEGORY_SEEDS[cat.id];
        if (!seed) { continue; }
        let idx = 1;
        for (const baseName of seed.names) {
            for (let li = 0; li < seed.layouts.length; li++) {
                const layout = seed.layouts[li];
                const style = TEMPLATE_STYLES[(idx + li) % TEMPLATE_STYLES.length];
                const id = `tpl_${cat.id}_${String(idx).padStart(2, "0")}`;
                out.push({
                    id,
                    name: `${baseName} · ${style.label}`,
                    shortName: baseName,
                    category: cat.id,
                    categoryLabel: cat.label,
                    propKind: cat.propKind,
                    archetype: seed.archetype,
                    style: style.id,
                    styleLabel: style.label,
                    layout: layout.id,
                    rows: layout.rows,
                    cols: layout.cols,
                    description: `${layout.label} ${cat.label.toLowerCase()} layout in ${style.label.toLowerCase()} finish.`,
                    tags: [...seed.tags, style.id, layout.id],
                    isCustom: false,
                });
                idx += 1;
            }
        }
    }
    return out;
}

export const BUILTIN_SVG_TEMPLATES = buildCatalog();

const TEMPLATE_BY_ID = new Map(BUILTIN_SVG_TEMPLATES.map(t => [t.id, t]));

/** Returns all built-in + user-created custom templates combined. */
export function getAllSvgTemplates(customTemplates = []) {
    const custom = Array.isArray(customTemplates) ? customTemplates : [];
    return [...custom, ...BUILTIN_SVG_TEMPLATES];
}

/** Finds a template by ID across custom and built-in catalogs. */
export function getSvgTemplateById(id, customTemplates = []) {
    if (!id) { return null; }
    const customHit = (Array.isArray(customTemplates) ? customTemplates : []).find(t => t && t.id === id);
    if (customHit) { return customHit; }
    return TEMPLATE_BY_ID.get(id) || null;
}

/** Filters and paginates the SVG template catalog for fast rendering at hundreds of items. */
export function searchSvgTemplates({
    category = "all",
    style = "all",
    query = "",
    page = 1,
    pageSize = 12,
    customTemplates = [],
} = {}) {
    const all = getAllSvgTemplates(customTemplates);
    const q = String(query || "").trim().toLowerCase();
    const filtered = all.filter(t => {
        if (category && category !== "all" && t.category !== category) { return false; }
        if (style && style !== "all" && t.style !== style) { return false; }
        if (q) {
            const hay = `${t.name} ${t.categoryLabel} ${t.styleLabel} ${t.description} ${(t.tags || []).join(" ")}`.toLowerCase();
            if (!hay.includes(q)) { return false; }
        }
        return true;
    });
    const safeSize = Math.max(1, Number(pageSize) || 12);
    const totalPages = Math.max(1, Math.ceil(filtered.length / safeSize));
    const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
    const start = (safePage - 1) * safeSize;
    return {
        items: filtered.slice(start, start + safeSize),
        total: filtered.length,
        totalAll: all.length,
        page: safePage,
        pageSize: safeSize,
        totalPages,
    };
}

/** Validates and builds a user-created reusable SVG template object. */
export function buildCustomSvgTemplate({
    name = "",
    category = "bookshelf",
    style = "warm",
    rows = 3,
    cols = 4,
    layout = "grid",
    description = "",
} = {}) {
    const cleanName = String(name || "").trim();
    if (!cleanName) { return { ok: false, error: "Template name is required." }; }
    const cat = TEMPLATE_CATEGORIES.find(c => c.id === category) || TEMPLATE_CATEGORIES[0];
    const sty = TEMPLATE_STYLES.find(s => s.id === style) || TEMPLATE_STYLES[0];
    const safeRows = Math.max(1, Math.min(6, Math.round(Number(rows) || 3)));
    const safeCols = Math.max(1, Math.min(7, Math.round(Number(cols) || 4)));
    const template = {
        id: `tpl_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        shortName: cleanName,
        category: cat.id,
        categoryLabel: cat.label,
        propKind: cat.propKind,
        archetype: cat.id,
        style: sty.id,
        styleLabel: sty.label,
        layout: String(layout || "grid").trim().toLowerCase(),
        rows: safeRows,
        cols: safeCols,
        description: String(description || `Custom ${safeRows}×${safeCols} ${cat.label.toLowerCase()} in ${sty.label.toLowerCase()} finish.`).trim(),
        tags: ["custom", cat.id, sty.id],
        isCustom: true,
    };
    return { ok: true, template };
}
