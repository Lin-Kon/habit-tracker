import { state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { setPalacePref } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction, onInput, onSubmit, render } from "#ui/kit/ui-kit.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { toast } from "#ui/kit/toast.js";
import { scienceNote } from "#ui/kit/science-note.js";
import { knowledgeGraphCard } from "./knowledge-graph-card.js";
import { palaceShareCard } from "./palace-share-card.js";
import { ROOM_ACCENTS, SENSORY_CHANNELS, palaceVs, reportResult, uiState } from "./palace-state.js";

/* palace-zones.js: Zones & Memory Pins CRUD, Knowledge Bank placement tab,
   Palace Settings, and More tab for Memory Palace Studio. */

export function palaceKnowledgeTab(knowledge, palaces) {
  const populated = palaces.filter(p => (p.rooms || []).length);
  if (!knowledge.length) {
    return html`
      <div class="los-card mp-empty-state mp-deck-empty">
        <div class="mp-empty-ico" aria-hidden="true">🧠</div>
        <div class="mp-inspector-title">No unplaced ideas yet</div>
        <p class="muted">Save ideas into your Knowledge Bank to anchor them into any palace zone for spaced recall.</p>
        <button type="button" class="btn primary" data-mp-tab="explore">Back to Explore</button>
      </div>`;
  }
  if (!populated.length) {
    return html`
      <div class="los-card mp-empty-state mp-deck-empty">
        <div class="mp-inspector-title">Add a zone first</div>
        <p class="muted">Create at least one zone inside a palace to place your ${knowledge.length} saved ideas.</p>
        <button type="button" class="btn primary" data-mp-tab="explore">Open Explore</button>
      </div>`;
  }
  return html`
    <div class="los-card mp-kb-tab">
      <div class="mp-head">
        <div>
          <h3>Knowledge Bank</h3>
          <p class="muted mp-subtitle">Place saved ideas into a palace zone to practice active recall.</p>
        </div>
        <span class="los-badge los-badge-active">${knowledge.length} ready</span>
      </div>
      <div class="mp-kb-list">
        ${knowledge.slice(0, 12).map(item => html`
          <form class="kb-place-form row wrap" data-kb-id="${item.id}">
            <b>${item.title}</b>
            <select name="target" aria-label="Choose palace and zone">${populated.map(p => html`
              <optgroup label="${p.name}">${(p.rooms || []).map(room => html`
                <option value="${p.id}::${room.id}">${p.name} · ${room.name}</option>`)}
              </optgroup>`)}
            </select>
            <button type="submit" class="btn primary">Place</button>
          </form>`)}
      </div>
    </div>`;
}

function locusEditForm(activePalace, room, l) {
  return html`
      <form class="mp-locus-form mp-locus-tile editing" data-mp-edit-locus="${l.id}" data-mp-palace-id="${activePalace.id}" data-mp-room-id="${room.id}">
        <div class="mp-form-head">
          <span class="mp-form-title">Edit Pin</span>
          <span class="meta">${room.name}</span>
        </div>
        <label class="mp-field">
          <span class="mp-field-label">Anchor</span>
          <input name="anchor" type="text" value="${l.anchor}" placeholder="e.g. Brass Doorknob" required>
        </label>
        <label class="mp-field">
          <span class="mp-field-label">Sensory Cue <span class="mp-field-opt">(optional)</span></span>
          <input name="cue" type="text" value="${l.cue || ""}" placeholder="Picture an exaggerated, moving image linking anchor &amp; fact">
        </label>
        <label class="mp-field">
          <span class="mp-field-label">Fact to Remember</span>
          <textarea name="fact" rows="2" placeholder="What do you want to recall here?" required>${l.fact}</textarea>
        </label>
        <div class="mp-form-actions">
          <button type="button" class="btn" data-mp-edit-locus-cancel>Cancel</button>
          <button type="submit" class="btn primary">Save Changes</button>
        </div>
      </form>`;
}

function locusOrderControls(activePalace, room, l, orderInfo) {
  if (!orderInfo || orderInfo.total <= 1) { return ""; }
  return html`
    <button type="button" class="nb" title="Move earlier on route" aria-label="Move ${l.anchor} earlier" data-mp-move-locus="${l.id}" data-mp-move-p="${activePalace.id}" data-mp-move-r="${room.id}" data-mp-move-dir="-1"${orderInfo.index <= 0 ? " disabled" : ""}>↑</button>
    <button type="button" class="nb" title="Move later on route" aria-label="Move ${l.anchor} later" data-mp-move-locus="${l.id}" data-mp-move-p="${activePalace.id}" data-mp-move-r="${room.id}" data-mp-move-dir="1"${orderInfo.index >= orderInfo.total - 1 ? " disabled" : ""}>↓</button>`;
}

function palaceLocusTile(activePalace, room, l, today, highlightId, orderInfo = null) {
  if (uiState.editingLocusId === l.id) {
    return locusEditForm(activePalace, room, l);
  }
  const isDue = !l.nextReview || l.nextReview <= today;
  const isMastered = (l.reps || 0) >= 3;
  const tone = isDue ? "due" : isMastered ? "mastered" : "active";
  const open = uiState.expandedLoci.has(l.id) || highlightId === l.id;
  return html`
    <div class="mp-locus-tile mp-lt-${tone}${open ? " open" : ""}"${highlightId === l.id ? ` data-highlighted="true"` : ""}>
      <button type="button" class="mp-lt-head" data-mp-toggle-locus-card="${l.id}" aria-expanded="${String(open)}">
        <span class="mp-lt-dot" aria-hidden="true"></span>
        <span class="mp-lt-title">${l.anchor}</span>
        <span class="mp-lt-chev" aria-hidden="true">${open ? "▴" : "▾"}</span>
      </button>
      ${open ? html`
        <div class="mp-lt-body">
          <div class="mp-lt-fact">${l.fact}</div>
          ${l.cue ? html`<div class="muted mp-cue">${l.cue}</div>` : ""}
          <div class="mp-head mp-lt-foot">
            <small class="meta">Reps ${l.reps || 0} · ${isMastered ? "Mastered" : isDue ? "Due" : `Next ${l.nextReview}`}</small>
            <span class="mp-controls">
              ${locusOrderControls(activePalace, room, l, orderInfo)}
              <button type="button" class="nb" data-mp-edit-locus-open="${l.id}">Edit</button>
              <button type="button" class="nb" data-mp-rm-locus="${l.id}" data-mp-rm-locus-p="${activePalace.id}" data-mp-rm-locus-r="${room.id}">Delete</button>
            </span>
          </div>
        </div>` : html`
        <div class="mp-lt-sub">${isMastered ? "Mastered" : isDue ? "Due now" : `Next ${l.nextReview}`}${l.knowledgeId ? " · Linked" : ""}</div>`}
    </div>`;
}

function palaceRoomForm(activePalace, room, accentKey) {
  return html`
      <form class="mp-locus-form mp-locus-create" data-mp-palace-id="${activePalace.id}" data-mp-room-id="${room.id}">
        <div class="mp-form-head">
          <span class="mp-form-title">New Pin</span>
          <span class="meta">${room.name}</span>
        </div>
        <label class="mp-field">
          <span class="mp-field-label">Anchor</span>
          <input name="anchor" type="text" placeholder="e.g. Brass Doorknob" required>
        </label>
        <div class="mp-field">
          <span class="mp-field-label">Sensory Cue <span class="mp-field-opt">(optional)</span></span>
          <div class="mp-locus-row">
            <select name="sensory" aria-label="Sensory channel">
              ${SENSORY_CHANNELS.map(s => html`<option value="${s}">${s}</option>`)}
            </select>
            <input name="cue" type="text" aria-label="Sensory cue detail" placeholder="Picture an exaggerated, moving image linking anchor &amp; fact">
          </div>
        </div>
        <label class="mp-field">
          <span class="mp-field-label">Fact to Remember</span>
          <textarea name="fact" rows="2" placeholder="What do you want to recall here?" required></textarea>
        </label>
        ${scienceNote("distinctiveImagery", { label: "Why vivid cues work", compact: true })}
        <div class="mp-form-actions">
          ${(room.loci || []).length > 0 ? html`<button type="button" class="btn" data-mp-toggle-locus="${room.id}">Cancel</button>` : ""}
          <button type="submit" class="btn primary">Add Pin</button>
        </div>
      </form>
      <div class="mp-swatches" aria-label="Zone accent color">
        <span class="mp-field-label">Zone color</span>
        ${Object.keys(ROOM_ACCENTS).map(c => html`
          <button type="button" class="mp-swatch" title="${c}" aria-label="Zone color ${c}" aria-pressed="${String(accentKey === c)}" data-mp-room-color="${room.id}" data-mp-palace-color="${activePalace.id}" data-mp-color-val="${c}" style="--c:${ROOM_ACCENTS[c]}"></button>`)}
      </div>`;
}

function zoneSelectorGrid(rooms, activeRoom, today) {
  if (!rooms.length) { return ""; }
  return html`
    <div class="mp-room-grid" role="tablist" aria-label="Select zone">
      ${rooms.map(r => {
        const rl = r.loci || [];
        const rDue = rl.filter(l => !l.nextReview || l.nextReview <= today).length;
        const on = activeRoom && r.id === activeRoom.id;
        return html`
          <button type="button" role="tab" aria-selected="${String(on)}" class="mp-rtile${on ? " on" : ""}" style="--c:${ROOM_ACCENTS[r.color || "indigo"] || ROOM_ACCENTS.indigo}" data-mp-select-room="${r.id}">
            <span class="mp-room-dot" aria-hidden="true"></span>
            <span class="mp-rtile-name">${r.name}</span>
            <span class="mp-rtile-cnt">${rDue ? `${rDue} due` : rl.length}</span>
          </button>`;
      })}
    </div>`;
}

function activeZonePanel(activePalace, activeRoom, today) {
  if (!activeRoom) { return ""; }
  const q = uiState.searchQuery.trim().toLowerCase();
  const highlightId = palaceVs().highlightLocusId;
  const accentKey = activeRoom.color || "indigo";
  const accentColor = ROOM_ACCENTS[accentKey] || ROOM_ACCENTS.indigo;
  const roomLoci = activeRoom.loci || [];
  const shownLoci = roomLoci.filter(l => {
    if (uiState.filter === "due" && l.nextReview && l.nextReview > today) { return false; }
    if (uiState.filter === "mastered" && (l.reps || 0) < 3) { return false; }
    if (q && !`${l.anchor} ${l.cue} ${l.fact}`.toLowerCase().includes(q)) { return false; }
    return true;
  });
  const showLocusForm = roomLoci.length === 0 || uiState.openLocusRoomIds.has(activeRoom.id);

  return html`
    <div class="mp-room" style="--c:${accentColor}">
      <div class="mp-room-head">
        <div class="mp-room-title">
          <span class="mp-room-dot" aria-hidden="true"></span>
          <h4>${activeRoom.name}</h4>
          <span class="los-badge">${roomLoci.length}</span>
        </div>
        <div class="mp-controls">
          ${roomLoci.length > 0 && !showLocusForm ? html`
            <button type="button" class="nb" data-mp-toggle-locus="${activeRoom.id}" aria-expanded="false">+ Pin</button>` : ""}
        </div>
      </div>
      ${showLocusForm ? palaceRoomForm(activePalace, activeRoom, accentKey) : ""}
      ${roomLoci.length > 3 ? html`
        <div class="mp-filter-bar">
          <input id="mp-search" class="mp-search" type="search" placeholder="Search zone..." value="${uiState.searchQuery}">
          <div class="mp-controls">
            <button type="button" class="mp-room-tab${uiState.filter === "all" ? " on" : ""}" data-mp-filter="all">All</button>
            <button type="button" class="mp-room-tab${uiState.filter === "due" ? " on" : ""}" data-mp-filter="due">Due</button>
            <button type="button" class="mp-room-tab${uiState.filter === "mastered" ? " on" : ""}" data-mp-filter="mastered">Mastered</button>
          </div>
        </div>` : ""}
      <div class="mp-locus-grid">
        ${shownLoci.map((l, i) => palaceLocusTile(activePalace, activeRoom, l, today, highlightId, (!q && uiState.filter === "all" && roomLoci.length > 1) ? { index: i, total: roomLoci.length } : null))}
      </div>
      ${roomLoci.length > 0 && shownLoci.length === 0 ? html`<p class="muted mp-empty-hint">No pins match this filter.</p>` : ""}
      <div class="mp-zone-footer">
        <button type="button" class="nb mp-zone-delete" data-mp-rm-room="${activeRoom.id}" data-mp-rm-room-p="${activePalace.id}" data-mp-rm-room-name="${activeRoom.name}">Delete zone</button>
      </div>
    </div>`;
}

export function palaceZonesSection(activePalace, allLoci, today) {
  if (!activePalace) { return ""; }
  const rooms = activePalace.rooms || [];
  const showAddRoom = rooms.length === 0 || uiState.showAddRoomForm;
  const activeRoom = rooms.find(r => r.id === uiState.selectedRoomId) || rooms[0] || null;
  return html`
    <div class="los-card mp-rooms-shell">
      <div class="mp-head">
        <div>
          <h3>Zones &amp; Memory Pins</h3>
          <p class="muted mp-subtitle">Zones are areas inside this palace. Each zone holds memory pins you want to remember. (${rooms.length} zone${rooms.length === 1 ? "" : "s"} · ${allLoci.length} pin${allLoci.length === 1 ? "" : "s"})</p>
        </div>
        ${rooms.length > 0 ? html`
          <button type="button" class="btn${showAddRoom ? "" : " primary"}" data-mp-toggle-add-room aria-expanded="${String(showAddRoom)}">${showAddRoom ? "Close" : "+ Zone"}</button>` : ""}
      </div>
      ${showAddRoom ? html`
        <form id="mp-room-form" data-mp-palace-id="${activePalace.id}" class="los-inline-form">
          <input name="name" type="text" placeholder="Zone name (e.g. Window Sill, Study Desk)" aria-label="New zone name" required>
          <button type="submit" class="btn primary">+ Add Zone</button>
        </form>` : ""}
      ${rooms.length ? html`<span class="mp-section-label">1. Select a zone</span>` : ""}
      ${zoneSelectorGrid(rooms, activeRoom, today)}
      ${activeRoom ? html`<span class="mp-section-label">2. Memory pins in ${activeRoom.name}</span>` : ""}
      ${activeZonePanel(activePalace, activeRoom, today)}
    </div>`;
}

function palaceDangerCard(activePalace) {
  return html`
    <div class="los-card mp-danger-card">
      <div class="mp-head">
        <div>
          <h3>Danger Zone</h3>
          <p class="muted mp-subtitle">Permanently delete ${activePalace.name}, its zones, and all memory pins.</p>
        </div>
        <button type="button" class="btn btn-danger" data-mp-rm-palace="${activePalace.id}" data-mp-rm-palace-name="${activePalace.name}">Delete</button>
      </div>
    </div>`;
}

function palaceSettingsCard() {
  const prefs = state.settings?.palacePrefs || { showRoutePath: true, showLegend: true, recallScope: "all" };
  return html`
    <div class="mp-prefs-panel">
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Walking route path</b><small>Draw the dashed line connecting pins in order (1 → 2 → 3) on the Room Map.</small></span>
        <input type="checkbox" data-mp-pref="showRoutePath"${prefs.showRoutePath !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Pin status legend</b><small>Show the Due / Learning / Mastered color key under the Room Map.</small></span>
        <input type="checkbox" data-mp-pref="showLegend"${prefs.showLegend !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Recall deck scope</b><small>Keep reviews inside this palace to preserve your spatial route, or mix all palaces.</small></span>
        <select data-mp-pref="recallScope" aria-label="Recall deck scope">
          <option value="all"${prefs.recallScope !== "active" ? " selected" : ""}>All palaces</option>
          <option value="active"${prefs.recallScope === "active" ? " selected" : ""}>Active palace only</option>
        </select>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Template naming style</b><small>Choose familiar names like Uthan &amp; Bagan (Romanized Bangla), Bangla script, or English.</small></span>
        <select data-mp-pref="localeStyle" aria-label="Template naming style">
          <option value="bn-roman"${(prefs.localeStyle || "bn-roman") === "bn-roman" ? " selected" : ""}>Romanized Bangla (Uthan, Bagan)</option>
          <option value="bn"${prefs.localeStyle === "bn" ? " selected" : ""}>Bangla script (উঠান, বাগান)</option>
          <option value="en"${prefs.localeStyle === "en" ? " selected" : ""}>English (Courtyard, Garden)</option>
        </select>
      </label>
      <div class="mp-pref-row">
        <span class="mp-pref-copy"><b>Coach AI prompt</b><small>Copies only your Memory Palace context (locale, style, theme, zones) so Coach can suggest stops.</small></span>
        <button type="button" class="nb" data-mp-copy-coach>Copy prompt</button>
      </div>
    </div>`;
}

export function palaceMoreTab(activePalace, onImported) {
  return html`
    <div class="mp-more-grid">
      <details class="los-card mp-tool-card" open>
        <summary class="mp-tool-sum">
          <span class="mp-tool-ico" aria-hidden="true">⚙</span>
          <span class="mp-tool-copy"><b>Palace Settings</b><small class="muted">Customize Room Map visuals and Recall deck scope for this screen</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceSettingsCard()}</div>
      </details>
      <details class="los-card mp-tool-card">
        <summary class="mp-tool-sum">
          <span class="mp-tool-ico" aria-hidden="true">🔗</span>
          <span class="mp-tool-copy"><b>Share &amp; Import</b><small class="muted">Export or import a .json palace copy to share offline</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceShareCard(activePalace, onImported)}</div>
      </details>
      <details class="los-card mp-tool-card">
        <summary class="mp-tool-sum">
          <span class="mp-tool-ico" aria-hidden="true">🕸️</span>
          <span class="mp-tool-copy"><b>Connected Brain</b><small class="muted">See how your saved ideas connect across topics</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${knowledgeGraphCard()}</div>
      </details>
      ${palaceDangerCard(activePalace)}
    </div>`;
}

onInput("mp-search", el => {
  uiState.searchQuery = el.value || "";
  render();
});

onSubmit("mp-room-form", async form => {
  const fd = new FormData(form);
  const res = await dispatch("palace/addRoom", {
    palaceId: form.dataset.mpPalaceId,
    name: String(fd.get("name") || "").trim(),
  });
  reportResult(res, "Zone added.");
  if (res && res.ok) {
    if (res.room?.id) { uiState.selectedRoomId = res.room.id; }
    uiState.showAddRoomForm = false;
    render();
  }
});

if (typeof document !== "undefined" && !document.documentElement.dataset.mpZonesBound) {
  document.documentElement.dataset.mpZonesBound = "1";
  document.addEventListener("change", e => {
    const el = e.target;
    if (el && el.dataset && el.dataset.mpPref) {
      const key = el.dataset.mpPref;
      const val = el.type === "checkbox" ? el.checked : el.value;
      setPalacePref(key, val);
      toast("Palace setting saved.", false, { tone: "ok", duration: 1400 });
    }
  });
  document.addEventListener("submit", async e => {
    const form = e.target;
    if (form && form.classList && form.classList.contains("kb-place-form")) {
      e.preventDefault();
      const fd = new FormData(form);
      const target = String(fd.get("target") || "");
      const [palaceId = "", roomId = ""] = target.split("::");
      const res = await dispatch("knowledge/placeInPalace", { id: form.dataset.kbId, palaceId, roomId });
      reportResult(res, "Saved idea placed in Memory Palace.");
      if (res && res.ok) { render(); }
      return;
    }
    if (form && form.dataset && form.dataset.mpEditLocus) {
      e.preventDefault();
      const fd = new FormData(form);
      const res = await dispatch("palace/updateLocus", {
        palaceId: form.dataset.mpPalaceId,
        roomId: form.dataset.mpRoomId,
        locusId: form.dataset.mpEditLocus,
        anchor: String(fd.get("anchor") || "").trim(),
        cue: String(fd.get("cue") || "").trim(),
        fact: String(fd.get("fact") || "").trim(),
      });
      reportResult(res, "Pin updated.");
      if (res && res.ok) { uiState.editingLocusId = null; render(); }
      return;
    }
    if (!form || !form.classList || !form.classList.contains("mp-locus-form")) { return; }
    e.preventDefault();
    const fd = new FormData(form);
    const sensory = String(fd.get("sensory") || "").trim();
    const rawCue = String(fd.get("cue") || "").trim();
    const cue = rawCue ? `${sensory} ${rawCue}` : sensory;
    const res = await dispatch("palace/addLocus", {
      palaceId: form.dataset.mpPalaceId,
      roomId: form.dataset.mpRoomId,
      anchor: String(fd.get("anchor") || "").trim(),
      cue,
      fact: String(fd.get("fact") || "").trim(),
    });
    reportResult(res, "Pin added.");
    if (res && res.ok) {
      uiState.openLocusRoomIds.delete(form.dataset.mpRoomId);
      render();
    }
  });
}

onAction("data-mp-toggle-add-room", () => {
  uiState.showAddRoomForm = !uiState.showAddRoomForm;
  render();
});

onAction("data-mp-select-room", el => {
  uiState.selectedRoomId = el.dataset.mpSelectRoom || null;
  render();
});

onAction("data-mp-toggle-locus", el => {
  const roomId = el.dataset.mpToggleLocus;
  if (!roomId) { return; }
  if (uiState.openLocusRoomIds.has(roomId)) {
    uiState.openLocusRoomIds.delete(roomId);
  } else {
    uiState.openLocusRoomIds.add(roomId);
  }
  render();
});

onAction("data-mp-toggle-locus-card", el => {
  const id = el.dataset.mpToggleLocusCard;
  if (!id) { return; }
  if (uiState.expandedLoci.has(id)) {
    uiState.expandedLoci.delete(id);
  } else {
    uiState.expandedLoci.add(id);
  }
  render();
});

onAction("data-mp-filter", el => {
  uiState.filter = el.dataset.mpFilter || "all";
  render();
});

onAction("data-mp-room-color", async el => {
  const res = await dispatch("palace/setRoomColor", {
    palaceId: el.dataset.mpPalaceColor,
    roomId: el.dataset.mpRoomColor,
    color: el.dataset.mpColorVal,
  });
  if (res && res.ok) { render(); }
});

onAction("data-mp-move-locus", async el => {
  const res = await dispatch("palace/reorderLocus", {
    palaceId: el.dataset.mpMoveP,
    roomId: el.dataset.mpMoveR,
    locusId: el.dataset.mpMoveLocus,
    direction: Number(el.dataset.mpMoveDir) || 0,
  });
  reportResult(res, "Route order updated.");
  if (res && res.ok) { render(); }
});

onAction("data-mp-edit-locus-open", el => {
  uiState.editingLocusId = el.dataset.mpEditLocusOpen || null;
  render();
});

onAction("data-mp-edit-locus-cancel", () => {
  uiState.editingLocusId = null;
  render();
});

onAction("data-mp-rm-locus", async el => {
  const ok = await confirmDialog("Delete this pin? Any linked Knowledge Bank item will be unlinked.", {
    title: "Delete pin?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/deleteLocus", {
    palaceId: el.dataset.mpRmLocusP,
    roomId: el.dataset.mpRmLocusR,
    locusId: el.dataset.mpRmLocus,
  });
  reportResult(res, "Pin removed.");
  if (res && res.ok) { render(); }
});

onAction("data-mp-rm-room", async el => {
  const name = el.dataset.mpRmRoomName || "this zone";
  const ok = await confirmDialog(`Delete "${name}" and its pins?`, {
    title: "Delete zone?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/deleteRoom", {
    palaceId: el.dataset.mpRmRoomP,
    roomId: el.dataset.mpRmRoom,
  });
  reportResult(res, "Zone removed.");
  if (res && res.ok) {
    if (uiState.selectedRoomId === el.dataset.mpRmRoom) { uiState.selectedRoomId = null; }
    render();
  }
});

onAction("data-mp-rm-palace", async el => {
  const name = el.dataset.mpRmPalaceName || "this palace";
  const ok = await confirmDialog(`Delete "${name}" and all its zones and pins?`, {
    title: "Delete palace?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/deletePalace", { palaceId: el.dataset.mpRmPalace });
  reportResult(res, "Palace removed.");
  if (res && res.ok) {
    if (uiState.selectedPalaceId === el.dataset.mpRmPalace) { uiState.selectedPalaceId = null; }
    render();
  }
});
