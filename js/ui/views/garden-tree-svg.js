/* garden-tree-svg.js: Deterministic, pure-SVG procedural Living Memory Tree & Harmony Ring.
   100% semantic CSS classes styled via styles/tokens.css (zero color literals, zero inline
   forbidden styles, full light/dark/HUD + prefers-reduced-motion parity).
   Interactive anatomical zones (roots, trunk, canopy, blossoms) expose keyboard-accessible
   Evidence Receipts explaining every branch and ring. */

import { markup } from "#ui/kit/template.js";

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function hashStr(s) {
    let h = 2166136261;
    const str = String(s || "oak");
    for (let i = 0; i < str.length; i += 1) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function r1(n) {
    return Number(n.toFixed(1));
}

function buildBranchesSvg({ species, stage, trunkTopY, trunkW, cx, rand }) {
    if (stage <= 0) { return ""; }
    const segs = [];
    const maxDepth = Math.min(3, stage === 1 ? 1 : stage === 2 ? 2 : 3);
    const baseLen = 18 + stage * 6.5;

    const grow = (x, y, angle, len, width, depth) => {
        const bend = (rand() - 0.5) * (species === "willow" ? 14 : 8);
        const ex = x + Math.sin(angle) * len;
        const ey = y - Math.cos(angle) * len;
        const qx = (x + ex) / 2 + Math.cos(angle) * bend;
        const qy = (y + ey) / 2 + Math.sin(angle) * bend * 0.4;
        segs.push(`<path class="ltree-branch" d="M${r1(x)} ${r1(y)} Q${r1(qx)} ${r1(qy)} ${r1(ex)} ${r1(ey)}" stroke-width="${r1(Math.max(1.4, width))}"/>`);
        if (depth >= maxDepth) { return; }
        const spread = species === "pine" ? 0.85 : species === "willow" ? 0.72 : species === "cherry" ? 0.68 : 0.58;
        const shrink = species === "pine" ? 0.68 : 0.74;
        grow(ex, ey, angle - spread * (0.78 + rand() * 0.35), len * shrink, width * 0.66, depth + 1);
        grow(ex, ey, angle + spread * (0.78 + rand() * 0.35), len * shrink, width * 0.66, depth + 1);
        if (depth === 1 && stage >= 3) {
            grow(ex, ey, angle + (rand() - 0.5) * 0.32, len * 0.76, width * 0.62, depth + 1);
        }
    };

    grow(cx, trunkTopY + 4, species === "cherry" ? -0.14 : -0.05, baseLen, trunkW * 0.58, 1);
    grow(cx, trunkTopY + 8, species === "cherry" ? 0.24 : 0.12, baseLen * 0.9, trunkW * 0.52, 1);
    return segs.join("");
}

function buildRootsSvg({ stage, rootDepth, groundY, cx, rand }) {
    const spread = 24 + rootDepth * 74 + stage * 5;
    const depthY = 14 + rootDepth * 34 + stage * 2.5;
    const count = Math.max(2, Math.min(7, Math.round(2 + rootDepth * 5)));
    const paths = [];
    // Central taproot
    paths.push(`<path class="ltree-root ltree-root-main" d="M${cx} ${groundY - 2} C${cx - 3} ${r1(groundY + depthY * 0.55)} ${cx + 4} ${r1(groundY + depthY * 0.8)} ${cx - 1} ${r1(groundY + depthY)}" stroke-width="${r1(Math.max(2.2, 2.5 + rootDepth * 4.5))}"/>`);
    for (let i = 0; i < count; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const idx = Math.floor(i / 2) + 1;
        const reach = spread * (0.35 + (idx / Math.ceil(count / 2 + 0.5)) * 0.65);
        const endY = groundY + 10 + rand() * (depthY * 0.78);
        const c1x = cx + side * reach * 0.35;
        const c1y = groundY + 5 + rand() * 8;
        const c2x = cx + side * reach * 0.72;
        const c2y = groundY + (endY - groundY) * 0.65;
        const sw = Math.max(1.2, (1.8 + rootDepth * 2.8) - idx * 0.4);
        paths.push(`<path class="ltree-root" d="M${r1(cx + side * 2)} ${groundY} C${r1(c1x)} ${r1(c1y)} ${r1(c2x)} ${r1(c2y)} ${r1(cx + side * reach)} ${r1(endY)}" stroke-width="${r1(sw)}"/>`);
        if (rootDepth >= 0.35 && idx <= 2) {
            const subX = cx + side * reach * 0.68;
            const subY = groundY + (endY - groundY) * 0.58;
            paths.push(`<path class="ltree-root ltree-root-fine" d="M${r1(subX)} ${r1(subY)} Q${r1(subX + side * 10)} ${r1(subY + 7)} ${r1(subX + side * 16)} ${r1(subY + 14)}" stroke-width="1.1"/>`);
        }
    }
    return paths.join("");
}

function buildPineCanopy({ stage, cx, trunkTopY, rad, toneClass }) {
    const layers = Math.min(5, 1 + stage);
    const tiers = [];
    for (let i = 0; i < layers; i += 1) {
        const frac = i / Math.max(1, layers);
        const w = rad * (1.28 - frac * 0.7);
        const yBase = trunkTopY + 18 - i * (12 + stage * 1.4);
        const h = 24 + (1 - frac) * 14;
        const d = `M${cx} ${r1(yBase - h)} L${r1(cx + w)} ${r1(yBase)} Q${cx} ${r1(yBase + 6)} ${r1(cx - w)} ${r1(yBase)} Z`;
        tiers.push(`<path class="ltree-foliage ltree-foliage-${i % 2 === 0 ? "deep" : "mid"}${toneClass}" d="${d}"/>`);
    }
    return tiers.join("");
}

function buildWillowCanopy({ stage, cx, trunkTopY, rad, toneClass, rand }) {
    const puff = (cls, x, y, rx, ry) => `<ellipse class="ltree-foliage ${cls}${toneClass}" cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(ry)}"/>`;
    const puffs = [
        puff("ltree-foliage-deep", cx, trunkTopY - 12, rad * 1.1, rad * 0.62),
        puff("ltree-foliage-mid", cx - rad * 0.45, trunkTopY - 6, rad * 0.72, rad * 0.5),
        puff("ltree-foliage-light", cx + rad * 0.42, trunkTopY - 8, rad * 0.68, rad * 0.48),
    ];
    const frondCount = 5 + stage * 2;
    for (let i = 0; i < frondCount; i += 1) {
        const fx = cx - rad * 0.92 + (i / Math.max(1, frondCount - 1)) * (rad * 1.84);
        const startY = trunkTopY - 4 + Math.abs(i - frondCount / 2) * 1.8;
        const len = 26 + rand() * (18 + stage * 6);
        const d = `M${r1(fx)} ${r1(startY)} Q${r1(fx + (rand() - 0.5) * 8)} ${r1(startY + len * 0.55)} ${r1(fx + (rand() - 0.5) * 6)} ${r1(startY + len)}`;
        puffs.push(`<path class="ltree-frond${toneClass}" d="${d}"/>`);
    }
    return puffs.join("");
}

function buildCloudCanopy({ species, stage, cx, trunkTopY, morph, toneClass, rand }) {
    const rad = morph.canopyRadius;
    const count = Math.min(9, 3 + stage + Math.round(morph.leafDensity * 2));
    const spClass = species === "cherry" ? " is-cherry" : "";
    const shapes = [];
    for (let i = 0; i < count; i += 1) {
        const theta = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.4;
        const dist = rad * (i === 0 ? 0.08 : 0.44 + rand() * 0.34);
        const px = r1(cx + Math.cos(theta) * dist * (species === "cherry" ? 1.15 : 1.05));
        const py = r1(trunkTopY - 14 + Math.sin(theta) * dist * 0.52);
        const rx = rad * (0.42 + rand() * 0.24);
        const ry = r1(rx * (0.72 + rand() * 0.18));
        const layer = i % 3 === 0 ? "deep" : i % 3 === 1 ? "mid" : "light";
        shapes.push(`<ellipse class="ltree-foliage ltree-foliage-${layer}${toneClass}${spClass}" cx="${px}" cy="${py}" rx="${r1(rx)}" ry="${ry}"/>`);
    }
    return shapes.join("");
}

function buildCanopySvg({ species, stage, cx, trunkTopY, morph, seasonKey, rand }) {
    if (stage <= 0) { return ""; }
    const toneClass = seasonKey === "autumn" ? " is-autumn" : seasonKey === "solstice_rest" ? " is-rest" : "";
    if (species === "pine") { return buildPineCanopy({ stage, cx, trunkTopY, rad: morph.canopyRadius, toneClass }); }
    if (species === "willow") { return buildWillowCanopy({ stage, cx, trunkTopY, rad: morph.canopyRadius, toneClass, rand }); }
    return buildCloudCanopy({ species, stage, cx, trunkTopY, morph, toneClass, rand });
}

function buildBlossomsSvg({ stage, cx, trunkTopY, morph, rand }) {
    if (morph.blossomCount <= 0) { return ""; }
    if (stage === 0) {
        return `<circle class="ltree-blossom" cx="${cx}" cy="${trunkTopY - 2}" r="3"/>`;
    }
    const items = [];
    const rad = morph.canopyRadius * 0.92;
    for (let i = 0; i < morph.blossomCount; i += 1) {
        const ang = rand() * Math.PI * 2;
        const dist = Math.sqrt(rand()) * rad;
        const bx = cx + Math.cos(ang) * dist;
        const by = trunkTopY - 14 + Math.sin(ang) * dist * 0.54;
        const br = r1(2.2 + rand() * 2.4);
        items.push(`<circle class="ltree-blossom${i % 3 === 0 ? " is-bright" : ""}" cx="${r1(bx)}" cy="${r1(by)}" r="${br}"/>`);
    }
    return items.join("");
}

function lanternPairSvg(x, y) {
    const rx = r1(x);
    const ry = r1(y);
    return [
        `<line class="ltree-string" x1="${rx}" y1="${r1(y - 12)}" x2="${rx}" y2="${ry}"/>`,
        `<circle class="ltree-lantern-glow" cx="${rx}" cy="${r1(y + 4)}" r="10"/>`,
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

function buildRingsSvg({ cx, groundY, trunkH, ringCount }) {
    if (ringCount <= 0) { return ""; }
    const rings = [];
    for (let i = 0; i < Math.min(6, ringCount); i += 1) {
        const y = groundY - 12 - i * Math.max(7, Math.floor((trunkH - 18) / Math.max(1, Math.min(6, ringCount))));
        rings.push(`<path class="ltree-ring" d="M${cx - 5 - (i % 2)} ${r1(y)} Q${cx} ${r1(y + 2.5)} ${cx + 5 + (i % 2)} ${r1(y)}"/>`);
    }
    return rings.join("");
}

function buildMotesSvg({ count, cx, trunkTopY, rad, rand }) {
    if (count <= 0) { return ""; }
    const out = [];
    for (let i = 0; i < count; i += 1) {
        const mx = r1(cx - rad * 1.15 + rand() * (rad * 2.3));
        const my = r1(trunkTopY - rad * 0.7 + rand() * (rad * 1.3));
        out.push(`<circle class="ltree-mote ltree-mote-${(i % 3) + 1}" cx="${mx}" cy="${my}" r="${r1(1.6 + rand() * 1.5)}"/>`);
    }
    return out.join("");
}

function trunkBodySvg({ stage, cx, groundY, trunkH, trunkW, trunkTopY }) {
    if (stage === 0) {
        const sprout = `M${cx} ${groundY} C${cx - 2} ${groundY - 12} ${cx + 5} ${groundY - 16} ${cx + 9} ${groundY - 19}`;
        const leaf = `<ellipse class="ltree-foliage ltree-foliage-light" cx="${cx + 9}" cy="${groundY - 21}" rx="6" ry="3.4" transform="rotate(-24 ${cx + 9} ${groundY - 21})"/>`;
        return `<path class="ltree-trunk" d="${sprout}" stroke-width="2.6"/>${leaf}<ellipse class="ltree-seed" cx="${cx}" cy="${groundY + 7}" rx="7" ry="4.5"/>`;
    }
    const d = `M${r1(cx - trunkW * 0.72)} ${groundY + 3} Q${r1(cx - trunkW * 0.34)} ${r1(groundY - trunkH * 0.48)} ${r1(cx - trunkW * 0.24)} ${r1(trunkTopY)} L${r1(cx + trunkW * 0.24)} ${r1(trunkTopY)} Q${r1(cx + trunkW * 0.34)} ${r1(groundY - trunkH * 0.48)} ${r1(cx + trunkW * 0.72)} ${groundY + 3} Z`;
    return `<path class="ltree-trunk" d="${d}"/>`;
}

function treeZoneSvg({ id, activeZone, extraClass = "", label, inner }) {
    const sel = activeZone === id ? " is-selected" : "";
    return `<g class="ltree-zone${extraClass}${sel}" role="button" tabindex="0" data-ltree-zone="${id}" aria-label="${label}">${inner}</g>`;
}

/**
 * Render the interactive pure-SVG Living Memory Tree.
 * @param {any} eco - EcologySnapshot from computeEcologySnapshot()
 * @param {{ activeZone?: string, equipped?: Record<string, string>, showRestPreview?: boolean }} [opts]
 */
export function livingMemoryTreeSvg(eco, { activeZone = "canopy", equipped = {}, showRestPreview = false } = {}) {
    const morph = eco.morphology;
    const species = eco.species || "oak";
    const stage = eco.stage || 0;
    const seasonKey = showRestPreview ? "solstice_rest" : (eco.season?.key || "summer");
    const rand = mulberry32(hashStr(`${species}:${stage}:lifeos`));
    const cx = 160;
    const groundY = 158;
    const trunkH = stage === 0 ? 12 : morph.trunkHeight;
    const trunkW = stage === 0 ? 4 : morph.trunkWidth;
    const trunkTopY = groundY - trunkH;
    const rootPct = Math.round(eco.rootDepth * 100);

    const backdrop = `<rect class="ltree-sky" x="0" y="0" width="320" height="${groundY}" rx="14"/>`
        + `<ellipse class="ltree-halo" cx="${cx}" cy="${r1(Math.max(46, trunkTopY - 6))}" rx="${r1(morph.canopyRadius * 1.12)}" ry="${r1(morph.canopyRadius * 0.72)}"/>`
        + `<rect class="ltree-soil" x="0" y="${groundY}" width="320" height="66" rx="14"/>`
        + `<rect class="ltree-soil-seam" x="0" y="${groundY}" width="320" height="12"/>`
        + `<line class="ltree-horizon" x1="12" y1="${groundY}" x2="308" y2="${groundY}"/>`;

    const zones = [
        treeZoneSvg({ id: "roots", activeZone, label: `Inspect roots evidence (${rootPct}% depth)`, inner: buildRootsSvg({ stage, rootDepth: eco.rootDepth, groundY, cx, rand }) }),
        treeZoneSvg({
            id: "trunk",
            activeZone,
            label: `Inspect trunk rings and timeline (${eco.epochRingCount} archived months)`,
            inner: trunkBodySvg({ stage, cx, groundY, trunkH, trunkW, trunkTopY })
                + buildBranchesSvg({ species, stage, trunkTopY, trunkW, cx, rand })
                + buildRingsSvg({ cx, groundY, trunkH, ringCount: morph.ringCount }),
        }),
        treeZoneSvg({ id: "canopy", activeZone, extraClass: " ltree-canopy-wrap", label: "Inspect canopy evidence (habits and tasks)", inner: buildCanopySvg({ species, stage, cx, trunkTopY, morph, seasonKey, rand }) }),
        treeZoneSvg({ id: "blossoms", activeZone, label: "Inspect blossom evidence (learning and active recall)", inner: buildBlossomsSvg({ stage, cx, trunkTopY, morph, rand }) }),
    ].join("");

    const extras = buildCosmeticsSvg({ equipped, cx, groundY, trunkTopY, rad: morph.canopyRadius })
        + `<g class="ltree-motes" aria-hidden="true">${buildMotesSvg({ count: showRestPreview ? 0 : morph.ambientMotes, cx, trunkTopY, rad: morph.canopyRadius, rand })}</g>`;

    return markup(`<svg class="ltree-svg season-${seasonKey}" viewBox="0 0 320 224" role="img" aria-label="Living ${species} memory tree at ${eco.stageLabel} stage, ${rootPct}% root depth">${backdrop}${zones}${extras}</svg>`);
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
