import { PROP_BOUNDS } from "#domain/memory-palace.js";
import { getViewState } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* palace-scene.js: Interactive, animated SVG spatial scenes (Home, Childhood Home, Vintage Kitchen,
   Library, Garden, Observatory) with room filtering, user-placed furniture props, creator watermark,
   and inline SM-2 active recall. Pure semantic CSS tokens + reduced-motion-safe ambient animations. */

const sceneUi = () => getViewState("palaceScene", { selectedLocusId: null, revealedId: null, roomFilter: "all", selectedPropId: null });

const PROP_PALETTE = [
    { kind: "bookshelf", label: "Bookshelf" },
    { kind: "chair", label: "Armchair" },
    { kind: "photo", label: "Photo" },
    { kind: "clock", label: "Clock" },
    { kind: "radio", label: "Radio" },
    { kind: "plant", label: "Plant" },
    { kind: "lamp", label: "Lamp" },
    { kind: "kettle", label: "Kettle" },
    { kind: "piano", label: "Piano" },
    { kind: "rug", label: "Rug" },
];

const PROP_SLOTS = {
    home: [
        { x: 64, y: 126, match: /door|knob|mat|porch/i, label: "Door" },
        { x: 146, y: 112, match: /desk|lamp|pen|fountain/i, label: "Desk" },
        { x: 244, y: 92, match: /book|shelf|wall/i, label: "Bookshelf" },
        { x: 326, y: 128, match: /kettle|kitchen|spice|rack/i, label: "Counter" },
        { x: 196, y: 148, match: /.*/, label: "Rug" },
    ],
    childhood: [
        { x: 76, y: 132, match: /tree|mango|yard|swing/i, label: "Tree" },
        { x: 186, y: 108, match: /veranda|porch|chair|bench/i, label: "Veranda" },
        { x: 266, y: 116, match: /door|window|lantern/i, label: "Doorway" },
        { x: 332, y: 140, match: /well|pond|garden/i, label: "Courtyard" },
        { x: 138, y: 148, match: /.*/, label: "Path" },
    ],
    kitchen: [
        { x: 78, y: 118, match: /stove|oven|pot|pan/i, label: "Stove" },
        { x: 162, y: 104, match: /kettle|tea|spice|rack/i, label: "Kettle" },
        { x: 248, y: 84, match: /window|sun|herb/i, label: "Window" },
        { x: 318, y: 126, match: /table|chair|plate/i, label: "Table" },
        { x: 204, y: 146, match: /.*/, label: "Counter" },
    ],
    library: [
        { x: 68, y: 102, match: /lion|clock|foyer|entrance/i, label: "Foyer" },
        { x: 142, y: 88, match: /book|shelf|ladder/i, label: "West Shelf" },
        { x: 212, y: 74, match: /window|rose|glass/i, label: "Rose Window" },
        { x: 282, y: 88, match: /archive|gallery/i, label: "East Shelf" },
        { x: 204, y: 142, match: /.*/, label: "Reading Table" },
    ],
    nature: [
        { x: 94, y: 126, match: /fern|plant|atrium/i, label: "Fern" },
        { x: 204, y: 138, match: /pond|koi|bridge/i, label: "Koi Pond" },
        { x: 296, y: 98, match: /astrolabe|star|observatory/i, label: "Astrolabe" },
        { x: 152, y: 92, match: /.*/, label: "Canopy" },
    ],
    observatory: [
        { x: 110, y: 122, match: /book|shelf/i, label: "Charts" },
        { x: 208, y: 96, match: /astrolabe|star/i, label: "Astrolabe" },
        { x: 296, y: 118, match: /scope|lens|glass/i, label: "Telescope" },
        { x: 208, y: 148, match: /.*/, label: "Deck" },
    ],
};

function normalizeTheme(theme) {
    const t = String(theme || "home").toLowerCase();
    if (t.includes("child") || t.includes("vill")) { return "childhood"; }
    if (t.includes("kitch")) { return "kitchen"; }
    if (t.includes("lib")) { return "library"; }
    if (t.includes("gard") || t.includes("nat")) { return "nature"; }
    if (t.includes("obs")) { return "observatory"; }
    return "home";
}

function assignHotspots(loci, themeKey, propsById = new Map()) {
    const slots = PROP_SLOTS[themeKey] || PROP_SLOTS.home;
    const used = new Set();
    return loci.slice(0, 10).map((locus, idx) => {
        if (locus.x !== null && locus.x !== undefined && locus.y !== null && locus.y !== undefined && Number.isFinite(Number(locus.x)) && Number.isFinite(Number(locus.y))) {
            return {
                locus,
                x: Math.min(PROP_BOUNDS.maxX, Math.max(PROP_BOUNDS.minX, Number(locus.x))),
                y: Math.min(PROP_BOUNDS.maxY, Math.max(46, Number(locus.y))),
            };
        }
        const pinnedProp = locus.propId ? propsById.get(locus.propId) : null;
        if (pinnedProp) {
            return {
                locus,
                x: Math.min(PROP_BOUNDS.maxX, Math.max(PROP_BOUNDS.minX, Number(pinnedProp.x))),
                y: Math.min(PROP_BOUNDS.maxY, Math.max(46, Number(pinnedProp.y) - 14)),
            };
        }
        let slotIdx = slots.findIndex((s, i) => !used.has(i) && s.match.test(`${locus.anchor} ${locus.roomName || ""}`));
        if (slotIdx < 0) { slotIdx = idx % slots.length; }
        used.add(slotIdx);
        const base = slots[slotIdx];
        const ringOffset = Math.floor(idx / slots.length) * 18;
        return {
            locus,
            x: Math.min(358, Math.max(40, base.x + ringOffset)),
            y: Math.min(162, Math.max(46, base.y + (idx % 2 === 0 ? 0 : -10))),
        };
    });
}

function homeBackdrop() {
    return html`
      <rect x="0" y="0" width="400" height="190" fill="var(--bg)" />
      <polygon points="0,148 400,148 400,190 0,190" fill="color-mix(in srgb, var(--amber) 14%, var(--card))" />
      <line x1="0" y1="148" x2="400" y2="148" stroke="var(--line)" stroke-width="1.5" />
      <rect x="44" y="64" width="44" height="84" rx="4" fill="color-mix(in srgb, var(--amber) 22%, var(--card))" stroke="var(--line)" />
      <circle cx="80" cy="108" r="3" fill="var(--amber)" />
      <rect x="36" y="150" width="58" height="10" rx="3" fill="color-mix(in srgb, var(--moss) 28%, var(--card))" />
      <g class="mp-glow">
        <rect x="116" y="42" width="52" height="58" rx="4" fill="color-mix(in srgb, var(--indigo) 12%, var(--card))" stroke="var(--line)" />
        <line x1="142" y1="42" x2="142" y2="100" stroke="var(--line)" />
        <line x1="116" y1="71" x2="168" y2="71" stroke="var(--line)" />
      </g>
      <rect x="110" y="114" width="76" height="8" rx="2" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" />
      <rect x="116" y="122" width="6" height="28" fill="var(--line)" />
      <rect x="174" y="122" width="6" height="28" fill="var(--line)" />
      <path d="M132,114 L142,96 L154,96 L160,114 Z" fill="var(--emerald)" class="mp-glow" />
      <rect x="208" y="46" width="72" height="102" rx="4" fill="color-mix(in srgb, var(--amber) 18%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <line x1="208" y1="74" x2="280" y2="74" stroke="var(--line)" />
      <line x1="208" y1="100" x2="280" y2="100" stroke="var(--line)" />
      <line x1="208" y1="126" x2="280" y2="126" stroke="var(--line)" />
      <rect x="214" y="54" width="8" height="20" rx="1" fill="var(--indigo)" />
      <rect x="224" y="57" width="7" height="17" rx="1" fill="var(--pink)" />
      <rect x="233" y="52" width="9" height="22" rx="1" fill="var(--emerald)" />
      <rect x="244" y="56" width="7" height="18" rx="1" fill="var(--amber)" class="mp-float" />
      <rect x="255" y="54" width="8" height="20" rx="1" fill="var(--moss)" />
      <rect x="216" y="80" width="9" height="20" rx="1" fill="var(--amber)" />
      <rect x="227" y="82" width="8" height="18" rx="1" fill="var(--indigo)" />
      <rect x="238" y="79" width="7" height="21" rx="1" fill="var(--pink)" />
      <rect x="250" y="83" width="12" height="17" rx="1" fill="var(--emerald)" />
      <rect x="216" y="106" width="10" height="20" rx="1" fill="var(--moss)" />
      <rect x="228" y="109" width="8" height="17" rx="1" fill="var(--indigo)" />
      <rect x="240" y="107" width="9" height="19" rx="1" fill="var(--amber)" />
      <rect x="254" y="110" width="10" height="16" rx="1" fill="var(--pink)" />
      <rect x="298" y="112" width="76" height="36" rx="3" fill="color-mix(in srgb, var(--emerald) 18%, var(--card))" stroke="var(--line)" />
      <rect x="318" y="96" width="20" height="16" rx="6" fill="var(--indigo)" />
      <path d="M326,93 Q323,86 328,80" fill="none" stroke="var(--mute)" stroke-width="1.5" class="mp-steam" />
      <path d="M333,93 Q336,85 331,78" fill="none" stroke="var(--mute)" stroke-width="1.5" class="mp-steam" />`;
}

function childhoodBackdrop() {
    return html`
      <rect x="0" y="0" width="400" height="190" fill="color-mix(in srgb, var(--amber) 9%, var(--bg))" />
      <circle cx="332" cy="40" r="18" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" class="mp-glow" />
      <rect x="0" y="148" width="400" height="42" fill="color-mix(in srgb, var(--moss) 22%, var(--card))" />
      <polygon points="154,74 268,36 378,74" fill="color-mix(in srgb, var(--pink) 24%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="166" y="74" width="200" height="74" rx="2" fill="color-mix(in srgb, var(--amber) 14%, var(--card))" stroke="var(--line)" />
      <line x1="184" y1="74" x2="184" y2="148" stroke="var(--line)" stroke-width="3" />
      <line x1="348" y1="74" x2="348" y2="148" stroke="var(--line)" stroke-width="3" />
      <rect x="248" y="92" width="38" height="56" rx="3" fill="color-mix(in srgb, var(--amber) 28%, var(--card))" stroke="var(--line)" />
      <circle cx="278" cy="122" r="2.5" fill="var(--amber)" />
      <rect x="198" y="92" width="32" height="28" rx="2" fill="color-mix(in srgb, var(--indigo) 18%, var(--card))" stroke="var(--line)" />
      <rect x="298" y="92" width="32" height="28" rx="2" fill="color-mix(in srgb, var(--indigo) 18%, var(--card))" stroke="var(--line)" />
      <circle cx="212" cy="84" r="6" fill="var(--amber)" class="mp-glow" />
      <rect x="68" y="96" width="14" height="54" rx="3" fill="color-mix(in srgb, var(--amber) 45%, var(--line))" />
      <g class="mp-sway">
        <circle cx="74" cy="78" r="28" fill="color-mix(in srgb, var(--emerald) 52%, var(--moss))" />
        <circle cx="54" cy="88" r="18" fill="var(--moss)" />
        <circle cx="96" cy="86" r="19" fill="var(--emerald)" />
      </g>
      <path d="M126,188 Q186,158 266,148" fill="none" stroke="color-mix(in srgb, var(--amber) 34%, var(--line))" stroke-width="14" stroke-linecap="round" />`;
}

function kitchenBackdrop() {
    return html`
      <rect x="0" y="0" width="400" height="190" fill="var(--bg)" />
      <rect x="0" y="148" width="400" height="42" fill="color-mix(in srgb, var(--amber) 14%, var(--card))" />
      <rect x="218" y="34" width="66" height="54" rx="4" fill="color-mix(in srgb, var(--amber) 24%, var(--card))" stroke="var(--line)" class="mp-glow" />
      <line x1="251" y1="34" x2="251" y2="88" stroke="var(--line)" />
      <line x1="218" y1="61" x2="284" y2="61" stroke="var(--line)" />
      <rect x="34" y="98" width="84" height="50" rx="3" fill="color-mix(in srgb, var(--line) 45%, var(--card))" stroke="var(--line)" />
      <rect x="44" y="108" width="38" height="28" rx="2" fill="var(--bg)" stroke="var(--line)" />
      <ellipse cx="64" cy="96" rx="14" ry="5" fill="var(--pink)" />
      <path d="M62,90 Q58,82 64,74" fill="none" stroke="var(--mute)" stroke-width="1.5" class="mp-steam" />
      <rect x="118" y="108" width="90" height="40" rx="2" fill="color-mix(in srgb, var(--emerald) 16%, var(--card))" stroke="var(--line)" />
      <rect x="148" y="90" width="22" height="18" rx="6" fill="var(--amber)" />
      <path d="M158,87 Q154,79 160,72" fill="none" stroke="var(--mute)" stroke-width="1.5" class="mp-steam" />
      <rect x="44" y="48" width="76" height="6" rx="2" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" />
      <rect x="52" y="34" width="12" height="14" rx="2" fill="var(--indigo)" />
      <rect x="68" y="36" width="12" height="12" rx="2" fill="var(--emerald)" />
      <rect x="84" y="32" width="12" height="16" rx="2" fill="var(--pink)" />
      <rect x="258" y="114" width="110" height="10" rx="3" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" />
      <rect x="268" y="124" width="7" height="28" fill="var(--line)" />
      <rect x="352" y="124" width="7" height="28" fill="var(--line)" />
      <circle cx="312" cy="108" r="8" fill="color-mix(in srgb, var(--emerald) 45%, var(--card))" />`;
}

function libraryBackdrop() {
    return html`
      <rect x="0" y="0" width="400" height="190" fill="var(--bg)" />
      <rect x="0" y="148" width="400" height="42" fill="color-mix(in srgb, var(--indigo) 10%, var(--card))" />
      <circle cx="204" cy="70" r="34" fill="color-mix(in srgb, var(--pink) 16%, var(--card))" stroke="var(--indigo)" stroke-width="2" class="mp-glow" />
      <line x1="204" y1="36" x2="204" y2="104" stroke="var(--indigo)" stroke-width="1" />
      <line x1="170" y1="70" x2="238" y2="70" stroke="var(--indigo)" stroke-width="1" />
      <rect x="34" y="34" width="110" height="114" rx="4" fill="color-mix(in srgb, var(--amber) 16%, var(--card))" stroke="var(--line)" />
      <line x1="34" y1="68" x2="144" y2="68" stroke="var(--line)" />
      <line x1="34" y1="104" x2="144" y2="104" stroke="var(--line)" />
      <rect x="44" y="42" width="10" height="26" fill="var(--indigo)" />
      <rect x="57" y="46" width="9" height="22" fill="var(--emerald)" />
      <rect x="69" y="40" width="10" height="28" fill="var(--pink)" />
      <rect x="82" y="45" width="9" height="23" fill="var(--amber)" class="mp-float" />
      <rect x="94" y="42" width="11" height="26" fill="var(--moss)" />
      <rect x="260" y="34" width="110" height="114" rx="4" fill="color-mix(in srgb, var(--amber) 16%, var(--card))" stroke="var(--line)" />
      <line x1="260" y1="68" x2="370" y2="68" stroke="var(--line)" />
      <line x1="260" y1="104" x2="370" y2="104" stroke="var(--line)" />
      <rect x="272" y="42" width="10" height="26" fill="var(--moss)" />
      <rect x="285" y="46" width="9" height="22" fill="var(--indigo)" />
      <rect x="298" y="41" width="11" height="27" fill="var(--amber)" />
      <rect x="313" y="45" width="9" height="23" fill="var(--pink)" />
      <rect x="158" y="130" width="92" height="12" rx="3" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" />`;
}

function natureBackdrop() {
    return html`
      <rect x="0" y="0" width="400" height="190" fill="var(--bg)" />
      <path d="M20,148 Q200,-10 380,148" fill="color-mix(in srgb, var(--emerald) 10%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="0" y="148" width="400" height="42" fill="color-mix(in srgb, var(--moss) 18%, var(--card))" />
      <ellipse cx="204" cy="146" rx="74" ry="20" fill="color-mix(in srgb, var(--indigo) 22%, var(--card))" stroke="var(--indigo)" stroke-width="1.2" />
      <ellipse cx="204" cy="146" rx="44" ry="11" fill="none" stroke="var(--card)" stroke-width="1.4" class="mp-pulse" />
      <g class="mp-sway">
        <path d="M94,148 Q80,114 96,86 Q112,114 94,148 Z" fill="var(--emerald)" />
        <path d="M94,148 Q66,126 68,100 Q92,118 94,148 Z" fill="var(--moss)" />
        <path d="M94,148 Q122,126 120,100 Q98,118 94,148 Z" fill="var(--moss)" />
      </g>
      <g class="mp-spin" style="transform-origin: 296px 96px">
        <circle cx="296" cy="96" r="24" fill="none" stroke="var(--amber)" stroke-width="2" />
        <ellipse cx="296" cy="96" rx="24" ry="9" fill="none" stroke="var(--amber)" stroke-width="1.5" />
        <circle cx="296" cy="96" r="4" fill="var(--amber)" />
      </g>`;
}

function observatoryBackdrop() {
    return html`
      <rect x="0" y="0" width="400" height="190" fill="color-mix(in srgb, var(--indigo) 12%, var(--bg))" />
      <path d="M16,154 Q200,-6 384,154 Z" fill="color-mix(in srgb, var(--indigo) 18%, var(--card))" stroke="var(--indigo)" stroke-width="1.5" />
      <circle cx="96" cy="54" r="2" fill="var(--amber)" class="mp-pulse" />
      <circle cx="152" cy="36" r="2.2" fill="var(--amber)" class="mp-glow" />
      <circle cx="268" cy="42" r="2" fill="var(--pink)" class="mp-pulse" />
      <circle cx="322" cy="64" r="1.8" fill="var(--amber)" class="mp-glow" />
      <g class="mp-spin" style="transform-origin: 208px 94px">
        <circle cx="208" cy="94" r="28" fill="none" stroke="var(--amber)" stroke-width="2" />
        <ellipse cx="208" cy="94" rx="28" ry="11" fill="none" stroke="var(--emerald)" stroke-width="1.5" />
        <circle cx="208" cy="94" r="4" fill="var(--amber)" />
      </g>
      <rect x="278" y="106" width="44" height="10" rx="4" fill="var(--indigo)" transform="rotate(-22 296 112)" />
      <line x1="296" y1="118" x2="284" y2="152" stroke="var(--line)" stroke-width="2.5" />
      <line x1="296" y1="118" x2="310" y2="152" stroke="var(--line)" stroke-width="2.5" />`;
}

function sceneBackdrop(themeKey) {
    if (themeKey === "childhood") { return childhoodBackdrop(); }
    if (themeKey === "kitchen") { return kitchenBackdrop(); }
    if (themeKey === "library") { return libraryBackdrop(); }
    if (themeKey === "nature") { return natureBackdrop(); }
    if (themeKey === "observatory") { return observatoryBackdrop(); }
    return homeBackdrop();
}

const PROP_RENDERERS = {
    bookshelf: (x, y) => html`<g transform="translate(${x - 16},${y - 22})">
      <rect width="32" height="36" rx="2" fill="color-mix(in srgb, var(--amber) 24%, var(--card))" stroke="var(--line)" />
      <line x1="0" y1="12" x2="32" y2="12" stroke="var(--line)" />
      <line x1="0" y1="24" x2="32" y2="24" stroke="var(--line)" />
      <rect x="3" y="3" width="5" height="9" fill="var(--indigo)" />
      <rect x="9" y="4" width="5" height="8" fill="var(--emerald)" />
      <rect x="16" y="2" width="5" height="10" fill="var(--pink)" />
      <rect x="4" y="15" width="6" height="9" fill="var(--amber)" />
      <rect x="12" y="16" width="5" height="8" fill="var(--moss)" />
    </g>`,
    chair: (x, y) => html`<g transform="translate(${x - 12},${y - 10})">
      <rect x="2" y="0" width="20" height="14" rx="4" fill="color-mix(in srgb, var(--pink) 28%, var(--card))" stroke="var(--line)" />
      <rect x="0" y="10" width="24" height="8" rx="2" fill="var(--pink)" />
      <line x1="4" y1="18" x2="4" y2="24" stroke="var(--line)" stroke-width="2" />
      <line x1="20" y1="18" x2="20" y2="24" stroke="var(--line)" stroke-width="2" />
    </g>`,
    photo: (x, y) => html`<g transform="translate(${x - 12},${y - 12})">
      <rect width="24" height="20" rx="2" fill="var(--card)" stroke="var(--amber)" stroke-width="2" />
      <circle cx="9" cy="8" r="3" fill="var(--amber)" />
      <path d="M3,17 L10,11 L15,15 L21,10 L21,17 Z" fill="var(--emerald)" />
    </g>`,
    clock: (x, y) => html`<g transform="translate(${x},${y})" class="mp-pulse">
      <circle r="11" fill="var(--card)" stroke="var(--indigo)" stroke-width="2" />
      <line x1="0" y1="0" x2="0" y2="-6" stroke="var(--ink)" stroke-width="1.5" />
      <line x1="0" y1="0" x2="5" y2="2" stroke="var(--ink)" stroke-width="1.5" />
    </g>`,
    radio: (x, y) => html`<g transform="translate(${x - 13},${y - 8})">
      <rect width="26" height="16" rx="3" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" />
      <circle cx="8" cy="8" r="4" fill="var(--indigo)" />
      <line x1="15" y1="6" x2="22" y2="6" stroke="var(--ink)" />
      <line x1="15" y1="10" x2="22" y2="10" stroke="var(--ink)" />
      <line x1="20" y1="0" x2="25" y2="-10" stroke="var(--line)" stroke-width="1.5" />
    </g>`,
    plant: (x, y) => html`<g transform="translate(${x},${y})">
      <rect x="-7" y="4" width="14" height="12" rx="2" fill="color-mix(in srgb, var(--amber) 42%, var(--line))" />
      <path d="M0,4 Q-10,-8 -6,-16 Q2,-6 0,4 Z" fill="var(--emerald)" class="mp-float" />
      <path d="M0,4 Q10,-8 6,-16 Q-2,-6 0,4 Z" fill="var(--moss)" />
    </g>`,
    lamp: (x, y) => html`<g transform="translate(${x},${y})" class="mp-glow">
      <polygon points="-10,-12 10,-12 6,-22 -6,-22" fill="var(--amber)" />
      <line x1="0" y1="-12" x2="0" y2="12" stroke="var(--line)" stroke-width="2" />
      <line x1="-8" y1="12" x2="8" y2="12" stroke="var(--line)" stroke-width="2.5" />
    </g>`,
    kettle: (x, y) => html`<g transform="translate(${x - 10},${y - 8})">
      <rect width="20" height="14" rx="6" fill="var(--indigo)" />
      <path d="M8,-2 Q6,-9 11,-14" fill="none" stroke="var(--mute)" stroke-width="1.5" class="mp-steam" />
    </g>`,
    piano: (x, y) => html`<g transform="translate(${x - 20},${y - 12})">
      <rect width="40" height="22" rx="2" fill="var(--ink)" />
      <rect x="2" y="12" width="36" height="8" fill="var(--card)" />
      <rect x="6" y="12" width="3" height="5" fill="var(--ink)" />
      <rect x="13" y="12" width="3" height="5" fill="var(--ink)" />
      <rect x="23" y="12" width="3" height="5" fill="var(--ink)" />
      <rect x="30" y="12" width="3" height="5" fill="var(--ink)" />
    </g>`,
    rug: (x, y) => html`<ellipse cx="${x}" cy="${y}" rx="34" ry="10" fill="color-mix(in srgb, var(--moss) 28%, var(--card))" stroke="var(--moss)" stroke-width="1.5" />`,
};

function propInnerGraphic(prop) {
    const draw = PROP_RENDERERS[prop.kind];
    return draw ? draw(prop.x, prop.y) : html`<circle cx="${prop.x}" cy="${prop.y}" r="8" fill="var(--indigo)" />`;
}

function renderPropGraphic(prop, palaceId, selectedPropId) {
    const isSelected = prop.id === selectedPropId;
    return html`<g class="mp-prop${isSelected ? " mp-prop-selected" : ""}" role="button" tabindex="0" aria-label="Move ${prop.label} (${prop.x}, ${prop.y})" data-mps-prop="${prop.id}" data-mps-prop-p="${palaceId}" data-mps-prop-r="${prop.roomId}" data-mps-prop-x="${prop.x}" data-mps-prop-y="${prop.y}">
      <g class="mp-prop-inner">
        ${isSelected ? html`<circle class="mp-prop-ring" cx="${prop.x}" cy="${prop.y}" r="20" />` : ""}
        <circle class="mp-prop-hit" cx="${prop.x}" cy="${prop.y}" r="18" />
        ${propInnerGraphic(prop)}
      </g>
    </g>`;
}

function scenePinForm(selected, palaceId, roomProps) {
    return html`
        <form id="mps-locus-pin-form" class="mp-prop-editor" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}">
          <small class="meta">Pin location:</small>
          <select name="propId" aria-label="Pin locus to prop">
            <option value="">Auto slot</option>
            ${roomProps.map(p => html`<option value="${p.id}"${selected.propId === p.id ? " selected" : ""}>Prop: ${p.label}</option>`)}
          </select>
          <label for="mps-locus-x">X
            <input id="mps-locus-x" name="x" type="number" min="${PROP_BOUNDS.minX}" max="${PROP_BOUNDS.maxX}" step="1" value="${selected.x ?? ""}" placeholder="auto" />
          </label>
          <label for="mps-locus-y">Y
            <input id="mps-locus-y" name="y" type="number" min="${PROP_BOUNDS.minY}" max="${PROP_BOUNDS.maxY}" step="1" value="${selected.y ?? ""}" placeholder="auto" />
          </label>
          <button type="submit" class="btn">Save pin</button>
        </form>`;
}

function sceneRecallBox(selected, palaceId) {
    return html`
        <div class="mp-reveal-box">
          <div><b>Fact:</b> ${selected.fact}</div>
          <div class="mp-controls">
            <small class="meta">Rate recall:</small>
            <button type="button" class="btn" data-mps-q="1" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}">Blanked</button>
            <button type="button" class="btn" data-mps-q="3" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}">Hard</button>
            <button type="button" class="btn" data-mps-q="4" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}">Good</button>
            <button type="button" class="btn primary" data-mps-q="5" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}">Vivid</button>
          </div>
        </div>`;
}

function sceneInspector(selected, today, palaceId, roomProps = []) {
    if (!selected) {
        return html`<p class="meta">Tap any glowing prop pin inside the room to inspect and practice active recall.</p>`;
    }
    const isRevealed = sceneUi().revealedId === selected.id;
    const isDue = !selected.nextReview || selected.nextReview <= today;
    return html`
      <div class="mp-scene-inspector">
        <div class="mp-head">
          <div>
            <span class="los-badge">${selected.roomName}</span>
            ${selected.knowledgeId ? html` <span class="los-badge los-badge-active">Linked idea</span>` : ""}
            ${isDue ? html` <span class="los-badge los-badge-warn">Due now</span>` : ""}
            <div class="name">${selected.anchor}</div>
            ${selected.cue ? html`<div class="muted"><i>${selected.cue}</i></div>` : ""}
          </div>
          ${!isRevealed ? html`<button type="button" class="btn primary" data-mps-reveal="${selected.id}">Reveal Fact</button>` : ""}
        </div>
        ${scenePinForm(selected, palaceId, roomProps)}
        ${isRevealed ? sceneRecallBox(selected, palaceId) : ""}
      </div>`;
}

function scenePropPosForm(activePalace, selectedProp) {
    if (!selectedProp) { return ""; }
    return html`
      <form id="mps-prop-pos-form" class="mp-prop-editor" data-mps-prop-p="${activePalace.id}" data-mps-prop-r="${selectedProp.roomId}" data-mps-prop-id="${selectedProp.id}">
        <small class="meta">Position <b>${selectedProp.label}</b> (${selectedProp.roomName}):</small>
        <label for="mps-prop-x">X
          <input id="mps-prop-x" name="x" type="number" min="${PROP_BOUNDS.minX}" max="${PROP_BOUNDS.maxX}" step="1" value="${Math.round(selectedProp.x)}" required />
        </label>
        <label for="mps-prop-y">Y
          <input id="mps-prop-y" name="y" type="number" min="${PROP_BOUNDS.minY}" max="${PROP_BOUNDS.maxY}" step="1" value="${Math.round(selectedProp.y)}" required />
        </label>
        <button type="submit" class="btn primary">Move</button>
        <button type="button" class="btn" data-mps-sel-prop="">Done</button>
      </form>`;
}

function sceneDecorateBar(activePalace, targetRoom, activeProps, selectedProp) {
    if (!targetRoom) { return ""; }
    return html`
      <div class="mp-prop-bar">
        <small class="meta">Decorate <b>${targetRoom.name}</b>:</small>
        ${PROP_PALETTE.map(p => html`
        <button type="button" class="mp-prop-chip" data-mps-add-prop="${p.kind}" data-mps-prop-p="${activePalace.id}" data-mps-prop-r="${targetRoom.id}">+ ${p.label}</button>`)}
      </div>
      ${activeProps.length ? html`
      <div class="mp-controls">
        <small class="meta">Placed props (drag in scene or select to position):</small>
        ${activeProps.map(prop => html`
        <span class="mp-controls">
          <button type="button" class="mp-prop-chip${selectedProp?.id === prop.id ? " on" : ""}" title="Select ${prop.label} (${prop.x}, ${prop.y})" data-mps-sel-prop="${prop.id}">${prop.label}</button>
          <button type="button" class="mp-prop-chip" aria-label="Remove ${prop.label}" title="Remove ${prop.label}" data-mps-rm-prop="${prop.id}" data-mps-prop-p="${activePalace.id}" data-mps-prop-r="${prop.roomId}">×</button>
        </span>`)}
      </div>` : ""}
      ${scenePropPosForm(activePalace, selectedProp)}`;
}

function sceneRoomTabs(rooms, activeRoomFilter) {
    if (!rooms.length) { return ""; }
    return html`
      <div class="mp-scene-rooms" role="tablist" aria-label="Scene room filter">
        <button type="button" class="mp-room-tab${activeRoomFilter === "all" ? " on" : ""}" data-mps-room="all">All Rooms</button>
        ${rooms.map(r => html`
        <button type="button" class="mp-room-tab${activeRoomFilter === r.id ? " on" : ""}" data-mps-room="${r.id}">${r.name} (${(r.loci || []).length})</button>`)}
      </div>`;
}

function sceneHotspotPin({ locus, x, y }, today, activeId) {
    const isDue = !locus.nextReview || locus.nextReview <= today;
    const isMastered = (locus.reps || 0) >= 3;
    const isSelected = locus.id === activeId;
    const cls = `mp-hotspot${isDue ? " mp-hotspot-due" : ""}${isMastered ? " mp-hotspot-mastered" : ""}${isSelected ? " mp-hotspot-active" : ""}`;
    return html`
        <g class="${cls}" role="button" tabindex="0" aria-label="Inspect ${locus.anchor}" data-mps-pick="${locus.id}">
          <circle class="mp-hotspot-ring" cx="${x}" cy="${y}" r="14" />
          <circle class="mp-hotspot-dot" cx="${x}" cy="${y}" r="7" />
        </g>`;
}

export function palaceSceneCard(activePalace, allLoci, today) {
    if (!activePalace) { return ""; }
    const vs = sceneUi();
    const rooms = activePalace.rooms || [];
    const activeRoomFilter = rooms.some(r => r.id === vs.roomFilter) ? vs.roomFilter : "all";
    const visibleLoci = activeRoomFilter === "all" ? allLoci : allLoci.filter(l => l.roomId === activeRoomFilter);
    const activeProps = (activeRoomFilter === "all" ? rooms : rooms.filter(r => r.id === activeRoomFilter))
        .flatMap(r => (r.props || []).map(p => ({ ...p, roomId: r.id, roomName: r.name })));
    const targetRoom = activeRoomFilter === "all" ? rooms[0] : rooms.find(r => r.id === activeRoomFilter);
    const selectedProp = activeProps.find(p => p.id === vs.selectedPropId) || null;

    const themeKey = normalizeTheme(activePalace.theme);
    const propsById = new Map(activeProps.map(p => [p.id, p]));
    const hotspots = assignHotspots(visibleLoci, themeKey, propsById);
    const highlightedId = getViewState("palace", { highlightLocusId: null }).highlightLocusId;
    const activeId = vs.selectedLocusId || highlightedId || (visibleLoci[0]?.id ?? null);
    const selected = visibleLoci.find(l => l.id === activeId) || null;
    const selectedRoomProps = selected ? activeProps.filter(p => p.roomId === selected.roomId) : [];
    const creator = activePalace.attribution?.creatorName;
    const subtitleParts = [`Explore your animated ${themeKey}`, activePalace.era, activePalace.location].filter(Boolean);

    return html`
    <div class="los-card mp-scene-wrap" aria-label="Interactive Memory Palace Scene">
      <div class="mp-head">
        <div>
          <h3>Interactive ${activePalace.name}</h3>
          <p class="muted">${subtitleParts.join(" · ")}</p>
        </div>
        <div class="mp-controls">
          ${creator ? html`<span class="mp-creator-badge">By ${creator}</span>` : ""}
          <span class="los-badge">${hotspots.length} pin${hotspots.length === 1 ? "" : "s"} in view</span>
        </div>
      </div>
      ${sceneRoomTabs(rooms, activeRoomFilter)}
      <svg class="mp-scene-svg" viewBox="0 0 400 190" role="img" aria-label="${activePalace.name} interactive scene">
        ${sceneBackdrop(themeKey)}
        ${activeProps.map(prop => renderPropGraphic(prop, activePalace.id, selectedProp?.id || null))}
        ${hotspots.map(h => sceneHotspotPin(h, today, activeId))}
        <text class="mp-watermark" x="390" y="182" text-anchor="end">${creator ? `${creator} · Life OS` : "Life OS"}</text>
      </svg>
      ${sceneDecorateBar(activePalace, targetRoom, activeProps, selectedProp)}
      ${sceneInspector(selected, today, activePalace.id, selectedRoomProps)}
    </div>`;
}

function clientToSvgPoint(svg, clientX, clientY) {
    if (svg.createSVGPoint && svg.getScreenCTM) {
        const ctm = svg.getScreenCTM();
        if (ctm) {
            const pt = svg.createSVGPoint();
            pt.x = clientX;
            pt.y = clientY;
            const local = pt.matrixTransform(ctm.inverse());
            return { x: local.x, y: local.y };
        }
    }
    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox?.baseVal;
    const width = vb?.width || 400;
    const height = vb?.height || 190;
    return {
        x: ((clientX - rect.left) / (rect.width || 1)) * width,
        y: ((clientY - rect.top) / (rect.height || 1)) * height,
    };
}

function clampSceneCoord(val, min, max) {
    return Math.min(max, Math.max(min, Math.round(val)));
}

let propDrag = null;

if (typeof document !== "undefined") {
    document.addEventListener("pointerdown", e => {
        if (e.button !== 0 && e.pointerType === "mouse") { return; }
        const el = e.target?.closest?.("[data-mps-prop]");
        if (!el) { return; }
        const svg = el.closest("svg");
        if (!svg) { return; }
        const origX = Number(el.dataset.mpsPropX);
        const origY = Number(el.dataset.mpsPropY);
        const start = clientToSvgPoint(svg, e.clientX, e.clientY);
        propDrag = {
            el,
            inner: el.querySelector(".mp-prop-inner"),
            svg,
            pointerId: e.pointerId,
            palaceId: el.dataset.mpsPropP,
            roomId: el.dataset.mpsPropR,
            propId: el.dataset.mpsProp,
            startX: start.x,
            startY: start.y,
            origX,
            origY,
            curX: origX,
            curY: origY,
            moved: false,
        };
        el.classList.add("mp-prop-dragging");
        el.setPointerCapture?.(e.pointerId);
        e.preventDefault();
    });

    document.addEventListener("pointermove", e => {
        if (!propDrag || e.pointerId !== propDrag.pointerId) { return; }
        const pt = clientToSvgPoint(propDrag.svg, e.clientX, e.clientY);
        const nextX = clampSceneCoord(propDrag.origX + (pt.x - propDrag.startX), PROP_BOUNDS.minX, PROP_BOUNDS.maxX);
        const nextY = clampSceneCoord(propDrag.origY + (pt.y - propDrag.startY), PROP_BOUNDS.minY, PROP_BOUNDS.maxY);
        propDrag.curX = nextX;
        propDrag.curY = nextY;
        const dx = nextX - propDrag.origX;
        const dy = nextY - propDrag.origY;
        if (dx !== 0 || dy !== 0) { propDrag.moved = true; }
        if (propDrag.inner) {
            propDrag.inner.setAttribute("transform", `translate(${dx},${dy})`);
        }
        const form = document.getElementById("mps-prop-pos-form");
        if (form && form.dataset.mpsPropId === propDrag.propId) {
            const xInput = document.getElementById("mps-prop-x");
            const yInput = document.getElementById("mps-prop-y");
            if (xInput) { xInput.value = String(nextX); }
            if (yInput) { yInput.value = String(nextY); }
        }
    });

    const finishPropDrag = async e => {
        if (!propDrag || e.pointerId !== propDrag.pointerId) { return; }
        const drag = propDrag;
        propDrag = null;
        drag.el.classList.remove("mp-prop-dragging");
        try { drag.el.releasePointerCapture?.(e.pointerId); } catch { /* noop */ }
        sceneUi().selectedPropId = drag.propId;
        if (drag.moved && (drag.curX !== drag.origX || drag.curY !== drag.origY)) {
            const res = await dispatch("palace/updateProp", {
                palaceId: drag.palaceId,
                roomId: drag.roomId,
                propId: drag.propId,
                x: drag.curX,
                y: drag.curY,
            });
            if (res?.ok) {
                render();
            } else if (res?.error) {
                toast(res.error, false, { tone: "err" });
                render();
            }
        } else {
            render();
        }
    };

    document.addEventListener("pointerup", finishPropDrag);
    document.addEventListener("pointercancel", finishPropDrag);

    document.addEventListener("keydown", async e => {
        const el = e.target?.closest?.("[data-mps-prop]");
        if (!el) { return; }
        const step = e.shiftKey ? 10 : 5;
        let dx = 0;
        let dy = 0;
        if (e.key === "ArrowLeft") { dx = -step; }
        else if (e.key === "ArrowRight") { dx = step; }
        else if (e.key === "ArrowUp") { dy = -step; }
        else if (e.key === "ArrowDown") { dy = step; }
        else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            sceneUi().selectedPropId = el.dataset.mpsProp || null;
            render();
            return;
        } else {
            return;
        }
        e.preventDefault();
        const nextX = clampSceneCoord(Number(el.dataset.mpsPropX) + dx, PROP_BOUNDS.minX, PROP_BOUNDS.maxX);
        const nextY = clampSceneCoord(Number(el.dataset.mpsPropY) + dy, PROP_BOUNDS.minY, PROP_BOUNDS.maxY);
        const propId = el.dataset.mpsProp;
        sceneUi().selectedPropId = propId;
        const res = await dispatch("palace/updateProp", {
            palaceId: el.dataset.mpsPropP,
            roomId: el.dataset.mpsPropR,
            propId,
            x: nextX,
            y: nextY,
        });
        if (res?.ok) {
            render();
        } else if (res?.error) {
            toast(res.error, false, { tone: "err" });
        }
    });
}

onAction("data-mps-room", el => {
    const vs = sceneUi();
    vs.roomFilter = el.dataset.mpsRoom || "all";
    vs.selectedLocusId = null;
    vs.revealedId = null;
    vs.selectedPropId = null;
    render();
});

onAction("data-mps-add-prop", async el => {
    const kind = el.dataset.mpsAddProp;
    const res = await dispatch("palace/addProp", {
        palaceId: el.dataset.mpsPropP,
        roomId: el.dataset.mpsPropR,
        kind,
        label: kind.charAt(0).toUpperCase() + kind.slice(1),
    });
    if (res?.ok) {
        sceneUi().selectedPropId = res.prop?.id || null;
        toast(`Added ${kind} to room.`, false, { tone: "ok" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onAction("data-mps-sel-prop", el => {
    sceneUi().selectedPropId = el.dataset.mpsSelProp || null;
    render();
});

onSubmit("mps-locus-pin-form", async form => {
    const fd = new FormData(form);
    const propId = String(fd.get("propId") || "").trim() || null;
    const rawX = String(fd.get("x") || "").trim();
    const rawY = String(fd.get("y") || "").trim();
    const res = await dispatch("palace/updateLocus", {
        palaceId: form.dataset.mpsP,
        roomId: form.dataset.mpsR,
        locusId: form.dataset.mpsL,
        propId,
        x: rawX === "" ? null : Number(rawX),
        y: rawY === "" ? null : Number(rawY),
    });
    if (res?.ok) {
        toast("Locus pin saved.", false, { tone: "ok" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onSubmit("mps-prop-pos-form", async form => {
    const fd = new FormData(form);
    const res = await dispatch("palace/updateProp", {
        palaceId: form.dataset.mpsPropP,
        roomId: form.dataset.mpsPropR,
        propId: form.dataset.mpsPropId,
        x: Number(fd.get("x")),
        y: Number(fd.get("y")),
    });
    if (res?.ok) {
        toast("Prop moved.", false, { tone: "ok" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onAction("data-mps-rm-prop", async el => {
    const propId = el.dataset.mpsRmProp;
    const res = await dispatch("palace/removeProp", {
        palaceId: el.dataset.mpsPropP,
        roomId: el.dataset.mpsPropR,
        propId,
    });
    if (res?.ok) {
        if (sceneUi().selectedPropId === propId) {
            sceneUi().selectedPropId = null;
        }
        toast("Prop removed.", false, { tone: "info" });
        render();
    }
});

onAction("data-mps-pick", el => {
    const vs = sceneUi();
    vs.selectedLocusId = el.dataset.mpsPick || null;
    vs.revealedId = null;
    render();
});

onAction("data-mps-reveal", el => {
    sceneUi().revealedId = el.dataset.mpsReveal || null;
    render();
});

onAction("data-mps-q", async el => {
    const res = await dispatch("palace/recall", {
        palaceId: el.dataset.mpsP,
        roomId: el.dataset.mpsR,
        locusId: el.dataset.mpsL,
        quality: Number(el.dataset.mpsQ),
    });
    sceneUi().revealedId = null;
    if (res?.ok) {
        toast("Recall logged inside scene.", false, { tone: "ok" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});
