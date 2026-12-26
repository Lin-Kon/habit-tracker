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

export function propInnerGraphic(prop, pt) {
    const draw = PROP_RENDERERS[prop.kind];
    return draw ? draw(pt.x, pt.y) : html`<circle cx="${pt.x}" cy="${pt.y}" r="9" fill="var(--indigo)" />`;
}
