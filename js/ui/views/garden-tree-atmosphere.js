/* garden-tree-atmosphere.js: Deterministic RNG, solar/lunar phase, weather, and backdrop SVG helpers
   for the Living Memory Tree. Pure string builders styled exclusively via styles/tokens.css. */

export function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function hashStr(s) {
    let h = 2166136261;
    const str = String(s || "oak");
    for (let i = 0; i < str.length; i += 1) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

export function r1(n) {
    return Number(n.toFixed(1));
}

export function escapeAttr(val) {
    return String(val ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll('"', "&quot;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
}

export function buildDefsSvg(uid) {
    return `<defs>
        <clipPath id="${uid}-clip"><rect x="0" y="0" width="320" height="264" rx="14"/></clipPath>
        <linearGradient id="${uid}-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" class="ltree-sky-top"/>
            <stop offset="68%" class="ltree-sky-mid"/>
            <stop offset="100%" class="ltree-sky-low"/>
        </linearGradient>
        <radialGradient id="${uid}-sun" cx="50%" cy="50%" r="50%">
            <stop offset="0%" class="ltree-sun-core"/>
            <stop offset="55%" class="ltree-sun-halo"/>
            <stop offset="100%" class="ltree-sun-edge"/>
        </radialGradient>
        <linearGradient id="${uid}-soil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" class="ltree-soil-top"/>
            <stop offset="38%" class="ltree-soil-mid"/>
            <stop offset="100%" class="ltree-soil-deep"/>
        </linearGradient>
    </defs>`;
}

/**
 * Derive real-life solar/lunar phase from a local Date (or explicit override).
 * @param {Date} [now]
 * @param {string} [override]
 */
export function resolveDayPhase(now = new Date(), override = "") {
    if (override === "dawn") { return { phase: "dawn", label: "Dawn", progress: 0.12 }; }
    if (override === "day") { return { phase: "day", label: "Day", progress: 0.5 }; }
    if (override === "dusk") { return { phase: "dusk", label: "Dusk", progress: 0.88 }; }
    if (override === "night") { return { phase: "night", label: "Night", progress: 0.48 }; }
    const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
    const h = d.getHours() + d.getMinutes() / 60;
    if (h >= 5 && h < 7) {
        return { phase: "dawn", label: "Dawn", progress: (h - 5) / 13.75 };
    }
    if (h >= 7 && h < 17) {
        return { phase: "day", label: "Day", progress: (h - 5) / 13.75 };
    }
    if (h >= 17 && h < 18.75) {
        return { phase: "dusk", label: "Dusk", progress: (h - 5) / 13.75 };
    }
    const nightHours = h >= 18.75 ? h - 18.75 : h + 5.25;
    return { phase: "night", label: "Night", progress: Math.min(1, Math.max(0, nightHours / 10.25)) };
}

const MONSOON_COUNTRIES = new Set(["BD", "IN", "LK", "NP", "MM", "TH", "VN", "MY", "ID", "PH", "SG"]);

/**
 * Resolve optional ambient weather state from user's saved country, date, and optional override.
 * @param {{ country?: string, now?: Date, seasonKey?: string, override?: string }} [opts]
 */
export function resolveWeatherState({ country = "BD", now = new Date(), seasonKey = "", override = "" } = {}) {
    if (override === "rain") { return { isRain: true, isSnow: false, kind: "rain", label: "Rain" }; }
    if (override === "snow") { return { isRain: false, isSnow: true, kind: "snow", label: "Snow" }; }
    if (override === "clear" || override === "off") { return { isRain: false, isSnow: false, kind: "clear", label: "Clear" }; }
    if (seasonKey === "solstice_rest") { return { isRain: false, isSnow: false, kind: "clear", label: "Calm" }; }
    const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
    const month = d.getMonth();
    const code = String(country || "BD").toUpperCase();
    const isMonsoonCountry = MONSOON_COUNTRIES.has(code);
    const isMonsoon = isMonsoonCountry && month >= 5 && month <= 8;
    const key = `${code}:${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    const roll = (hashStr(key) % 100) / 100;
    if (seasonKey === "winter" && !isMonsoonCountry && roll < 0.32) {
        return { isRain: false, isSnow: true, kind: "snow", label: "Snow" };
    }
    const threshold = isMonsoon ? 0.52 : (seasonKey === "spring" || seasonKey === "autumn" ? 0.22 : 0.1);
    if (roll < threshold) {
        return { isRain: true, isSnow: false, kind: "rain", label: isMonsoon ? "Monsoon rain" : "Light rain" };
    }
    return { isRain: false, isSnow: false, kind: "clear", label: "Clear" };
}

function buildWinterMistSvg({ groundY }) {
    return `<g class="ltree-mist" aria-hidden="true">`
        + `<ellipse class="ltree-mist-band ltree-mist-1" cx="84" cy="${groundY - 22}" rx="92" ry="12"/>`
        + `<ellipse class="ltree-mist-band ltree-mist-2" cx="238" cy="${groundY - 14}" rx="98" ry="11"/>`
        + `<ellipse class="ltree-mist-band ltree-mist-3" cx="158" cy="${groundY - 5}" rx="126" ry="8"/>`
        + `</g>`;
}

export function buildRainSvg({ groundY, rand }) {
    const drops = [];
    for (let i = 0; i < 28; i += 1) {
        const x = r1(8 + rand() * 304);
        const y = r1(4 + rand() * (groundY - 16));
        const len = r1(10 + rand() * 9);
        const group = (i % 3) + 1;
        drops.push(`<line class="ltree-raindrop ltree-rain-${group}" x1="${x}" y1="${y}" x2="${r1(x - 3.6)}" y2="${r1(y + len)}"/>`);
    }
    const ripples = [];
    for (let i = 0; i < 5; i += 1) {
        const rx = r1(34 + i * 62 + (rand() - 0.5) * 18);
        const ry = r1(groundY + 3 + (i % 2) * 3);
        ripples.push(`<ellipse class="ltree-puddle-ripple ltree-ripple-${(i % 2) + 1}" cx="${rx}" cy="${ry}" rx="7.5" ry="1.9"/>`);
    }
    return `<g class="ltree-rain" aria-hidden="true">${drops.join("")}${ripples.join("")}</g>`;
}

export function buildSnowSvg({ cx, groundY, rand }) {
    const flakes = [];
    for (let i = 0; i < 24; i += 1) {
        const x = r1(8 + rand() * 304);
        const y = r1(4 + rand() * (groundY - 8));
        const r = r1(1.2 + rand() * 1.4);
        const group = (i % 4) + 1;
        flakes.push(`<circle class="ltree-snowflake ltree-snow-${group}" cx="${x}" cy="${y}" r="${r}"/>`);
    }
    const drifts = `<ellipse class="ltree-snow-drift" cx="${cx}" cy="${r1(groundY - 1)}" rx="36" ry="3.4"/>`
        + `<ellipse class="ltree-snow-drift" cx="68" cy="${r1(groundY + 0.5)}" rx="46" ry="2.6"/>`
        + `<ellipse class="ltree-snow-drift" cx="256" cy="${r1(groundY + 0.5)}" rx="44" ry="2.5"/>`;
    return `<g class="ltree-snow" aria-hidden="true">${drifts}${flakes.join("")}</g>`;
}

function buildSkyCelestialSvg(uid, dayInfo) {
    const phase = dayInfo?.phase || "day";
    const isNight = phase === "night";
    const isDuskOrDawn = phase === "dawn" || phase === "dusk";
    const t = Math.min(0.94, Math.max(0.06, Number(dayInfo?.progress ?? 0.5)));
    const orbX = r1(52 + t * 216);
    const orbArc = Math.sin(t * Math.PI);
    const orbY = r1((isNight ? 92 : 102) - orbArc * (isNight ? 54 : 66));

    const stars = isNight
        ? `<g class="ltree-stars" aria-hidden="true">`
            + `<circle class="ltree-star" cx="44" cy="28" r="1.3"/>`
            + `<circle class="ltree-star" cx="96" cy="48" r="1.0"/>`
            + `<circle class="ltree-star" cx="128" cy="22" r="1.2"/>`
            + `<circle class="ltree-star" cx="176" cy="36" r="1.4"/>`
            + `<circle class="ltree-star" cx="222" cy="20" r="1.1"/>`
            + `<circle class="ltree-star" cx="284" cy="34" r="1.3"/>`
            + `<circle class="ltree-star" cx="30" cy="84" r="1.0"/>`
            + `<circle class="ltree-star" cx="298" cy="76" r="1.1"/>`
            + `</g>`
        : "";
    const celestial = isNight
        ? `<circle class="ltree-sun-glow" cx="${orbX}" cy="${orbY}" r="36" fill="url(#${uid}-sun)"/>`
            + `<circle class="ltree-moon" cx="${orbX}" cy="${orbY}" r="11"/>`
            + `<circle class="ltree-moon-cut" cx="${orbX + 5}" cy="${orbY - 3}" r="9.5"/>`
        : `<circle class="ltree-sun-glow" cx="${orbX}" cy="${orbY}" r="${isDuskOrDawn ? 52 : 46}" fill="url(#${uid}-sun)"/>`
            + `<circle class="ltree-sun-disc" cx="${orbX}" cy="${orbY}" r="${isDuskOrDawn ? 12 : 13}"/>`;
    const clouds = `<g class="ltree-clouds" aria-hidden="true">
        <path class="ltree-cloud" d="M36 62 Q48 48 64 56 Q74 44 90 54 Q102 52 106 62 Z"/>
        <path class="ltree-cloud ltree-cloud-sm" d="M188 42 Q196 34 206 39 Q214 32 224 42 Z"/>
    </g>`;
    return stars + celestial + clouds;
}

function grassTuftSvg(gx, groundY, h) {
    return `<path class="ltree-grass" d="M${gx} ${groundY + 1} Q${r1(gx - 2.5)} ${r1(groundY - h * 0.7)} ${r1(gx - 4)} ${r1(groundY - h)} M${gx} ${groundY + 1} Q${r1(gx + 2)} ${r1(groundY - h * 0.75)} ${r1(gx + 3.5)} ${r1(groundY - h * 0.9)}"/>`;
}

function buildSoilAndTurfSvg({ cx, groundY, stage, rad, isCoolSeason, rand }) {
    const strata = `<path class="ltree-soil-band" d="M0 ${groundY + 18} Q80 ${groundY + 13} 160 ${groundY + 19} T320 ${groundY + 16} L320 ${groundY + 34} Q240 ${groundY + 30} 160 ${groundY + 35} T0 ${groundY + 31} Z"/>`
        + `<path class="ltree-soil-band ltree-soil-band-deep" d="M0 ${groundY + 42} Q90 ${groundY + 38} 180 ${groundY + 44} T320 ${groundY + 40} L320 264 L0 264 Z"/>`;

    const pebbles = [];
    for (let i = 0; i < 9; i += 1) {
        const px = r1(20 + rand() * 280);
        const py = r1(groundY + 12 + rand() * 44);
        const rx = r1(2.2 + rand() * 3.4);
        pebbles.push(`<ellipse class="ltree-pebble" cx="${px}" cy="${py}" rx="${rx}" ry="${r1(rx * 0.55)}"/>`);
    }

    const turf = [];
    const turfCount = 6 + stage;
    for (let i = 0; i < turfCount; i += 1) {
        const gx = r1(22 + (i / Math.max(1, turfCount - 1)) * 276 + (rand() - 0.5) * 8);
        if (Math.abs(gx - cx) < 16) { continue; }
        const h = r1(5 + rand() * 5);
        turf.push(grassTuftSvg(gx, groundY, h));
        if (stage >= 2 && i % 3 === 0 && !isCoolSeason) {
            turf.push(`<circle class="ltree-wildflower" cx="${r1(gx + 4)}" cy="${r1(groundY - h + 0.5)}" r="1.8"/>`);
        }
    }

    const mound = `<ellipse class="ltree-shadow" cx="${cx}" cy="${groundY + 2}" rx="${r1(24 + rad * 0.72)}" ry="5.5"/>`
        + `<path class="ltree-mound" d="M${cx - 32 - stage * 4} ${groundY + 1} Q${cx} ${groundY - 7} ${cx + 32 + stage * 4} ${groundY + 1} Z"/>`;
    return { strata, pebbles: pebbles.join(""), turf: turf.join(""), mound };
}

export function buildBackdropSvg({ uid, cx, groundY, trunkTopY, rad, stage, seasonKey, dayInfo, rand }) {
    const phase = dayInfo?.phase || "day";
    const isCoolSeason = seasonKey === "solstice_rest" || seasonKey === "winter";
    const hills = `<path class="ltree-hill ltree-hill-far" d="M-8 ${groundY} Q72 ${groundY - 34} 164 ${groundY - 12} T328 ${groundY} Z"/>`
        + `<path class="ltree-hill ltree-hill-near" d="M-8 ${groundY} Q92 ${groundY - 20} 188 ${groundY - 6} T328 ${groundY - 4} L328 ${groundY + 4} L-8 ${groundY + 4} Z"/>`;
    const winterMist = isCoolSeason && phase === "dawn" ? buildWinterMistSvg({ groundY }) : "";
    const ground = buildSoilAndTurfSvg({ cx, groundY, stage, rad, isCoolSeason, rand });

    return `<rect x="0" y="0" width="320" height="${groundY}" fill="url(#${uid}-sky)"/>`
        + buildSkyCelestialSvg(uid, dayInfo)
        + hills
        + winterMist
        + `<ellipse class="ltree-halo" cx="${cx}" cy="${r1(Math.max(54, trunkTopY - 6))}" rx="${r1(rad * 1.18)}" ry="${r1(rad * 0.78)}"/>`
        + `<rect x="0" y="${groundY}" width="320" height="66" fill="url(#${uid}-soil)"/>`
        + ground.strata + ground.pebbles
        + `<line class="ltree-horizon" x1="0" y1="${groundY}" x2="320" y2="${groundY}"/>`
        + ground.mound + ground.turf;
}
