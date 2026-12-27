/* palace-story-parser.js: Pure offline parser that turns a plain-English description
   of a real or imagined place into a structured Memory Palace layout (name, theme, shape,
   compass-positioned zones, and route order). Zero browser or AI dependencies. */

const ROOM_COLORS = ["indigo", "amber", "emerald", "pink", "moss"];

export const COMPASS_LABELS = Object.freeze({
    NW: "North-West",
    N: "North",
    NE: "North-East",
    W: "West",
    C: "Center",
    E: "East",
    SW: "South-West",
    S: "South",
    SE: "South-East",
});

const COMPASS_GRID = Object.freeze({
    NW: { x: 0, y: 0 },
    N: { x: 1, y: 0 },
    NE: { x: 2, y: 0 },
    W: { x: 0, y: 1 },
    C: { x: 1, y: 1 },
    E: { x: 2, y: 1 },
    SW: { x: 0, y: 2 },
    S: { x: 1, y: 2 },
    SE: { x: 2, y: 2 },
});

const COMPASS_CLOCKWISE = ["N", "NE", "E", "SE", "S", "SW", "W", "NW", "C"];

const LAYOUT_SPECS = [
    { id: "l-shape", label: "L-shape", re: /\bl[\s-]*shape(?:d)?\b/i, slots: ["NW", "W", "SW", "S", "SE", "NE", "E", "C"] },
    { id: "u-shape", label: "U-shape", re: /\bu[\s-]*shape(?:d)?\b/i, slots: ["NW", "W", "SW", "S", "SE", "E", "NE", "N"] },
    { id: "courtyard", label: "Courtyard", re: /\b(?:courtyard|uthan|quad|atrium)\b/i, slots: ["C", "N", "E", "S", "W", "NE", "SE", "SW", "NW"] },
    { id: "circle", label: "Circle / Ring", re: /\b(?:circle|circular|ring|round|loop)\b/i, slots: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] },
    { id: "linear", label: "Hallway / Linear", re: /\b(?:linear|hallway|corridor|row|straight\s+line|in\s+a\s+line)\b/i, slots: ["W", "C", "E", "N", "S", "NW", "NE", "SW", "SE"] },
    { id: "grid", label: "Grid / Rectangle", re: /\b(?:grid|rectangle|rectangular|square)\b/i, slots: ["NW", "NE", "SW", "SE", "N", "E", "S", "W", "C"] },
];

const THEME_SPECS = [
    { id: "home", re: /\b(?:home|house|bari|apartment|flat|bedroom|kitchen|porch|living\s+room|childhood)\b/i },
    { id: "library", re: /\b(?:library|hall|bookshop|archive|reading|classroom|school|college|campus)\b/i },
    { id: "nature", re: /\b(?:garden|bagan|park|forest|pond|conservatory|terrace|roof|rooftop)\b/i },
    { id: "observatory", re: /\b(?:observatory|lab|laboratory|tower|office|studio|workshop|station)\b/i },
];

const NUMBER_WORDS = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
    seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

const COMPASS_PATTERNS = [
    { code: "NW", re: /\b(?:north[\s-]*west(?:ern)?|west[\s-]*north(?:ern)?|nw)\b/i },
    { code: "NE", re: /\b(?:north[\s-]*east(?:ern)?|east[\s-]*north(?:ern)?|ne)\b/i },
    { code: "SW", re: /\b(?:south[\s-]*west(?:ern)?|west[\s-]*south(?:ern)?|sw)\b/i },
    { code: "SE", re: /\b(?:south[\s-]*east(?:ern)?|east[\s-]*south(?:ern)?|se)\b/i },
    { code: "N", re: /\b(?:north(?:ern)?|top\s+side)\b/i },
    { code: "S", re: /\b(?:south(?:ern)?|bottom\s+side)\b/i },
    { code: "E", re: /\b(?:east(?:ern)?|right\s+side)\b/i },
    { code: "W", re: /\b(?:west(?:ern)?|left\s+side)\b/i },
    { code: "C", re: /\b(?:center|centre|middle|courtyard\s+center)\b/i },
];

const ENTRY_RE = /\b(?:gate|main\s+door|front\s+door|entrance|foyer|porch|entry|lobby)\b/i;

const GENERIC_SKIP_RE = /^(?:it|there|they|this|that|these|those|which|what|we|i|my|our|home|house|place|room|rooms|zone|zones|side|corner|shape|l[\s-]*shape|u[\s-]*shape|etc|and|or)$/i;

const COMPASS_CLAUSE_RE = /^(.+?)\s+(?:was|is|were|are|sits|sat|lies|lay|stands|stood|located|placed)?\s*(?:at|on|in|to|by|near)\s+(?:the\s+)?(?:(?:north|south|east|west|nw|ne|sw|se|center|centre|middle|top|bottom|left|right)[\s-]*(?:north|south|east|west)?(?:ern)?)\s*(?:side|corner|end|wing|part|area|direction)?$/i;

const INVERTED_COMPASS_RE = /^(?:at|on|in|to|by|near)\s+(?:the\s+)?(?:(?:north|south|east|west|nw|ne|sw|se|center|centre|middle)[\s-]*(?:north|south|east|west)?(?:ern)?)\s*(?:side|corner|end|wing|part|area)?\s*(?:,?\s*(?:there\s+(?:was|is)|was|is|sits|lies|stands))?\s*(?:a|an|the|my|our)?\s*(.+)$/i;

function titleCase(str) {
    return String(str || "")
        .trim()
        .replace(/\s+/g, " ")
        .split(" ")
        .filter(Boolean)
        .map(word => {
            const lower = word.toLowerCase();
            if (["of", "the", "and", "in", "on", "to", "at"].includes(lower)) { return lower; }
            return lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join(" ")
        .replace(/^[a-z]/, ch => ch.toUpperCase());
}

function cleanZoneName(raw) {
    const cleaned = String(raw || "")
        .trim()
        .replace(/^(?:and|then|also|plus|finally|next|besides)\s+/i, "")
        .replace(/^(?:the|my|our|a|an|old)\s+/i, "")
        .replace(/\b(?:was|is|were|are|has|had|sits|sat|lies|located|placed)\b.*$/i, "")
        .replace(/[.,;:!?]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();
    if (!cleaned || cleaned.length < 2 || cleaned.length > 48) { return ""; }
    if (GENERIC_SKIP_RE.test(cleaned)) { return ""; }
    if (/^\d+\s+(?:rooms?|zones?|areas?)$/i.test(cleaned)) { return ""; }
    return titleCase(cleaned);
}

function detectCompass(text) {
    const s = String(text || "");
    for (const pat of COMPASS_PATTERNS) {
        if (pat.re.test(s)) { return pat.code; }
    }
    return null;
}

function detectLayout(text) {
    const s = String(text || "");
    for (const spec of LAYOUT_SPECS) {
        if (spec.re.test(s)) { return spec; }
    }
    return null;
}

function detectTheme(text) {
    const s = String(text || "");
    for (const spec of THEME_SPECS) {
        if (spec.re.test(s)) { return spec.id; }
    }
    return "home";
}

function detectRoomCount(text) {
    const s = String(text || "").toLowerCase();
    const numMatch = s.match(/\b(\d{1,2})\s+(?:rooms?|zones?|areas?|stops?|chambers?)\b/);
    if (numMatch) {
        const n = Number(numMatch[1]);
        if (n >= 1 && n <= 24) { return n; }
    }
    const wordRe = new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join("|")})\\s+(?:rooms?|zones?|areas?|stops?|chambers?)\\b`);
    const wordMatch = s.match(wordRe);
    if (wordMatch) { return NUMBER_WORDS[wordMatch[1]]; }
    return null;
}

function detectName(text, theme) {
    const s = String(text || "").trim();
    const explicit = s.match(/\b(?:called|named)\s+["']?([A-Za-z0-9][A-Za-z0-9\s'-]{1,40})["']?/i);
    if (explicit) { return titleCase(explicit[1]); }

    const myPlace = s.match(/\b(?:my|our|the)\s+([a-z]+(?:\s+[a-z]+){0,2}?)\s+(?:had|has|have|was|is|with|features)\b/i);
    if (myPlace) {
        const candidate = myPlace[1].trim();
        if (!GENERIC_SKIP_RE.test(candidate) && candidate.length >= 3) {
            return titleCase(candidate);
        }
    }

    if (theme === "home") { return "My Home Palace"; }
    if (theme === "library") { return "Study Library"; }
    if (theme === "nature") { return "Garden Palace"; }
    if (theme === "observatory") { return "Observatory Palace"; }
    return "Custom Palace";
}

function splitClauses(text) {
    return String(text || "")
        .split(/[.!?\n;]+/)
        .map(s => s.trim())
        .filter(Boolean);
}

function extractZoneFromClause(clause) {
    const compass = detectCompass(clause);

    if (compass) {
        const m1 = clause.match(COMPASS_CLAUSE_RE);
        if (m1) {
            const name = cleanZoneName(m1[1]);
            if (name) { return [{ name, compass }]; }
        }
        const m2 = clause.match(INVERTED_COMPASS_RE);
        if (m2) {
            const name = cleanZoneName(m2[1]);
            if (name) { return [{ name, compass }]; }
        }
        // Fallback: strip the compass phrase and trailing verbs from clause.
        let stripped = clause;
        for (const pat of COMPASS_PATTERNS) {
            stripped = stripped.replace(pat.re, " ");
        }
        stripped = stripped
            .replace(/\b(?:side|corner|end|wing|part|area|direction|was|is|were|are|at|on|in|to|by|near|there|the)\b/gi, " ")
            .replace(/\s+/g, " ")
            .trim();
        const fallbackName = cleanZoneName(stripped);
        if (fallbackName) { return [{ name: fallbackName, compass }]; }
    }

    // List pattern without compass (e.g., "with a kitchen, living room, and balcony").
    const listMatch = clause.match(/\b(?:has|had|have|with|includes?|contains?)\s+(?:a|an|the)?\s*(.+)$/i);
    if (listMatch) {
        const body = listMatch[1];
        if (!/\b\d+\s+(?:rooms?|zones?|areas?)\b/i.test(body) && /,|\band\b/i.test(body)) {
            return body
                .split(/,|\band\b/i)
                .map(part => cleanZoneName(part))
                .filter(Boolean)
                .map(name => ({ name, compass: null }));
        }
    }

    return [];
}

function sortZonesForRoute(zones) {
    return [...zones].sort((a, b) => {
        const aEntry = ENTRY_RE.test(a.name) ? 0 : 1;
        const bEntry = ENTRY_RE.test(b.name) ? 0 : 1;
        if (aEntry !== bEntry) { return aEntry - bEntry; }
        const aIdx = a.compass ? COMPASS_CLOCKWISE.indexOf(a.compass) : 99;
        const bIdx = b.compass ? COMPASS_CLOCKWISE.indexOf(b.compass) : 99;
        return aIdx - bIdx;
    });
}

/**
 * Parse a free-form natural-language palace description into a structured preview
 * compatible with `palace/create`.
 * @param {string} rawText
 */
export function parsePalaceDescription(rawText) {
    const story = String(rawText || "").trim();
    if (!story) {
        return {
            name: "",
            theme: "home",
            layout: null,
            layoutLabel: "",
            requestedCount: null,
            subtitle: "",
            story: "",
            zones: [],
            rooms: [],
        };
    }

    const theme = detectTheme(story);
    const layoutSpec = detectLayout(story);
    const requestedCount = detectRoomCount(story);
    const name = detectName(story, theme);

    const seen = new Map();
    for (const clause of splitClauses(story)) {
        for (const item of extractZoneFromClause(clause)) {
            const key = item.name.toLowerCase();
            if (!seen.has(key)) {
                seen.set(key, item);
            } else if (!seen.get(key).compass && item.compass) {
                seen.get(key).compass = item.compass;
            }
        }
    }

    const extracted = [...seen.values()];
    const slotPool = layoutSpec ? layoutSpec.slots : COMPASS_CLOCKWISE;
    const usedCompass = new Set(extracted.map(z => z.compass).filter(Boolean));

    // Assign unused layout slots to named zones that had no explicit compass direction.
    for (const z of extracted) {
        if (!z.compass) {
            const nextSlot = slotPool.find(s => !usedCompass.has(s)) || null;
            if (nextSlot) {
                z.compass = nextSlot;
                usedCompass.add(nextSlot);
            }
        }
    }

    // Pad with placeholder zones when the user specified a room count higher than named rooms.
    const targetCount = requestedCount && requestedCount > extracted.length
        ? Math.min(24, requestedCount)
        : extracted.length;
    while (extracted.length < targetCount) {
        const idx = extracted.length + 1;
        const nextSlot = slotPool.find(s => !usedCompass.has(s)) || null;
        if (nextSlot) { usedCompass.add(nextSlot); }
        extracted.push({
            name: `Room ${idx}`,
            compass: nextSlot,
            placeholder: true,
        });
    }

    const ordered = sortZonesForRoute(extracted);
    const stamp = Math.random().toString(36).slice(2, 6);
    const zones = ordered.map((z, i) => {
        const grid = z.compass ? COMPASS_GRID[z.compass] : { x: i % 3, y: Math.floor(i / 3) };
        return {
            id: `rm_story_${stamp}_${i}`,
            name: z.name,
            color: ROOM_COLORS[i % ROOM_COLORS.length],
            compass: z.compass || null,
            compassLabel: z.compass ? COMPASS_LABELS[z.compass] : "",
            gridX: grid.x,
            gridY: grid.y,
            placeholder: Boolean(z.placeholder),
            props: [],
            loci: [],
        };
    });

    const parts = [];
    if (layoutSpec) { parts.push(`${layoutSpec.label} layout`); }
    if (zones.length) { parts.push(`${zones.length} zone${zones.length === 1 ? "" : "s"}`); }

    return {
        name,
        theme,
        layout: layoutSpec ? layoutSpec.id : null,
        layoutLabel: layoutSpec ? layoutSpec.label : "",
        requestedCount,
        subtitle: parts.join(" · "),
        story,
        zones,
        rooms: zones.map(z => ({
            id: z.id,
            name: z.name,
            color: z.color,
            compass: z.compass,
            props: [],
            loci: [],
        })),
    };
}
