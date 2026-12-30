/* garden-tree-parts.js: Procedural roots, branches, and species canopy SVG builders
   for the Living Memory Tree. */

import { r1, escapeAttr } from "./garden-tree-atmosphere.js";

export function buildBranchesSvg({ species, stage, trunkTopY, trunkW, cx, rand }) {
    if (stage <= 0 || species === "banana") { return ""; }
    const segs = [];
    const maxDepth = Math.min(3, stage === 1 ? 1 : stage === 2 ? 2 : 3);
    const baseLen = 14 + stage * 4.5;

    const grow = (x, y, angle, len, width, depth) => {
        const bend = (rand() - 0.5) * (species === "willow" || species === "banyan" ? 14 : 8);
        const ex = x + Math.sin(angle) * len;
        const ey = y - Math.cos(angle) * len;
        const qx = (x + ex) / 2 + Math.cos(angle) * bend;
        const qy = (y + ey) / 2 + Math.sin(angle) * bend * 0.4;
        segs.push(`<path class="ltree-branch" d="M${r1(x)} ${r1(y)} Q${r1(qx)} ${r1(qy)} ${r1(ex)} ${r1(ey)}" stroke-width="${r1(Math.max(1.3, width))}"/>`);
        if (depth >= maxDepth) { return; }
        const spread = species === "pine" ? 0.85 : species === "banyan" ? 0.88 : species === "willow" ? 0.72 : species === "cherry" ? 0.68 : 0.58;
        const shrink = species === "pine" ? 0.68 : 0.74;
        grow(ex, ey, angle - spread * (0.78 + rand() * 0.35), len * shrink, width * 0.66, depth + 1);
        grow(ex, ey, angle + spread * (0.78 + rand() * 0.35), len * shrink, width * 0.66, depth + 1);
        if (depth === 1 && stage >= 3) {
            grow(ex, ey, angle + (rand() - 0.5) * 0.32, len * 0.76, width * 0.62, depth + 1);
        }
    };

    grow(cx, trunkTopY + 5, species === "cherry" ? -0.14 : -0.05, baseLen, trunkW * 0.56, 1);
    grow(cx, trunkTopY + 9, species === "cherry" ? 0.24 : 0.12, baseLen * 0.9, trunkW * 0.5, 1);
    return segs.join("");
}

function taperedRootPath(x0, y0, c1x, c1y, c2x, c2y, x1, y1, w0) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const hw0 = w0 * 0.5;
    const hw1 = Math.max(0.45, w0 * 0.18);
    return `M${r1(x0 + nx * hw0)} ${r1(y0 + ny * hw0)} `
        + `C${r1(c1x + nx * hw0 * 0.72)} ${r1(c1y + ny * hw0 * 0.72)} ${r1(c2x + nx * hw1)} ${r1(c2y + ny * hw1)} ${r1(x1)} ${r1(y1)} `
        + `C${r1(c2x - nx * hw1)} ${r1(c2y - ny * hw1)} ${r1(c1x - nx * hw0 * 0.72)} ${r1(c1y - ny * hw0 * 0.72)} ${r1(x0 - nx * hw0)} ${r1(y0 - ny * hw0)} Z`;
}

function rootNodeSvg({ x, y, r, isAmber, nodeIdx, rootReceipts, activeReceiptId }) {
    const rx = r1(x);
    const ry = r1(y);
    const rr = r1(r);
    const rec = rootReceipts.length ? rootReceipts[nodeIdx % rootReceipts.length] : null;
    const cls = `ltree-root-node${isAmber ? " is-amber" : ""}`;
    if (!rec) {
        return `<circle class="${cls}" cx="${rx}" cy="${ry}" r="${rr}"/>`;
    }
    const recId = rec.id || `root-${nodeIdx}`;
    const isActive = Boolean(activeReceiptId && activeReceiptId === recId);
    const label = escapeAttr(`Inspect root receipt: ${rec.reason || rec.dateKey || "Root care"}`);
    return `<g class="ltree-node-hit${isActive ? " is-active" : ""}" role="button" tabindex="0" data-ltree-node-receipt="${escapeAttr(recId)}" data-ltree-node-index="${nodeIdx}" aria-label="${label}">`
        + `<title>${label}</title>`
        + `<circle class="ltree-hit-area" cx="${rx}" cy="${ry}" r="7"/>`
        + `<circle class="${cls}${isActive ? " is-active" : ""}" cx="${rx}" cy="${ry}" r="${rr}"/>`
        + `</g>`;
}

function bananaRootsSvg({ stage, rootDepth, groundY, cx, spread, depthY, collarW, rand, rootReceipts, activeReceiptId }) {
    const paths = [`<ellipse class="ltree-root-corm" cx="${cx}" cy="${r1(groundY + 7)}" rx="${r1(Math.max(8, collarW * 0.65))}" ry="${r1(Math.max(6, 5 + stage * 1.1))}"/>`];
    const strands = Math.max(6, Math.min(14, 6 + Math.round(rootDepth * 8)));
    let nodeIdx = 0;
    for (let i = 0; i < strands; i += 1) {
        const frac = (i / Math.max(1, strands - 1)) * 2 - 1;
        const ex = cx + frac * (spread * (0.48 + rand() * 0.42));
        const ey = groundY + 12 + rand() * (depthY * 0.62);
        const c1x = cx + frac * 14;
        const c1y = groundY + 8 + rand() * 10;
        const c2x = (c1x + ex) / 2 + (rand() - 0.5) * 10;
        const c2y = groundY + (ey - groundY) * 0.72;
        const d = taperedRootPath(cx + frac * 4, groundY + 6, c1x, c1y, c2x, c2y, ex, ey, 2.2 + rootDepth * 1.6);
        paths.push(`<path class="ltree-root-poly" d="${d}"/>`);
        if (i % 3 === 0) {
            paths.push(rootNodeSvg({ x: ex, y: ey, r: 1.3 + rootDepth * 0.7, isAmber: false, nodeIdx, rootReceipts, activeReceiptId }));
            nodeIdx += 1;
        }
    }
    return paths.join("");
}

function lateralRootsSvg({ stage, rootDepth, groundY, cx, spread, depthY, collarW, rand, rootReceipts, activeReceiptId }) {
    const paths = [];
    let nodeIdx = 0;
    const pairCount = Math.max(2, Math.min(4, 2 + Math.round(rootDepth * 2)));
    for (let i = 0; i < pairCount * 2; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const tier = Math.floor(i / 2);
        const reach = spread * (0.36 + (tier / Math.max(1, pairCount)) * 0.56) * (0.9 + rand() * 0.16);
        const startX = cx + side * Math.min(collarW * 0.35, 3 + tier * 2.5);
        const endX = Math.max(18, Math.min(302, cx + side * reach));
        const endY = Math.min(254, groundY + 14 + tier * 7 + rand() * (depthY * 0.42));
        const c1x = startX + side * reach * 0.32;
        const c1y = groundY + 4 + tier * 3 + rand() * 6;
        const c2x = startX + side * reach * 0.7;
        const c2y = groundY + (endY - groundY) * 0.55;
        const w0 = Math.max(2.2, (4.4 + rootDepth * 3.2) - tier * 0.65);

        paths.push(`<path class="ltree-root-poly" d="${taperedRootPath(startX, groundY + 1, c1x, c1y, c2x, c2y, endX, endY, w0)}"/>`);
        paths.push(`<path class="ltree-root-hi" d="M${r1(startX)} ${r1(groundY + 1.5)} C${r1(c1x)} ${r1(c1y - 0.5)} ${r1(c2x)} ${r1(c2y - 0.5)} ${r1(endX)} ${r1(endY)}"/>`);

        const forkX = startX + side * reach * 0.54;
        const forkY = groundY + (endY - groundY) * 0.5;
        const subX = Math.max(16, Math.min(304, forkX + side * (10 + rand() * 14)));
        const subY = Math.min(256, forkY + 10 + rand() * 14);
        paths.push(`<path class="ltree-root-poly ltree-root-fine" d="${taperedRootPath(forkX, forkY, forkX + side * 6, forkY + 4, subX - side * 4, subY - 3, subX, subY, Math.max(1.4, w0 * 0.48))}"/>`);

        if (rootDepth >= 0.2 || stage >= 2) {
            paths.push(rootNodeSvg({ x: endX, y: endY, r: 1.3 + rootDepth * 0.8, isAmber: tier % 2 === 0, nodeIdx, rootReceipts, activeReceiptId }));
            nodeIdx += 1;
        }
        if (rootDepth >= 0.45 && tier <= 1) {
            paths.push(rootNodeSvg({ x: subX, y: subY, r: 1.1 + rootDepth * 0.5, isAmber: false, nodeIdx, rootReceipts, activeReceiptId }));
            nodeIdx += 1;
        }
    }
    return paths.join("");
}

function banyanAerialRootsSvg({ stage, cx, rad, trunkTopY, groundY }) {
    const propOffsets = stage >= 4 ? [-0.66, -0.38, 0.36, 0.64] : [-0.46, 0.44];
    return propOffsets.map((off, i) => {
        const px = r1(cx + off * rad * 0.86);
        const pyTop = r1(trunkTopY + 4 + Math.abs(off) * 10);
        const sway = (i % 2 === 0 ? -1 : 1) * 3;
        return `<path class="ltree-aerial-root" d="M${px} ${pyTop} Q${r1(px + sway)} ${r1((pyTop + groundY) / 2)} ${r1(px - sway * 0.4)} ${groundY + 1}"/>`;
    }).join("");
}

export function buildRootsSvg({ species, stage, rootDepth, groundY, trunkTopY, rad, cx, rand, rootReceipts = [], activeReceiptId = "" }) {
    const spread = 28 + rootDepth * 80 + stage * 5;
    const depthY = 16 + rootDepth * 32 + stage * 2.4;
    const collarW = 7 + stage * 2.1 + rootDepth * 6;
    const glow = `<ellipse class="ltree-root-glow" cx="${cx}" cy="${r1(groundY + depthY * 0.46)}" rx="${r1(spread * 0.78)}" ry="${r1(depthY * 0.56)}"/>`;

    if (species === "banana") {
        return glow + bananaRootsSvg({ stage, rootDepth, groundY, cx, spread, depthY, collarW, rand, rootReceipts, activeReceiptId });
    }

    const collar = `<path class="ltree-root-collar" d="M${r1(cx - collarW * 0.65)} ${groundY - 1} Q${cx} ${r1(groundY + 12)} ${r1(cx + collarW * 0.65)} ${groundY - 1} Q${cx} ${r1(groundY + 4)} ${r1(cx - collarW * 0.65)} ${groundY - 1} Z"/>`;
    const tapW = Math.max(4.5, 4.5 + rootDepth * 5.2 + stage * 0.6);
    const tapEndY = Math.min(256, groundY + depthY);
    const tap = `<path class="ltree-root-poly ltree-root-main-poly" d="${taperedRootPath(cx, groundY + 1, cx - 5, groundY + depthY * 0.35, cx + 6, groundY + depthY * 0.7, cx - 1, tapEndY, tapW)}"/>`;
    const laterals = lateralRootsSvg({ stage, rootDepth, groundY, cx, spread, depthY, collarW, rand, rootReceipts, activeReceiptId });
    const yLink = Math.min(250, groundY + depthY * 0.72);
    const mycelium = (rootDepth >= 0.35 && stage >= 2)
        ? `<path class="ltree-mycelium" d="M${r1(cx - spread * 0.48)} ${r1(yLink - 4)} Q${cx} ${r1(yLink + 8)} ${r1(cx + spread * 0.48)} ${r1(yLink - 3)}"/>`
        : "";
    const aerial = (species === "banyan" && stage >= 2) ? banyanAerialRootsSvg({ stage, cx, rad, trunkTopY, groundY }) : "";
    return glow + collar + tap + laterals + mycelium + aerial;
}

function pineFrostPath(cx, yBase, w, h) {
    return `<path class="ltree-frost" d="M${cx} ${r1(yBase - h)} Q${r1(cx + w * 0.32)} ${r1(yBase - h * 0.56)} ${r1(cx + w * 0.52)} ${r1(yBase - h * 0.38)} Q${cx} ${r1(yBase - h * 0.48)} ${r1(cx - w * 0.48)} ${r1(yBase - h * 0.4)} Q${r1(cx - w * 0.3)} ${r1(yBase - h * 0.58)} ${cx} ${r1(yBase - h)} Z"/>`;
}

function pineTierSvg(cx, yBase, w, h, idx, toneClass, isCool) {
    const d = `M${cx} ${r1(yBase - h)} Q${r1(cx + w * 0.45)} ${r1(yBase - h * 0.38)} ${r1(cx + w)} ${r1(yBase)} Q${cx} ${r1(yBase + 8)} ${r1(cx - w)} ${r1(yBase)} Q${r1(cx - w * 0.45)} ${r1(yBase - h * 0.38)} ${cx} ${r1(yBase - h)} Z`;
    const hi = `M${cx} ${r1(yBase - h)} Q${r1(cx + w * 0.45)} ${r1(yBase - h * 0.38)} ${r1(cx + w * 0.92)} ${r1(yBase - 1)} Q${r1(cx + w * 0.38)} ${r1(yBase + 2)} ${cx + 2} ${r1(yBase - 2)} Z`;
    const frost = isCool ? pineFrostPath(cx, yBase, w, h) : "";
    return `<path class="ltree-foliage ltree-foliage-${idx % 2 === 0 ? "deep" : "mid"}${toneClass}" d="${d}"/>`
        + `<path class="ltree-foliage-hi${toneClass}" d="${hi}"/>`
        + frost;
}

function buildPineCanopy({ stage, cx, trunkTopY, rad, toneClass, seasonKey }) {
    const layers = Math.min(5, 1 + stage);
    const isCool = seasonKey === "solstice_rest" || seasonKey === "winter";
    const tiers = [];
    for (let i = 0; i < layers; i += 1) {
        const frac = i / Math.max(1, layers);
        const w = rad * (1.28 - frac * 0.7);
        const yBase = trunkTopY + 18 - i * (12 + stage * 1.4);
        const h = 24 + (1 - frac) * 14;
        tiers.push(pineTierSvg(cx, yBase, w, h, i, toneClass, isCool));
    }
    return tiers.join("");
}

function buildWillowCanopy({ stage, cx, trunkTopY, rad, toneClass, rand }) {
    const puff = (cls, x, y, rx, ry) => `<ellipse class="ltree-foliage ${cls}${toneClass}" cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(ry)}"/>`;
    const puffs = [
        puff("ltree-foliage-deep", cx, trunkTopY - 12, rad * 1.12, rad * 0.62),
        puff("ltree-foliage-mid", cx - rad * 0.44, trunkTopY - 6, rad * 0.72, rad * 0.5),
        puff("ltree-foliage-light", cx + rad * 0.42, trunkTopY - 9, rad * 0.68, rad * 0.48),
        puff("ltree-foliage-light", cx + rad * 0.08, trunkTopY - 22, rad * 0.46, rad * 0.3),
    ];
    const frondCount = 7 + stage * 2;
    for (let i = 0; i < frondCount; i += 1) {
        const fx = cx - rad * 0.94 + (i / Math.max(1, frondCount - 1)) * (rad * 1.88);
        const startY = trunkTopY - 4 + Math.abs(i - frondCount / 2) * 1.8;
        const len = 30 + rand() * (22 + stage * 6);
        const d = `M${r1(fx)} ${r1(startY)} Q${r1(fx + (rand() - 0.5) * 8)} ${r1(startY + len * 0.55)} ${r1(fx + (rand() - 0.5) * 6)} ${r1(startY + len)}`;
        puffs.push(`<path class="ltree-frond${toneClass}" d="${d}"/>`);
    }
    return puffs.join("");
}

function bananaLeafSvg(cx, trunkTopY, rad, ang, idx, toneClass) {
    const len = rad * (0.98 + (idx % 2) * 0.14);
    const w = Math.max(7, rad * 0.22);
    const side = ang < 0 ? -1 : 1;
    const tipX = cx + Math.sin(ang) * len * 1.1;
    const tipY = trunkTopY - Math.cos(ang) * len * 0.62 + Math.abs(ang) * 14;
    const midX = (cx + tipX) / 2;
    const midY = (trunkTopY + tipY) / 2 - 12;
    const blade = `M${cx} ${r1(trunkTopY + 3)} Q${r1(midX - side * w * 0.4)} ${r1(midY - w * 0.9)} ${r1(tipX)} ${r1(tipY)} Q${r1(midX + side * w * 0.3)} ${r1(midY + w * 0.8)} ${cx} ${r1(trunkTopY + 3)} Z`;
    const rib = `M${cx} ${r1(trunkTopY + 3)} Q${r1(midX)} ${r1(midY)} ${r1(tipX)} ${r1(tipY)}`;
    return `<path class="ltree-foliage ${idx % 2 === 0 ? "ltree-foliage-deep" : "ltree-foliage-light"}${toneClass}" d="${blade}"/>`
        + `<path class="ltree-banana-rib" d="${rib}"/>`;
}

function buildBananaCanopy({ stage, cx, trunkTopY, rad, toneClass }) {
    const leafCount = Math.min(7, 3 + stage);
    const angles = [-1.25, -0.78, -0.32, 0.14, 0.62, 1.08, 1.38];
    const shapes = [];
    for (let i = 0; i < leafCount; i += 1) {
        shapes.push(bananaLeafSvg(cx, trunkTopY, rad, angles[i % angles.length], i, toneClass));
    }
    if (stage >= 2) {
        const bx = r1(cx + 8);
        const by = r1(trunkTopY + 14);
        shapes.push(`<path class="ltree-banana-stem" d="M${cx + 2} ${r1(trunkTopY + 3)} Q${bx + 2} ${r1(trunkTopY + 8)} ${bx} ${by + 16}"/>`);
        shapes.push(`<ellipse class="ltree-fruit-banana" cx="${bx - 3}" cy="${by}" rx="4.2" ry="2.2" transform="rotate(-24 ${bx - 3} ${by})"/>`);
        shapes.push(`<ellipse class="ltree-fruit-banana" cx="${bx + 3}" cy="${by + 3}" rx="4.2" ry="2.2" transform="rotate(-14 ${bx + 3} ${by + 3})"/>`);
        shapes.push(`<ellipse class="ltree-fruit-banana" cx="${bx - 2}" cy="${by + 7}" rx="4" ry="2" transform="rotate(-20 ${bx - 2} ${by + 7})"/>`);
        shapes.push(`<ellipse class="ltree-banana-heart" cx="${bx}" cy="${by + 17}" rx="3.2" ry="5"/>`);
    }
    return shapes.join("");
}

function mangoSeasonalSvg({ stage, cx, trunkTopY, rad, seasonKey }) {
    if (stage < 2) { return ""; }
    const out = [];
    if (seasonKey === "spring") {
        const sprayCount = Math.min(7, stage + 2);
        for (let i = 0; i < sprayCount; i += 1) {
            const ang = (i / sprayCount) * Math.PI * 2 + 0.3;
            const bx = r1(cx + Math.cos(ang) * rad * 0.66);
            const by = r1(trunkTopY - 12 + Math.sin(ang) * rad * 0.3);
            out.push(`<g class="ltree-mango-blossom" aria-hidden="true">`
                + `<line class="ltree-fruit-stem" x1="${bx}" y1="${r1(by - 3)}" x2="${bx}" y2="${r1(by + 5)}"/>`
                + `<circle class="ltree-mango-bud" cx="${r1(bx - 2.2)}" cy="${by}" r="1.4"/>`
                + `<circle class="ltree-mango-bud" cx="${r1(bx + 2.2)}" cy="${r1(by + 0.6)}" r="1.4"/>`
                + `<circle class="ltree-mango-bud is-tip" cx="${bx}" cy="${r1(by + 4)}" r="1.6"/>`
                + `</g>`);
        }
    } else if (seasonKey === "summer") {
        const fruitCount = Math.min(6, stage);
        for (let i = 0; i < fruitCount; i += 1) {
            const ang = (i / fruitCount) * Math.PI * 2 + 0.4;
            const fx = r1(cx + Math.cos(ang) * rad * 0.62);
            const fy = r1(trunkTopY - 10 + Math.sin(ang) * rad * 0.28);
            out.push(`<line class="ltree-fruit-stem" x1="${fx}" y1="${r1(fy - 4)}" x2="${fx}" y2="${r1(fy - 1)}"/>`);
            out.push(`<ellipse class="ltree-fruit-mango" cx="${fx}" cy="${fy}" rx="3.4" ry="4.4" transform="rotate(${i % 2 === 0 ? -16 : 16} ${fx} ${fy})"/>`);
        }
    }
    return out.join("");
}

function buildCloudCanopy({ species, stage, cx, trunkTopY, morph, rad, toneClass, seasonKey, rand }) {
    const isBanyan = species === "banyan";
    const isMango = species === "mango";
    const count = Math.min(12, 4 + stage + Math.round(morph.leafDensity * 2));
    const spClass = species === "cherry" ? " is-cherry" : isMango ? " is-mango" : isBanyan ? " is-banyan" : "";
    const spreadX = species === "cherry" ? 1.15 : isBanyan ? 1.24 : isMango ? 1.08 : 1.05;
    const shapes = [`<ellipse class="ltree-foliage ltree-foliage-shadow${toneClass}${spClass}" cx="${cx}" cy="${r1(trunkTopY - 2)}" rx="${r1(rad * (isBanyan ? 1.08 : 0.95))}" ry="${r1(rad * 0.46)}"/>`];
    for (let i = 0; i < count; i += 1) {
        const theta = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.36;
        const dist = rad * (i === 0 ? 0.08 : 0.42 + rand() * 0.34);
        const px = r1(cx + Math.cos(theta) * dist * spreadX);
        const py = r1(trunkTopY - 14 + Math.sin(theta) * dist * (isBanyan ? 0.44 : 0.52));
        const rx = rad * (0.42 + rand() * 0.24);
        const ry = r1(rx * (isBanyan ? 0.64 : 0.72 + rand() * 0.18));
        const layer = i % 3 === 0 ? "deep" : i % 3 === 1 ? "mid" : "light";
        shapes.push(`<ellipse class="ltree-foliage ltree-foliage-${layer}${toneClass}${spClass}" cx="${px}" cy="${py}" rx="${r1(rx)}" ry="${ry}"/>`);
    }
    shapes.push(`<ellipse class="ltree-foliage-crown-hi${toneClass}${spClass}" cx="${r1(cx + rad * 0.26)}" cy="${r1(trunkTopY - 24)}" rx="${r1(rad * 0.38)}" ry="${r1(rad * 0.2)}"/>`);
    shapes.push(`<ellipse class="ltree-foliage-crown-hi${toneClass}${spClass}" cx="${r1(cx - rad * 0.12)}" cy="${r1(trunkTopY - 28)}" rx="${r1(rad * 0.26)}" ry="${r1(rad * 0.14)}"/>`);
    if (isMango) {
        shapes.push(mangoSeasonalSvg({ stage, cx, trunkTopY, rad, seasonKey }));
    }
    return shapes.join("");
}

export function buildCanopySvg({ species, stage, cx, trunkTopY, morph, rad, seasonKey, rand }) {
    if (stage <= 0) { return ""; }
    const toneClass = seasonKey === "autumn" ? " is-autumn" : seasonKey === "solstice_rest" ? " is-rest" : seasonKey === "spring" ? " is-spring" : "";
    if (species === "pine") { return buildPineCanopy({ stage, cx, trunkTopY, rad, toneClass, seasonKey }); }
    if (species === "willow") { return buildWillowCanopy({ stage, cx, trunkTopY, rad, toneClass, rand }); }
    if (species === "banana") { return buildBananaCanopy({ stage, cx, trunkTopY, rad, toneClass }); }
    return buildCloudCanopy({ species, stage, cx, trunkTopY, morph, rad, toneClass, seasonKey, rand });
}
