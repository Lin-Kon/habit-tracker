/* palace-templates.js: Pure reusable templates for Memory Palace scenarios (room backdrops),
   pre-furnished zone layouts, and zoomed-in furniture item style variants (e.g. bookshelf types). */

export const SCENARIO_TEMPLATES = [
    {
        id: "home",
        name: "Home Study",
        description: "Warm study with arched casement, front door, tall bookshelf, desk, and rug.",
        accent: "indigo",
        starterZones: ["Entryway", "Study Desk", "Bookshelf Wall"],
    },
    {
        id: "childhood",
        name: "Childhood Courtyard",
        description: "Open courtyard with tile roof, mango tree, veranda lantern, and winding path.",
        accent: "amber",
        starterZones: ["Front Gate", "Mango Tree", "Veranda"],
    },
    {
        id: "kitchen",
        name: "Kitchen & Table",
        description: "Sunlit kitchen with spice rack, stove counter, kettle, and wooden table.",
        accent: "emerald",
        starterZones: ["Spice Shelf", "Stove Counter", "Dining Table"],
    },
    {
        id: "library",
        name: "Reading Library",
        description: "Twin tall bookshelves flanking a stained-glass rose skylight and reading table.",
        accent: "pink",
        starterZones: ["West Shelf", "Rose Skylight", "East Shelf"],
    },
    {
        id: "nature",
        name: "Garden Conservatory",
        description: "Glass dome atrium with ferns, koi pond, and hanging brass astrolabe.",
        accent: "moss",
        starterZones: ["Fern Bed", "Koi Pond", "Atrium Dome"],
    },
    {
        id: "observatory",
        name: "Night Observatory",
        description: "Starlit dome with telescope, brass astrolabe, and observation deck.",
        accent: "indigo",
        starterZones: ["Star Deck", "Telescope", "Chart Wall"],
    },
];

export const ZONE_TEMPLATES = [
    {
        id: "study-nook",
        name: "Study Nook",
        description: "Classic desk setup with tall bookcase, lamp, and armchair.",
        color: "indigo",
        props: [
            { kind: "bookshelf", label: "Study Bookcase", variant: "classic", x: 100, y: 120 },
            { kind: "lamp", label: "Banker Lamp", x: 220, y: 140 },
            { kind: "chair", label: "Reading Chair", variant: "tufted", x: 280, y: 260 },
        ],
    },
    {
        id: "wall-shelves",
        name: "Wall Shelf Gallery",
        description: "Minimalist floating shelves paired with framed photo and clock.",
        color: "emerald",
        props: [
            { kind: "bookshelf", label: "Floating Shelves", variant: "floating", x: 160, y: 110 },
            { kind: "photo", label: "Memory Frame", x: 90, y: 210 },
            { kind: "clock", label: "Wall Clock", x: 290, y: 130 },
        ],
    },
    {
        id: "corner-archive",
        name: "Archival Corner",
        description: "Corner library rack with glass display cabinet and radio.",
        color: "amber",
        props: [
            { kind: "bookshelf", label: "Corner Rack", variant: "corner", x: 110, y: 130 },
            { kind: "bookshelf", label: "Display Cabinet", variant: "cabinet", x: 270, y: 150 },
            { kind: "radio", label: "Table Radio", x: 190, y: 280 },
        ],
    },
    {
        id: "music-lounge",
        name: "Music Lounge",
        description: "Piano centerpiece with rug, plant, and modern lounge chair.",
        color: "pink",
        props: [
            { kind: "piano", label: "Upright Piano", x: 180, y: 140 },
            { kind: "rug", label: "Center Rug", x: 180, y: 280 },
            { kind: "chair", label: "Lounge Chair", variant: "modern", x: 90, y: 240 },
            { kind: "plant", label: "Potted Fern", x: 300, y: 210 },
        ],
    },
    {
        id: "tea-counter",
        name: "Tea & Morning Counter",
        description: "Kettle, wall clock, potted herb, and skylight backdrop.",
        color: "moss",
        props: [
            { kind: "skylight", label: "Sun Skylight", x: 190, y: 70 },
            { kind: "kettle", label: "Brass Kettle", x: 140, y: 210 },
            { kind: "clock", label: "Kitchen Clock", x: 280, y: 150 },
            { kind: "plant", label: "Herb Pot", x: 250, y: 270 },
        ],
    },
];

export const PROP_VARIANTS = {
    bookshelf: [
        { id: "classic", label: "Tall Bookcase", description: "4 wooden shelves with book spines & storage boxes" },
        { id: "floating", label: "Floating Shelves", description: "3 staggered minimalist wall ledges" },
        { id: "corner", label: "Corner Rack", description: "Dual-wing angled library shelving" },
        { id: "cabinet", label: "Glass Cabinet", description: "Framed display cabinet with doors & lower drawers" },
    ],
    chair: [
        { id: "tufted", label: "Tufted Armchair", description: "Plush armchair with throw pillow" },
        { id: "modern", label: "Study Chair", description: "Clean mid-century wooden chair" },
    ],
};

/** Returns available close-up design variants for a prop kind (empty array if single design). */
export function getPropVariants(kind) {
    const key = String(kind || "").trim().toLowerCase();
    return PROP_VARIANTS[key] ? [...PROP_VARIANTS[key]] : [];
}

/** Finds a reusable zone template by ID. */
export function getZoneTemplate(id) {
    return ZONE_TEMPLATES.find(t => t.id === id) || null;
}

/** Finds a reusable scenario template by ID. */
export function getScenarioTemplate(id) {
    return SCENARIO_TEMPLATES.find(t => t.id === id) || SCENARIO_TEMPLATES[0];
}
