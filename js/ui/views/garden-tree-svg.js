/* garden-tree-svg.js: Deterministic, pure-SVG procedural Living Memory Tree & Harmony Ring.
   100% semantic CSS classes styled via styles/tokens.css (zero color literals, zero inline
   forbidden styles, full light/dark/HUD + prefers-reduced-motion parity).
   Interactive anatomical zones (roots, trunk, canopy, blossoms) expose keyboard-accessible
   Evidence Receipts explaining every branch and ring. */

import { markup } from "#ui/kit/template.js";
import {
    mulberry32,
    hashStr,
    r1,
    escapeAttr,
    buildDefsSvg,
    resolveDayPhase,
    resolveWeatherState,
    buildRainSvg,
    buildSnowSvg,
    buildBackdropSvg,
} from "./garden-tree-atmosphere.js";
import { buildBranchesSvg, buildRootsSvg, buildCanopySvg } from "./garden-tree-parts.js";

export { resolveDayPhase, resolveWeatherState };

function blossomFlowerSvg(x, y, size, alt) {
    const rx = r1(x);
    const ry = r1(y);
    const p = r1(size);
    const cls = alt ? "ltree-blossom is-bright" : "ltree-blossom";
    return `<g class="${cls}">`
        + `<circle cx="${rx}" cy="${r1(ry - p * 0.72)}" r="${r1(p * 0.62)}"/>`
        + `<circle cx="${r1(rx + p * 0.7)}" cy="${ry}" r="${r1(p * 0.62)}"/>`
        + `<circle cx="${rx}" cy="${r1(ry + p * 0.72)}" r="${r1(p * 0.62)}"/>`
        + `<circle cx="${r1(rx - p * 0.7)}" cy="${ry}" r="${r1(p * 0.62)}"/>`
        + `<circle class="ltree-blossom-core" cx="${rx}" cy="${ry}" r="${r1(p * 0.42)}"/>`
        + `</g>`;
}

function buildBlossomsSvg({ stage, cx, trunkTopY, morph, rad, rand }) {
    if (morph.blossomCount <= 0) { return ""; }
    if (stage === 0) {
        return blossomFlowerSvg(cx + 8, trunkTopY - 8, 2.2, false);
    }
    const items = [];
    const spread = rad * 0.9;
    for (let i = 0; i < morph.blossomCount; i += 1) {
        const ang = rand() * Math.PI * 2;
        const dist = Math.sqrt(rand()) * spread;
        const bx = cx + Math.cos(ang) * dist;
        const by = trunkTopY - 14 + Math.sin(ang) * dist * 0.52;
        const sz = 2.0 + rand() * 1.4;
        items.push(blossomFlowerSvg(bx, by, sz, i % 3 === 0));
    }
    return items.join("");
}

function buildDriftingPetalsSvg({ stage, species, seasonKey, cx, trunkTopY, rad, rand }) {
    if (stage < 2 || seasonKey === "solstice_rest") { return ""; }
    const isCherrySpring = species === "cherry" && seasonKey === "spring";
    const count = isCherrySpring ? 14 : (seasonKey === "spring" || species === "cherry" ? 8 : seasonKey === "autumn" ? 5 : 2);
    const out = [];
    for (let i = 0; i < count; i += 1) {
        const px = r1(cx - rad * (isCherrySpring ? 1.45 : 1.1) + rand() * rad * (isCherrySpring ? 2.9 : 2.2));
        const py = r1(trunkTopY - (isCherrySpring ? 10 : 0) + rand() * (isCherrySpring ? 92 : 68));
        const cls = seasonKey === "autumn" ? "ltree-drift is-autumn" : "ltree-drift";
        const rx = r1(isCherrySpring ? 2.0 + rand() * 1.5 : 2.6);
        const ry = r1(isCherrySpring ? 1.0 + rand() * 0.7 : 1.3);
        out.push(`<ellipse class="${cls} ltree-drift-${(i % 4) + 1}" cx="${px}" cy="${py}" rx="${rx}" ry="${ry}" transform="rotate(${Math.round(rand() * 180)} ${px} ${py})"/>`);
    }
    return `<g aria-hidden="true">${out.join("")}</g>`;
}

function lanternPairSvg(x, y) {
    const rx = r1(x);
    const ry = r1(y);
    return [
        `<line class="ltree-string" x1="${rx}" y1="${r1(y - 12)}" x2="${rx}" y2="${ry}"/>`,
        `<circle class="ltree-lantern-glow" cx="${rx}" cy="${r1(y + 4)}" r="12"/>`,
        `<rect class="ltree-lantern-body" x="${r1(x - 4)}" y="${ry}" width="8" height="9" rx="3"/>`,
    ].join("");
}

function benchSvg(cx, groundY) {
    const bx = cx + 44;
    const leg = x => `<line class="ltree-bench-leg" x1="${x}" y1="${groundY - 5}" x2="${x}" y2="${groundY}"/>`;
    return `<g class="ltree-decor" aria-hidden="true"><rect class="ltree-bench" x="${bx}" y="${groundY - 9}" width="28" height="4" rx="1.5"/>${leg(bx + 4)}${leg(bx + 24)}</g>`;
}

function windchimeSvg(cx, trunkTopY, rad) {
    const wx = r1(cx + Math.min(48, rad * 0.45));
    const wy = r1(trunkTopY + 12);
    const pipe = (dx, h) => `<line class="ltree-bench-leg" x1="${r1(wx + dx)}" y1="${wy}" x2="${r1(wx + dx)}" y2="${r1(wy + h)}"/>`;
    return `<g class="ltree-chime" aria-hidden="true"><line class="ltree-string" x1="${wx}" y1="${r1(wy - 10)}" x2="${wx}" y2="${wy}"/>${pipe(-4, 10)}${pipe(0, 13)}${pipe(4, 8)}</g>`;
}

const FULL_BODY_PET_GLYPHS = { cat: "🐈", dog: "🐕", snake: "🐍", bird: "🐦" };

function petScarfSvg(px, py) {
    const nx = r1(px - 6.5);
    const ny = r1(py - 8);
    const tx = r1(px + 2);
    const ty = r1(py - 5.2);
    return `<g class="ltree-pet-scarf" data-pet-cosmetic="outfit_scarf" aria-hidden="true">`
        + `<rect class="ltree-pet-scarf-band" x="${nx}" y="${ny}" width="13" height="3.6" rx="1.8"/>`
        + `<g transform="rotate(-12 ${r1(px + 3.9)} ${ty})">`
        + `<rect class="ltree-pet-scarf-tail" x="${tx}" y="${ty}" width="3.8" height="6.2" rx="1.4"/>`
        + `<line class="ltree-pet-scarf-stripe" x1="${r1(px + 2.2)}" y1="${r1(py - 1.5)}" x2="${r1(px + 5.6)}" y2="${r1(py - 1.5)}"/>`
        + `</g></g>`;
}

function buildPetSvg({ pet, cx, groundY, equipped = {}, isDemo = false }) {
    if (!pet || !pet.name) { return ""; }
    const px = r1(cx - 42);
    const py = r1(groundY - 2);
    const emoji = FULL_BODY_PET_GLYPHS[pet.type] || pet.emoji || "🐾";
    const mood = pet.mood || "resting";
    const label = escapeAttr(`${pet.name} (${mood})${isDemo ? "" : " — tap to pet"}`);
    const sleepMark = mood === "sleeping" || mood === "resting"
        ? `<text class="ltree-pet-zzz" x="${r1(px + 10)}" y="${r1(py - 12)}" aria-hidden="true">z</text>`
        : "";
    const scarf = equipped?.pet_outfit === "outfit_scarf" ? petScarfSvg(px, py) : "";
    const interactive = isDemo
        ? `aria-label="${label}"`
        : `role="button" tabindex="0" data-pet-care="pet" aria-label="${label}"`;
    return `<g class="ltree-pet${mood === "sleeping" ? " is-sleeping" : ""}" ${interactive}>`
        + `<title>${label}</title>`
        + `<ellipse class="ltree-pet-shadow" cx="${px}" cy="${r1(groundY + 1)}" rx="11" ry="2.8"/>`
        + `<text class="ltree-pet-glyph" x="${px}" y="${py}" text-anchor="middle" font-size="19">${escapeAttr(emoji)}</text>`
        + scarf
        + sleepMark
        + `</g>`;
}

function buildCosmeticsSvg({ equipped, cx, groundY, trunkTopY, rad }) {
    const out = [];
    if (equipped?.lighting === "light_lantern") {
        const left = lanternPairSvg(cx - Math.min(72, rad * 0.72), trunkTopY + 14);
        const right = lanternPairSvg(cx + Math.min(68, rad * 0.68), trunkTopY + 18);
        out.push(`<g class="ltree-lantern" aria-hidden="true">${left}${right}</g>`);
    }
    if (equipped?.decor === "decor_bench") { out.push(benchSvg(cx, groundY)); }
    if (equipped?.decor === "decor_windchime") { out.push(windchimeSvg(cx, trunkTopY, rad)); }
    return out.join("");
}

function buildRingsSvg({ cx, groundY, trunkH, ringCount, trunkRings = [], activeRingId = "" }) {
    if (ringCount <= 0) { return ""; }
    const rings = [];
    const count = Math.min(6, ringCount);
    for (let i = 0; i < count; i += 1) {
        const y = groundY - 12 - i * Math.max(7, Math.floor((trunkH - 18) / Math.max(1, count)));
        const d = `M${cx - 5 - (i % 2)} ${r1(y)} Q${cx} ${r1(y + 2.6)} ${cx + 5 + (i % 2)} ${r1(y)}`;
        const ring = trunkRings.length ? trunkRings[i % trunkRings.length] : null;
        if (!ring) {
            rings.push(`<path class="ltree-ring" d="${d}"/>`);
            continue;
        }
        const ringId = ring.id || ring.period || `ring-${i}`;
        const isActive = Boolean(activeRingId && activeRingId === ringId);
        const label = escapeAttr(`Inspect trunk ring: ${ring.period || "Epoch"} (${ring.dayCount || 0}d)`);
        rings.push(`<g class="ltree-ring-hit${isActive ? " is-active" : ""}" role="button" tabindex="0" data-ltree-ring-id="${escapeAttr(ringId)}" data-ltree-ring-period="${escapeAttr(ring.period || "")}" aria-label="${label}">`
            + `<title>${label}</title>`
            + `<path class="ltree-ring-hit-area" d="${d}"/>`
            + `<path class="ltree-ring${isActive ? " is-active" : ""}" d="${d}"/>`
            + `</g>`);
    }
    return rings.join("");
}

function buildMotesSvg({ count, cx, trunkTopY, rad, rand }) {
    if (count <= 0) { return ""; }
    const out = [];
    for (let i = 0; i < count; i += 1) {
        const mx = r1(cx - rad * 1.15 + rand() * (rad * 2.3));
        const my = r1(trunkTopY - rad * 0.62 + rand() * (rad * 1.25));
        out.push(`<circle class="ltree-mote ltree-mote-${(i % 3) + 1}" cx="${mx}" cy="${my}" r="${r1(1.8 + rand() * 1.6)}"/>`);
    }
    return out.join("");
}

function sproutBodySvg(cx, groundY) {
    const sprout = `M${cx} ${groundY} C${cx - 2} ${groundY - 12} ${cx + 5} ${groundY - 16} ${cx + 9} ${groundY - 19}`;
    const leaf1 = `<ellipse class="ltree-foliage ltree-foliage-light" cx="${cx + 9}" cy="${groundY - 21}" rx="6.5" ry="3.6" transform="rotate(-24 ${cx + 9} ${groundY - 21})"/>`;
    const leaf2 = `<ellipse class="ltree-foliage ltree-foliage-mid" cx="${cx - 4}" cy="${groundY - 14}" rx="4.5" ry="2.4" transform="rotate(28 ${cx - 4} ${groundY - 14})"/>`;
    return `<path class="ltree-trunk-stem" d="${sprout}" stroke-width="2.6"/>${leaf2}${leaf1}<ellipse class="ltree-seed" cx="${cx}" cy="${groundY + 7}" rx="7.5" ry="4.8"/>`;
}

function trunkBarkSvg(cx, groundY, trunkH, trunkW, topY, isBanana) {
    return isBanana
        ? `<path class="ltree-banana-rib" d="M${r1(cx - trunkW * 0.14)} ${r1(groundY - 4)} L${r1(cx - trunkW * 0.1)} ${topY + 6}"/>`
        : `<path class="ltree-bark" d="M${r1(cx - trunkW * 0.2)} ${r1(groundY - 8)} Q${r1(cx - trunkW * 0.1)} ${r1(groundY - trunkH * 0.5)} ${r1(cx - trunkW * 0.08)} ${topY + 10}"/>`;
}

function trunkBodySvg({ species, stage, cx, groundY, trunkH, trunkW, trunkTopY }) {
    if (stage === 0) { return sproutBodySvg(cx, groundY); }
    const isBanana = species === "banana";
    const baseL = r1(cx - trunkW * (isBanana ? 0.56 : 0.88));
    const baseR = r1(cx + trunkW * (isBanana ? 0.56 : 0.88));
    const topW = isBanana ? trunkW * 0.3 : trunkW * 0.24;
    const midY = r1(groundY - trunkH * 0.45);
    const topY = r1(trunkTopY);
    const d = `M${baseL} ${groundY + 3} Q${r1(cx - trunkW * 0.36)} ${midY} ${r1(cx - topW)} ${topY} L${r1(cx + topW)} ${topY} Q${r1(cx + trunkW * 0.36)} ${midY} ${baseR} ${groundY + 3} Z`;
    const hi = `M${r1(cx + trunkW * 0.06)} ${groundY + 2} Q${r1(cx + trunkW * 0.22)} ${midY} ${r1(cx + trunkW * 0.14)} ${topY + 1} L${r1(cx + topW)} ${topY + 1} Q${r1(cx + trunkW * 0.35)} ${midY} ${r1(cx + trunkW * (isBanana ? 0.48 : 0.72))} ${groundY + 2} Z`;
    const mod = isBanana ? " is-banana" : "";
    return `<path class="ltree-trunk${mod}" d="${d}"/><path class="ltree-trunk-hi${mod}" d="${hi}"/>${trunkBarkSvg(cx, groundY, trunkH, trunkW, topY, isBanana)}`;
}

function treeZoneSvg({ id, activeZone, pulseZone = "", extraClass = "", label, inner }) {
    const sel = activeZone === id ? " is-selected" : "";
    const pulse = pulseZone === id ? " is-pulsing" : "";
    return `<g class="ltree-zone${extraClass}${sel}${pulse}" role="button" tabindex="0" data-ltree-zone="${id}" aria-label="${label}">${inner}</g>`;
}

/**
 * Render the interactive pure-SVG Living Memory Tree.
 * @param {any} eco - EcologySnapshot from computeEcologySnapshot()
 * @param {{ activeZone?: string, pulseZone?: string, equipped?: Record<string, string>, showRestPreview?: boolean, dayPhase?: string, now?: Date, pet?: any, isDemo?: boolean, weatherMode?: string, country?: string, rootReceipts?: any[], trunkRings?: any[], activeReceiptId?: string, activeRingId?: string }} [opts]
 */
export function livingMemoryTreeSvg(eco, {
    activeZone = "canopy",
    pulseZone = "",
    equipped = {},
    showRestPreview = false,
    dayPhase = "",
    now = new Date(),
    pet = null,
    isDemo = false,
    weatherMode = "auto",
    country = "BD",
    rootReceipts = [],
    trunkRings = [],
    activeReceiptId = "",
    activeRingId = "",
} = {}) {
    const morph = eco.morphology;
    const species = eco.species || "oak";
    const stage = eco.stage || 0;
    const seasonKey = showRestPreview ? "solstice_rest" : (eco.season?.key || "summer");
    const dayInfo = resolveDayPhase(now, dayPhase);
    const weatherInfo = resolveWeatherState({ country, now, seasonKey, override: weatherMode });
    const rand = mulberry32(hashStr(`${species}:${stage}:lifeos`));
    const uid = `ltree-${species}-${stage}-${seasonKey}-${dayInfo.phase}`;
    const cx = 160;
    const groundY = 198;
    const trunkH = stage === 0 ? 12 : Math.min(96, Math.round(morph.trunkHeight * 0.78));
    const trunkW = stage === 0 ? 4 : morph.trunkWidth;
    const rad = Math.min(68, Math.round(morph.canopyRadius * 0.86));
    const trunkTopY = groundY - trunkH;
    const rootPct = Math.round(eco.rootDepth * 100);

    const defs = buildDefsSvg(uid);
    const backdrop = buildBackdropSvg({ uid, cx, groundY, trunkTopY, rad, stage, seasonKey, dayInfo, rand });

    const zones = [
        treeZoneSvg({ id: "roots", activeZone, pulseZone, label: `Inspect roots evidence (${rootPct}% depth)`, inner: buildRootsSvg({ species, stage, rootDepth: eco.rootDepth, groundY, trunkTopY, rad, cx, rand, rootReceipts, activeReceiptId }) }),
        treeZoneSvg({
            id: "trunk",
            activeZone,
            pulseZone,
            label: `Inspect trunk rings and timeline (${eco.epochRingCount} archived months)`,
            inner: trunkBodySvg({ species, stage, cx, groundY, trunkH, trunkW, trunkTopY })
                + buildBranchesSvg({ species, stage, trunkTopY, trunkW, cx, rand })
                + buildRingsSvg({ cx, groundY, trunkH, ringCount: morph.ringCount, trunkRings, activeRingId }),
        }),
        treeZoneSvg({ id: "canopy", activeZone, pulseZone, extraClass: " ltree-canopy-wrap", label: "Inspect canopy evidence (habits and tasks)", inner: buildCanopySvg({ species, stage, cx, trunkTopY, morph, rad, seasonKey, rand }) }),
        treeZoneSvg({ id: "blossoms", activeZone, pulseZone, label: "Inspect blossom evidence (learning and active recall)", inner: buildBlossomsSvg({ stage, cx, trunkTopY, morph, rad, rand }) }),
    ].join("");

    const moteCount = dayInfo.phase === "night" || dayInfo.phase === "dusk"
        ? Math.max(4, morph.ambientMotes)
        : (showRestPreview ? 0 : morph.ambientMotes);

    const extras = buildDriftingPetalsSvg({ stage, species, seasonKey, cx, trunkTopY, rad, rand })
        + buildCosmeticsSvg({ equipped, cx, groundY, trunkTopY, rad })
        + buildPetSvg({ pet, cx, groundY, equipped, isDemo })
        + `<g class="ltree-motes" aria-hidden="true">${buildMotesSvg({ count: moteCount, cx, trunkTopY, rad, rand })}</g>`
        + (weatherInfo.isRain ? buildRainSvg({ groundY, rand }) : "")
        + (weatherInfo.isSnow ? buildSnowSvg({ cx, groundY, rand }) : "");

    const weatherCls = weatherInfo.isRain ? " weather-rain" : (weatherInfo.isSnow ? " weather-snow" : "");
    return markup(`<svg class="ltree-svg season-${seasonKey} time-${dayInfo.phase}${weatherCls}" viewBox="0 0 320 264" role="img" aria-label="Living ${species} memory tree at ${eco.stageLabel} stage, ${eco.season?.label || seasonKey}, ${dayInfo.label}, ${weatherInfo.label}, ${rootPct}% root depth">${defs}<g clip-path="url(#${uid}-clip)">${backdrop}${zones}${extras}</g></svg>`);
}

/** Compact 4-pillar harmonic donut SVG visualizing Water, Sunlight, Nutrients, Roots balance. */
export function pillarHarmonyRingSvg(eco) {
    const s = eco.harmony?.shares || { water: 0.25, sunlight: 0.25, nutrients: 0.25, roots: 0.25 };
    const r = 18;
    const c = 2 * Math.PI * r;
    const segs = [
        { key: "water", share: s.water || 0, cls: "lring-water" },
        { key: "sunlight", share: s.sunlight || 0, cls: "lring-sunlight" },
        { key: "nutrients", share: s.nutrients || 0, cls: "lring-nutrients" },
        { key: "roots", share: s.roots || 0, cls: "lring-roots" },
    ];
    let offset = 0;
    const arcs = segs.map(seg => {
        const len = Math.max(0, seg.share * c);
        const arc = `<circle class="lring-seg ${seg.cls}" cx="24" cy="24" r="${r}" stroke-dasharray="${r1(len)} ${r1(c)}" stroke-dashoffset="${r1(-offset)}"/>`;
        offset += len;
        return arc;
    }).join("");
    const pct = Math.round((eco.harmony?.index || 0) * 100);
    return markup(`<svg class="lring-svg" viewBox="0 0 48 48" role="img" aria-label="Pillar harmony ${pct}%">
        <circle class="lring-track" cx="24" cy="24" r="${r}"/>
        ${eco.totalCare > 0 ? arcs : ""}
        <text class="lring-val" x="24" y="28" text-anchor="middle">${pct}%</text>
    </svg>`);
}
