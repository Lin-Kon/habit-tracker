import { TEMPLATE_STYLES, getSvgTemplateById } from "#domain/palace-template-catalog.js";
import { state } from "#domain/state.js";
import { html } from "#ui/kit/template.js";

/* palace-scene-art.js: Pure SVG backdrop artwork, prop catalog, and auto-slot layout presets
   for the portrait 360x450 Memory Palace interactive room scenes. */

export const PROP_PALETTE = [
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
export const PROP_SLOTS = {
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

function homeBackdrop() {
    return html`
      <rect x="0" y="0" width="360" height="450" fill="var(--bg)" />
      <!-- Ceiling & crown molding -->
      <rect x="0" y="0" width="360" height="58" fill="color-mix(in srgb, var(--indigo) 6%, var(--card))" />
      <line x1="0" y1="58" x2="360" y2="58" stroke="var(--line)" stroke-width="1.5" />
      <!-- Soft hanging pendant lamp -->
      <line x1="180" y1="0" x2="180" y2="78" stroke="var(--line)" stroke-width="2" />
      <path d="M150,104 Q180,72 210,104 Z" fill="color-mix(in srgb, var(--amber) 48%, var(--card))" stroke="var(--amber)" stroke-width="1.5" />
      <circle cx="180" cy="108" r="24" fill="color-mix(in srgb, var(--amber) 10%, transparent)" />
      <!-- Wall wainscot & floor -->
      <rect x="0" y="316" width="360" height="134" fill="color-mix(in srgb, var(--amber) 13%, var(--card))" />
      <line x1="0" y1="316" x2="360" y2="316" stroke="var(--line)" stroke-width="1.5" />
      <line x1="0" y1="358" x2="360" y2="358" stroke="color-mix(in srgb, var(--line) 45%, transparent)" />
      <line x1="0" y1="402" x2="360" y2="402" stroke="color-mix(in srgb, var(--line) 45%, transparent)" />
      <!-- Tall arched portrait window -->
      <g>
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
      <rect x="299" y="153" width="9" height="25" rx="1.5" fill="var(--amber)" />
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
      <path d="M148,256 L160,232 L176,232 L184,256 Z" fill="var(--emerald)" />
      <!-- Steaming kettle on desk corner -->
      <rect x="196" y="238" width="22" height="18" rx="6" fill="var(--indigo)" />
      <path d="M204,234 Q200,224 206,216" fill="none" stroke="var(--mute)" stroke-width="1.8" />
      <path d="M212,234 Q216,223 210,214" fill="none" stroke="var(--mute)" stroke-width="1.8" />
      <!-- Woven floor rug -->
      <ellipse cx="180" cy="384" rx="112" ry="30" fill="color-mix(in srgb, var(--indigo) 12%, var(--card))" stroke="color-mix(in srgb, var(--indigo) 35%, var(--line))" stroke-width="1.5" />
      <ellipse cx="180" cy="384" rx="78" ry="19" fill="none" stroke="color-mix(in srgb, var(--amber) 35%, var(--line))" stroke-width="1" stroke-dasharray="6 4" />`;
}

function childhoodBackdrop() {
    return html`
      <rect x="0" y="0" width="360" height="450" fill="color-mix(in srgb, var(--amber) 9%, var(--bg))" />
      <circle cx="282" cy="82" r="30" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" />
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
      <circle cx="192" cy="212" r="8" fill="var(--amber)" />
      <!-- Mango tree -->
      <rect x="64" y="236" width="20" height="98" rx="5" fill="color-mix(in srgb, var(--amber) 45%, var(--line))" />
      <g>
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
      <rect x="116" y="74" width="128" height="114" rx="10" fill="color-mix(in srgb, var(--amber) 22%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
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
      <path d="M84,234 Q78,220 86,208" fill="none" stroke="var(--mute)" stroke-width="1.8" />
      <rect x="142" y="256" width="186" height="62" rx="3" fill="color-mix(in srgb, var(--emerald) 16%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="176" y="230" width="28" height="26" rx="8" fill="var(--amber)" />
      <path d="M190,224 Q184,210 192,198" fill="none" stroke="var(--mute)" stroke-width="1.8" />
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
      <circle cx="180" cy="128" r="52" fill="color-mix(in srgb, var(--pink) 16%, var(--card))" stroke="var(--indigo)" stroke-width="2" />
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
      <rect x="85" y="154" width="11" height="30" rx="1.5" fill="var(--amber)" />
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
      <ellipse cx="180" cy="368" rx="64" ry="18" fill="none" stroke="var(--card)" stroke-width="1.5" />
      <!-- Lush ferns -->
      <g>
        <path d="M90,320 Q72,262 96,210 Q118,262 90,320 Z" fill="var(--emerald)" />
        <path d="M90,320 Q52,282 54,238 Q86,268 90,320 Z" fill="var(--moss)" />
        <path d="M90,320 Q128,282 126,238 Q96,268 90,320 Z" fill="var(--moss)" />
      </g>
      <!-- Brass astrolabe -->
      <g>
        <circle cx="248" cy="186" r="36" fill="none" stroke="var(--amber)" stroke-width="2.2" />
        <ellipse cx="248" cy="186" rx="36" ry="14" fill="none" stroke="var(--amber)" stroke-width="1.6" />
        <circle cx="248" cy="186" r="5" fill="var(--amber)" />
      </g>`;
}

function observatoryBackdrop() {
    return html`
      <rect x="0" y="0" width="360" height="450" fill="color-mix(in srgb, var(--indigo) 12%, var(--bg))" />
      <path d="M18,328 Q180,-20 342,328 Z" fill="color-mix(in srgb, var(--indigo) 16%, var(--card))" stroke="var(--indigo)" stroke-width="1.5" />
      <circle cx="88" cy="108" r="3" fill="var(--amber)" />
      <circle cx="144" cy="72" r="3.2" fill="var(--amber)" />
      <circle cx="238" cy="84" r="2.8" fill="var(--pink)" />
      <circle cx="278" cy="134" r="2.6" fill="var(--amber)" />
      <g>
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

export function sceneBackdrop(themeKey) {
    if (themeKey === "childhood") { return childhoodBackdrop(); }
    if (themeKey === "kitchen") { return kitchenBackdrop(); }
    if (themeKey === "library") { return libraryBackdrop(); }
    if (themeKey === "nature") { return natureBackdrop(); }
    if (themeKey === "observatory") { return observatoryBackdrop(); }
    return homeBackdrop();
}

export const PROP_RENDERERS = {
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
    clock: (x, y) => html`<g transform="translate(${x},${y})">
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
      <path d="M0,4 Q-10,-8 -6,-16 Q2,-6 0,4 Z" fill="var(--emerald)" />
      <path d="M0,4 Q10,-8 6,-16 Q-2,-6 0,4 Z" fill="var(--moss)" />
    </g>`,
    lamp: (x, y) => html`<g transform="translate(${x},${y})">
      <polygon points="-10,-12 10,-12 6,-22 -6,-22" fill="var(--amber)" />
      <line x1="0" y1="-12" x2="0" y2="12" stroke="var(--line)" stroke-width="2" />
      <line x1="-8" y1="12" x2="8" y2="12" stroke="var(--line)" stroke-width="2.5" />
    </g>`,
    kettle: (x, y) => html`<g transform="translate(${x - 10},${y - 8})">
      <rect width="20" height="14" rx="6" fill="var(--indigo)" />
      <path d="M8,-2 Q6,-9 11,-14" fill="none" stroke="var(--mute)" stroke-width="1.5" />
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
    skylight: (x, y) => html`<g transform="translate(${x - 16},${y - 11})">
      <polygon points="4,0 28,0 32,20 0,20" fill="color-mix(in srgb, var(--indigo) 18%, var(--card))" stroke="var(--indigo)" stroke-width="1.5" />
      <line x1="16" y1="0" x2="16" y2="20" stroke="var(--indigo)" stroke-width="1.2" />
      <line x1="2" y1="10" x2="30" y2="10" stroke="var(--indigo)" stroke-width="1.2" />
    </g>`,
};

export function propInnerGraphic(prop, pt) {
    const draw = PROP_RENDERERS[prop.kind];
    return draw ? draw(pt.x, pt.y) : html`<circle cx="${pt.x}" cy="${pt.y}" r="9" fill="var(--indigo)" />`;
}

const GRID_CELL_DRAW = {
    bookshelf: (cx, cy, cw, ch, r, c, p, _a, tr, tone) => {
        const bh = ch * (0.62 + ((r * 3 + c * 5) % 4) * 0.08);
        return html`
          <rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" rx="3" fill="color-mix(in srgb, ${p} 10%, var(--card))" stroke="${tr}" stroke-width="0.9" />
          <rect x="${(cx + 4).toFixed(1)}" y="${(cy + ch - bh).toFixed(1)}" width="${Math.max(8, cw * 0.42).toFixed(1)}" height="${(bh - 2).toFixed(1)}" rx="1.5" fill="color-mix(in srgb, ${tone} 56%, var(--card))" />`;
    },
    cabinet: (cx, cy, cw, ch, _r, _c, p, _a, tr, tone) => html`
      <rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" rx="4" fill="color-mix(in srgb, ${tone} 20%, var(--card))" stroke="${tr}" stroke-width="1.2" />
      <rect x="${(cx + cw * 0.34).toFixed(1)}" y="${(cy + ch * 0.44).toFixed(1)}" width="${(cw * 0.32).toFixed(1)}" height="5" rx="2" fill="${p}" />`,
    kitchen: (cx, cy, cw, ch, _r, _c, _p, _a, tr, tone) => html`
      <rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" rx="4" fill="var(--bg)" stroke="${tr}" stroke-width="0.9" />
      <rect x="${(cx + cw * 0.22).toFixed(1)}" y="${(cy + ch * 0.28).toFixed(1)}" width="${(cw * 0.56).toFixed(1)}" height="${(ch * 0.62).toFixed(1)}" rx="6" fill="color-mix(in srgb, ${tone} 52%, var(--card))" />
      <rect x="${(cx + cw * 0.34).toFixed(1)}" y="${(cy + ch * 0.16).toFixed(1)}" width="${(cw * 0.32).toFixed(1)}" height="${(ch * 0.14).toFixed(1)}" rx="2" fill="${tr}" />`,
    lab: (cx, cy, cw, ch, _r, _c, _p, _a, tr, tone) => html`
      <rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" rx="4" fill="var(--card)" stroke="${tr}" stroke-width="1" />
      <circle cx="${(cx + cw / 2).toFixed(1)}" cy="${(cy + ch / 2).toFixed(1)}" r="${Math.min(cw, ch) * 0.28}" fill="color-mix(in srgb, ${tone} 46%, var(--card))" stroke="${tone}" stroke-width="1.2" />`,
};

function renderGridCell(arch, cx, cy, cellW, cellH, r, c, p, a, tr) {
    const tone = (r + c) % 2 === 0 ? p : a;
    const draw = GRID_CELL_DRAW[arch] || GRID_CELL_DRAW.lab;
    return draw(cx, cy, cellW, cellH, r, c, p, a, tr, tone);
}

function renderGridTemplateSvg(arch, template, bg, sty, rows, cols) {
    const gap = 8;
    const cellW = (300 - gap * (cols + 1)) / cols;
    const cellH = (356 - gap * (rows + 1)) / rows;
    const cells = [];
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            cells.push(renderGridCell(arch, 30 + gap + c * (cellW + gap), 52 + gap + r * (cellH + gap), cellW, cellH, r, c, sty.primary, sty.accent, sty.trim));
        }
    }
    return html`${bg}<rect x="24" y="46" width="312" height="368" rx="10" fill="color-mix(in srgb, ${sty.primary} 18%, var(--card))" stroke="${sty.trim}" stroke-width="2.4" />${cells}<text x="180" y="32" class="mp-closeup-lbl" text-anchor="middle">${template.shortName || template.name}</text>`;
}

function renderDeskTemplateSvg(template, bg, sty, cols) {
    const { primary: p, accent: a, trim: tr } = sty;
    const drawers = Array.from({ length: cols }, (_, c) => {
        const dw = 268 / cols - 6;
        const dx = 46 + c * (268 / cols) + 3;
        return html`<rect x="${dx.toFixed(1)}" y="218" width="${dw.toFixed(1)}" height="54" rx="4" fill="color-mix(in srgb, ${c % 2 ? a : p} 22%, var(--card))" stroke="${tr}" stroke-width="1.4" />
    <line x1="${(dx + dw * 0.32).toFixed(1)}" y1="245" x2="${(dx + dw * 0.68).toFixed(1)}" y2="245" stroke="${p}" stroke-width="4" stroke-linecap="round" />`;
    });
    return html`${bg}<rect x="28" y="182" width="304" height="28" rx="6" fill="color-mix(in srgb, ${p} 42%, var(--card))" stroke="${tr}" stroke-width="2" />
    <rect x="44" y="210" width="16" height="186" rx="4" fill="color-mix(in srgb, ${p} 28%, var(--card))" stroke="${tr}" stroke-width="1.6" />
    <rect x="300" y="210" width="16" height="186" rx="4" fill="color-mix(in srgb, ${p} 28%, var(--card))" stroke="${tr}" stroke-width="1.6" />${drawers}<polygon points="74,116 116,116 126,154 64,154" fill="color-mix(in srgb, ${a} 56%, var(--card))" stroke="${a}" stroke-width="1.6" />
    <line x1="95" y1="154" x2="95" y2="182" stroke="${tr}" stroke-width="3" />
    <rect x="190" y="144" width="96" height="38" rx="4" fill="var(--card)" stroke="${tr}" stroke-width="1.6" />
    <line x1="204" y1="158" x2="270" y2="158" stroke="${p}" stroke-width="2" />
    <line x1="204" y1="168" x2="254" y2="168" stroke="${tr}" stroke-width="1.6" />
    <text x="180" y="36" class="mp-closeup-lbl" text-anchor="middle">${template.shortName || template.name}</text>`;
}

function renderBedTemplateSvg(template, bg, sty) {
    const { primary: p, accent: a, trim: tr } = sty;
    return html`${bg}<rect x="36" y="76" width="288" height="308" rx="16" fill="color-mix(in srgb, ${p} 20%, var(--card))" stroke="${tr}" stroke-width="2.4" />
    <rect x="36" y="76" width="288" height="58" rx="12" fill="color-mix(in srgb, ${p} 42%, var(--card))" stroke="${tr}" stroke-width="2" />
    <rect x="58" y="148" width="108" height="62" rx="14" fill="var(--card)" stroke="${tr}" stroke-width="1.6" />
    <rect x="194" y="148" width="108" height="62" rx="14" fill="var(--card)" stroke="${tr}" stroke-width="1.6" />
    <rect x="44" y="226" width="272" height="150" rx="12" fill="color-mix(in srgb, ${a} 32%, var(--card))" stroke="${a}" stroke-width="1.8" />
    <line x1="44" y1="264" x2="316" y2="264" stroke="color-mix(in srgb, var(--card) 70%, ${a})" stroke-width="4" />
    <text x="180" y="36" class="mp-closeup-lbl" text-anchor="middle">${template.shortName || template.name}</text>`;
}

function renderWallTemplateSvg(template, bg, sty, rows, cols) {
    const { primary: p, accent: a, trim: tr } = sty;
    const gap = 12;
    const cw = (296 - gap * (cols + 1)) / cols;
    const ch = (250 - gap * (rows + 1)) / rows;
    const frames = [];
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const fx = 32 + gap + c * (cw + gap);
            const fy = 86 + gap + r * (ch + gap);
            frames.push(html`<rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" rx="5" fill="var(--card)" stroke="${(r + c) % 2 ? a : p}" stroke-width="2" />
    <circle cx="${(fx + cw / 2).toFixed(1)}" cy="${(fy + 8).toFixed(1)}" r="3.5" fill="${a}" />`);
        }
    }
    return html`${bg}<rect x="24" y="76" width="312" height="272" rx="10" fill="color-mix(in srgb, ${p} 18%, var(--card))" stroke="${tr}" stroke-width="2.5" />${frames}<text x="180" y="36" class="mp-closeup-lbl" text-anchor="middle">${template.shortName || template.name}</text>`;
}

const TEMPLATE_GRID_ARCHETYPES = new Set(["bookshelf", "cabinet", "kitchen", "lab"]);
const TEMPLATE_FALLBACK_MAP = {
    chair: t => ({ kind: "chair", variant: t.layout === "modern" ? "modern" : "tufted" }),
    music: t => ({ kind: t.layout === "dial" ? "radio" : "piano" }),
    lighting: t => ({ kind: t.layout === "frame" ? "skylight" : "lamp" }),
    nature: () => ({ kind: "plant" }),
    decor: t => ({ kind: t.layout === "bordered" ? "photo" : "rug" }),
};

export function renderTemplateSvg(template) {
    if (!template) { return ""; }
    const sty = TEMPLATE_STYLES.find(s => s.id === template.style) || TEMPLATE_STYLES[0];
    const rows = Math.max(1, Math.min(6, Number(template.rows) || 3));
    const cols = Math.max(1, Math.min(7, Number(template.cols) || 4));
    const bg = html`<rect x="0" y="0" width="360" height="450" fill="color-mix(in srgb, ${sty.primary} 6%, var(--bg))" />`;
    const arch = String(template.archetype || template.category || "bookshelf").toLowerCase();

    if (TEMPLATE_GRID_ARCHETYPES.has(arch)) { return renderGridTemplateSvg(arch, template, bg, sty, rows, cols); }
    if (arch === "desk") { return renderDeskTemplateSvg(template, bg, sty, cols); }
    if (arch === "bed") { return renderBedTemplateSvg(template, bg, sty); }
    if (arch === "wall") { return renderWallTemplateSvg(template, bg, sty, rows, cols); }
    const fallback = TEMPLATE_FALLBACK_MAP[arch];
    return propCloseupBackdrop({ ...(fallback ? fallback(template) : { kind: "photo" }), label: template.shortName });
}

function bookshelfFloatingSvg(frameBg) {
    return html`
      ${frameBg}
      <line x1="0" y1="150" x2="360" y2="150" stroke="color-mix(in srgb, var(--line) 35%, transparent)" />
      <line x1="0" y1="300" x2="360" y2="300" stroke="color-mix(in srgb, var(--line) 35%, transparent)" />
      <rect x="28" y="130" width="220" height="14" rx="4" fill="color-mix(in srgb, var(--amber) 42%, var(--card))" stroke="var(--line)" stroke-width="1.6" />
      <text x="34" y="122" class="mp-closeup-lbl">Upper Ledge</text>
      <rect x="112" y="246" width="220" height="14" rx="4" fill="color-mix(in srgb, var(--amber) 42%, var(--card))" stroke="var(--line)" stroke-width="1.6" />
      <text x="118" y="238" class="mp-closeup-lbl">Middle Ledge</text>
      <rect x="44" y="362" width="252" height="14" rx="4" fill="color-mix(in srgb, var(--amber) 42%, var(--card))" stroke="var(--line)" stroke-width="1.6" />
      <text x="50" y="354" class="mp-closeup-lbl">Lower Ledge</text>
      <rect x="48" y="72" width="18" height="58" rx="2" fill="color-mix(in srgb, var(--indigo) 58%, var(--card))" />
      <rect x="69" y="84" width="20" height="46" rx="2" fill="color-mix(in srgb, var(--emerald) 55%, var(--card))" />
      <rect x="92" y="76" width="16" height="54" rx="2" fill="color-mix(in srgb, var(--pink) 50%, var(--card))" />
      <rect x="184" y="98" width="28" height="32" rx="4" fill="color-mix(in srgb, var(--amber) 48%, var(--card))" stroke="var(--line)" />
      <path d="M198,98 Q186,74 192,62 Q204,76 198,98 Z" fill="var(--emerald)" />
      <path d="M198,98 Q214,76 212,64 Q202,78 198,98 Z" fill="var(--moss)" />
      <rect x="134" y="190" width="22" height="56" rx="2" fill="color-mix(in srgb, var(--amber) 55%, var(--card))" />
      <rect x="159" y="182" width="20" height="64" rx="2" fill="color-mix(in srgb, var(--indigo) 50%, var(--card))" />
      <rect x="234" y="218" width="76" height="14" rx="2" fill="color-mix(in srgb, var(--pink) 45%, var(--card))" />
      <rect x="242" y="232" width="60" height="14" rx="2" fill="color-mix(in srgb, var(--moss) 50%, var(--card))" />
      <rect x="68" y="302" width="24" height="60" rx="2" fill="color-mix(in srgb, var(--moss) 55%, var(--card))" />
      <rect x="96" y="314" width="18" height="48" rx="2" fill="color-mix(in srgb, var(--indigo) 52%, var(--card))" />
      <circle cx="238" cy="336" r="24" fill="color-mix(in srgb, var(--indigo) 12%, var(--card))" stroke="var(--indigo)" stroke-width="1.6" />`;
}

function bookshelfCornerSvg(frameBg) {
    return html`
      ${frameBg}
      <line x1="180" y1="24" x2="180" y2="430" stroke="var(--line)" stroke-width="2" />
      <polygon points="34,62 178,94 178,402 34,376" fill="color-mix(in srgb, var(--amber) 14%, var(--card))" stroke="var(--line)" stroke-width="2" />
      <polygon points="34,146 178,172 178,182 34,156" fill="color-mix(in srgb, var(--amber) 36%, var(--card))" stroke="var(--line)" />
      <polygon points="34,232 178,252 178,262 34,242" fill="color-mix(in srgb, var(--amber) 36%, var(--card))" stroke="var(--line)" />
      <polygon points="34,316 178,332 178,342 34,326" fill="color-mix(in srgb, var(--amber) 36%, var(--card))" stroke="var(--line)" />
      <polygon points="182,94 326,62 326,376 182,402" fill="color-mix(in srgb, var(--amber) 20%, var(--card))" stroke="var(--line)" stroke-width="2" />
      <polygon points="182,172 326,146 326,156 182,182" fill="color-mix(in srgb, var(--amber) 38%, var(--card))" stroke="var(--line)" />
      <polygon points="182,252 326,232 326,242 182,262" fill="color-mix(in srgb, var(--amber) 38%, var(--card))" stroke="var(--line)" />
      <polygon points="182,332 326,316 326,326 182,342" fill="color-mix(in srgb, var(--amber) 38%, var(--card))" stroke="var(--line)" />
      <text x="50" y="84" class="mp-closeup-lbl">Left Wing</text>
      <text x="242" y="84" class="mp-closeup-lbl">Right Wing</text>
      <rect x="50" y="100" width="18" height="48" rx="2" fill="color-mix(in srgb, var(--indigo) 56%, var(--card))" />
      <rect x="72" y="110" width="16" height="42" rx="2" fill="color-mix(in srgb, var(--emerald) 55%, var(--card))" />
      <rect x="92" y="106" width="20" height="50" rx="2" fill="color-mix(in srgb, var(--pink) 50%, var(--card))" />
      <rect x="54" y="190" width="22" height="48" rx="2" fill="color-mix(in srgb, var(--amber) 55%, var(--card))" />
      <rect x="80" y="186" width="18" height="56" rx="2" fill="color-mix(in srgb, var(--moss) 55%, var(--card))" />
      <rect x="246" y="106" width="18" height="48" rx="2" fill="color-mix(in srgb, var(--pink) 52%, var(--card))" />
      <rect x="268" y="96" width="20" height="54" rx="2" fill="color-mix(in srgb, var(--indigo) 52%, var(--card))" />
      <rect x="292" y="100" width="18" height="48" rx="2" fill="color-mix(in srgb, var(--amber) 55%, var(--card))" />
      <rect x="218" y="200" width="20" height="46" rx="2" fill="color-mix(in srgb, var(--emerald) 54%, var(--card))" />
      <rect x="242" y="190" width="22" height="52" rx="2" fill="color-mix(in srgb, var(--indigo) 48%, var(--card))" />`;
}

function bookshelfCabinetSvg(frameBg) {
    return html`
      ${frameBg}
      <rect x="30" y="48" width="300" height="368" rx="10" fill="color-mix(in srgb, var(--indigo) 10%, var(--card))" stroke="var(--line)" stroke-width="2.5" />
      <rect x="22" y="42" width="316" height="16" rx="4" fill="color-mix(in srgb, var(--amber) 32%, var(--card))" stroke="var(--line)" stroke-width="1.5" />
      <rect x="46" y="74" width="128" height="222" rx="5" fill="color-mix(in srgb, var(--indigo) 8%, var(--bg))" stroke="var(--indigo)" stroke-width="2" />
      <rect x="186" y="74" width="128" height="222" rx="5" fill="color-mix(in srgb, var(--indigo) 8%, var(--bg))" stroke="var(--indigo)" stroke-width="2" />
      <line x1="46" y1="146" x2="174" y2="146" stroke="var(--line)" stroke-width="2" />
      <line x1="46" y1="220" x2="174" y2="220" stroke="var(--line)" stroke-width="2" />
      <line x1="186" y1="146" x2="314" y2="146" stroke="var(--line)" stroke-width="2" />
      <line x1="186" y1="220" x2="314" y2="220" stroke="var(--line)" stroke-width="2" />
      <line x1="62" y1="86" x2="122" y2="162" stroke="color-mix(in srgb, var(--card) 55%, transparent)" stroke-width="6" stroke-linecap="round" />
      <line x1="202" y1="86" x2="262" y2="162" stroke="color-mix(in srgb, var(--card) 55%, transparent)" stroke-width="6" stroke-linecap="round" />
      <circle cx="164" cy="186" r="5" fill="var(--amber)" />
      <circle cx="196" cy="186" r="5" fill="var(--amber)" />
      <rect x="46" y="314" width="128" height="82" rx="5" fill="color-mix(in srgb, var(--amber) 22%, var(--card))" stroke="var(--line)" stroke-width="1.6" />
      <rect x="92" y="348" width="36" height="10" rx="4" fill="var(--amber)" />
      <rect x="186" y="314" width="128" height="82" rx="5" fill="color-mix(in srgb, var(--amber) 22%, var(--card))" stroke="var(--line)" stroke-width="1.6" />
      <rect x="232" y="348" width="36" height="10" rx="4" fill="var(--amber)" />
      <text x="58" y="332" class="mp-closeup-lbl">Drawer A</text>
      <text x="198" y="332" class="mp-closeup-lbl">Drawer B</text>`;
}

function bookshelfClassicSvg(frameBg) {
    return html`
      ${frameBg}
      <rect x="28" y="48" width="304" height="368" rx="8" fill="color-mix(in srgb, var(--amber) 18%, var(--card))" stroke="var(--line)" stroke-width="2.5" />
      <rect x="40" y="60" width="280" height="344" rx="4" fill="color-mix(in srgb, var(--amber) 8%, var(--bg))" stroke="var(--line)" stroke-width="1.2" />
      <rect x="34" y="142" width="292" height="10" rx="2" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" stroke-width="1.2" />
      <rect x="34" y="232" width="292" height="10" rx="2" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" stroke-width="1.2" />
      <rect x="34" y="322" width="292" height="10" rx="2" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" stroke-width="1.2" />
      <text x="50" y="76" class="mp-closeup-lbl">Top Shelf</text>
      <text x="50" y="168" class="mp-closeup-lbl">Shelf 2</text>
      <text x="50" y="258" class="mp-closeup-lbl">Shelf 3</text>
      <text x="50" y="348" class="mp-closeup-lbl">Bottom Shelf</text>
      <rect x="52" y="84" width="22" height="58" rx="2" fill="color-mix(in srgb, var(--indigo) 55%, var(--card))" />
      <rect x="77" y="92" width="18" height="50" rx="2" fill="color-mix(in srgb, var(--emerald) 55%, var(--card))" />
      <rect x="98" y="80" width="24" height="62" rx="2" fill="color-mix(in srgb, var(--pink) 50%, var(--card))" />
      <rect x="125" y="96" width="16" height="46" rx="2" fill="color-mix(in srgb, var(--amber) 60%, var(--card))" />
      <rect x="218" y="88" width="22" height="54" rx="2" fill="color-mix(in srgb, var(--moss) 55%, var(--card))" />
      <rect x="243" y="82" width="20" height="60" rx="2" fill="color-mix(in srgb, var(--indigo) 45%, var(--card))" />
      <rect x="268" y="94" width="38" height="16" rx="2" transform="rotate(-12 287 102)" fill="color-mix(in srgb, var(--amber) 50%, var(--card))" />
      <rect x="54" y="176" width="20" height="56" rx="2" fill="color-mix(in srgb, var(--amber) 58%, var(--card))" />
      <rect x="78" y="170" width="24" height="62" rx="2" fill="color-mix(in srgb, var(--indigo) 50%, var(--card))" />
      <rect x="106" y="182" width="18" height="50" rx="2" fill="color-mix(in srgb, var(--pink) 48%, var(--card))" />
      <rect x="234" y="174" width="22" height="58" rx="2" fill="color-mix(in srgb, var(--emerald) 52%, var(--card))" />
      <rect x="260" y="184" width="26" height="48" rx="2" fill="color-mix(in srgb, var(--moss) 50%, var(--card))" />
      <rect x="290" y="172" width="18" height="60" rx="2" fill="color-mix(in srgb, var(--indigo) 55%, var(--card))" />
      <rect x="56" y="266" width="28" height="56" rx="2" fill="color-mix(in srgb, var(--moss) 52%, var(--card))" />
      <rect x="88" y="274" width="18" height="48" rx="2" fill="color-mix(in srgb, var(--amber) 52%, var(--card))" />
      <rect x="176" y="276" width="24" height="46" rx="2" fill="color-mix(in srgb, var(--pink) 48%, var(--card))" />
      <rect x="204" y="264" width="22" height="58" rx="2" fill="color-mix(in srgb, var(--indigo) 52%, var(--card))" />
      <rect x="272" y="272" width="32" height="50" rx="2" fill="color-mix(in srgb, var(--emerald) 45%, var(--card))" />
      <rect x="54" y="352" width="76" height="52" rx="4" fill="color-mix(in srgb, var(--indigo) 18%, var(--card))" stroke="var(--line)" stroke-width="1.2" />
      <rect x="82" y="370" width="20" height="8" rx="2" fill="var(--line)" />
      <rect x="228" y="352" width="76" height="52" rx="4" fill="color-mix(in srgb, var(--emerald) 18%, var(--card))" stroke="var(--line)" stroke-width="1.2" />
      <rect x="256" y="370" width="20" height="8" rx="2" fill="var(--line)" />`;
}

function bookshelfCloseupSvg(frameBg, prop) {
    const v = String(prop?.variant || "classic").toLowerCase();
    if (v === "floating") { return bookshelfFloatingSvg(frameBg); }
    if (v === "corner") { return bookshelfCornerSvg(frameBg); }
    if (v === "cabinet") { return bookshelfCabinetSvg(frameBg); }
    return bookshelfClassicSvg(frameBg);
}

function chairCloseupSvg(frameBg, prop) {
    if (String(prop?.variant || "tufted").toLowerCase() === "modern") {
        return html`
          ${frameBg}
          <ellipse cx="180" cy="400" rx="112" ry="16" fill="color-mix(in srgb, var(--ink) 7%, transparent)" />
          <line x1="108" y1="290" x2="80" y2="394" stroke="color-mix(in srgb, var(--amber) 55%, var(--line))" stroke-width="14" stroke-linecap="round" />
          <line x1="252" y1="290" x2="280" y2="394" stroke="color-mix(in srgb, var(--amber) 55%, var(--line))" stroke-width="14" stroke-linecap="round" />
          <rect x="88" y="76" width="184" height="106" rx="16" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" stroke-width="2" />
          <line x1="118" y1="182" x2="118" y2="262" stroke="var(--line)" stroke-width="10" />
          <line x1="242" y1="182" x2="242" y2="262" stroke="var(--line)" stroke-width="10" />
          <rect x="76" y="256" width="208" height="44" rx="14" fill="color-mix(in srgb, var(--indigo) 26%, var(--card))" stroke="var(--indigo)" stroke-width="2" />`;
    }
    return html`
      ${frameBg}
      <ellipse cx="180" cy="396" rx="126" ry="20" fill="color-mix(in srgb, var(--ink) 8%, transparent)" />
      <rect x="78" y="328" width="16" height="66" rx="5" fill="color-mix(in srgb, var(--amber) 45%, var(--line))" />
      <rect x="266" y="328" width="16" height="66" rx="5" fill="color-mix(in srgb, var(--amber) 45%, var(--line))" />
      <rect x="64" y="74" width="232" height="196" rx="42" fill="color-mix(in srgb, var(--pink) 24%, var(--card))" stroke="var(--line)" stroke-width="2" />
      <circle cx="132" cy="142" r="5" fill="color-mix(in srgb, var(--pink) 55%, var(--line))" />
      <circle cx="228" cy="142" r="5" fill="color-mix(in srgb, var(--pink) 55%, var(--line))" />
      <circle cx="180" cy="186" r="5" fill="color-mix(in srgb, var(--pink) 55%, var(--line))" />
      <rect x="34" y="218" width="46" height="122" rx="20" fill="color-mix(in srgb, var(--pink) 34%, var(--card))" stroke="var(--line)" stroke-width="2" />
      <rect x="280" y="218" width="46" height="122" rx="20" fill="color-mix(in srgb, var(--pink) 34%, var(--card))" stroke="var(--line)" stroke-width="2" />
      <rect x="70" y="256" width="220" height="84" rx="22" fill="color-mix(in srgb, var(--pink) 42%, var(--card))" stroke="var(--line)" stroke-width="2" />
      <rect x="116" y="198" width="84" height="72" rx="16" transform="rotate(-10 158 234)" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--amber)" stroke-width="1.5" />`;
}

function clockCloseupSvg(frameBg) {
    const ticks = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(deg => {
        const rad = (deg * Math.PI) / 180;
        const r2 = deg % 90 === 0 ? 92 : 100;
        return html`<line x1="${(180 + Math.cos(rad) * 108).toFixed(1)}" y1="${(228 + Math.sin(rad) * 108).toFixed(1)}" x2="${(180 + Math.cos(rad) * r2).toFixed(1)}" y2="${(228 + Math.sin(rad) * r2).toFixed(1)}" stroke="var(--ink)" stroke-width="${deg % 90 === 0 ? 3.5 : 1.8}" stroke-linecap="round" />`;
    });
    return html`${frameBg}<circle cx="180" cy="228" r="136" fill="color-mix(in srgb, var(--indigo) 14%, var(--card))" stroke="var(--indigo)" stroke-width="6" />
    <circle cx="180" cy="228" r="120" fill="var(--card)" stroke="var(--line)" stroke-width="1.5" />${ticks}<line x1="180" y1="228" x2="180" y2="152" stroke="var(--ink)" stroke-width="5" stroke-linecap="round" />
    <line x1="180" y1="228" x2="244" y2="256" stroke="var(--indigo)" stroke-width="3.5" stroke-linecap="round" />
    <circle cx="180" cy="228" r="8" fill="var(--amber)" />`;
}

function pianoCloseupSvg(frameBg) {
    const whiteKeys = Array.from({ length: 7 }, (_, i) => html`<rect x="${34 + i * 42}" y="190" width="40" height="186" rx="4" fill="var(--card)" stroke="var(--line)" stroke-width="1.5" />`);
    const blackKeys = [62, 104, 188, 230, 272].map(x => html`<rect x="${x}" y="190" width="24" height="112" rx="3" fill="var(--ink)" />`);
    return html`${frameBg}<rect x="24" y="112" width="312" height="276" rx="10" fill="color-mix(in srgb, var(--ink) 86%, var(--indigo))" />
    <rect x="92" y="128" width="176" height="46" rx="4" fill="color-mix(in srgb, var(--card) 14%, transparent)" stroke="var(--line)" stroke-width="1.2" />${whiteKeys}${blackKeys}`;
}

const CLOSEUP_RENDERERS = {
    bookshelf: bookshelfCloseupSvg,
    chair: chairCloseupSvg,
    clock: clockCloseupSvg,
    piano: pianoCloseupSvg,
    photo: frameBg => html`${frameBg}<rect x="36" y="74" width="288" height="300" rx="12" fill="color-mix(in srgb, var(--amber) 32%, var(--card))" stroke="var(--amber)" stroke-width="6" />
    <rect x="64" y="102" width="232" height="244" rx="4" fill="var(--card)" stroke="var(--line)" stroke-width="1.5" />
    <rect x="78" y="116" width="204" height="216" rx="2" fill="color-mix(in srgb, var(--indigo) 10%, var(--bg))" />
    <circle cx="136" cy="176" r="24" fill="color-mix(in srgb, var(--amber) 55%, var(--card))" />
    <path d="M78,332 L148,224 L198,274 L236,232 L282,332 Z" fill="color-mix(in srgb, var(--emerald) 38%, var(--card))" />
    <path d="M198,274 L236,232 L282,332 L212,332 Z" fill="color-mix(in srgb, var(--moss) 42%, var(--card))" />`,
    radio: frameBg => html`${frameBg}<line x1="258" y1="146" x2="314" y2="56" stroke="var(--line)" stroke-width="4" stroke-linecap="round" />
    <circle cx="316" cy="54" r="5" fill="var(--amber)" />
    <rect x="28" y="146" width="304" height="202" rx="18" fill="color-mix(in srgb, var(--amber) 28%, var(--card))" stroke="var(--line)" stroke-width="2.5" />
    <circle cx="116" cy="248" r="68" fill="color-mix(in srgb, var(--indigo) 16%, var(--card))" stroke="var(--line)" stroke-width="2" />
    <line x1="60" y1="222" x2="172" y2="222" stroke="var(--line)" stroke-width="2" />
    <line x1="50" y1="248" x2="182" y2="248" stroke="var(--line)" stroke-width="2" />
    <line x1="60" y1="274" x2="172" y2="274" stroke="var(--line)" stroke-width="2" />
    <rect x="206" y="180" width="104" height="62" rx="8" fill="var(--card)" stroke="var(--indigo)" stroke-width="2" />
    <line x1="218" y1="212" x2="298" y2="212" stroke="var(--line)" stroke-width="2" />
    <line x1="248" y1="192" x2="248" y2="232" stroke="var(--pink)" stroke-width="3" />
    <circle cx="232" cy="292" r="20" fill="color-mix(in srgb, var(--ink) 18%, var(--card))" stroke="var(--line)" stroke-width="2" />
    <circle cx="288" cy="292" r="20" fill="color-mix(in srgb, var(--ink) 18%, var(--card))" stroke="var(--line)" stroke-width="2" />`,
    plant: frameBg => html`${frameBg}<path d="M180,250 Q110,150 76,84 Q148,118 180,250 Z" fill="color-mix(in srgb, var(--emerald) 65%, var(--card))" stroke="var(--emerald)" stroke-width="1.5" />
    <path d="M180,250 Q250,150 284,84 Q212,118 180,250 Z" fill="color-mix(in srgb, var(--moss) 65%, var(--card))" stroke="var(--moss)" stroke-width="1.5" />
    <path d="M180,250 Q152,126 180,58 Q208,126 180,250 Z" fill="color-mix(in srgb, var(--emerald) 78%, var(--moss))" />
    <path d="M180,262 Q92,228 52,188 Q128,196 180,262 Z" fill="color-mix(in srgb, var(--moss) 58%, var(--card))" />
    <path d="M180,262 Q268,228 308,188 Q232,196 180,262 Z" fill="color-mix(in srgb, var(--emerald) 55%, var(--card))" />
    <rect x="96" y="254" width="168" height="24" rx="6" fill="color-mix(in srgb, var(--amber) 48%, var(--card))" stroke="var(--line)" stroke-width="2" />
    <polygon points="108,278 252,278 232,402 128,402" fill="color-mix(in srgb, var(--amber) 34%, var(--card))" stroke="var(--line)" stroke-width="2" />`,
    lamp: frameBg => html`${frameBg}<polygon points="122,192 238,192 326,412 34,412" fill="color-mix(in srgb, var(--amber) 14%, transparent)" />
    <polygon points="122,90 238,90 264,192 96,192" fill="color-mix(in srgb, var(--amber) 45%, var(--card))" stroke="var(--amber)" stroke-width="2.5" />
    <line x1="210" y1="192" x2="210" y2="238" stroke="var(--amber)" stroke-width="2" />
    <circle cx="210" cy="242" r="5" fill="var(--amber)" />
    <rect x="172" y="192" width="16" height="178" rx="4" fill="color-mix(in srgb, var(--line) 80%, var(--card))" />
    <ellipse cx="180" cy="378" rx="74" ry="18" fill="color-mix(in srgb, var(--amber) 28%, var(--card))" stroke="var(--line)" stroke-width="2" />`,
    rug: frameBg => html`${frameBg}<rect x="44" y="58" width="272" height="334" rx="14" fill="color-mix(in srgb, var(--moss) 22%, var(--card))" stroke="var(--moss)" stroke-width="3" />
    <rect x="64" y="78" width="232" height="294" rx="8" fill="none" stroke="color-mix(in srgb, var(--amber) 60%, var(--line))" stroke-width="2" stroke-dasharray="10 6" />
    <rect x="86" y="102" width="188" height="246" rx="6" fill="color-mix(in srgb, var(--indigo) 12%, var(--card))" stroke="var(--indigo)" stroke-width="1.5" />
    <polygon points="180,144 238,225 180,306 122,225" fill="color-mix(in srgb, var(--amber) 24%, var(--card))" stroke="var(--amber)" stroke-width="2" />
    <circle cx="180" cy="225" r="24" fill="color-mix(in srgb, var(--moss) 42%, var(--card))" />`,
    kettle: frameBg => html`${frameBg}<path d="M126,118 Q112,86 130,60" fill="none" stroke="var(--mute)" stroke-width="3" stroke-linecap="round" />
    <path d="M174,104 Q162,72 178,46" fill="none" stroke="var(--mute)" stroke-width="3" stroke-linecap="round" />
    <path d="M108,194 C108,118 252,118 252,194" fill="none" stroke="var(--ink)" stroke-width="10" stroke-linecap="round" />
    <path d="M98,274 L48,194 L72,188 L112,248 Z" fill="color-mix(in srgb, var(--indigo) 55%, var(--card))" stroke="var(--indigo)" stroke-width="2" />
    <rect x="84" y="198" width="192" height="156" rx="54" fill="color-mix(in srgb, var(--indigo) 42%, var(--card))" stroke="var(--indigo)" stroke-width="2.5" />
    <ellipse cx="180" cy="198" rx="46" ry="12" fill="color-mix(in srgb, var(--indigo) 25%, var(--card))" stroke="var(--line)" />
    <circle cx="180" cy="182" r="11" fill="var(--amber)" />`,
    skylight: frameBg => html`${frameBg}<polygon points="56,74 304,74 334,376 26,376" fill="color-mix(in srgb, var(--indigo) 18%, var(--card))" stroke="var(--indigo)" stroke-width="4" />
    <line x1="180" y1="74" x2="180" y2="376" stroke="var(--indigo)" stroke-width="3" />
    <line x1="41" y1="224" x2="319" y2="224" stroke="var(--indigo)" stroke-width="3" />
    <circle cx="244" cy="144" r="24" fill="color-mix(in srgb, var(--amber) 45%, var(--card))" />`,
};

/** Zoomed-in 360x450 SVG close-up artwork for inspecting stops anchored to a single furniture item. */
export function propCloseupBackdrop(prop) {
    if (prop?.templateId) {
        const tpl = getSvgTemplateById(prop.templateId, state?.settings?.customSvgTemplates || []);
        if (tpl) { return renderTemplateSvg(tpl); }
    }
    const kind = String(prop?.kind || "").toLowerCase();
    const label = String(prop?.label || "Item");
    const frameBg = html`<rect x="0" y="0" width="360" height="450" fill="color-mix(in srgb, var(--indigo) 4%, var(--bg))" />`;
    const draw = CLOSEUP_RENDERERS[kind];
    if (draw) { return draw(frameBg, prop); }
    return html`${frameBg}<rect x="34" y="64" width="292" height="328" rx="14" fill="var(--card)" stroke="var(--indigo)" stroke-width="2" stroke-dasharray="6 4" />
    <text x="180" y="96" class="mp-closeup-lbl" text-anchor="middle">${label}</text><line x1="64" y1="180" x2="296" y2="180" stroke="var(--line)" stroke-width="1.2" />
    <line x1="64" y1="280" x2="296" y2="280" stroke="var(--line)" stroke-width="1.2" />`;
}
