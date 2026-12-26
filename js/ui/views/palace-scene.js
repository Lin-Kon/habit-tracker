import { PROP_BOUNDS } from "#domain/memory-palace.js";
import { getViewState, state } from "#domain/state.js";
import { html } from "#ui/kit/template.js";
import { scienceNote } from "#ui/kit/science-note.js";
import { PROP_PALETTE, PROP_SLOTS, propInnerGraphic, sceneBackdrop } from "./palace-scene-art.js";
import { SCENE_H, SCENE_W, clampCoord, domainToScene, resolvePalaceBackdropUrl, sceneUi } from "./palace-scene-interactions.js";

/* palace-scene.js: Portrait 4:5 interactive Memory Palace Room Map card.
   SVG artwork lives in palace-scene-art.js; drag/keyboard/photo/action handlers
   live in palace-scene-interactions.js. */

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
            return { locus, x: pt.x, y: Math.max(96, pt.y - 20) };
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
    const hasPhoto = Boolean(activePalace.bgMediaId || activePalace.backdropDataUrl);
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

function renderSceneFrame(ctx, showRoutePath) {
    const { activePalace, themeKey, activeProps, selectedProp, hotspots, today, activeId, activeHotspot } = ctx;
    const creator = activePalace.attribution?.creatorName;
    const bgHref = resolvePalaceBackdropUrl(activePalace);
    const bgLayer = bgHref
        ? html`<image href="${bgHref}" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}" preserveAspectRatio="xMidYMid slice" /><rect class="mp-backdrop-scrim" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}" />`
        : sceneBackdrop(themeKey);
    const routeLayer = showRoutePath && hotspots.length > 1
        ? html`<polyline class="mp-route-line" points="${hotspots.map(h => `${h.x},${h.y}`).join(" ")}" />`
        : "";
    return html`
      <div class="mp-scene-frame">
        <svg class="mp-scene-svg" viewBox="0 0 ${SCENE_W} ${SCENE_H}" role="img" aria-label="${activePalace.name} interactive portrait scene">
          ${bgLayer}
          ${activeProps.map(prop => renderPropGraphic(prop, activePalace.id, selectedProp?.id || null))}
          ${routeLayer}
          ${hotspots.map((h, i) => sceneHotspotPin(h, i, today, activeId))}
          ${activeHotspot ? pinLabelPill(activeHotspot.locus.anchor, activeHotspot.x, activeHotspot.y) : ""}
          <text class="mp-watermark" x="${SCENE_W - 14}" y="${SCENE_H - 12}" text-anchor="end">${creator ? `${creator} · Life OS` : "Life OS"}</text>
        </svg>
        ${creator ? html`<span class="mp-creator-badge mp-scene-credit">By ${creator}</span>` : ""}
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

function resolveSceneState(activePalace, allLoci, today) {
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
    return { activePalace, today, vs, rooms, activeRoomFilter, visibleLoci, activeProps, targetRoom, selectedProp, themeKey, hotspots, activeId, activeHotspot, selected, selectedRoomProps };
}

export function palaceSceneCard(activePalace, allLoci, today) {
    if (!activePalace) { return ""; }
    const ctx = resolveSceneState(activePalace, allLoci, today);
    const { showRoutePath, showLegend } = readPalacePrefs();
    const decorateBtn = ctx.targetRoom
        ? html`<button type="button" class="nb${ctx.vs.showDecorate ? " on" : ""}" data-mps-toggle="decorate" aria-pressed="${String(Boolean(ctx.vs.showDecorate))}">${ctx.vs.showDecorate ? "Done" : "Decorate Room"}</button>`
        : "";
    return html`
    <div class="los-card mp-scene-wrap" aria-label="Interactive Memory Palace Scene">
      <div class="mp-head">
        <div>
          <h3>Room Map</h3>
          <p class="muted mp-subtitle">Tap a numbered pin to preview its cue and test your memory.</p>
        </div>
        ${decorateBtn}
      </div>
      <div class="mp-scene-toolbar">${sceneRoomTabs(ctx.rooms, ctx.activeRoomFilter)}</div>
      ${renderSceneFrame(ctx, showRoutePath)}
      ${showLegend ? sceneLegend(ctx.hotspots.length, ctx.visibleLoci.length) : ""}
      ${ctx.vs.showDecorate ? sceneDecorateBar(activePalace, ctx.targetRoom, ctx.activeProps, ctx.selectedProp) : ""}
      ${sceneInspector(ctx.selected, today, activePalace.id, ctx.selectedRoomProps, buildStepInfo(ctx.visibleLoci, ctx.activeId))}
      ${scienceNote("methodOfLoci", { label: "Why spatial rooms work", compact: true })}
    </div>`;
}
