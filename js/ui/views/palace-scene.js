import { PROP_BOUNDS } from "#domain/memory-palace.js";
import { getViewState, state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { scienceNote } from "#ui/kit/science-note.js";
import { onSwipe } from "#ui/kit/swipe.js";

/* palace-scene.js: Portrait 4:5 interactive, animated SVG spatial scenes (Home, Childhood Home,
   Vintage Kitchen, Library, Garden, Observatory) with room filtering, collapsible Decorate mode,
   user-placed furniture props, creator watermark, and inline SM-2 active recall.
   Maps canonical domain PROP_BOUNDS (35..365, 54..162) into the portrait 360x450 canvas so
   saved palaces and shared JSON packs remain 100% compatible. */

const SCENE_W = 360;
const SCENE_H = 450;
const SCENE_STAGE = { minX: 38, maxX: 322, minY: 168, maxY: 394 };

const sceneUi = () => getViewState("palaceScene", {
    selectedLocusId: null,
    revealedId: null,
    roomFilter: "all",
    selectedPropId: null,
    showDecorate: false,
    showPinEdit: false,
});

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
    { kind: "skylight", label: "Skylight" },
];

// Portrait 4:5 auto-slot coordinates (in scene 360x450 space)
const PROP_SLOTS = {
    home: [
        { x: 76, y: 292, match: /door|knob|mat|porch/i, label: "Door" },
        { x: 184, y: 248, match: /desk|lamp|pen|fountain/i, label: "Desk" },
        { x: 278, y: 214, match: /book|shelf|wall/i, label: "Bookshelf" },
        { x: 266, y: 332, match: /kettle|kitchen|spice|rack/i, label: "Counter" },
        { x: 176, y: 376, match: /.*/, label: "Rug" },
    ],
    childhood: [
        { x: 86, y: 268, match: /tree|mango|yard|swing/i, label: "Tree" },
        { x: 204, y: 288, match: /veranda|porch|chair|bench/i, label: "Veranda" },
        { x: 274, y: 232, match: /door|window|lantern/i, label: "Doorway" },
        { x: 256, y: 368, match: /well|pond|garden/i, label: "Courtyard" },
        { x: 146, y: 382, match: /.*/, label: "Path" },
    ],
    kitchen: [
        { x: 86, y: 276, match: /stove|oven|pot|pan/i, label: "Stove" },
        { x: 186, y: 268, match: /kettle|tea|spice|rack/i, label: "Kettle" },
        { x: 180, y: 182, match: /window|sun|herb/i, label: "Window" },
        { x: 264, y: 326, match: /table|chair|plate/i, label: "Table" },
        { x: 158, y: 368, match: /.*/, label: "Counter" },
    ],
    library: [
        { x: 86, y: 256, match: /lion|clock|foyer|entrance/i, label: "Foyer" },
        { x: 96, y: 196, match: /book|shelf|ladder/i, label: "West Shelf" },
        { x: 180, y: 146, match: /window|rose|glass/i, label: "Rose Window" },
        { x: 264, y: 196, match: /archive|gallery/i, label: "East Shelf" },
        { x: 180, y: 344, match: /.*/, label: "Reading Table" },
    ],
    nature: [
        { x: 96, y: 286, match: /fern|plant|atrium/i, label: "Fern" },
        { x: 184, y: 348, match: /pond|koi|bridge/i, label: "Koi Pond" },
        { x: 254, y: 206, match: /astrolabe|star|observatory/i, label: "Astrolabe" },
        { x: 156, y: 186, match: /.*/, label: "Canopy" },
    ],
    observatory: [
        { x: 102, y: 304, match: /book|shelf/i, label: "Charts" },
        { x: 180, y: 198, match: /astrolabe|star/i, label: "Astrolabe" },
        { x: 268, y: 286, match: /scope|lens|glass/i, label: "Telescope" },
        { x: 180, y: 368, match: /.*/, label: "Deck" },
    ],
};

function clampCoord(val, min, max) {
    return Math.min(max, Math.max(min, Math.round(val)));
}

function domainToScene(dx, dy) {
    const nx = (Number(dx) - PROP_BOUNDS.minX) / (PROP_BOUNDS.maxX - PROP_BOUNDS.minX || 1);
    const ny = (Number(dy) - PROP_BOUNDS.minY) / (PROP_BOUNDS.maxY - PROP_BOUNDS.minY || 1);
    return {
        x: Math.round(SCENE_STAGE.minX + Math.min(1, Math.max(0, nx)) * (SCENE_STAGE.maxX - SCENE_STAGE.minX)),
        y: Math.round(SCENE_STAGE.minY + Math.min(1, Math.max(0, ny)) * (SCENE_STAGE.maxY - SCENE_STAGE.minY)),
    };
}

function sceneToDomain(sx, sy) {
    const nx = (Number(sx) - SCENE_STAGE.minX) / (SCENE_STAGE.maxX - SCENE_STAGE.minX || 1);
    const ny = (Number(sy) - SCENE_STAGE.minY) / (SCENE_STAGE.maxY - SCENE_STAGE.minY || 1);
    return {
        x: clampCoord(PROP_BOUNDS.minX + Math.min(1, Math.max(0, nx)) * (PROP_BOUNDS.maxX - PROP_BOUNDS.minX), PROP_BOUNDS.minX, PROP_BOUNDS.maxX),
        y: clampCoord(PROP_BOUNDS.minY + Math.min(1, Math.max(0, ny)) * (PROP_BOUNDS.maxY - PROP_BOUNDS.minY), PROP_BOUNDS.minY, PROP_BOUNDS.maxY),
    };
}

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
    return loci.slice(0, 12).map((locus, idx) => {
        if (locus.x !== null && locus.x !== undefined && locus.y !== null && locus.y !== undefined && Number.isFinite(Number(locus.x)) && Number.isFinite(Number(locus.y))) {
            const pt = domainToScene(locus.x, locus.y);
            return { locus, x: pt.x, y: pt.y };
        }
        const pinnedProp = locus.propId ? propsById.get(locus.propId) : null;
        if (pinnedProp) {
            const pt = domainToScene(pinnedProp.x, pinnedProp.y);
            return {
                locus,
                x: pt.x,
                y: Math.max(96, pt.y - 20),
            };
        }
        let slotIdx = slots.findIndex((s, i) => !used.has(i) && s.match.test(`${locus.anchor} ${locus.roomName || ""}`));
        if (slotIdx < 0) { slotIdx = idx % slots.length; }
        used.add(slotIdx);
        const base = slots[slotIdx];
        const ringOffset = Math.floor(idx / slots.length) * 26;
        return {
            locus,
            x: clampCoord(base.x + (idx % 2 === 0 ? ringOffset : -ringOffset), 44, SCENE_W - 44),
            y: clampCoord(base.y + (idx % 3 === 1 ? -18 : idx % 3 === 2 ? 16 : 0), 96, SCENE_H - 54),
        };
    });
}

function homeBackdrop() {
    return html`
      <rect x="0" y="0" width="360" height="450" fill="var(--bg)" />
      <!-- Ceiling & crown molding -->
      <rect x="0" y="0" width="360" height="58" fill="color-mix(in srgb, var(--indigo) 6%, var(--card))" />
      <line x1="0" y1="58" x2="360" y2="58" stroke="var(--line)" stroke-width="1.5" />
      <!-- Soft hanging pendant lamp -->
      <line x1="180" y1="0" x2="180" y2="78" stroke="var(--line)" stroke-width="2" />
      <path d="M150,104 Q180,72 210,104 Z" fill="color-mix(in srgb, var(--amber) 48%, var(--card))" stroke="var(--amber)" stroke-width="1.5" class="mp-glow" />
      <circle cx="180" cy="108" r="24" fill="color-mix(in srgb, var(--amber) 10%, transparent)" class="mp-glow" />
      <!-- Wall wainscot & floor -->
      <rect x="0" y="316" width="360" height="134" fill="color-mix(in srgb, var(--amber) 13%, var(--card))" />
      <line x1="0" y1="316" x2="360" y2="316" stroke="var(--line)" stroke-width="1.5" />
      <line x1="0" y1="358" x2="360" y2="358" stroke="color-mix(in srgb, var(--line) 45%, transparent)" />
      <line x1="0" y1="402" x2="360" y2="402" stroke="color-mix(in srgb, var(--line) 45%, transparent)" />
      <!-- Tall arched portrait window -->
      <g class="mp-glow">
        <path d="M128,136 Q180,82 232,136 L232,216 L128,216 Z" fill="color-mix(in srgb, var(--indigo) 12%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
        <line x1="180" y1="108" x2="180" y2="216" stroke="var(--line)" />
        <line x1="128" y1="176" x2="232" y2="176" stroke="var(--line)" />
      </g>
      <!-- Left front door -->
      <rect x="34" y="176" width="70" height="140" rx="6" fill="color-mix(in srgb, var(--amber) 24%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="46" y="192" width="46" height="44" rx="3" fill="color-mix(in srgb, var(--amber) 10%, var(--card))" stroke="var(--line)" />
      <rect x="46" y="250" width="46" height="48" rx="3" fill="color-mix(in srgb, var(--amber) 10%, var(--card))" stroke="var(--line)" />
      <circle cx="92" cy="248" r="4.5" fill="var(--amber)" />
      <rect x="28" y="324" width="84" height="18" rx="6" fill="color-mix(in srgb, var(--moss) 32%, var(--card))" stroke="var(--moss)" stroke-width="1" />
      <!-- Right tall bookshelf -->
      <rect x="252" y="138" width="82" height="178" rx="5" fill="color-mix(in srgb, var(--amber) 18%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <line x1="252" y1="178" x2="334" y2="178" stroke="var(--line)" />
      <line x1="252" y1="218" x2="334" y2="218" stroke="var(--line)" />
      <line x1="252" y1="258" x2="334" y2="258" stroke="var(--line)" />
      <rect x="260" y="150" width="10" height="28" rx="1.5" fill="var(--indigo)" />
      <rect x="273" y="154" width="9" height="24" rx="1.5" fill="var(--pink)" />
      <rect x="285" y="148" width="11" height="30" rx="1.5" fill="var(--emerald)" />
      <rect x="299" y="153" width="9" height="25" rx="1.5" fill="var(--amber)" class="mp-float" />
      <rect x="312" y="150" width="11" height="28" rx="1.5" fill="var(--moss)" />
      <rect x="262" y="190" width="11" height="28" rx="1.5" fill="var(--amber)" />
      <rect x="276" y="193" width="10" height="25" rx="1.5" fill="var(--indigo)" />
      <rect x="289" y="188" width="9" height="30" rx="1.5" fill="var(--pink)" />
      <rect x="302" y="194" width="14" height="24" rx="1.5" fill="var(--emerald)" />
      <rect x="260" y="230" width="12" height="28" rx="1.5" fill="var(--moss)" />
      <rect x="275" y="234" width="9" height="24" rx="1.5" fill="var(--indigo)" />
      <rect x="288" y="231" width="11" height="27" rx="1.5" fill="var(--amber)" />
      <rect x="303" y="235" width="12" height="23" rx="1.5" fill="var(--pink)" />
      <!-- Center study desk & banker lamp -->
      <rect x="122" y="256" width="112" height="12" rx="3" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="132" y="268" width="8" height="52" rx="2" fill="var(--line)" />
      <rect x="216" y="268" width="8" height="52" rx="2" fill="var(--line)" />
      <path d="M148,256 L160,232 L176,232 L184,256 Z" fill="var(--emerald)" class="mp-glow" />
      <!-- Steaming kettle on desk corner -->
      <rect x="196" y="238" width="22" height="18" rx="6" fill="var(--indigo)" />
      <path d="M204,234 Q200,224 206,216" fill="none" stroke="var(--mute)" stroke-width="1.8" class="mp-steam" />
      <path d="M212,234 Q216,223 210,214" fill="none" stroke="var(--mute)" stroke-width="1.8" class="mp-steam" />
      <!-- Woven floor rug -->
      <ellipse cx="180" cy="384" rx="112" ry="30" fill="color-mix(in srgb, var(--indigo) 12%, var(--card))" stroke="color-mix(in srgb, var(--indigo) 35%, var(--line))" stroke-width="1.5" />
      <ellipse cx="180" cy="384" rx="78" ry="19" fill="none" stroke="color-mix(in srgb, var(--amber) 35%, var(--line))" stroke-width="1" stroke-dasharray="6 4" />`;
}

function childhoodBackdrop() {
    return html`
      <rect x="0" y="0" width="360" height="450" fill="color-mix(in srgb, var(--amber) 9%, var(--bg))" />
      <circle cx="282" cy="82" r="30" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" class="mp-glow" />
      <rect x="0" y="318" width="360" height="132" fill="color-mix(in srgb, var(--moss) 22%, var(--card))" />
      <!-- House silhouette & sloped tile roof -->
      <polygon points="104,196 226,120 342,196" fill="color-mix(in srgb, var(--pink) 24%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="122" y="196" width="208" height="122" rx="3" fill="color-mix(in srgb, var(--amber) 14%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <line x1="142" y1="196" x2="142" y2="318" stroke="var(--line)" stroke-width="3.5" />
      <line x1="308" y1="196" x2="308" y2="318" stroke="var(--line)" stroke-width="3.5" />
      <!-- Front door & veranda lantern -->
      <rect x="206" y="226" width="52" height="92" rx="4" fill="color-mix(in srgb, var(--amber) 28%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <circle cx="246" cy="274" r="3.5" fill="var(--amber)" />
      <rect x="158" y="224" width="34" height="42" rx="3" fill="color-mix(in srgb, var(--indigo) 18%, var(--card))" stroke="var(--line)" />
      <rect x="270" y="224" width="30" height="42" rx="3" fill="color-mix(in srgb, var(--indigo) 18%, var(--card))" stroke="var(--line)" />
      <circle cx="192" cy="212" r="8" fill="var(--amber)" class="mp-glow" />
      <!-- Mango tree -->
      <rect x="64" y="236" width="20" height="98" rx="5" fill="color-mix(in srgb, var(--amber) 45%, var(--line))" />
      <g class="mp-sway">
        <circle cx="76" cy="196" r="44" fill="color-mix(in srgb, var(--emerald) 52%, var(--moss))" />
        <circle cx="44" cy="218" r="28" fill="var(--moss)" />
        <circle cx="110" cy="214" r="30" fill="var(--emerald)" />
      </g>
      <!-- Winding courtyard path -->
      <path d="M126,448 Q162,380 232,318" fill="none" stroke="color-mix(in srgb, var(--amber) 34%, var(--line))" stroke-width="26" stroke-linecap="round" />`;
}

function kitchenBackdrop() {
    return html`
      <rect x="0" y="0" width="360" height="450" fill="var(--bg)" />
      <rect x="0" y="318" width="360" height="132" fill="color-mix(in srgb, var(--amber) 14%, var(--card))" />
      <!-- Upper sunlit window -->
      <rect x="116" y="74" width="128" height="114" rx="10" fill="color-mix(in srgb, var(--amber) 22%, var(--card))" stroke="var(--line)" stroke-width="1.5" class="mp-glow" />
      <line x1="180" y1="74" x2="180" y2="188" stroke="var(--line)" />
      <line x1="116" y1="131" x2="244" y2="131" stroke="var(--line)" />
      <!-- Spice shelf -->
      <rect x="34" y="138" width="66" height="8" rx="2" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" />
      <rect x="42" y="114" width="14" height="24" rx="2" fill="var(--indigo)" />
      <rect x="60" y="118" width="14" height="20" rx="2" fill="var(--emerald)" />
      <rect x="78" y="110" width="14" height="28" rx="2" fill="var(--pink)" />
      <!-- Stove & counter -->
      <rect x="32" y="246" width="110" height="72" rx="4" fill="color-mix(in srgb, var(--line) 42%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="46" y="262" width="52" height="40" rx="3" fill="var(--bg)" stroke="var(--line)" />
      <ellipse cx="86" cy="242" rx="20" ry="7" fill="var(--pink)" />
      <path d="M84,234 Q78,220 86,208" fill="none" stroke="var(--mute)" stroke-width="1.8" class="mp-steam" />
      <rect x="142" y="256" width="186" height="62" rx="3" fill="color-mix(in srgb, var(--emerald) 16%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="176" y="230" width="28" height="26" rx="8" fill="var(--amber)" />
      <path d="M190,224 Q184,210 192,198" fill="none" stroke="var(--mute)" stroke-width="1.8" class="mp-steam" />
      <!-- Foreground kitchen table -->
      <rect x="86" y="344" width="188" height="16" rx="4" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="104" y="360" width="10" height="58" rx="2" fill="var(--line)" />
      <rect x="246" y="360" width="10" height="58" rx="2" fill="var(--line)" />
      <circle cx="180" cy="332" r="14" fill="color-mix(in srgb, var(--emerald) 45%, var(--card))" />`;
}

function libraryBackdrop() {
    return html`
      <rect x="0" y="0" width="360" height="450" fill="var(--bg)" />
      <rect x="0" y="320" width="360" height="130" fill="color-mix(in srgb, var(--indigo) 10%, var(--card))" />
      <!-- Rose stained glass window -->
      <circle cx="180" cy="128" r="52" fill="color-mix(in srgb, var(--pink) 16%, var(--card))" stroke="var(--indigo)" stroke-width="2" class="mp-glow" />
      <line x1="180" y1="76" x2="180" y2="180" stroke="var(--indigo)" stroke-width="1.2" />
      <line x1="128" y1="128" x2="232" y2="128" stroke="var(--indigo)" stroke-width="1.2" />
      <!-- Tall twin shelves -->
      <rect x="28" y="138" width="90" height="182" rx="5" fill="color-mix(in srgb, var(--amber) 16%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <line x1="28" y1="184" x2="118" y2="184" stroke="var(--line)" />
      <line x1="28" y1="230" x2="118" y2="230" stroke="var(--line)" />
      <line x1="28" y1="276" x2="118" y2="276" stroke="var(--line)" />
      <rect x="38" y="150" width="12" height="34" rx="1.5" fill="var(--indigo)" />
      <rect x="54" y="156" width="11" height="28" rx="1.5" fill="var(--emerald)" />
      <rect x="69" y="148" width="12" height="36" rx="1.5" fill="var(--pink)" />
      <rect x="85" y="154" width="11" height="30" rx="1.5" fill="var(--amber)" class="mp-float" />
      <rect x="242" y="138" width="90" height="182" rx="5" fill="color-mix(in srgb, var(--amber) 16%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <line x1="242" y1="184" x2="332" y2="184" stroke="var(--line)" />
      <line x1="242" y1="230" x2="332" y2="230" stroke="var(--line)" />
      <line x1="242" y1="276" x2="332" y2="276" stroke="var(--line)" />
      <rect x="254" y="150" width="12" height="34" rx="1.5" fill="var(--moss)" />
      <rect x="270" y="156" width="11" height="28" rx="1.5" fill="var(--indigo)" />
      <rect x="285" y="149" width="13" height="35" rx="1.5" fill="var(--amber)" />
      <rect x="302" y="155" width="11" height="29" rx="1.5" fill="var(--pink)" />
      <!-- Reading table -->
      <rect x="104" y="346" width="152" height="18" rx="5" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="122" y="364" width="10" height="52" rx="2" fill="var(--line)" />
      <rect x="228" y="364" width="10" height="52" rx="2" fill="var(--line)" />`;
}

function natureBackdrop() {
    return html`
      <rect x="0" y="0" width="360" height="450" fill="var(--bg)" />
      <!-- Tall conservatory dome -->
      <path d="M24,318 Q180,-10 336,318" fill="color-mix(in srgb, var(--emerald) 9%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="0" y="318" width="360" height="132" fill="color-mix(in srgb, var(--moss) 18%, var(--card))" />
      <!-- Koi pond -->
      <ellipse cx="180" cy="368" rx="108" ry="34" fill="color-mix(in srgb, var(--indigo) 22%, var(--card))" stroke="var(--indigo)" stroke-width="1.5" />
      <ellipse cx="180" cy="368" rx="64" ry="18" fill="none" stroke="var(--card)" stroke-width="1.5" class="mp-pulse" />
      <!-- Lush ferns -->
      <g class="mp-sway">
        <path d="M90,320 Q72,262 96,210 Q118,262 90,320 Z" fill="var(--emerald)" />
        <path d="M90,320 Q52,282 54,238 Q86,268 90,320 Z" fill="var(--moss)" />
        <path d="M90,320 Q128,282 126,238 Q96,268 90,320 Z" fill="var(--moss)" />
      </g>
      <!-- Brass astrolabe -->
      <g class="mp-spin mp-spin-nature">
        <circle cx="248" cy="186" r="36" fill="none" stroke="var(--amber)" stroke-width="2.2" />
        <ellipse cx="248" cy="186" rx="36" ry="14" fill="none" stroke="var(--amber)" stroke-width="1.6" />
        <circle cx="248" cy="186" r="5" fill="var(--amber)" />
      </g>`;
}

function observatoryBackdrop() {
    return html`
      <rect x="0" y="0" width="360" height="450" fill="color-mix(in srgb, var(--indigo) 12%, var(--bg))" />
      <path d="M18,328 Q180,-20 342,328 Z" fill="color-mix(in srgb, var(--indigo) 16%, var(--card))" stroke="var(--indigo)" stroke-width="1.5" />
      <circle cx="88" cy="108" r="3" fill="var(--amber)" class="mp-pulse" />
      <circle cx="144" cy="72" r="3.2" fill="var(--amber)" class="mp-glow" />
      <circle cx="238" cy="84" r="2.8" fill="var(--pink)" class="mp-pulse" />
      <circle cx="278" cy="134" r="2.6" fill="var(--amber)" class="mp-glow" />
      <g class="mp-spin mp-spin-obs">
        <circle cx="180" cy="188" r="44" fill="none" stroke="var(--amber)" stroke-width="2.2" />
        <ellipse cx="180" cy="188" rx="44" ry="16" fill="none" stroke="var(--emerald)" stroke-width="1.8" />
        <circle cx="180" cy="188" r="6" fill="var(--amber)" />
      </g>
      <!-- Telescope -->
      <rect x="218" y="264" width="70" height="16" rx="6" fill="var(--indigo)" transform="rotate(-24 252 272)" />
      <line x1="252" y1="282" x2="232" y2="358" stroke="var(--line)" stroke-width="3" />
      <line x1="252" y1="282" x2="274" y2="358" stroke="var(--line)" stroke-width="3" />
      <!-- Observation deck floor -->
      <rect x="0" y="346" width="360" height="104" fill="color-mix(in srgb, var(--indigo) 10%, var(--card))" />
      <line x1="0" y1="346" x2="360" y2="346" stroke="var(--indigo)" stroke-width="1.5" />`;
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
    skylight: (x, y) => html`<g transform="translate(${x - 16},${y - 11})" class="mp-glow">
      <polygon points="4,0 28,0 32,20 0,20" fill="color-mix(in srgb, var(--indigo) 18%, var(--card))" stroke="var(--indigo)" stroke-width="1.5" />
      <line x1="16" y1="0" x2="16" y2="20" stroke="var(--indigo)" stroke-width="1.2" />
      <line x1="2" y1="10" x2="30" y2="10" stroke="var(--indigo)" stroke-width="1.2" />
    </g>`,
};

function propInnerGraphic(prop, pt) {
    const draw = PROP_RENDERERS[prop.kind];
    return draw ? draw(pt.x, pt.y) : html`<circle cx="${pt.x}" cy="${pt.y}" r="9" fill="var(--indigo)" />`;
}

function renderPropGraphic(prop, palaceId, selectedPropId) {
    const isSelected = prop.id === selectedPropId;
    const pt = domainToScene(prop.x, prop.y);
    return html`<g class="mp-prop${isSelected ? " mp-prop-selected" : ""}" role="button" tabindex="0" aria-label="Move ${prop.label} (${prop.x}, ${prop.y})" data-mps-prop="${prop.id}" data-mps-prop-p="${palaceId}" data-mps-prop-r="${prop.roomId}" data-mps-prop-x="${prop.x}" data-mps-prop-y="${prop.y}" data-mps-scene-x="${pt.x}" data-mps-scene-y="${pt.y}">
      <g class="mp-prop-inner">
        ${isSelected ? html`<circle class="mp-prop-ring" cx="${pt.x}" cy="${pt.y}" r="24" />` : ""}
        <circle class="mp-prop-hit" cx="${pt.x}" cy="${pt.y}" r="22" />
        ${propInnerGraphic(prop, pt)}
      </g>
    </g>`;
}

function scenePinForm(selected, palaceId, roomProps) {
    return html`
        <form id="mps-locus-pin-form" class="mp-prop-editor" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}">
          <span class="mp-field-label mp-full-row">Pin Position on Map</span>
          <label class="mp-inline-field">Attach to furniture
            <select name="propId" aria-label="Attach pin to furniture">
              <option value="">Auto slot</option>
              ${roomProps.map(p => html`<option value="${p.id}"${selected.propId === p.id ? " selected" : ""}>${p.label}</option>`)}
            </select>
          </label>
          <label for="mps-locus-x">Left–Right (X)
            <input id="mps-locus-x" name="x" type="number" min="${PROP_BOUNDS.minX}" max="${PROP_BOUNDS.maxX}" step="1" value="${selected.x ?? ""}" placeholder="auto" />
          </label>
          <label for="mps-locus-y">Up–Down (Y)
            <input id="mps-locus-y" name="y" type="number" min="${PROP_BOUNDS.minY}" max="${PROP_BOUNDS.maxY}" step="1" value="${selected.y ?? ""}" placeholder="auto" />
          </label>
          <button type="submit" class="btn primary">Save Position</button>
        </form>`;
}

function sceneRecallBox(selected, palaceId) {
    return html`
        <div class="mp-reveal-box">
          <div class="mp-fact-text"><b>Fact:</b> ${selected.fact}</div>
          <span class="mp-rating-prompt">How well did you recall this?</span>
          <div class="mp-recall-actions" role="group" aria-label="Rate recall">
            <button type="button" class="btn" data-mps-q="1" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}">Blanked</button>
            <button type="button" class="btn" data-mps-q="3" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}">Hard</button>
            <button type="button" class="btn" data-mps-q="4" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}">Good</button>
            <button type="button" class="btn primary" data-mps-q="5" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}">Vivid</button>
          </div>
        </div>`;
}

function sceneInspector(selected, today, palaceId, roomProps = [], stepInfo = null) {
    if (!selected) {
        return html`<div class="mp-scene-inspector mp-empty-hint">Tap a glowing pin inside the room to practice recall.</div>`;
    }
    const vs = sceneUi();
    const isRevealed = vs.revealedId === selected.id;
    const isDue = !selected.nextReview || selected.nextReview <= today;
    const swipeAttrs = stepInfo && stepInfo.total > 1
        ? ` data-mps-swipe data-mps-prev="${stepInfo.prevId}" data-mps-next="${stepInfo.nextId}"`
        : "";
    return html`
      <div class="mp-scene-inspector"${swipeAttrs}>
        <div class="mp-inspector-meta">
          <div class="mp-badge-row">
            <span class="los-badge">${selected.roomName}</span>
            ${selected.knowledgeId ? html`<span class="los-badge los-badge-active">Linked</span>` : ""}
            ${isDue ? html`<span class="los-badge los-badge-warn">Due</span>` : ""}
            ${stepInfo && stepInfo.total > 1 ? html`<span class="meta mp-step-count">${stepInfo.index + 1}/${stepInfo.total}</span>` : ""}
          </div>
          <div class="mp-inspector-title">${selected.anchor}</div>
          ${selected.cue ? html`<p class="muted mp-cue">${selected.cue}</p>` : ""}
        </div>
        <div class="mp-inspector-actions">
          ${stepInfo && stepInfo.total > 1 ? html`
            <span class="mp-stepper" role="group" aria-label="Step pins">
              <button type="button" class="nb" aria-label="Previous pin" data-mps-pick="${stepInfo.prevId}">‹</button>
              <button type="button" class="nb" aria-label="Next pin" data-mps-pick="${stepInfo.nextId}">›</button>
            </span>` : html`<span></span>`}
          <div class="mp-controls">
            <button type="button" class="nb" data-mps-toggle="pinEdit" aria-expanded="${String(Boolean(vs.showPinEdit))}">${vs.showPinEdit ? "Hide position" : "Position"}</button>
            ${!isRevealed ? html`<button type="button" class="btn primary" data-mps-reveal="${selected.id}">Reveal Fact</button>` : ""}
          </div>
        </div>
        ${isRevealed ? sceneRecallBox(selected, palaceId) : ""}
        ${vs.showPinEdit ? scenePinForm(selected, palaceId, roomProps) : ""}
      </div>`;
}

function scenePropPosForm(activePalace, selectedProp) {
    if (!selectedProp) { return ""; }
    return html`
      <form id="mps-prop-pos-form" class="mp-prop-editor" data-mps-prop-p="${activePalace.id}" data-mps-prop-r="${selectedProp.roomId}" data-mps-prop-id="${selectedProp.id}">
        <small class="meta"><b>${selectedProp.label}</b> (${selectedProp.roomName})</small>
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
    const hasPhoto = Boolean(activePalace.backdropDataUrl);
    return html`
      <div class="mp-decorate-panel">
        <div class="mp-prop-bar">
          <small class="meta">Room photo (stays on this device):</small>
          <label class="mp-prop-chip mp-photo-upload">
            ${hasPhoto ? "Replace photo" : "Upload photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" data-mps-photo-input="${activePalace.id}" hidden>
          </label>
          ${hasPhoto ? html`<button type="button" class="mp-prop-chip" data-mps-photo-clear="${activePalace.id}">Remove photo</button>` : ""}
        </div>
        <div class="mp-prop-bar">
          <small class="meta">Add furniture to <b>${targetRoom.name}</b>:</small>
          ${PROP_PALETTE.map(p => html`
          <button type="button" class="mp-prop-chip" data-mps-add-prop="${p.kind}" data-mps-prop-p="${activePalace.id}" data-mps-prop-r="${targetRoom.id}">+ ${p.label}</button>`)}
        </div>
        ${activeProps.length ? html`
        <div class="mp-prop-bar">
          <small class="meta">Placed furniture (drag on the map to move):</small>
          ${activeProps.map(prop => html`
          <span class="mp-chip-pair">
            <button type="button" class="mp-prop-chip${selectedProp?.id === prop.id ? " on" : ""}" data-mps-sel-prop="${prop.id}">${prop.label}</button>
            <button type="button" class="mp-prop-chip" aria-label="Remove ${prop.label}" data-mps-rm-prop="${prop.id}" data-mps-prop-p="${activePalace.id}" data-mps-prop-r="${prop.roomId}">×</button>
          </span>`)}
        </div>` : ""}
        ${scenePropPosForm(activePalace, selectedProp)}
      </div>`;
}

function sceneRoomTabs(rooms, activeRoomFilter) {
    if (!rooms.length) { return ""; }
    return html`
      <div class="mp-scene-rooms" role="tablist" aria-label="Scene room filter">
        <button type="button" role="tab" aria-selected="${String(activeRoomFilter === "all")}" class="mp-room-tab${activeRoomFilter === "all" ? " on" : ""}" data-mps-room="all">All</button>
        ${rooms.map(r => html`
        <button type="button" role="tab" aria-selected="${String(activeRoomFilter === r.id)}" class="mp-room-tab${activeRoomFilter === r.id ? " on" : ""}" data-mps-room="${r.id}">${r.name} <span class="mp-tab-count">${(r.loci || []).length}</span></button>`)}
      </div>`;
}

function pinLabelPill(text, x, y) {
    const short = String(text || "").trim().slice(0, 18);
    const label = short.length < String(text || "").trim().length ? `${short}…` : short;
    const w = Math.max(54, Math.min(138, label.length * 6.4 + 18));
    const lx = clampCoord(x, Math.round(w / 2) + 8, SCENE_W - Math.round(w / 2) - 8);
    const ly = y < 126 ? y + 32 : y - 34;
    return html`
        <g class="mp-pin-label" pointer-events="none">
          <rect class="mp-pin-label-bg" x="${lx - w / 2}" y="${ly - 11}" width="${w}" height="22" rx="11" />
          <text class="mp-pin-label-txt" x="${lx}" y="${ly + 4}" text-anchor="middle">${label}</text>
        </g>`;
}

function sceneHotspotPin({ locus, x, y }, idx, today, activeId) {
    const isDue = !locus.nextReview || locus.nextReview <= today;
    const isMastered = (locus.reps || 0) >= 3;
    const isSelected = locus.id === activeId;
    const statusCls = isDue ? " mp-hotspot-due" : isMastered ? " mp-hotspot-mastered" : "";
    const cls = `mp-hotspot${statusCls}${isSelected ? " mp-hotspot-active" : ""}`;
    return html`
        <g class="${cls}" role="button" tabindex="0" aria-label="Stop ${idx + 1}: ${locus.anchor}" data-mps-pick="${locus.id}">
          <circle class="mp-hotspot-ring" cx="${x}" cy="${y}" r="21" />
          <circle class="mp-hotspot-dot" cx="${x}" cy="${y}" r="10" />
          <text class="mp-pin-num" x="${x}" y="${y + 3.5}" text-anchor="middle">${idx + 1}</text>
        </g>`;
}

function sceneLegend(count, totalCount = count) {
    if (!count) { return ""; }
    return html`
        <div class="mp-legend" aria-label="Pin status legend">
          <span class="mp-legend-item"><span class="mp-legend-dot" style="--c:var(--amber)"></span>Due</span>
          <span class="mp-legend-item"><span class="mp-legend-dot" style="--c:var(--indigo)"></span>Learning</span>
          <span class="mp-legend-item"><span class="mp-legend-dot" style="--c:var(--emerald)"></span>Mastered</span>
          ${totalCount > count ? html`<span class="meta">Showing ${count} of ${totalCount} pins</span>` : ""}
        </div>`;
}

function buildStepInfo(visibleLoci, activeId) {
    const selIdx = visibleLoci.findIndex(l => l.id === activeId);
    if (visibleLoci.length <= 1 || selIdx < 0) { return null; }
    return {
        index: selIdx,
        total: visibleLoci.length,
        prevId: visibleLoci[(selIdx - 1 + visibleLoci.length) % visibleLoci.length].id,
        nextId: visibleLoci[(selIdx + 1) % visibleLoci.length].id,
    };
}

function readPalacePrefs() {
    const p = state.settings?.palacePrefs || {};
    return {
        showRoutePath: p.showRoutePath !== false,
        showLegend: p.showLegend !== false,
    };
}

function resolveSceneState(activePalace, allLoci) {
    const vs = sceneUi();
    const rooms = activePalace.rooms || [];
    const activeRoomFilter = rooms.some(r => r.id === vs.roomFilter) ? vs.roomFilter : "all";
    const visibleLoci = activeRoomFilter === "all" ? allLoci : allLoci.filter(l => l.roomId === activeRoomFilter);
    const activeProps = (activeRoomFilter === "all" ? rooms : rooms.filter(r => r.id === activeRoomFilter))
        .flatMap(r => (r.props || []).map(p => ({ ...p, roomId: r.id, roomName: r.name })));
    const targetRoom = activeRoomFilter === "all" ? rooms[0] : rooms.find(r => r.id === activeRoomFilter);
    const selectedProp = activeProps.find(p => p.id === vs.selectedPropId) || null;
    const themeKey = normalizeTheme(activePalace.theme);
    const hotspots = assignHotspots(visibleLoci, themeKey, new Map(activeProps.map(p => [p.id, p])));
    const highlightedId = getViewState("palace", { highlightLocusId: null }).highlightLocusId;
    const activeId = vs.selectedLocusId || highlightedId || (visibleLoci[0]?.id ?? null);
    const activeHotspot = hotspots.find(h => h.locus.id === activeId) || null;
    const selected = activeHotspot ? activeHotspot.locus : (visibleLoci.find(l => l.id === activeId) || null);
    const selectedRoomProps = selected ? activeProps.filter(p => p.roomId === selected.roomId) : [];
    return { vs, rooms, activeRoomFilter, visibleLoci, activeProps, targetRoom, selectedProp, themeKey, hotspots, activeId, activeHotspot, selected, selectedRoomProps };
}

export function palaceSceneCard(activePalace, allLoci, today) {
    if (!activePalace) { return ""; }
    const {
        vs, rooms, activeRoomFilter, visibleLoci, activeProps, targetRoom,
        selectedProp, themeKey, hotspots, activeId, activeHotspot, selected, selectedRoomProps,
    } = resolveSceneState(activePalace, allLoci);
    const creator = activePalace.attribution?.creatorName;
    const { showRoutePath, showLegend } = readPalacePrefs();
    return html`
    <div class="los-card mp-scene-wrap" aria-label="Interactive Memory Palace Scene">
      <div class="mp-head">
        <div>
          <h3>Room Map</h3>
          <p class="muted mp-subtitle">Tap a numbered pin to preview its cue and test your memory.</p>
        </div>
        ${targetRoom ? html`<button type="button" class="nb${vs.showDecorate ? " on" : ""}" data-mps-toggle="decorate" aria-pressed="${String(Boolean(vs.showDecorate))}">${vs.showDecorate ? "Done" : "Decorate Room"}</button>` : ""}
      </div>
      <div class="mp-scene-toolbar">
        ${sceneRoomTabs(rooms, activeRoomFilter)}
      </div>

      <div class="mp-scene-frame">
        <svg class="mp-scene-svg" viewBox="0 0 ${SCENE_W} ${SCENE_H}" role="img" aria-label="${activePalace.name} interactive portrait scene">
          ${activePalace.backdropDataUrl ? html`
            <image href="${activePalace.backdropDataUrl}" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}" preserveAspectRatio="xMidYMid slice" />
            <rect class="mp-backdrop-scrim" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}" />
          ` : sceneBackdrop(themeKey)}
          ${activeProps.map(prop => renderPropGraphic(prop, activePalace.id, selectedProp?.id || null))}
          ${showRoutePath && hotspots.length > 1 ? html`<polyline class="mp-route-line" points="${hotspots.map(h => `${h.x},${h.y}`).join(" ")}" />` : ""}
          ${hotspots.map((h, i) => sceneHotspotPin(h, i, today, activeId))}
          ${activeHotspot ? pinLabelPill(activeHotspot.locus.anchor, activeHotspot.x, activeHotspot.y) : ""}
          <text class="mp-watermark" x="${SCENE_W - 14}" y="${SCENE_H - 12}" text-anchor="end">${creator ? `${creator} · Life OS` : "Life OS"}</text>
        </svg>
        ${creator ? html`<span class="mp-creator-badge mp-scene-credit">By ${creator}</span>` : ""}
      </div>

      ${showLegend ? sceneLegend(hotspots.length, visibleLoci.length) : ""}
      ${vs.showDecorate ? sceneDecorateBar(activePalace, targetRoom, activeProps, selectedProp) : ""}
      ${sceneInspector(selected, today, activePalace.id, selectedRoomProps, buildStepInfo(visibleLoci, activeId))}
      ${scienceNote("methodOfLoci", { label: "Why spatial rooms work", compact: true })}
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
    const width = vb?.width || SCENE_W;
    const height = vb?.height || SCENE_H;
    return {
        x: ((clientX - rect.left) / (rect.width || 1)) * width,
        y: ((clientY - rect.top) / (rect.height || 1)) * height,
    };
}

let propDrag = null;

if (typeof document !== "undefined") {
    document.addEventListener("pointerdown", e => {
        if (e.button !== 0 && e.pointerType === "mouse") { return; }
        const el = e.target?.closest?.("[data-mps-prop]");
        if (!el) { return; }
        const svg = el.closest("svg");
        if (!svg) { return; }
        const origSceneX = Number(el.dataset.mpsSceneX);
        const origSceneY = Number(el.dataset.mpsSceneY);
        const origDomX = Number(el.dataset.mpsPropX);
        const origDomY = Number(el.dataset.mpsPropY);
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
            origSceneX,
            origSceneY,
            origDomX,
            origDomY,
            curDomX: origDomX,
            curDomY: origDomY,
            moved: false,
        };
        el.classList.add("mp-prop-dragging");
        el.setPointerCapture?.(e.pointerId);
        e.preventDefault();
    });

    document.addEventListener("pointermove", e => {
        if (!propDrag || e.pointerId !== propDrag.pointerId) { return; }
        const pt = clientToSvgPoint(propDrag.svg, e.clientX, e.clientY);
        const nextSceneX = clampCoord(propDrag.origSceneX + (pt.x - propDrag.startX), SCENE_STAGE.minX, SCENE_STAGE.maxX);
        const nextSceneY = clampCoord(propDrag.origSceneY + (pt.y - propDrag.startY), SCENE_STAGE.minY, SCENE_STAGE.maxY);
        const dom = sceneToDomain(nextSceneX, nextSceneY);
        propDrag.curDomX = dom.x;
        propDrag.curDomY = dom.y;
        const dx = nextSceneX - propDrag.origSceneX;
        const dy = nextSceneY - propDrag.origSceneY;
        if (dx !== 0 || dy !== 0) { propDrag.moved = true; }
        if (propDrag.inner) {
            propDrag.inner.setAttribute("transform", `translate(${dx},${dy})`);
        }
        const form = document.getElementById("mps-prop-pos-form");
        if (form && form.dataset.mpsPropId === propDrag.propId) {
            const xInput = document.getElementById("mps-prop-x");
            const yInput = document.getElementById("mps-prop-y");
            if (xInput) { xInput.value = String(dom.x); }
            if (yInput) { yInput.value = String(dom.y); }
        }
    });

    const finishPropDrag = async e => {
        if (!propDrag || e.pointerId !== propDrag.pointerId) { return; }
        const drag = propDrag;
        propDrag = null;
        drag.el.classList.remove("mp-prop-dragging");
        try { drag.el.releasePointerCapture?.(e.pointerId); } catch { /* noop */ }
        sceneUi().selectedPropId = drag.propId;
        if (drag.moved && (drag.curDomX !== drag.origDomX || drag.curDomY !== drag.origDomY)) {
            const res = await dispatch("palace/updateProp", {
                palaceId: drag.palaceId,
                roomId: drag.roomId,
                propId: drag.propId,
                x: drag.curDomX,
                y: drag.curDomY,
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
        const pickEl = e.target?.closest?.("[data-mps-pick]");
        if (pickEl && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            const vs = sceneUi();
            vs.selectedLocusId = pickEl.dataset.mpsPick || null;
            vs.revealedId = null;
            vs.showPinEdit = false;
            render();
            return;
        }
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
        const nextX = clampCoord(Number(el.dataset.mpsPropX) + dx, PROP_BOUNDS.minX, PROP_BOUNDS.maxX);
        const nextY = clampCoord(Number(el.dataset.mpsPropY) + dy, PROP_BOUNDS.minY, PROP_BOUNDS.maxY);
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

onAction("data-mps-toggle", el => {
    const vs = sceneUi();
    const key = el.dataset.mpsToggle;
    if (key === "decorate") { vs.showDecorate = !vs.showDecorate; }
    if (key === "pinEdit") { vs.showPinEdit = !vs.showPinEdit; }
    render();
});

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
        sceneUi().showPinEdit = false;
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

function pickScenePin(locusId) {
    const vs = sceneUi();
    vs.selectedLocusId = locusId || null;
    vs.revealedId = null;
    vs.showPinEdit = false;
    render();
}

onSwipe("[data-mps-swipe]", {
    onLeft: el => { if (el.dataset.mpsNext) { pickScenePin(el.dataset.mpsNext); } },
    onRight: el => { if (el.dataset.mpsPrev) { pickScenePin(el.dataset.mpsPrev); } },
});

onAction("data-mps-pick", el => {
    pickScenePin(el.dataset.mpsPick);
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
        toast(res.companionNote ? `Recall logged · ${res.companionNote}` : "Recall logged inside scene.", false, { tone: "ok" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

function compressPhotoFile(file, maxDim = 720, quality = 0.78) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Unsupported image format."));
            img.onload = () => {
                const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                const w = Math.max(1, Math.round((img.width || 1) * scale));
                const h = Math.max(1, Math.round((img.height || 1) * scale));
                const canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext("2d");
                if (!ctx) { reject(new Error("Canvas unavailable.")); return; }
                ctx.drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
    });
}

if (typeof document !== "undefined" && !document.documentElement.dataset.mpsPhotoBound) {
    document.documentElement.dataset.mpsPhotoBound = "1";
    document.addEventListener("change", async e => {
        const input = e.target;
        const palaceId = input?.dataset?.mpsPhotoInput;
        const file = input?.files?.[0];
        if (!palaceId || !file) { return; }
        try {
            const backdropDataUrl = await compressPhotoFile(file);
            const res = await dispatch("palace/updateMeta", { palaceId, backdropDataUrl });
            if (res?.ok) {
                toast("Room photo saved on this device.", false, { tone: "ok" });
                render();
            } else if (res?.error) {
                toast(res.error, false, { tone: "err" });
            }
        } catch (err) {
            toast(err?.message || "Could not process photo.", false, { tone: "err" });
        } finally {
            input.value = "";
        }
    });
}

onAction("data-mps-photo-clear", async el => {
    const res = await dispatch("palace/updateMeta", { palaceId: el.dataset.mpsPhotoClear, backdropDataUrl: null });
    if (res?.ok) {
        toast("Room photo removed.", false, { tone: "info" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});
