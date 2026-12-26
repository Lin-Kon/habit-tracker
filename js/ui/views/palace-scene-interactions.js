import { PROP_BOUNDS } from "#domain/memory-palace.js";
import { getViewState, state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { getMedia, getVault } from "#application/ports.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { uiState } from "./palace-state.js";

/* palace-scene-interactions.js: Shared scene coordinate mapping, view state,
   pointer drag-to-move, keyboard nudging, swipe pin stepping, inline recall rating,
   and room-photo upload handlers for the interactive Memory Palace SVG scene. */

export const SCENE_W = 360;
export const SCENE_H = 450;
export const SCENE_STAGE = { minX: 38, maxX: 322, minY: 168, maxY: 394 };

export const sceneUi = () => getViewState("palaceScene", {
    selectedLocusId: null,
    revealedId: null,
    roomFilter: "all",
    selectedPropId: null,
    focusedPropId: null,
    overviewPage: 1,
    showDecorate: false,
    showPinEdit: false,
    showSwapTpl: false,
    swapTplCat: "all",
    swapTplQuery: "",
    swapTplPage: 1,
    placingPin: false,
    pendingPin: null,
});

export function clampCoord(val, min, max) {
    return Math.min(max, Math.max(min, Math.round(val)));
}

export function domainToScene(dx, dy) {
    const nx = (Number(dx) - PROP_BOUNDS.minX) / (PROP_BOUNDS.maxX - PROP_BOUNDS.minX || 1);
    const ny = (Number(dy) - PROP_BOUNDS.minY) / (PROP_BOUNDS.maxY - PROP_BOUNDS.minY || 1);
    return {
        x: Math.round(SCENE_STAGE.minX + Math.min(1, Math.max(0, nx)) * (SCENE_STAGE.maxX - SCENE_STAGE.minX)),
        y: Math.round(SCENE_STAGE.minY + Math.min(1, Math.max(0, ny)) * (SCENE_STAGE.maxY - SCENE_STAGE.minY)),
    };
}

export function sceneToDomain(sx, sy) {
    const nx = (Number(sx) - SCENE_STAGE.minX) / (SCENE_STAGE.maxX - SCENE_STAGE.minX || 1);
    const ny = (Number(sy) - SCENE_STAGE.minY) / (SCENE_STAGE.maxY - SCENE_STAGE.minY || 1);
    return {
        x: clampCoord(PROP_BOUNDS.minX + Math.min(1, Math.max(0, nx)) * (PROP_BOUNDS.maxX - PROP_BOUNDS.minX), PROP_BOUNDS.minX, PROP_BOUNDS.maxX),
        y: clampCoord(PROP_BOUNDS.minY + Math.min(1, Math.max(0, ny)) * (PROP_BOUNDS.maxY - PROP_BOUNDS.minY), PROP_BOUNDS.minY, PROP_BOUNDS.maxY),
    };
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

function pickScenePin(locusId) {
    const vs = sceneUi();
    vs.selectedLocusId = locusId || null;
    vs.revealedId = null;
    vs.showPinEdit = false;
    render();
}

const bgUrlCache = new Map(); // bgMediaId -> ObjectURL
const bgUrlPending = new Set();

/** Resolve a palace backdrop image href (prefers media-store bgMediaId, falls back to legacy backdropDataUrl). */
export function resolvePalaceBackdropUrl(palace) {
    if (!palace) { return null; }
    if (palace.bgMediaId) {
        const id = palace.bgMediaId;
        const cached = bgUrlCache.get(id);
        if (cached) { return cached; }
        if (!bgUrlPending.has(id) && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
            const vault = getVault();
            if (vault.vaultOn() && !vault.getVaultKey()) { return null; }
            bgUrlPending.add(id);
            getMedia().acquireMediaUrl(id, { cryptoKey: vault.getVaultKey() })
                .then(url => {
                    if (url) {
                        bgUrlCache.set(id, url);
                        render();
                    }
                })
                .catch(() => { /* ignore missing/locked blob */ })
                .finally(() => { bgUrlPending.delete(id); });
        }
        return palace.backdropDataUrl || null;
    }
    return palace.backdropDataUrl || null;
}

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
                if (typeof canvas.toBlob === "function") {
                    canvas.toBlob(blob => {
                        if (!blob) { reject(new Error("Could not encode photo.")); return; }
                        resolve(blob);
                    }, "image/jpeg", quality);
                    return;
                }
                const dataUrl = canvas.toDataURL("image/jpeg", quality);
                const bin = atob(dataUrl.split(",")[1] || "");
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
                resolve(new Blob([bytes], { type: "image/jpeg" }));
            };
            img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
    });
}

let propDrag = null;
let pinDrag = null;
let activeSnapEl = null;
let hoveredLocusId = null;

function setSnapEl(el) {
    if (activeSnapEl === el) { return; }
    if (activeSnapEl) { activeSnapEl.classList.remove("mp-prop-snap"); }
    activeSnapEl = el || null;
    if (activeSnapEl) { activeSnapEl.classList.add("mp-prop-snap"); }
}

function findNearestProp(svg, sx, sy, maxDist = 28) {
    let best = null;
    let bestDist = maxDist;
    for (const el of svg.querySelectorAll("[data-mps-prop]")) {
        const px = Number(el.dataset.mpsSceneX);
        const py = Number(el.dataset.mpsSceneY);
        if (!Number.isFinite(px) || !Number.isFinite(py)) { continue; }
        const d = Math.hypot(sx - px, sy - py);
        if (d <= bestDist) {
            bestDist = d;
            const aria = el.getAttribute("aria-label") || "";
            const labelMatch = aria.match(/^Move\s+(.+?)\s*\(/);
            best = {
                el,
                propId: el.dataset.mpsProp,
                propLabel: labelMatch ? labelMatch[1] : "furniture",
                x: px,
                y: py,
            };
        }
    }
    return best;
}

function setLinkedHighlight(locusId) {
    const next = locusId || null;
    if (hoveredLocusId === next) { return; }
    if (hoveredLocusId) {
        for (const el of document.querySelectorAll(`[data-mp-locus-id="${hoveredLocusId}"]`)) {
            el.classList.remove("mp-linked-hover");
        }
    }
    hoveredLocusId = next;
    if (hoveredLocusId) {
        for (const el of document.querySelectorAll(`[data-mp-locus-id="${hoveredLocusId}"]`)) {
            el.classList.add("mp-linked-hover");
        }
    }
}

if (typeof document !== "undefined" && !document.documentElement.dataset.mpsInteractionsBound) {
    document.documentElement.dataset.mpsInteractionsBound = "1";

    document.addEventListener("pointerdown", e => {
        if (e.button !== 0 && e.pointerType === "mouse") { return; }
        const el = e.target?.closest?.("[data-mps-prop]");
        if (!el) {
            if (sceneUi().placingPin) { return; }
            const pinEl = e.target?.closest?.(".mp-hotspot[data-mps-pin-x]");
            if (!pinEl) { return; }
            const pinSvg = pinEl.closest("svg");
            if (!pinSvg) { return; }
            const start = clientToSvgPoint(pinSvg, e.clientX, e.clientY);
            const origX = Number(pinEl.dataset.mpsPinX);
            const origY = Number(pinEl.dataset.mpsPinY);
            pinDrag = {
                el: pinEl,
                inner: pinEl.querySelector(".mp-hotspot-inner"),
                svg: pinSvg,
                pointerId: e.pointerId,
                palaceId: pinEl.dataset.mpsP,
                roomId: pinEl.dataset.mpsR,
                locusId: pinEl.dataset.mpsPick,
                startX: start.x,
                startY: start.y,
                origSceneX: origX,
                origSceneY: origY,
                curSceneX: origX,
                curSceneY: origY,
                snapProp: null,
                moved: false,
            };
            pinEl.setPointerCapture?.(e.pointerId);
            return;
        }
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
        if (pinDrag && e.pointerId === pinDrag.pointerId) {
            const pt = clientToSvgPoint(pinDrag.svg, e.clientX, e.clientY);
            const rawDx = pt.x - pinDrag.startX;
            const rawDy = pt.y - pinDrag.startY;
            if (!pinDrag.moved && Math.hypot(rawDx, rawDy) < 4) { return; }
            if (!pinDrag.moved) {
                pinDrag.moved = true;
                pinDrag.el.classList.add("mp-hotspot-dragging");
            }
            const nextX = clampCoord(pinDrag.origSceneX + rawDx, 28, SCENE_W - 28);
            const nextY = clampCoord(pinDrag.origSceneY + rawDy, 60, SCENE_H - 36);
            const snap = findNearestProp(pinDrag.svg, nextX, nextY);
            pinDrag.snapProp = snap;
            setSnapEl(snap?.el || null);
            const targetX = snap ? snap.x : nextX;
            const targetY = snap ? Math.max(60, snap.y - 20) : nextY;
            pinDrag.curSceneX = targetX;
            pinDrag.curSceneY = targetY;
            if (pinDrag.inner) {
                pinDrag.inner.setAttribute("transform", `translate(${targetX - pinDrag.origSceneX},${targetY - pinDrag.origSceneY})`);
            }
            return;
        }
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
        if (pinDrag && e.pointerId === pinDrag.pointerId) {
            const drag = pinDrag;
            pinDrag = null;
            setSnapEl(null);
            drag.el.classList.remove("mp-hotspot-dragging");
            try { drag.el.releasePointerCapture?.(e.pointerId); } catch { /* noop */ }
            if (drag.moved) {
                const dom = sceneToDomain(drag.curSceneX, drag.curSceneY);
                const focusedPropId = sceneUi().focusedPropId || null;
                const res = await dispatch("palace/updateLocus", {
                    palaceId: drag.palaceId,
                    roomId: drag.roomId,
                    locusId: drag.locusId,
                    x: dom.x,
                    y: dom.y,
                    propId: focusedPropId || drag.snapProp?.propId || null,
                });
                sceneUi().selectedLocusId = drag.locusId;
                if (res?.ok) {
                    toast(drag.snapProp ? `Pin snapped to ${drag.snapProp.propLabel}.` : "Pin moved.", false, { tone: "ok", duration: 1500 });
                    render();
                } else if (res?.error) {
                    toast(res.error, false, { tone: "err" });
                    render();
                }
            } else {
                pickScenePin(drag.locusId);
            }
            return;
        }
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
            pickScenePin(pickEl.dataset.mpsPick);
            return;
        }
        if (pickEl && pickEl.dataset.mpsPinX !== undefined && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            const step = e.shiftKey ? 10 : 5;
            const sx = Number(pickEl.dataset.mpsPinX) + (e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0);
            const sy = Number(pickEl.dataset.mpsPinY) + (e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0);
            const dom = sceneToDomain(clampCoord(sx, 28, SCENE_W - 28), clampCoord(sy, 60, SCENE_H - 36));
            const res = await dispatch("palace/updateLocus", {
                palaceId: pickEl.dataset.mpsP,
                roomId: pickEl.dataset.mpsR,
                locusId: pickEl.dataset.mpsPick,
                x: dom.x,
                y: dom.y,
            });
            if (res?.ok) { render(); }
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

    document.addEventListener("pointerover", e => {
        const hit = e.target?.closest?.("[data-mp-locus-id]");
        if (hit) { setLinkedHighlight(hit.dataset.mpLocusId); }
    });
    document.addEventListener("pointerout", e => {
        if (e.relatedTarget?.closest?.("[data-mp-locus-id]")) { return; }
        if (e.target?.closest?.("[data-mp-locus-id]")) { setLinkedHighlight(null); }
    });
    document.addEventListener("focusin", e => {
        const hit = e.target?.closest?.("[data-mp-locus-id]");
        if (hit) { setLinkedHighlight(hit.dataset.mpLocusId); }
    });
    document.addEventListener("focusout", e => {
        if (e.relatedTarget?.closest?.("[data-mp-locus-id]")) { return; }
        if (e.target?.closest?.("[data-mp-locus-id]")) { setLinkedHighlight(null); }
    });
    document.addEventListener("dblclick", e => {
        const propEl = e.target?.closest?.(".mp-prop[data-mps-prop]");
        if (!propEl) { return; }
        e.preventDefault();
        const vs = sceneUi();
        vs.focusedPropId = propEl.dataset.mpsProp || null;
        vs.selectedPropId = vs.focusedPropId;
        if (propEl.dataset.mpsPropR) {
            vs.roomFilter = propEl.dataset.mpsPropR;
            uiState.selectedRoomId = propEl.dataset.mpsPropR;
        }
        vs.selectedLocusId = null;
        vs.revealedId = null;
        uiState.scenePinPage = 1;
        render();
    });
    document.addEventListener("click", e => {
        const vs = sceneUi();
        if (!vs.placingPin || vs.roomFilter === "overview") { return; }
        const svg = e.target?.closest?.(".mp-scene-svg");
        if (!svg || e.target?.closest?.(".mp-hotspot")) { return; }
        const pt = clientToSvgPoint(svg, e.clientX, e.clientY);
        const focusedPropId = vs.focusedPropId || null;
        const snap = focusedPropId ? null : findNearestProp(svg, pt.x, pt.y);
        const sx = snap ? snap.x : clampCoord(pt.x, 28, SCENE_W - 28);
        const sy = snap ? Math.max(60, snap.y - 20) : clampCoord(pt.y, 60, SCENE_H - 36);
        const dom = sceneToDomain(sx, sy);
        const activePalace = (state.memoryPalaces || []).find(p => p.rooms?.some(r => r.id === vs.roomFilter)) || (state.memoryPalaces || [])[0] || null;
        const rooms = activePalace?.rooms || [];
        const targetRoomId = (vs.roomFilter && vs.roomFilter !== "all" && vs.roomFilter !== "overview") ? vs.roomFilter : (rooms[0]?.id || null);
        const focusedProp = focusedPropId ? rooms.flatMap(r => r.props || []).find(p => p.id === focusedPropId) : null;
        vs.placingPin = false;
        vs.pendingPin = {
            x: dom.x,
            y: dom.y,
            roomId: targetRoomId,
            propId: focusedPropId || snap?.propId || null,
            propLabel: focusedProp?.label || snap?.propLabel || null,
        };
        render();
    });

    document.addEventListener("change", async e => {
        const input = e.target;
        const palaceId = input?.dataset?.mpsPhotoInput;
        const file = input?.files?.[0];
        if (!palaceId || !file) { return; }
        try {
            const vault = getVault();
            if (vault.vaultOn() && !vault.getVaultKey()) {
                toast("Unlock the Vault to save a private room photo.", false, { tone: "warn" });
                return;
            }
            const palace = (state.memoryPalaces || []).find(p => p && p.id === palaceId);
            const prevBgId = palace?.bgMediaId || null;
            const blob = await compressPhotoFile(file);
            const media = getMedia();
            const record = await media.putMedia(
                blob,
                { kind: "image", mime: blob.type || "image/jpeg", ownerSlice: "memoryPalaces", ownerId: palaceId },
                { encrypt: vault.vaultOn(), cryptoKey: vault.getVaultKey() }
            );
            if (!record?.id) {
                toast("Could not save room photo.", false, { tone: "err" });
                return;
            }
            const res = await dispatch("palace/updateMeta", { palaceId, bgMediaId: record.id, backdropDataUrl: null });
            if (res?.ok) {
                if (prevBgId && prevBgId !== record.id) {
                    bgUrlCache.delete(prevBgId);
                    await media.releaseMediaOwner(prevBgId, "memoryPalaces", palaceId).catch(() => {});
                }
                toast("Room photo saved on this device.", false, { tone: "ok" });
                render();
            } else if (res?.error) {
                await media.releaseMediaOwner(record.id, "memoryPalaces", palaceId).catch(() => {});
                toast(res.error, false, { tone: "err" });
            }
        } catch (err) {
            toast(err?.message || "Could not process photo.", false, { tone: "err" });
        } finally {
            input.value = "";
        }
    });
}

onAction("data-mps-toggle", el => {
    const vs = sceneUi();
    const key = el.dataset.mpsToggle;
    if (key === "decorate") { vs.showDecorate = !vs.showDecorate; }
    if (key === "pinEdit") { vs.showPinEdit = !vs.showPinEdit; }
    if (key === "swapTpl") {
        vs.showSwapTpl = !vs.showSwapTpl;
        if (vs.showSwapTpl) { vs.swapTplPage = 1; }
    }
    if (key === "placePin") {
        vs.placingPin = !vs.placingPin;
        if (vs.placingPin) { vs.pendingPin = null; }
    }
    render();
});

function selectSceneRoom(nextRoom) {
    const vs = sceneUi();
    const target = nextRoom || "overview";
    vs.roomFilter = target;
    vs.focusedPropId = null;
    vs.showSwapTpl = false;
    if (target !== "all" && target !== "overview") {
        uiState.selectedRoomId = target;
    }
    vs.selectedLocusId = null;
    vs.revealedId = null;
    vs.selectedPropId = null;
    uiState.scenePinPage = 1;
    render();
}

onAction("data-mps-room", el => {
    selectSceneRoom(el.dataset.mpsRoom);
});

onAction("data-mps-zoom-prop", el => {
    const vs = sceneUi();
    const propId = el.dataset.mpsZoomProp || null;
    const roomId = el.dataset.mpsZoomRoom || vs.roomFilter;
    if (roomId && roomId !== "overview" && roomId !== "all") {
        vs.roomFilter = roomId;
        uiState.selectedRoomId = roomId;
    }
    vs.focusedPropId = propId;
    vs.selectedPropId = propId;
    vs.selectedLocusId = null;
    vs.revealedId = null;
    vs.placingPin = false;
    vs.pendingPin = null;
    vs.showSwapTpl = false;
    uiState.scenePinPage = 1;
    render();
});

onAction("data-mps-zoom-out", el => {
    const vs = sceneUi();
    const level = el.dataset.mpsZoomOut || "zone";
    if (level === "overview") {
        vs.roomFilter = "overview";
        vs.focusedPropId = null;
        vs.selectedPropId = null;
    } else {
        vs.focusedPropId = null;
    }
    vs.selectedLocusId = null;
    vs.revealedId = null;
    vs.placingPin = false;
    vs.pendingPin = null;
    vs.showSwapTpl = false;
    uiState.scenePinPage = 1;
    render();
});

onAction("data-mps-overview-page", el => {
    const vs = sceneUi();
    vs.overviewPage = Math.max(1, Number(el.dataset.mpsOverviewPage) || 1);
    render();
});

onAction("data-mps-prop-variant", async el => {
    const res = await dispatch("palace/updateProp", {
        palaceId: el.dataset.mpsPropP,
        roomId: el.dataset.mpsPropR,
        propId: el.dataset.mpsPropId,
        variant: el.dataset.mpsPropVariant || "",
        templateId: "",
    });
    if (res?.ok) {
        toast("Item style updated.", false, { tone: "ok", duration: 1500 });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onAction("data-mps-set-tpl", async el => {
    const nextTplId = el.dataset.mpsSetTpl || "";
    const res = await dispatch("palace/updateProp", {
        palaceId: el.dataset.mpsPropP,
        roomId: el.dataset.mpsPropR,
        propId: el.dataset.mpsPropId,
        templateId: nextTplId,
    });
    if (res?.ok) {
        toast(nextTplId ? "Template applied." : "Reset to default artwork.", false, { tone: "ok", duration: 1500 });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onAction("data-mps-swap-cat", el => {
    const vs = sceneUi();
    vs.swapTplCat = el.dataset.mpsSwapCat || "all";
    vs.swapTplPage = 1;
    render();
});

onAction("data-mps-swap-page", el => {
    const vs = sceneUi();
    vs.swapTplPage = Math.max(1, Number(el.dataset.mpsSwapPage) || 1);
    render();
});

let swapSearchTimer = null;
if (typeof document !== "undefined" && !document.documentElement.dataset.mpsSwapSearchBound) {
    document.documentElement.dataset.mpsSwapSearchBound = "1";
    document.addEventListener("input", e => {
        const el = e.target;
        if (el && el.id === "mps-swap-search") {
            const vs = sceneUi();
            vs.swapTplQuery = el.value;
            vs.swapTplPage = 1;
            clearTimeout(swapSearchTimer);
            swapSearchTimer = setTimeout(() => {
                render();
                const next = document.getElementById("mps-swap-search");
                if (next) {
                    next.focus();
                    try { next.setSelectionRange(next.value.length, next.value.length); } catch { /* noop */ }
                }
            }, 150);
        }
    });
}

onSwipe("[data-mps-room-swipe]", {
    onLeft: (el, e) => {
        if (propDrag || pinDrag || e?.target?.closest?.(".mp-prop, .mp-hotspot")) { return; }
        if (el.dataset.mpsNextRoom) { selectSceneRoom(el.dataset.mpsNextRoom); }
    },
    onRight: (el, e) => {
        if (propDrag || pinDrag || e?.target?.closest?.(".mp-prop, .mp-hotspot")) { return; }
        if (el.dataset.mpsPrevRoom) { selectSceneRoom(el.dataset.mpsPrevRoom); }
    },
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

onAction("data-mps-photo-clear", async el => {
    const palaceId = el.dataset.mpsPhotoClear;
    const palace = (state.memoryPalaces || []).find(p => p && p.id === palaceId);
    const prevBgId = palace?.bgMediaId || null;
    const res = await dispatch("palace/updateMeta", { palaceId, bgMediaId: null, backdropDataUrl: null });
    if (res?.ok) {
        if (prevBgId) {
            bgUrlCache.delete(prevBgId);
            await getMedia().releaseMediaOwner(prevBgId, "memoryPalaces", palaceId).catch(() => {});
        }
        toast("Room photo removed.", false, { tone: "info" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onAction("data-mps-cancel-pin", () => {
    const vs = sceneUi();
    vs.pendingPin = null;
    vs.placingPin = false;
    render();
});

onSubmit("mps-quick-pin-form", async form => {
    const fd = new FormData(form);
    const sensory = String(fd.get("sensory") || "").trim();
    const rawCue = String(fd.get("cue") || "").trim();
    const cue = rawCue ? `${sensory} ${rawCue}` : sensory;
    const res = await dispatch("palace/addLocus", {
        palaceId: form.dataset.mpsP,
        roomId: form.dataset.mpsR,
        anchor: String(fd.get("anchor") || "").trim(),
        cue,
        fact: String(fd.get("fact") || "").trim(),
        x: Number(form.dataset.mpsX),
        y: Number(form.dataset.mpsY),
        propId: form.dataset.mpsPropId || null,
    });
    if (res?.ok) {
        const vs = sceneUi();
        vs.pendingPin = null;
        vs.selectedLocusId = res.locus?.id || null;
        toast("Pin placed on map.", false, { tone: "ok" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});
