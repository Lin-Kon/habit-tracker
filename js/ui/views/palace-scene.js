import { normalizeDiscoverCatalog } from "#domain/discover-catalog.js";
import { PROP_BOUNDS, recordRecall } from "#domain/memory-palace.js";
import { TEMPLATE_CATEGORIES, getSvgTemplateById, searchSvgTemplates } from "#domain/palace-template-catalog.js";
import { getPropVariants } from "#domain/palace-templates.js";
import { getViewState, state } from "#domain/state.js";
import { html } from "#ui/kit/template.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { scienceNote } from "#ui/kit/science-note.js";
import { runFeatureAction } from "#ui/kit/feature-slots.js";
import { PROP_PALETTE, PROP_SLOTS, propCloseupBackdrop, propInnerGraphic, renderTemplateSvg, sceneBackdrop } from "./palace-scene-art.js";
import { SCENE_H, SCENE_W, clampCoord, domainToScene, resolvePalaceBackdropUrl, sceneUi } from "./palace-scene-interactions.js";
import { ROOM_ACCENTS, formatIntervalShort, uiState } from "./palace-state.js";

const MAX_SCENE_PINS = 24;
const MAX_OVERVIEW_ZONES = 12;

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
    const total = loci.length;
    const cols = Math.max(4, Math.min(8, Math.ceil(Math.sqrt(total * 1.1))));
    const padX = 40;
    const padY = 64;
    const stepX = cols > 1 ? Math.floor((SCENE_W - padX * 2) / (cols - 1)) : 0;
    const rows = Math.max(1, Math.ceil(total / cols));
    const stepY = rows > 1 ? Math.min(54, Math.floor((SCENE_H - padY - 56) / (rows - 1))) : 0;
    return loci.map((locus, idx) => {
        if (locus.x !== null && locus.x !== undefined && locus.y !== null && locus.y !== undefined && Number.isFinite(Number(locus.x)) && Number.isFinite(Number(locus.y))) {
            const pt = domainToScene(locus.x, locus.y);
            return { locus, x: pt.x, y: pt.y };
        }
        const pinnedProp = locus.propId ? propsById.get(locus.propId) : null;
        if (pinnedProp) {
            const pt = domainToScene(pinnedProp.x, pinnedProp.y);
            return { locus, x: pt.x, y: Math.max(52, pt.y - 20) };
        }
        if (total <= slots.length) {
            let slotIdx = slots.findIndex((s, i) => !used.has(i) && s.match.test(`${locus.anchor} ${locus.roomName || ""}`));
            if (slotIdx < 0) { slotIdx = idx % slots.length; }
            used.add(slotIdx);
            const base = slots[slotIdx];
            return {
                locus,
                x: clampCoord(base.x, 40, SCENE_W - 40),
                y: clampCoord(base.y, 56, SCENE_H - 48),
            };
        }
        const row = Math.floor(idx / cols);
        const col = row % 2 === 0 ? (idx % cols) : (cols - 1 - (idx % cols));
        return {
            locus,
            x: clampCoord(padX + col * stepX, 34, SCENE_W - 34),
            y: clampCoord(padY + row * stepY, 52, SCENE_H - 44),
        };
    });
}

function renderPropGraphic(prop, palaceId, selectedPropId, pinCount = 0) {
    const isSelected = prop.id === selectedPropId;
    const pt = domainToScene(prop.x, prop.y);
    const badgeX = clampCoord(pt.x + 18, 22, SCENE_W - 22);
    const badgeY = clampCoord(pt.y - 18, 22, SCENE_H - 22);
    return html`<g class="mp-prop${isSelected ? " mp-prop-selected" : ""}" role="button" tabindex="0" aria-label="${prop.label} (${pinCount} pinned stops). Drag to move or double-click to zoom in." data-mps-prop="${prop.id}" data-mps-prop-p="${palaceId}" data-mps-prop-r="${prop.roomId}" data-mps-prop-x="${prop.x}" data-mps-prop-y="${prop.y}" data-mps-scene-x="${pt.x}" data-mps-scene-y="${pt.y}">
      <g class="mp-prop-inner">
        ${isSelected ? html`<circle class="mp-prop-ring" cx="${pt.x}" cy="${pt.y}" r="24" />` : ""}
        <circle class="mp-prop-hit" cx="${pt.x}" cy="${pt.y}" r="22" />
        ${propInnerGraphic(prop, pt)}
        ${pinCount > 0 ? html`
          <g class="mp-prop-badge" pointer-events="none">
            <circle cx="${badgeX}" cy="${badgeY}" r="9" />
            <text x="${badgeX}" y="${badgeY + 3.2}" text-anchor="middle">${pinCount}</text>
          </g>` : ""}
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

function sceneQuickPinForm(pendingPin, palaceId, rooms) {
    if (!pendingPin) { return ""; }
    const room = rooms.find(r => r.id === pendingPin.roomId) || rooms[0] || null;
    if (!room) { return ""; }
    return html`
      <form id="mps-quick-pin-form" class="mp-locus-form mp-locus-create mp-quick-pin" data-mps-p="${palaceId}" data-mps-r="${room.id}" data-mps-x="${pendingPin.x}" data-mps-y="${pendingPin.y}" data-mps-prop-id="${pendingPin.propId || ""}">
        <div class="mp-form-head">
          <span class="mp-form-title">New Pin at (${pendingPin.x}, ${pendingPin.y})</span>
          <span class="meta">${room.name}${pendingPin.propLabel ? ` · Snapped to ${pendingPin.propLabel}` : ""}</span>
        </div>
        <label class="mp-field">
          <span class="mp-field-label">Anchor</span>
          <input name="anchor" type="text" placeholder="e.g. Brass Doorknob" required>
        </label>
        <label class="mp-field">
          <span class="mp-field-label">Cue <span class="mp-field-opt">(optional)</span></span>
          <input name="cue" type="text" aria-label="Cue detail" placeholder="Optional retrieval cue (e.g. [Cloze], [Contrast])">
        </label>
        <label class="mp-field">
          <span class="mp-field-label">Fact to Remember</span>
          <textarea name="fact" rows="2" placeholder="What do you want to recall here?" required></textarea>
        </label>
        <div class="mp-form-actions">
          <button type="button" class="btn" data-mps-cancel-pin>Cancel</button>
          <button type="submit" class="btn primary">Add Pin</button>
        </div>
      </form>`;
}

const SCENE_RATINGS = [
    { q: 1, label: "Blanked", primary: false },
    { q: 3, label: "Hard", primary: false },
    { q: 4, label: "Good", primary: false },
    { q: 5, label: "Vivid", primary: true },
];


function sceneRecallBox(selected, palaceId, today) {
    const previewToday = today || new Date().toISOString().slice(0, 10);
    return html`
        <div class="mp-reveal-box">
          <div class="mp-fact-text"><b>Fact:</b> ${selected.fact}</div>
          <span class="mp-rating-prompt">How well did you recall this?</span>
          <div class="mp-recall-actions" role="group" aria-label="Rate recall">
            ${SCENE_RATINGS.map(r => {
                const nextInt = formatIntervalShort(recordRecall(selected, r.q, previewToday).intervalDays);
                return html`<button type="button" class="btn mp-rate-btn${r.primary ? " primary" : ""}" aria-label="${r.label}, next in ${nextInt}" title="Next review in ${nextInt}" data-mps-q="${r.q}" data-mps-p="${palaceId}" data-mps-r="${selected.roomId}" data-mps-l="${selected.id}"><span>${r.label}</span><span class="mp-rate-int">${nextInt}</span></button>`;
            })}
          </div>
        </div>`;
}

function sceneInspector(selected, today, palaceId, roomProps = [], stepInfo = null) {
    if (!selected) {
        return html`<div class="mp-scene-inspector mp-empty-hint">Select a numbered marker on the schematic to inspect or test recall.</div>`;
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
        ${isRevealed ? sceneRecallBox(selected, palaceId, today) : ""}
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
    if (rooms.length > 6) {
        return html`
          <div class="mp-scene-rooms mp-zone-select-row">
            <label class="mp-inline-field">View
              <select id="mps-room-select" aria-label="Scene zone">
                <option value="overview"${activeRoomFilter === "overview" ? " selected" : ""}>All Zones (${rooms.length})</option>
                ${rooms.map(r => html`<option value="${r.id}"${activeRoomFilter === r.id ? " selected" : ""}>${r.name} (${(r.loci || []).length})</option>`)}
              </select>
            </label>
          </div>`;
    }
    return html`
      <div class="mp-scene-rooms" role="group" aria-label="Scene room filter">
        <button type="button" aria-pressed="${String(activeRoomFilter === "overview")}" class="mp-room-tab${activeRoomFilter === "overview" ? " on" : ""}" data-mps-room="overview">All</button>
        ${rooms.map(r => html`
        <button type="button" aria-pressed="${String(activeRoomFilter === r.id)}" class="mp-room-tab${activeRoomFilter === r.id ? " on" : ""}" data-mps-room="${r.id}">${r.name} <span class="mp-tab-count">${(r.loci || []).length}</span></button>`)}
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

function sceneHotspotPin({ locus, x, y }, idx, today, activeId, palaceId) {
    const isDue = !locus.nextReview || locus.nextReview <= today;
    const isMastered = (locus.reps || 0) >= 3;
    const isSelected = locus.id === activeId;
    const statusCls = isDue ? " mp-hotspot-due" : isMastered ? " mp-hotspot-mastered" : "";
    const cls = `mp-hotspot${statusCls}${isSelected ? " mp-hotspot-active" : ""}`;
    return html`
        <g class="${cls}" role="button" tabindex="0" aria-label="Stop ${idx + 1}: ${locus.anchor}. Drag or use arrow keys to move." data-mps-pick="${locus.id}" data-mp-locus-id="${locus.id}" data-mps-p="${palaceId}" data-mps-r="${locus.roomId}" data-mps-pin-x="${x}" data-mps-pin-y="${y}">
          <g class="mp-hotspot-inner">
            <circle class="mp-hotspot-ring" cx="${x}" cy="${y}" r="21" />
            <circle class="mp-hotspot-dot" cx="${x}" cy="${y}" r="10" />
            <text class="mp-pin-num" x="${x}" y="${y + 3.5}" text-anchor="middle">${idx + 1}</text>
          </g>
        </g>`;
}

function renderPendingPinMarker(pendingPin) {
    if (!pendingPin) { return ""; }
    const pt = domainToScene(pendingPin.x, pendingPin.y);
    return html`
      <g class="mp-pending-pin" pointer-events="none">
        <circle class="mp-pending-ring" cx="${pt.x}" cy="${pt.y}" r="18" />
        <line x1="${pt.x - 10}" y1="${pt.y}" x2="${pt.x + 10}" y2="${pt.y}" />
        <line x1="${pt.x}" y1="${pt.y - 10}" x2="${pt.x}" y2="${pt.y + 10}" />
      </g>`;
}

function sceneLegend(count, totalCount = count) {
    if (!count) { return ""; }
    return html`
        <div class="mp-legend" aria-label="Pin status legend">
          <span class="mp-legend-item"><span class="mp-legend-dot" style="--c:var(--amber)"></span>Due</span>
          <span class="mp-legend-item"><span class="mp-legend-dot" style="--c:var(--indigo)"></span>Learning</span>
          <span class="mp-legend-item"><span class="mp-legend-dot" style="--c:var(--emerald)"></span>Mastered</span>
          ${totalCount > count ? html`<span class="meta">Showing ${count} of ${totalCount} pins · filter by zone to see more</span>` : ""}
        </div>`;
}

function renderSchematicGrid() {
    const lines = [];
    for (let x = 40; x < SCENE_W; x += 40) {
        lines.push(html`<line class="mp-grid-line" x1="${x}" y1="0" x2="${x}" y2="${SCENE_H}" />`);
    }
    for (let y = 40; y < SCENE_H; y += 40) {
        lines.push(html`<line class="mp-grid-line" x1="0" y1="${y}" x2="${SCENE_W}" y2="${y}" />`);
    }
    return html`<rect class="mp-schematic-bg" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}" />${lines}`;
}

function renderSceneBackdropLayer(activePalace, themeKey) {
    const bgHref = resolvePalaceBackdropUrl(activePalace);
    if (bgHref) {
        return html`<image href="${bgHref}" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}" preserveAspectRatio="xMidYMid slice" /><rect class="mp-backdrop-scrim" x="0" y="0" width="${SCENE_W}" height="${SCENE_H}" />`;
    }
    if (state.settings?.palacePrefs?.useIllustratedBackdrop !== false) {
        return sceneBackdrop(themeKey);
    }
    return renderSchematicGrid();
}

function renderRouteLayer(hotspots, activeId, showRoutePath) {
    if (!showRoutePath || hotspots.length <= 1) { return ""; }
    const activeHotspotIdx = hotspots.findIndex(h => h.locus.id === activeId);
    const progressPoints = activeHotspotIdx > 0
        ? hotspots.slice(0, activeHotspotIdx + 1).map(h => `${h.x},${h.y}`).join(" ")
        : "";
    return html`<polyline class="mp-route-line" points="${hotspots.map(h => `${h.x},${h.y}`).join(" ")}" />${progressPoints ? html`<polyline class="mp-route-progress" points="${progressPoints}" />` : ""}`;
}

function getRoomSwipeAttrs(rooms, activeRoomFilter, placingPin) {
    const roomIds = rooms.length ? ["all", ...rooms.map(r => r.id)] : [];
    if (roomIds.length <= 1 || placingPin) { return ""; }
    const curIdx = Math.max(0, roomIds.indexOf(activeRoomFilter));
    const prevId = roomIds[(curIdx - 1 + roomIds.length) % roomIds.length];
    const nextId = roomIds[(curIdx + 1) % roomIds.length];
    return ` data-mps-room-swipe data-mps-prev-room="${prevId}" data-mps-next-room="${nextId}"`;
}

function renderOverviewTile(room, i, layout, today) {
    const { cols, padX, padY, gap, tileW, tileH } = layout;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padX + col * (tileW + gap);
    const y = padY + row * (tileH + gap);
    const loci = room.loci || [];
    const due = loci.filter(l => !l.suspended && (!l.nextReview || l.nextReview <= today)).length;
    const propCount = (room.props || []).length;
    const accent = ROOM_ACCENTS[room.color || "indigo"] || ROOM_ACCENTS.indigo;
    const maxChars = cols === 1 ? 30 : cols === 2 ? 16 : 11;
    const rawName = String(room.name || "Zone");
    const name = rawName.length > maxChars ? `${rawName.slice(0, maxChars - 1)}…` : rawName;
    const metaTxt = `${loci.length} stops${propCount ? ` · ${propCount} items` : ""}`;
    const pill = due > 0
        ? html`<rect class="mp-ov-due-bg" width="52" height="16" rx="8" /><text class="mp-ov-due-txt" x="26" y="11.5" text-anchor="middle">${due} due</text>`
        : html`<rect class="mp-ov-ok-bg" width="56" height="16" rx="8" /><text class="mp-ov-ok-txt" x="28" y="11.5" text-anchor="middle">Caught up</text>`;
    return html`
      <g class="mp-ov-room" role="button" tabindex="0" aria-label="Open ${rawName}: ${loci.length} stops, ${due} due" data-mps-room="${room.id}">
        <rect class="mp-ov-bg" x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="10" />
        <rect class="mp-ov-stripe" x="${x}" y="${y}" width="5" height="${tileH}" rx="2.5" style="fill:${accent}" />
        <text class="mp-ov-name" x="${x + 13}" y="${y + 24}">${name}</text>
        <text class="mp-ov-meta" x="${x + 13}" y="${y + 42}">${metaTxt}</text>
        <g transform="translate(${x + 13},${y + tileH - 22})">${pill}</g>
      </g>`;
}

function renderOverviewPager(start, shownCount, total, page, totalPages) {
    return paginationBar({
        page,
        totalPages,
        summary: `Zones ${start + 1}–${Math.min(total, start + shownCount)} of ${total}`,
        attr: "data-mps-overview-page",
        label: "Overview zone pagination",
        className: "mp-scene-pager",
    });
}

function renderOverviewSvg(ctx) {
    const { activePalace, rooms, today, vs } = ctx;
    const creator = activePalace.attribution?.creatorName;
    const totalPages = Math.max(1, Math.ceil(rooms.length / MAX_OVERVIEW_ZONES));
    const page = Math.max(1, Math.min(totalPages, Number(vs.overviewPage) || 1));
    vs.overviewPage = page;
    const start = (page - 1) * MAX_OVERVIEW_ZONES;
    const slice = rooms.slice(start, start + MAX_OVERVIEW_ZONES);
    const cols = slice.length <= 2 ? 1 : slice.length <= 6 ? 2 : 3;
    const rowsCount = Math.max(1, Math.ceil(slice.length / cols));
    const padX = 16;
    const padY = 24;
    const gap = 10;
    const tileW = Math.floor((SCENE_W - padX * 2 - gap * (cols - 1)) / cols);
    const tileH = Math.min(118, Math.max(66, Math.floor((SCENE_H - padY - 36 - gap * (rowsCount - 1)) / rowsCount)));
    const layout = { cols, padX, padY, gap, tileW, tileH };
    const tiles = slice.map((room, i) => renderOverviewTile(room, i, layout, today));
    return html`
      <div class="mp-scene-frame">
        <svg class="mp-scene-svg" viewBox="0 0 ${SCENE_W} ${SCENE_H}" role="img" aria-label="${activePalace.name} holistic floor plan">
          ${renderSchematicGrid()}
          ${tiles.length ? tiles : html`<text x="${SCENE_W / 2}" y="${SCENE_H / 2}" text-anchor="middle" class="mp-ov-meta">No zones yet</text>`}
          <text class="mp-watermark" x="${SCENE_W - 14}" y="${SCENE_H - 12}" text-anchor="end">${creator ? `${creator} · Life OS` : "Life OS"}</text>
        </svg>
        ${creator ? html`<span class="mp-creator-badge mp-scene-credit">By ${creator}</span>` : ""}
      </div>
      ${renderOverviewPager(start, slice.length, rooms.length, page, totalPages)}`;
}

function sceneBreadcrumbs(ctx) {
    if (ctx.isOverview) {
        return html`
          <nav class="mp-scene-crumbs" aria-label="Spatial zoom level">
            <span class="mp-crumb-cur">All Zones (${ctx.rooms.length})</span>
            <span class="muted mp-crumb-hint">Click any zone to enter room</span>
          </nav>`;
    }
    if (ctx.focusedProp) {
        return html`
          <nav class="mp-scene-crumbs" aria-label="Spatial zoom level">
            <button type="button" class="mp-crumb-btn" data-mps-zoom-out="overview">All Zones</button>
            <span class="mp-crumb-sep" aria-hidden="true">›</span>
            <button type="button" class="mp-crumb-btn" data-mps-zoom-out="zone">${ctx.targetRoom?.name || "Zone"}</button>
            <span class="mp-crumb-sep" aria-hidden="true">›</span>
            <span class="mp-crumb-cur">${ctx.focusedProp.label}</span>
          </nav>`;
    }
    return html`
      <nav class="mp-scene-crumbs" aria-label="Spatial zoom level">
        <button type="button" class="mp-crumb-btn" data-mps-zoom-out="overview">All Zones</button>
        <span class="mp-crumb-sep" aria-hidden="true">›</span>
        <span class="mp-crumb-cur">${ctx.targetRoom?.name || "Zone"}</span>
      </nav>`;
}

function sceneZoomPropBar(ctx) {
    if (ctx.isOverview || ctx.focusedProp || !ctx.selectedProp) { return ""; }
    const count = ctx.propPinCounts.get(ctx.selectedProp.id) || 0;
    return html`
      <div class="mp-zoom-prop-bar">
        <span class="mp-zoom-prop-info"><b>${ctx.selectedProp.label}</b> · <span class="muted">${count} stop${count === 1 ? "" : "s"} attached</span></span>
        <button type="button" class="btn primary mp-zoom-prop-btn" data-mps-zoom-prop="${ctx.selectedProp.id}" data-mps-zoom-room="${ctx.selectedProp.roomId}">Zoom in ›</button>
      </div>`;
}

function getDiscoverBooks() {
    if (state.settings?.palacePrefs?.showDiscoverShelf === false) { return []; }
    const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
    const books = catalog.filter(it => it.type === "book");
    const order = { ongoing: 0, planned: 1, done: 2 };
    return books.sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3));
}

function renderDiscoverBookshelfLayer(books) {
    if (!books.length) { return ""; }
    const shown = books.slice(0, 6);
    const shelfY = SCENE_H - 12;
    const startX = 14;
    const slotW = 11;
    const gap = 3;
    const totalW = shown.length * slotW + Math.max(0, shown.length - 1) * gap;
    const spines = shown.map((b, i) => {
        const x = startX + i * (slotW + gap);
        const h = b.status === "ongoing" ? 26 : b.status === "done" ? 21 : 17;
        const y = shelfY - h - 2;
        const cls = `mp-discover-spine${b.status === "ongoing" ? " is-ongoing" : b.status === "done" ? " is-done" : ""}`;
        const meta = [b.title, b.status, b.progress].filter(Boolean).join(" · ");
        return html`<g><title>${meta}</title><rect class="${cls}" x="${x}" y="${y}" width="${slotW}" height="${h}" rx="1.5" /><rect class="mp-discover-spine-band" x="${x + 2}" y="${y + 4}" width="${slotW - 4}" height="2" rx="1" /></g>`;
    });
    const labelX = startX + totalW + 8;
    const ongoing = books.filter(b => b.status === "ongoing").length;
    const labelTxt = ongoing ? `${ongoing} reading` : `${books.length} books`;
    return html`
      <g class="mp-discover-shelf" role="button" tabindex="0" aria-label="Open Discover Library bookshelf (${books.length} books, ${ongoing} ongoing)" data-mps-open-library="1">
        <title>Open Discover Library (${books.length} saved books)</title>
        <rect class="mp-discover-shelf-plank" x="${startX - 4}" y="${shelfY - 2}" width="${totalW + 8}" height="3.5" rx="1.5" />
        ${spines}
        <text class="mp-discover-shelf-lbl" x="${labelX}" y="${shelfY - 3}">${labelTxt}</text>
      </g>`;
}

function sceneDiscoverShelfBar(books) {
    if (!books.length) { return ""; }
    const ongoing = books.filter(b => b.status === "ongoing").length;
    return html`
      <div class="mp-shelf-summary" aria-label="Saved Discover books on room shelf">
        <span><b>Room shelf:</b> ${books.length} ${books.length === 1 ? "book" : "books"}${ongoing ? ` · ${ongoing} ongoing` : ""}</span>
        <button type="button" class="btn-ghost" data-mps-open-library="1">Library →</button>
      </div>`;
}

function renderSceneFrame(ctx, showRoutePath) {
    if (ctx.isOverview) { return renderOverviewSvg(ctx); }
    const { activePalace, themeKey, activeProps, selectedProp, focusedProp, propPinCounts, hotspots, today, activeId, activeHotspot, vs, discoverBooks } = ctx;
    const creator = activePalace.attribution?.creatorName;
    const roomSwipeAttrs = focusedProp ? "" : getRoomSwipeAttrs(ctx.rooms, ctx.activeRoomFilter, vs.placingPin);
    const frameCls = `mp-scene-frame${vs.placingPin ? " mp-scene-placing" : ""}${focusedProp ? " mp-scene-closeup" : ""}`;
    const ariaLabel = focusedProp
        ? `${focusedProp.label} close-up view inside ${ctx.targetRoom?.name || "zone"}`
        : `${activePalace.name} interactive room scene`;
    return html`
      <div class="${frameCls}"${roomSwipeAttrs}>
        <svg class="mp-scene-svg" viewBox="0 0 ${SCENE_W} ${SCENE_H}" role="img" aria-label="${ariaLabel}">
          ${focusedProp ? propCloseupBackdrop(focusedProp) : renderSceneBackdropLayer(activePalace, themeKey)}
          ${focusedProp ? "" : activeProps.map(prop => renderPropGraphic(prop, activePalace.id, selectedProp?.id || null, propPinCounts.get(prop.id) || 0))}
          ${renderRouteLayer(hotspots, activeId, showRoutePath)}
          ${hotspots.map((h, i) => sceneHotspotPin(h, i, today, activeId, activePalace.id))}
          ${renderPendingPinMarker(vs.pendingPin)}
          ${activeHotspot ? pinLabelPill(activeHotspot.locus.anchor, activeHotspot.x, activeHotspot.y) : ""}
          ${focusedProp ? "" : renderDiscoverBookshelfLayer(discoverBooks)}
          <text class="mp-watermark" x="${SCENE_W - 14}" y="${SCENE_H - 12}" text-anchor="end">${creator ? `${creator} · Life OS` : "Life OS"}</text>
        </svg>
        ${vs.placingPin ? html`<div class="mp-place-hint">${focusedProp ? `Tap on ${focusedProp.label} to place a pin` : "Tap anywhere on the map to place a pin"}</div>` : ""}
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
    const isOverview = vs.roomFilter === "overview" || vs.roomFilter === "all" && !rooms.some(r => r.id === uiState.selectedRoomId) && rooms.length > 0 && vs.roomFilter === "overview";
    const activeRoomFilter = isOverview
        ? "overview"
        : (rooms.some(r => r.id === vs.roomFilter)
            ? vs.roomFilter
            : (rooms.some(r => r.id === uiState.selectedRoomId) ? uiState.selectedRoomId : (rooms[0]?.id || "overview")));
    const finalIsOverview = activeRoomFilter === "overview";
    const zoneLoci = finalIsOverview ? [] : allLoci.filter(l => l.roomId === activeRoomFilter);
    const activeProps = (finalIsOverview ? [] : rooms.filter(r => r.id === activeRoomFilter))
        .flatMap(r => (r.props || []).map(p => ({ ...p, roomId: r.id, roomName: r.name })));
    const propPinCounts = new Map();
    for (const l of zoneLoci) {
        if (l.propId) { propPinCounts.set(l.propId, (propPinCounts.get(l.propId) || 0) + 1); }
    }
    const focusedProp = (!finalIsOverview && vs.focusedPropId)
        ? (activeProps.find(p => p.id === vs.focusedPropId) || null)
        : null;
    if (vs.focusedPropId && !focusedProp) { vs.focusedPropId = null; }
    const scopedLoci = focusedProp ? zoneLoci.filter(l => l.propId === focusedProp.id) : zoneLoci;
    const pinPages = Math.max(1, Math.ceil(scopedLoci.length / MAX_SCENE_PINS));
    const pinPage = Math.max(1, Math.min(pinPages, Number(uiState.scenePinPage) || 1));
    uiState.scenePinPage = pinPage;
    const pinStart = (pinPage - 1) * MAX_SCENE_PINS;
    const visibleLoci = scopedLoci.slice(pinStart, pinStart + MAX_SCENE_PINS);
    const targetRoom = finalIsOverview ? null : (rooms.find(r => r.id === activeRoomFilter) || rooms[0] || null);
    const selectedProp = activeProps.find(p => p.id === vs.selectedPropId) || null;
    const themeKey = normalizeTheme(activePalace.theme);
    const hotspots = assignHotspots(visibleLoci, themeKey, new Map(activeProps.map(p => [p.id, p])));
    const highlightedId = getViewState("palace", { highlightLocusId: null }).highlightLocusId;
    const activeId = vs.selectedLocusId || highlightedId || (visibleLoci[0]?.id ?? null);
    const activeHotspot = hotspots.find(h => h.locus.id === activeId) || null;
    const selected = activeHotspot ? activeHotspot.locus : (visibleLoci.find(l => l.id === activeId) || null);
    const selectedRoomProps = selected ? activeProps.filter(p => p.roomId === selected.roomId) : [];
    const discoverBooks = getDiscoverBooks();
    return { activePalace, today, vs, rooms, activeRoomFilter, isOverview: finalIsOverview, zoneLoci, scopedLoci, visibleLoci, pinPage, pinPages, pinStart, activeProps, propPinCounts, targetRoom, selectedProp, focusedProp, themeKey, hotspots, activeId, activeHotspot, selected, selectedRoomProps, discoverBooks };
}

function scenePinPager(ctx) {
    if (ctx.isOverview) { return ""; }
    const start = ctx.pinStart + 1;
    const end = Math.min(ctx.scopedLoci.length, ctx.pinStart + ctx.visibleLoci.length);
    const scopeName = ctx.focusedProp ? ctx.focusedProp.label : (ctx.targetRoom?.name || "zone");
    return paginationBar({
        page: ctx.pinPage,
        totalPages: ctx.pinPages,
        summary: `Showing pins ${start}–${end} of ${ctx.scopedLoci.length} in ${scopeName} (max ${MAX_SCENE_PINS})`,
        attr: "data-mps-pin-page",
        label: "Map pin pagination",
        className: "mp-scene-pager",
    });
}

if (typeof document !== "undefined" && !document.documentElement.dataset.mpsSceneBound) {
    document.documentElement.dataset.mpsSceneBound = "1";
    document.addEventListener("change", e => {
        const el = e.target;
        if (el && el.id === "mps-room-select") {
            const vs = sceneUi();
            vs.roomFilter = el.value || "overview";
            vs.focusedPropId = null;
            vs.selectedPropId = null;
            vs.selectedLocusId = null;
            vs.revealedId = null;
            uiState.scenePinPage = 1;
            render();
        }
    });
}

onAction("data-mps-pin-page", el => {
    uiState.scenePinPage = Math.max(1, Number(el.dataset.mpsPinPage) || 1);
    const vs = sceneUi();
    vs.selectedLocusId = null;
    vs.revealedId = null;
    render();
});

onAction("data-mps-open-library", () => {
    runFeatureAction("discover:openTab", "library");
});

function sceneSwapTemplateDrawer(ctx) {
    const vs = ctx.vs;
    const customTemplates = Array.isArray(state.settings?.customSvgTemplates) ? state.settings.customSvgTemplates : [];
    const res = searchSvgTemplates({
        category: vs.swapTplCat || "all",
        query: vs.swapTplQuery || "",
        page: Number(vs.swapTplPage) || 1,
        pageSize: 6,
        customTemplates,
    });
    const activeTplId = ctx.focusedProp.templateId || "";
    return html`
      <div class="mp-swap-drawer" role="region" aria-label="Swap close-up SVG template">
        <div class="mp-tpl-filters">
          <input id="mps-swap-search" class="mp-search" type="search" value="${vs.swapTplQuery || ""}" placeholder="Search 180+ templates..." aria-label="Search templates to swap">
          ${activeTplId ? html`<button type="button" class="nb" data-mps-set-tpl="" data-mps-prop-p="${ctx.activePalace.id}" data-mps-prop-r="${ctx.focusedProp.roomId}" data-mps-prop-id="${ctx.focusedProp.id}">Reset default</button>` : ""}
        </div>
        <div class="mp-zone-rail" role="group" aria-label="Template category filter">
          <button type="button" aria-pressed="${String((vs.swapTplCat || "all") === "all")}" class="mp-zone-pill${(vs.swapTplCat || "all") === "all" ? " on" : ""}" data-mps-swap-cat="all">All</button>
          ${TEMPLATE_CATEGORIES.map(c => html`
            <button type="button" aria-pressed="${String(vs.swapTplCat === c.id)}" class="mp-zone-pill${vs.swapTplCat === c.id ? " on" : ""}" data-mps-swap-cat="${c.id}">${c.label}</button>`)}
        </div>
        <div class="mp-swap-grid">
          ${res.items.length ? res.items.map(t => html`
            <button type="button" class="mp-swap-card${activeTplId === t.id ? " on" : ""}" data-mps-set-tpl="${t.id}" data-mps-prop-p="${ctx.activePalace.id}" data-mps-prop-r="${ctx.focusedProp.roomId}" data-mps-prop-id="${ctx.focusedProp.id}" title="${t.name}">
              <span class="mp-swap-thumb"><svg viewBox="0 0 360 450" class="mp-gal-svg" aria-hidden="true">${renderTemplateSvg(t)}</svg></span>
              <span class="mp-swap-name">${t.shortName}</span>
            </button>`) : html`<p class="muted mp-empty-hint">No matching templates.</p>`}
        </div>
        ${paginationBar({
          page: res.page,
          totalPages: res.totalPages,
          summary: `${res.total} templates`,
          attr: "data-mps-swap-page",
          label: "Swap template pagination",
        })}
      </div>`;
}

function scenePropVariantBar(ctx) {
    if (!ctx.focusedProp) { return ""; }
    const variants = getPropVariants(ctx.focusedProp.kind);
    const customTemplates = Array.isArray(state.settings?.customSvgTemplates) ? state.settings.customSvgTemplates : [];
    const activeTpl = ctx.focusedProp.templateId ? getSvgTemplateById(ctx.focusedProp.templateId, customTemplates) : null;
    const activeVariant = !activeTpl && variants.length >= 2
        ? String(ctx.focusedProp.variant || variants[0].id).toLowerCase()
        : "";
    return html`
      <div class="mp-variant-bar" role="group" aria-label="${ctx.focusedProp.label} close-up style">
        ${variants.length >= 2 ? html`
          <span class="mp-variant-lbl">Style:</span>
          <div class="mp-variant-chips">
            ${variants.map(v => html`
              <button type="button" class="mp-prop-chip${activeVariant === v.id ? " on" : ""}" aria-pressed="${String(activeVariant === v.id)}" data-mps-prop-variant="${v.id}" data-mps-prop-p="${ctx.activePalace.id}" data-mps-prop-r="${ctx.focusedProp.roomId}" data-mps-prop-id="${ctx.focusedProp.id}">${v.label}</button>`)}
          </div>` : ""}
        ${activeTpl ? html`<span class="los-badge los-badge-active" title="${activeTpl.name}">${activeTpl.shortName}</span>` : ""}
        <button type="button" class="mp-prop-chip${ctx.vs.showSwapTpl ? " on" : ""}" data-mps-toggle="swapTpl" aria-expanded="${String(Boolean(ctx.vs.showSwapTpl))}">${ctx.vs.showSwapTpl ? "Hide templates" : "Swap template"}</button>
      </div>
      ${ctx.vs.showSwapTpl ? sceneSwapTemplateDrawer(ctx) : ""}`;
}

function sceneHeaderCopy(ctx) {
    if (ctx.isOverview) {
        return {
            title: `Palace Overview · ${ctx.rooms.length} Zones`,
            subtitle: "Bird's-eye floor plan. Tap a zone to zoom into the room.",
        };
    }
    if (ctx.focusedProp) {
        return {
            title: `${ctx.focusedProp.label} (${ctx.scopedLoci.length})`,
            subtitle: `Close-up inside ${ctx.targetRoom?.name || "zone"}. Drag stops onto exact spots or tap + Pin.`,
        };
    }
    return {
        title: `${ctx.targetRoom?.name || "Room Map"} (${ctx.zoneLoci.length})`,
        subtitle: "Drag markers or furniture. Select any item (or double-click) to zoom in.",
    };
}

function sceneHeaderActions(ctx) {
    if (ctx.isOverview) { return ""; }
    if (ctx.focusedProp) {
        return html`<div class="mp-controls">
            <button type="button" class="nb${ctx.vs.placingPin ? " on" : ""}" data-mps-toggle="placePin" aria-pressed="${String(Boolean(ctx.vs.placingPin))}">${ctx.vs.placingPin ? "Cancel Pin" : `+ Pin on ${ctx.focusedProp.label}`}</button>
            <button type="button" class="nb" data-mps-zoom-out="zone">‹ Back</button>
          </div>`;
    }
    return html`<div class="mp-controls">
        <button type="button" class="nb${ctx.vs.placingPin ? " on" : ""}" data-mps-toggle="placePin" aria-pressed="${String(Boolean(ctx.vs.placingPin))}">${ctx.vs.placingPin ? "Cancel Pin" : "+ Pin here"}</button>
        <button type="button" class="nb${ctx.vs.showDecorate ? " on" : ""}" data-mps-toggle="decorate" aria-pressed="${String(Boolean(ctx.vs.showDecorate))}">${ctx.vs.showDecorate ? "Done" : "Decorate"}</button>
      </div>`;
}

export function palaceSceneCard(activePalace, allLoci, today) {
    if (!activePalace) { return ""; }
    const ctx = resolveSceneState(activePalace, allLoci, today);
    const { showRoutePath, showLegend } = readPalacePrefs();
    const { title, subtitle } = sceneHeaderCopy(ctx);
    const inspector = ctx.isOverview ? "" : sceneInspector(ctx.selected, today, activePalace.id, ctx.selectedRoomProps, buildStepInfo(ctx.visibleLoci, ctx.activeId));
    return html`
    <div class="los-card mp-scene-wrap" aria-label="Interactive spatial room map">
      <div class="mp-head">
        <div><h3>${title}</h3><p class="muted mp-subtitle">${subtitle}</p></div>
        ${sceneHeaderActions(ctx)}
      </div>
      <div class="mp-scene-toolbar">${sceneRoomTabs(ctx.rooms, ctx.activeRoomFilter)}</div>
      ${sceneBreadcrumbs(ctx)}
      ${scenePropVariantBar(ctx)}
      ${scenePinPager(ctx)}
      ${renderSceneFrame(ctx, showRoutePath)}
      ${!ctx.isOverview && !ctx.focusedProp ? sceneDiscoverShelfBar(ctx.discoverBooks) : ""}
      ${sceneZoomPropBar(ctx)}
      ${!ctx.isOverview && showLegend ? sceneLegend(ctx.hotspots.length, ctx.scopedLoci.length) : ""}
      ${!ctx.isOverview && ctx.vs.pendingPin ? sceneQuickPinForm(ctx.vs.pendingPin, activePalace.id, ctx.rooms) : ""}
      ${!ctx.isOverview && !ctx.focusedProp && ctx.vs.showDecorate ? sceneDecorateBar(activePalace, ctx.targetRoom, ctx.activeProps, ctx.selectedProp) : ""}
      ${inspector}
      ${scienceNote("methodOfLoci", { label: "Why spatial loci work", compact: true })}
    </div>`;
}
