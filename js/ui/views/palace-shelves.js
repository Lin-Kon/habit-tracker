import { state, ui } from "#domain/state.js";
import { CATALOG_TYPES, catalogTypeMeta, normalizeDiscoverCatalog } from "#domain/discover-catalog.js";
import {
  applyDiscoverShelfPreset,
  createDiscoverShelf,
  deleteDiscoverShelf,
  deleteDiscoverShelfPreset,
  moveDiscoverCatalogItem,
  moveDiscoverShelfItemToShelf,
  normalizeDiscoverShelves,
  renameDiscoverShelf,
  saveDiscoverShelfPreset,
  setDiscoverShelfZone,
  toggleDiscoverShelfItem,
} from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { navigateTo } from "#ui/kit/nav.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { discoverIcon } from "#ui/kit/media-icons.js";

/* palace-shelves.js: Multi-row bookshelves inside Memory Palace ("My Shelves").
   Users add items from Discover -> Library; here they switch shelves inside the
   default Home palace zones, rename shelves (defaulting to Shelf 1, Shelf 2...),
   switch styles, sort, rearrange (drag-and-drop + nudge), and save presets. */

const SHELF_LABELS = Object.freeze({
  all: { title: "My shelves" },
  book: { title: "Book shelf" },
  movie: { title: "Film shelf" },
  show: { title: "Series shelf" },
  song: { title: "Music shelf" },
  hobby: { title: "Hobby shelf" },
  technique: { title: "Technique shelf" },
  wiki: { title: "Reading & Wiki shelf" },
});

const shelfUi = {
  activeShelfId: "",
  typeId: "all",
  style: "covers",
  sortMode: "custom",
  arrange: false,
  activeId: "",
  activePresetId: "",
};

function getHomePalace() {
  const palaces = Array.isArray(state.memoryPalaces) ? state.memoryPalaces : [];
  if (!palaces.length) { return null; }
  const homeId = state.settings?.palacePrefs?.homePalaceId || null;
  if (homeId) {
    const found = palaces.find(p => p && p.id === homeId);
    if (found) { return found; }
  }
  return palaces.find(p => /^home$/i.test(String(p?.name || "").trim())) || palaces[0];
}

function getShelvesContext() {
  const home = getHomePalace();
  const shelves = normalizeDiscoverShelves(state.settings?.discoverShelves, state.settings?.discoverShelfItemIds, home);
  const activeShelf = shelves.find(s => s.id === shelfUi.activeShelfId) || shelves[0];
  const rooms = Array.isArray(home?.rooms) ? home.rooms : [];
  const activeZone = rooms.find(r => r && r.id === activeShelf?.zoneId) || rooms[0] || null;
  return { home, shelves, activeShelf, rooms, activeZone };
}

function getShelfItems(shelf) {
  const idSet = new Set(Array.isArray(shelf?.itemIds) ? shelf.itemIds : []);
  if (!idSet.size) { return []; }
  const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
  return catalog.filter(it => idSet.has(it.id));
}

function sortShelfItems(items, sortMode) {
  const list = [...items];
  if (sortMode === "title") {
    return list.sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
  }
  if (sortMode === "ongoing") {
    const rank = { ongoing: 0, planned: 1, done: 2 };
    return list.sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
  }
  if (sortMode === "most_read") {
    return list.sort((a, b) => {
      const ha = Array.isArray(a.history) ? a.history.length : 0;
      const hb = Array.isArray(b.history) ? b.history.length : 0;
      if (hb !== ha) { return hb - ha; }
      return (b.rating || 0) - (a.rating || 0) || String(a.title || "").localeCompare(String(b.title || ""));
    });
  }
  if (sortMode === "rating") {
    return list.sort((a, b) => (b.rating || 0) - (a.rating || 0) || String(a.title || "").localeCompare(String(b.title || "")));
  }
  if (sortMode === "year") {
    return list.sort((a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0) || String(a.title || "").localeCompare(String(b.title || "")));
  }
  return list;
}

function chunkRows(items, perRow) {
  const rows = [];
  for (let i = 0; i < items.length; i += perRow) {
    rows.push(items.slice(i, i + perRow));
  }
  return rows;
}

function shelfOverflowNote(total, shown) {
  const extra = total - shown;
  if (extra <= 0) { return ""; }
  return html`<span class="meta disc-shelf-more">+${extra} more on shelf</span>`;
}

function coverFallbackMarkup(it) {
  const metaLine = [it.year, it.creator].filter(Boolean)[0] || catalogTypeMeta(it.type).singular;
  const ratingText = it.rating ? `★ ${it.rating}` : "";
  return html`
      <span class="disc-shelf-cover-typo">
        <span class="disc-shelf-cover-top">
          ${discoverIcon(it.type)}
          ${ratingText ? html`<span class="disc-shelf-cover-rate">${ratingText}</span>` : ""}
        </span>
        <span class="disc-shelf-cover-typo-title">${it.title}</span>
        <span class="disc-shelf-cover-meta">${metaLine}</span>
      </span>`;
}

function shelfStyleSwitch(current) {
  const options = [
    ["covers", "Covers"],
    ["tilted", "Tilted"],
    ["spines", "Spines"],
    ["minimal", "Caption"],
  ];
  return html`
      <div class="row wrap" role="group" aria-label="Shelf view style" style="gap:4px">
        ${options.map(([id, label]) => html`<button type="button" class="nb chip" data-mp-shelf-style="${id}" aria-pressed="${String(current === id)}">${label}</button>`)}
      </div>`;
}

function renderShelfArrangeBar(it, { prevId, nextId, canMoveShelf, shelves, activeShelfId }) {
  return html`
                    <div class="disc-shelf-arrange-bar" role="group" aria-label="Reorder ${it.title}">
                      <button type="button" class="disc-shelf-nudge" data-mp-move-from="${it.id}" data-mp-move-to="${prevId}" aria-label="Move ${it.title} left"${prevId ? "" : " disabled"}>←</button>
                      <button type="button" class="disc-shelf-nudge" data-mp-move-from="${it.id}" data-mp-move-to="${nextId}" aria-label="Move ${it.title} right"${nextId ? "" : " disabled"}>→</button>
                      <button type="button" class="disc-shelf-nudge" data-mp-shelf-remove="${it.id}" aria-label="Remove ${it.title} from shelf" title="Remove from shelf">×</button>
                    </div>
                    ${canMoveShelf ? html`
                      <select class="disc-sort-sel" data-mp-move-shelf="${it.id}" aria-label="Move ${it.title} to shelf">
                        ${shelves.map(s => html`<option value="${s.id}"${s.id === activeShelfId ? " selected" : ""}>${s.name}</option>`)}
                      </select>` : ""}`;
}

function renderShelfCoverItem(it, { isSquare, arrange, prevId, nextId, canMoveShelf, shelves, activeShelfId }) {
  const statusCls = it.status === "ongoing" ? " is-ongoing" : it.status === "done" ? " is-done" : " is-planned";
  const metaSub = it.status === "ongoing" && it.progress ? it.progress : "";
  const coverBtn = html`
                  <button type="button" class="disc-shelf-cover-btn${statusCls}" role="listitem" data-mp-shelf-open="${it.id}" aria-label="Open ${it.title}">
                    <span class="disc-shelf-cover-art${isSquare ? " is-square" : ""}">
                      ${it.thumbnailUrl ? html`<img src="${it.thumbnailUrl}" alt="" loading="lazy" referrerpolicy="no-referrer">` : coverFallbackMarkup(it)}
                      ${it.status === "ongoing" ? html`<span class="disc-shelf-progress" aria-hidden="true"></span>` : ""}
                    </span>
                    <span class="disc-shelf-cover-title">${it.title}</span>
                    ${metaSub ? html`<span class="disc-shelf-cover-sub">${metaSub}</span>` : ""}
                  </button>`;
  if (!arrange) { return coverBtn; }
  return html`
                  <div class="disc-shelf-cover-wrap" draggable="true" data-mp-drag-id="${it.id}">
                    ${coverBtn}
                    ${renderShelfArrangeBar(it, { prevId, nextId, canMoveShelf, shelves, activeShelfId })}
                  </div>`;
}

function renderShelfCovers(typeId, items, arrange = false, shelves = [], activeShelfId = "") {
  const isSquare = ["song", "hobby", "technique", "wiki", "person"].includes(typeId);
  const shown = items.slice(0, 28);
  const rows = chunkRows(shown, 7);
  const indexById = new Map(shown.map((it, idx) => [it.id, idx]));
  const canMoveShelf = arrange && Array.isArray(shelves) && shelves.length > 1;
  return html`
      <div class="disc-shelf-case" role="list" aria-label="Cover bookshelf">
        ${rows.map(row => html`
          <div class="disc-shelf-track">
            <div class="disc-shelf-covers disc-shelf-row">
              ${row.map(it => {
                const idx = indexById.get(it.id) ?? 0;
                return renderShelfCoverItem(it, {
                  isSquare,
                  arrange,
                  prevId: idx > 0 ? shown[idx - 1].id : "",
                  nextId: idx < shown.length - 1 ? shown[idx + 1].id : "",
                  canMoveShelf,
                  shelves,
                  activeShelfId,
                });
              })}
            </div>
          </div>`)}
      </div>
      ${shelfOverflowNote(items.length, shown.length)}`;
}

function renderShelfRotatedSpines(title, items) {
  const shown = items.slice(0, 54);
  const rows = chunkRows(shown, 18);
  const width = 720;
  const height = 142;
  const padX = 14;
  const shelfY = 126;
  const gap = 6;
  return html`
      <div class="disc-shelf-case" role="group" aria-label="${title} showing ${shown.length} items across ${rows.length} shelves">
        ${rows.map((row, rowIdx) => {
          const slotW = Math.min(36, Math.max(22, Math.floor((width - padX * 2) / Math.max(1, row.length)) - gap));
          const spines = row.map((it, i) => {
            const x = padX + i * (slotW + gap);
            const jitter = ((i + rowIdx) % 3) * 4;
            const h = (it.status === "ongoing" ? 112 : it.status === "done" ? 98 : 84) + jitter;
            const y = shelfY - h;
            const cls = `disc-shelf-item${it.status === "ongoing" ? " is-ongoing" : it.status === "done" ? " is-done" : " is-planned"}`;
            const maxChars = Math.max(10, Math.floor((h - 14) / 5.4));
            const label = it.title.length > maxChars ? `${it.title.slice(0, maxChars - 1)}…` : it.title;
            const cx = x + slotW / 2;
            const cy = y + h - 8;
            return html`
              <g class="${cls}" role="button" tabindex="0" data-mp-shelf-open="${it.id}" aria-label="Open ${it.title}">
                <title>${it.title} (${it.status})</title>
                <rect class="disc-shelf-spine" x="${x}" y="${y}" width="${slotW}" height="${h}" rx="3" />
                <rect class="disc-shelf-band" x="${x + 4}" y="${y + 7}" width="${Math.max(6, slotW - 8)}" height="2.5" rx="1.2" />
                <text class="disc-shelf-spine-text" transform="translate(${cx + 3}, ${cy}) rotate(-90)">${label}</text>
              </g>`;
          });
          return html`
            <svg class="disc-shelf-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title} shelf row ${rowIdx + 1}">
              <rect class="disc-shelf-plank" x="8" y="${shelfY}" width="${width - 16}" height="6" rx="2" />
              ${spines}
            </svg>`;
        })}
      </div>
      ${shelfOverflowNote(items.length, shown.length)}`;
}

function renderShelfTilted(items) {
  const shown = items.slice(0, 36);
  const rows = chunkRows(shown, 12);
  const leanClasses = ["is-upright", "is-lean-sm", "is-lean-lg", "is-lean-sm", "is-upright"];
  return html`
      <div class="disc-shelf-case" role="list" aria-label="Tilted bookshelf">
        ${rows.map((row, rowIdx) => html`
          <div class="disc-shelf-track">
            <div class="disc-shelf-tilted-wrap disc-shelf-row">
              ${row.map((it, i) => {
                const statusCls = it.status === "ongoing" ? " is-ongoing" : it.status === "done" ? " is-done" : " is-planned";
                const leanCls = ` ${leanClasses[(i + rowIdx) % leanClasses.length]}`;
                return html`
                  <button type="button" class="disc-shelf-tilted-item${statusCls}${leanCls}" role="listitem" data-mp-shelf-open="${it.id}" aria-label="Open ${it.title}">
                    <span class="disc-shelf-tilted-band" aria-hidden="true"></span>
                    <span class="disc-shelf-tilted-title">${it.title}</span>
                  </button>`;
              })}
            </div>
          </div>`)}
      </div>
      ${shelfOverflowNote(items.length, shown.length)}`;
}

function renderShelfMinimalSpine(it, i, { padX, shelfY, gap, slotW, activeId }) {
  const x = padX + i * (slotW + gap);
  const jitter = (i % 3) * 3;
  const h = (it.status === "ongoing" ? 48 : it.status === "done" ? 40 : 32) + jitter;
  const y = shelfY - h;
  const selected = Boolean(activeId && it.id === activeId);
  const statusCls = it.status === "ongoing" ? " is-ongoing" : it.status === "done" ? " is-done" : " is-planned";
  const cls = `disc-shelf-item${statusCls}${selected ? " is-selected" : ""}`;
  return html`
      <g class="${cls}" role="button" tabindex="0" data-mp-shelf-select="${it.id}" aria-label="Select ${it.title}" aria-pressed="${String(selected)}">
        <title>${it.title} (${it.status})</title>
        <rect class="disc-shelf-spine" x="${x}" y="${y}" width="${slotW}" height="${h}" rx="3" />
        <rect class="disc-shelf-band" x="${x + 4}" y="${y + 7}" width="${Math.max(4, slotW - 8)}" height="3" rx="1.5" />
      </g>`;
}

function renderShelfCaption(active) {
  if (!active) { return ""; }
  return html`
      <div class="disc-shelf-caption" aria-live="polite">
        <div class="disc-shelf-caption-main">
          ${discoverIcon(active.type)}<b>${active.title}</b>
          ${active.creator ? html`<span class="meta">· ${active.creator}</span>` : ""}
          <span class="los-badge${active.status === "ongoing" ? " los-badge-active" : ""}">${active.status}</span>
          ${active.progress ? html`<span class="meta">${active.progress}</span>` : ""}
          ${active.rating ? html`<span class="meta">★ ${active.rating}</span>` : ""}
        </div>
        <button type="button" class="btn-ghost" data-mp-shelf-open="${active.id}">Open →</button>
      </div>`;
}

function renderShelfMinimalCaption(title, items) {
  const shown = items.slice(0, 60);
  const rows = chunkRows(shown, 20);
  const active = shown.find(it => it.id === shelfUi.activeId) || shown[0];
  const width = 720;
  const height = 78;
  const padX = 14;
  const shelfY = 64;
  const gap = 6;
  return html`
      <div class="disc-shelf-case" role="group" aria-label="${title} showing ${shown.length} items across ${rows.length} shelves">
        ${rows.map((row, rowIdx) => {
          const slotW = Math.min(34, Math.max(18, Math.floor((width - padX * 2) / Math.max(1, row.length)) - gap));
          const cfg = { padX, shelfY, gap, slotW, activeId: active?.id || "" };
          const spines = row.map((it, i) => renderShelfMinimalSpine(it, i, cfg));
          return html`
            <svg class="disc-shelf-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title} shelf row ${rowIdx + 1}">
              <rect class="disc-shelf-plank" x="8" y="${shelfY}" width="${width - 16}" height="6" rx="2" />
              ${spines}
            </svg>`;
        })}
      </div>
      ${renderShelfCaption(active)}
      ${shelfOverflowNote(items.length, shown.length)}`;
}

function renderShelfPresetsBar(typeId, arrange) {
  const allPresets = Array.isArray(state.settings?.discoverShelfPresets) ? state.settings.discoverShelfPresets : [];
  const presets = allPresets.filter(p => p && p.typeId === typeId && p.name);
  if (!presets.length && !arrange) { return ""; }
  const chips = presets.map(p => {
    const active = shelfUi.activePresetId === p.id;
    return html`
      <span class="disc-shelf-preset-pill${active ? " is-active" : ""}">
        <button type="button" class="nb chip" data-mp-preset-apply="${p.id}" aria-pressed="${String(active)}">${p.name}</button>
        <button type="button" class="disc-shelf-preset-del" data-mp-preset-del="${p.id}" aria-label="Delete preset ${p.name}" title="Delete ${p.name}">×</button>
      </span>`;
  });
  const form = arrange ? html`
    <form id="mp-shelf-preset-form" class="disc-shelf-preset-form" data-preset-type="${typeId}">
      <input type="text" name="presetName" class="disc-shelf-preset-input" placeholder="Save layout as… (e.g. Weekend reads)" maxlength="48" aria-label="Shelf preset name" required>
      <button type="submit" class="btn-ghost">Save preset</button>
    </form>` : "";
  return html`
    <div class="disc-shelf-presets" role="group" aria-label="Saved shelf presets">
      ${presets.length ? html`<span class="meta">Presets:</span>${chips}` : ""}
      ${form}
    </div>`;
}

function renderShelfSwitcherBar({ home, shelves, activeShelf, rooms, activeZone, arrange }) {
  const pills = shelves.map(s => {
    const active = s.id === activeShelf?.id;
    return html`<button type="button" class="nb chip" data-mp-shelf-pick="${s.id}" aria-pressed="${String(active)}">${s.name} (${s.itemIds.length})</button>`;
  });
  const zoneLabel = home ? `${home.name}${activeZone ? ` · ${activeZone.name}` : ""}` : "";
  const editRow = arrange && activeShelf ? html`
    <div class="row wrap" style="gap:6px;align-items:center;margin-top:6px">
      <form id="mp-shelf-rename-form" class="disc-shelf-preset-form" data-shelf-id="${activeShelf.id}">
        <input type="text" name="shelfName" class="disc-shelf-preset-input" value="${activeShelf.name}" placeholder="Shelf ${activeShelf.number}" maxlength="40" aria-label="Shelf name">
        <button type="submit" class="btn-ghost">Rename</button>
      </form>
      ${rooms.length ? html`
        <select class="disc-sort-sel" data-mp-shelf-zone="${activeShelf.id}" aria-label="Shelf zone in Home palace">
          ${rooms.map(r => html`<option value="${r.id}"${r.id === activeShelf.zoneId ? " selected" : ""}>Zone: ${r.name}</option>`)}
        </select>` : ""}
      ${shelves.length > 1 ? html`<button type="button" class="btn-ghost" data-mp-shelf-del="${activeShelf.id}" aria-label="Delete ${activeShelf.name}">Delete shelf</button>` : ""}
    </div>` : "";
  return html`
    <div class="disc-shelf-switcher" role="group" aria-label="Home palace shelves">
      <div class="row wrap" style="gap:6px;align-items:center;justify-content:space-between">
        <div class="row wrap" style="gap:6px;align-items:center">
          ${pills}
          <button type="button" class="btn-ghost" data-mp-shelf-new>+ New shelf</button>
        </div>
        ${zoneLabel ? html`<span class="los-badge">${zoneLabel}</span>` : ""}
      </div>
      ${editRow}
    </div>`;
}

function renderEmptyShelvesSection(switcher, activeShelf) {
  return html`
      <section class="mp-my-shelves" aria-label="My Shelves">
        <div class="mp-section-head">
          <h3 class="mp-section-label">My Shelves <span class="meta mp-tabular">(0)</span></h3>
          <button type="button" class="btn-ghost" data-mp-shelf-new>+ New shelf</button>
        </div>
        <div class="los-card los-plan-card disc-shelf-card">
          ${switcher}
          <p class="meta" style="margin:0">Your shelves are empty. Open Discover → Library and click <b>+ Shelf</b> on any book, movie, show, or topic to place it in <b>${activeShelf?.name || "Shelf 1"}</b> inside your Home palace.</p>
          <div>
            <button type="button" class="btn-ghost" data-view="discover">Browse Discover Library →</button>
          </div>
        </div>
      </section>`;
}

function renderShelfControlsBar(typeId, allShelfItems, style, arrange) {
  const typePills = html`
    <div class="row wrap" role="group" aria-label="Filter My Shelves by type" style="gap:6px">
      <button type="button" class="nb chip" data-mp-shelf-type="all" aria-pressed="${String(typeId === "all")}">All (${allShelfItems.length})</button>
      ${CATALOG_TYPES.map(t => {
        const count = allShelfItems.filter(it => it.type === t.id).length;
        if (!count) { return ""; }
        return html`<button type="button" class="nb chip" data-mp-shelf-type="${t.id}" aria-pressed="${String(typeId === t.id)}">${t.label} (${count})</button>`;
      })}
    </div>`;
  return html`
        <div class="los-plan-card-head" style="flex-wrap:wrap;gap:6px">
          ${typePills}
          <div class="row wrap" style="gap:6px;align-items:center">
            <select class="disc-sort-sel" data-mp-shelf-sort aria-label="Sort My Shelves">
              <option value="custom"${shelfUi.sortMode === "custom" ? " selected" : ""}>Custom order</option>
              <option value="ongoing"${shelfUi.sortMode === "ongoing" ? " selected" : ""}>Ongoing first</option>
              <option value="most_read"${shelfUi.sortMode === "most_read" ? " selected" : ""}>Most read / logged</option>
              <option value="rating"${shelfUi.sortMode === "rating" ? " selected" : ""}>Highest rated</option>
              <option value="year"${shelfUi.sortMode === "year" ? " selected" : ""}>Newest year</option>
              <option value="title"${shelfUi.sortMode === "title" ? " selected" : ""}>Title A–Z</option>
            </select>
            ${shelfStyleSwitch(style)}
            <button type="button" class="btn-ghost" data-mp-shelf-arrange aria-pressed="${String(arrange)}">${arrange ? "Done" : "Arrange"}</button>
          </div>
        </div>`;
}

function renderShelfBody({ typeId, items, allShelfItems, activeShelf, style, arrange, shelves, shelfTitle }) {
  if (!items.length) {
    const msg = allShelfItems.length
      ? "No items in this category on this shelf yet."
      : `${activeShelf?.name || "This shelf"} is empty. Add items from Discover → Library or move items here from another shelf.`;
    return html`<p class="meta" style="margin:0">${msg}</p>`;
  }
  if (style === "tilted") { return renderShelfTilted(items); }
  if (style === "spines") { return renderShelfRotatedSpines(shelfTitle, items); }
  if (style === "minimal") { return renderShelfMinimalCaption(shelfTitle, items); }
  return renderShelfCovers(typeId, items, arrange, shelves, activeShelf?.id || "");
}

export function palaceShelvesSection() {
  const ctx = getShelvesContext();
  const { shelves, activeShelf } = ctx;
  const totalAcrossShelves = shelves.reduce((sum, s) => sum + s.itemIds.length, 0);
  const allShelfItems = getShelfItems(activeShelf);
  const typeId = shelfUi.typeId || "all";
  const filtered = typeId === "all" ? allShelfItems : allShelfItems.filter(it => it.type === typeId);
  const items = sortShelfItems(filtered, shelfUi.sortMode);
  const shelfMeta = SHELF_LABELS[typeId] || { title: activeShelf?.name || `${catalogTypeMeta(typeId).singular} shelf` };
  const style = ["covers", "tilted", "spines", "minimal"].includes(shelfUi.style) ? shelfUi.style : "covers";
  const arrange = Boolean(shelfUi.arrange && style === "covers");
  const switcher = renderShelfSwitcherBar({ ...ctx, arrange });

  if (!totalAcrossShelves && shelves.length <= 1 && !arrange) {
    return renderEmptyShelvesSection(switcher, activeShelf);
  }
  const body = renderShelfBody({ typeId, items, allShelfItems, activeShelf, style, arrange, shelves, shelfTitle: shelfMeta.title });
  const hint = arrange
    ? "Rename this shelf, assign its Home zone, drag covers to reorder, move items between shelves, or save a named preset."
    : "Items added from Discover → Library go to Shelf 1 in your Home palace. Select any item to open details.";

  return html`
    <section class="mp-my-shelves" aria-label="My Shelves">
      <div class="mp-section-head">
        <h3 class="mp-section-label">My Shelves <span class="meta mp-tabular">(${totalAcrossShelves})</span></h3>
        <button type="button" class="btn-ghost" data-view="discover">+ Add from Library</button>
      </div>
      <div class="los-card los-plan-card disc-shelf-card">
        ${switcher}
        ${renderShelfControlsBar(typeId, allShelfItems, style, arrange)}
        ${renderShelfPresetsBar(typeId, arrange && items.length > 0)}
        ${body}
        <p class="meta" style="margin:4px 0 0">${hint}</p>
      </div>
    </section>`;
}

onAction("data-mp-shelf-type", el => {
  shelfUi.typeId = el.dataset.mpShelfType || "all";
  shelfUi.activePresetId = "";
  render();
});

onAction("data-mp-shelf-style", el => {
  const next = el.dataset.mpShelfStyle || "covers";
  shelfUi.style = ["covers", "tilted", "spines", "minimal"].includes(next) ? next : "covers";
  if (shelfUi.style !== "covers") { shelfUi.arrange = false; }
  render();
});

onAction("data-mp-shelf-arrange", () => {
  shelfUi.arrange = !shelfUi.arrange;
  if (shelfUi.arrange) {
    shelfUi.style = "covers";
    shelfUi.sortMode = "custom";
  }
  render();
});

onChange("data-mp-shelf-sort", el => {
  const next = el.value || "custom";
  shelfUi.sortMode = ["custom", "ongoing", "most_read", "rating", "year", "title"].includes(next) ? next : "custom";
  if (shelfUi.sortMode !== "custom") { shelfUi.arrange = false; }
  render();
});

onAction("data-mp-shelf-select", el => {
  const id = el.dataset.mpShelfSelect || "";
  if (!id) { return; }
  shelfUi.activeId = id;
  render();
});

onAction("data-mp-shelf-open", el => {
  const id = el.dataset.mpShelfOpen || "";
  if (!id) { return; }
  ui.discoverDetailId = id;
  navigateTo("discover", { push: true });
});

onAction("data-mp-shelf-pick", el => {
  shelfUi.activeShelfId = el.dataset.mpShelfPick || "";
  shelfUi.activePresetId = "";
  render();
});

onAction("data-mp-shelf-new", () => {
  const { activeZone } = getShelvesContext();
  const res = createDiscoverShelf({ zoneId: activeZone?.id || "" });
  if (!res?.ok) {
    toast(res?.error || "Could not create shelf.", false, { tone: "err", duration: 2200 });
    return;
  }
  if (res.shelf) {
    shelfUi.activeShelfId = res.shelf.id;
    shelfUi.typeId = "all";
    shelfUi.arrange = true;
    toast(`Created ${res.shelf.name} in Home palace.`, false, { tone: "ok", duration: 1800 });
  }
  render();
});

onAction("data-mp-shelf-del", el => {
  const id = el.dataset.mpShelfDel || "";
  if (!id) { return; }
  const res = deleteDiscoverShelf(id);
  if (!res?.ok) {
    toast(res?.error || "Could not delete shelf.", false, { tone: "warn", duration: 2000 });
    return;
  }
  shelfUi.activeShelfId = res.fallbackShelfId || "";
  toast("Shelf deleted; items moved to the default shelf.", false, { tone: "ok", duration: 1800 });
  render();
});

onChange("data-mp-shelf-zone", el => {
  const id = el.dataset.mpShelfZone || "";
  if (!id) { return; }
  setDiscoverShelfZone(id, el.value || "");
  toast("Shelf zone updated.", false, { tone: "ok", duration: 1600 });
  render();
});

onChange("data-mp-move-shelf", el => {
  const itemId = el.dataset.mpMoveShelf || "";
  const targetShelfId = el.value || "";
  if (!itemId || !targetShelfId) { return; }
  const res = moveDiscoverShelfItemToShelf(itemId, targetShelfId);
  if (res?.ok) {
    toast(`Moved to ${res.shelfName}.`, false, { tone: "ok", duration: 1600 });
  }
  render();
});

onSubmit("mp-shelf-rename-form", form => {
  const shelfId = form.dataset.shelfId || "";
  const name = String(form.elements.shelfName?.value || "").trim();
  const res = renameDiscoverShelf(shelfId, name);
  if (res?.ok && res.shelf) {
    toast(`Renamed to ${res.shelf.name}.`, false, { tone: "ok", duration: 1600 });
  }
  render();
});

onAction("data-mp-shelf-remove", el => {
  const id = el.dataset.mpShelfRemove || "";
  if (!id) { return; }
  const { activeShelf } = getShelvesContext();
  toggleDiscoverShelfItem(id, activeShelf?.id || "");
  toast(`Removed from ${activeShelf?.name || "shelf"}.`, false, { tone: "ok", duration: 1600 });
  render();
});

onAction("data-mp-move-to", el => {
  const fromId = el.dataset.mpMoveFrom || "";
  const toId = el.dataset.mpMoveTo || "";
  if (!fromId || !toId) { return; }
  shelfUi.sortMode = "custom";
  shelfUi.activePresetId = "";
  moveDiscoverCatalogItem(fromId, toId);
  render();
});

onAction("data-mp-preset-apply", el => {
  const id = el.dataset.mpPresetApply || "";
  if (!id) { return; }
  const res = applyDiscoverShelfPreset(id);
  if (!res.ok) {
    toast(res.error || "Could not apply preset.", false, { tone: "err", duration: 2000 });
    return;
  }
  shelfUi.sortMode = "custom";
  shelfUi.activePresetId = id;
  toast(`Applied preset “${res.preset.name}”.`, false, { tone: "ok", duration: 1800 });
  render();
});

onAction("data-mp-preset-del", el => {
  const id = el.dataset.mpPresetDel || "";
  if (!id) { return; }
  deleteDiscoverShelfPreset(id);
  if (shelfUi.activePresetId === id) { shelfUi.activePresetId = ""; }
  toast("Shelf preset deleted.", false, { tone: "ok", duration: 1600 });
  render();
});

onSubmit("mp-shelf-preset-form", form => {
  const name = String(form.elements.presetName?.value || "").trim();
  const typeId = form.dataset.presetType || shelfUi.typeId || "all";
  if (!name) {
    toast("Enter a name for this shelf preset.", false, { tone: "warn", duration: 2000 });
    return;
  }
  const { activeShelf } = getShelvesContext();
  const shelfItems = getShelfItems(activeShelf);
  const visible = (typeId === "all" ? shelfItems : shelfItems.filter(it => it.type === typeId)).map(it => it.id);
  const res = saveDiscoverShelfPreset(name, typeId, visible, shelfUi.sortMode || "custom");
  if (!res.ok) {
    toast(res.error || "Could not save preset.", false, { tone: "err", duration: 2000 });
    return;
  }
  shelfUi.activePresetId = res.preset.id;
  form.reset();
  toast(res.updated ? `Updated preset “${res.preset.name}”.` : `Saved preset “${res.preset.name}”.`, false, { tone: "ok", duration: 1800 });
  render();
});

if (typeof document !== "undefined" && !document.documentElement.dataset.mpShelfDragBound) {
  document.documentElement.dataset.mpShelfDragBound = "1";
  let draggedId = "";
  document.addEventListener("dragstart", e => {
    const card = e.target?.closest?.("[data-mp-drag-id]");
    if (!card || !shelfUi.arrange) { return; }
    draggedId = card.dataset.mpDragId || "";
    card.classList.add("is-dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", draggedId);
    }
  });
  document.addEventListener("dragover", e => {
    if (!draggedId || !shelfUi.arrange) { return; }
    const card = e.target?.closest?.("[data-mp-drag-id]");
    if (!card || card.dataset.mpDragId === draggedId) { return; }
    e.preventDefault();
    card.classList.add("is-drop-target");
  });
  document.addEventListener("dragleave", e => {
    const card = e.target?.closest?.("[data-mp-drag-id]");
    if (card) { card.classList.remove("is-drop-target"); }
  });
  document.addEventListener("drop", e => {
    if (!draggedId || !shelfUi.arrange) { return; }
    const card = e.target?.closest?.("[data-mp-drag-id]");
    if (!card) { return; }
    e.preventDefault();
    const targetId = card.dataset.mpDragId || "";
    card.classList.remove("is-drop-target");
    if (targetId && targetId !== draggedId) {
      shelfUi.sortMode = "custom";
      shelfUi.activePresetId = "";
      moveDiscoverCatalogItem(draggedId, targetId);
      render();
    }
    draggedId = "";
  });
  document.addEventListener("dragend", () => {
    draggedId = "";
    document.querySelectorAll(".disc-shelf-cover-wrap.is-dragging, .disc-shelf-cover-wrap.is-drop-target").forEach(el => {
      el.classList.remove("is-dragging", "is-drop-target");
    });
  });
}
