/* palace-zones-bulk.js: Batch actions bar, CSV/TSV/Markdown bulk import preview drawer,
   Knowledge Bank placement tab, SRS deck settings, sample generator, and danger zone cards.
   Keeps palace-zones.js lean and focused on the Route Ledger Workbench. */

import { normalizeSrsConfig, parseBulkLociInput } from "#domain/memory-palace.js";
import { SAMPLE_PRESETS } from "#domain/sample/palace-generator.js";
import { state } from "#domain/state.js";
import { html } from "#ui/kit/template.js";
import { palaceShareCard } from "./palace-share-card.js";
import { uiState } from "./palace-state.js";

export function palaceKnowledgeTab(knowledge, palaces) {
  const populated = palaces.filter(p => (p.rooms || []).length);
  if (!knowledge.length) {
    return html`
      <div class="los-card mp-empty-state mp-deck-empty">
        <div class="mp-inspector-title">No unplaced notes</div>
        <p class="muted">Save notes into your Knowledge Bank to anchor them into any palace zone for spaced recall.</p>
        <button type="button" class="btn primary" data-mp-tab="explore">Back to Ledger</button>
      </div>`;
  }
  if (!populated.length) {
    return html`
      <div class="los-card mp-empty-state mp-deck-empty">
        <div class="mp-inspector-title">Add a zone first</div>
        <p class="muted">Create at least one zone inside a palace to place your ${knowledge.length} saved notes.</p>
        <button type="button" class="btn primary" data-mp-tab="explore">Open Ledger</button>
      </div>`;
  }
  return html`
    <div class="los-card mp-kb-tab">
      <div class="mp-head">
        <div>
          <h3>Knowledge Bank</h3>
          <p class="muted mp-subtitle">Assign saved notes to palace zones to schedule active recall.</p>
        </div>
        <span class="los-badge los-badge-active">${knowledge.length} ready</span>
      </div>
      <div class="mp-kb-list">
        ${knowledge.slice(0, 24).map(item => html`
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

export function batchToolbar(activePalace, rooms, shownRows, paging) {
  const count = uiState.selectedLocusIds.size;
  if (!count || !activePalace || uiState.searchScope === "all") { return ""; }
  const pageAllChecked = paging.pageRows.length > 0 && paging.pageRows.every(r => uiState.selectedLocusIds.has(r.id));
  const canExpandSelection = pageAllChecked && shownRows.length > paging.pageRows.length && count < shownRows.length;
  return html`
    <div class="mp-batch-bar" role="region" aria-label="Batch actions">
      <div class="mp-batch-info">
        <span class="mp-batch-count mp-tabular"><b>${count}</b> selected</span>
        ${canExpandSelection ? html`
          <button type="button" class="mp-select-all-link" data-mp-select-all-matching>Select all ${shownRows.length} matching stops</button>
        ` : (count >= shownRows.length && shownRows.length > paging.pageRows.length ? html`<span class="meta">All ${shownRows.length} matching stops selected</span>` : "")}
      </div>
      <div class="mp-controls">
        ${rooms.length > 1 ? html`
          <form id="mp-batch-move-form" class="mp-batch-move" data-mp-palace-id="${activePalace.id}">
            <select name="targetRoomId" aria-label="Target zone">
              ${rooms.map(r => html`<option value="${r.id}">${r.name}</option>`)}
            </select>
            <button type="submit" class="nb">Move</button>
          </form>` : ""}
        <button type="button" class="nb" data-mp-batch-suspend="1" data-mp-palace-id="${activePalace.id}">Suspend</button>
        <button type="button" class="nb" data-mp-batch-suspend="0" data-mp-palace-id="${activePalace.id}">Resume</button>
        <button type="button" class="nb" data-mp-batch-reset="${activePalace.id}">Reset SM-2</button>
        <button type="button" class="nb mp-zone-delete" data-mp-batch-delete="${activePalace.id}">Delete</button>
        <button type="button" class="btn-ghost" data-mp-batch-clear>Clear</button>
      </div>
    </div>`;
}

function bulkPreviewHeader(activePalace, targetRoomId, parsed, mode, willProcess) {
  const btnLabel = mode === "update" && parsed.duplicateCount
    ? `Import / Update ${parsed.rows.length}`
    : `Import ${parsed.newCount} Stop${parsed.newCount === 1 ? "" : "s"}`;
  return html`
      <div class="mp-head">
        <span class="mp-section-label mp-tabular">
          ${parsed.newCount} new
          ${parsed.duplicateCount ? ` · ${parsed.duplicateCount} duplicate${parsed.duplicateCount === 1 ? "" : "s"}` : ""}
          ${parsed.skipped.length ? ` · ${parsed.skipped.length} invalid` : ""}
        </span>
        <div class="mp-controls">
          ${parsed.duplicateCount ? html`
            <select id="mp-bulk-dup-mode" aria-label="Duplicate handling">
              <option value="skip"${mode === "skip" ? " selected" : ""}>Skip duplicates</option>
              <option value="update"${mode === "update" ? " selected" : ""}>Update existing cues</option>
            </select>` : ""}
          <button type="button" class="btn primary" data-mp-bulk-commit="${activePalace.id}" data-mp-bulk-target="${targetRoomId}"${willProcess ? "" : " disabled"}>${btnLabel}</button>
        </div>
      </div>`;
}

function bulkPreviewTable(rows) {
  if (!rows.length) { return ""; }
  return html`
      <div class="mp-table-scroll mp-bulk-table-wrap">
        <table class="mp-ledger mp-ledger-compact">
          <thead><tr><th>#</th><th>Anchor</th><th>Fact / Target</th><th>Cue</th></tr></thead>
          <tbody>
            ${rows.slice(0, 20).map((r, idx) => html`
              <tr><td class="mp-td-num mp-tabular">${idx + 1}</td><td>${r.anchor}</td><td>${r.fact}</td><td class="muted">${r.cue || "—"}</td></tr>`)}
          </tbody>
        </table>
        ${rows.length > 20 ? html`<p class="muted mp-bulk-more">…and ${rows.length - 20} more rows ready.</p>` : ""}
      </div>`;
}

export function bulkPreviewContent(activePalace, targetRoomId) {
  if (!uiState.bulkImportText.trim()) {
    return html`<div id="mp-bulk-preview-region"></div>`;
  }
  const existingLoci = (activePalace.rooms || []).flatMap(r => r.loci || []);
  const parsed = parseBulkLociInput(uiState.bulkImportText, { existingLoci });
  const shownErrors = uiState.bulkShowAllErrors ? parsed.skipped : parsed.skipped.slice(0, 6);
  const mode = uiState.bulkDuplicateMode || "skip";
  const willProcess = mode === "update" ? parsed.rows.length : parsed.newCount;
  return html`
    <div id="mp-bulk-preview-region" class="mp-bulk-preview">
      ${bulkPreviewHeader(activePalace, targetRoomId, parsed, mode, willProcess)}
      ${bulkPreviewTable(parsed.rows)}
      ${parsed.skipped.length ? html`
        <div class="mp-bulk-errors">
          <p class="mp-bulk-warn">Invalid line${parsed.skipped.length === 1 ? "" : "s"} (${parsed.skipped.length}): ${shownErrors.map(s => `#${s.line} (${s.reason})`).join(" · ")}</p>
          ${parsed.skipped.length > 6 ? html`
            <button type="button" class="btn-ghost mp-act-btn" data-mp-bulk-toggle-errors>${uiState.bulkShowAllErrors ? "Show fewer" : `Show all ${parsed.skipped.length} errors`}</button>` : ""}
        </div>` : ""}
    </div>`;
}

export function bulkImportDrawer(activePalace, rooms, defaultRoomId) {
  if (!uiState.showBulkImport || !activePalace || !rooms.length) { return ""; }
  const targetRoomId = rooms.some(r => r.id === uiState.bulkTargetRoomId) ? uiState.bulkTargetRoomId : (defaultRoomId || rooms[0].id);
  return html`
    <div class="mp-bulk-drawer">
      <div class="mp-head">
        <div>
          <h4>Bulk Import (CSV / TSV / Markdown)</h4>
          <p class="muted mp-subtitle">Paste rows or upload a <code>.csv</code> / <code>.tsv</code> file: <code>Anchor | Fact | Cue</code>. Duplicates are checked by Anchor + Fact.</p>
        </div>
        <button type="button" class="btn-ghost" data-mp-toggle-bulk aria-label="Close bulk import" title="Close">×</button>
      </div>
      <div class="mp-bulk-controls">
        <label class="mp-inline-field">Target zone
          <select id="mp-bulk-room" aria-label="Bulk import target zone">
            ${rooms.map(r => html`<option value="${r.id}"${r.id === targetRoomId ? " selected" : ""}>${r.name}</option>`)}
          </select>
        </label>
        <div class="mp-controls">
          <label class="mp-prop-chip mp-photo-upload">
            Upload .csv / .tsv
            <input id="mp-bulk-file" type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" hidden>
          </label>
          <button type="button" class="mp-prop-chip" data-mp-bulk-sample>Load example</button>
        </div>
      </div>
      <textarea id="mp-bulk-input" class="mp-bulk-textarea" rows="5" placeholder="Anchor | Fact / Target | Optional Cue&#10;Front Gate | Vagus nerve (CN X) — parasympathetic | [Cloze] Rest-and-digest&#10;Main Stairs | Accessory nerve (CN XI) — SCM & trapezius | [Contrast] Shrug shoulders">${uiState.bulkImportText}</textarea>
      ${bulkPreviewContent(activePalace, targetRoomId)}
    </div>`;
}

function palaceDangerCard(activePalace) {
  return html`
    <div class="los-card mp-danger-card">
      <div class="mp-head">
        <div>
          <h3>Danger Zone</h3>
          <p class="muted mp-subtitle">Permanently delete ${activePalace.name}, its zones, and all stops.</p>
        </div>
        <button type="button" class="btn btn-danger" data-mp-rm-palace="${activePalace.id}" data-mp-rm-palace-name="${activePalace.name}">Delete</button>
      </div>
    </div>`;
}

function palaceSrsCard(activePalace) {
  const srs = normalizeSrsConfig(activePalace?.srsConfig);
  return html`
    <form id="mp-srs-form" class="mp-prefs-panel" data-mp-palace-id="${activePalace.id}">
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>New cards per day</b><small>0 = unlimited. Applied to "${activePalace.name}" review queue.</small></span>
        <input name="newPerDay" type="number" min="0" max="5000" step="1" value="${srs.newPerDay}" class="mp-num-input">
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Max reviews per day</b><small>0 = unlimited. Caps daily review cards so backlogs stay manageable.</small></span>
        <input name="maxReviewsPerDay" type="number" min="0" max="10000" step="1" value="${srs.maxReviewsPerDay}" class="mp-num-input">
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Queue order</b><small>Choose review priority for this palace.</small></span>
        <select name="queueOrder" aria-label="Queue order">
          <option value="overdue"${srs.queueOrder === "overdue" ? " selected" : ""}>Overdue → Due → New</option>
          <option value="ease"${srs.queueOrder === "ease" ? " selected" : ""}>Lowest ease first</option>
          <option value="route"${srs.queueOrder === "route" ? " selected" : ""}>Route order (1 → N)</option>
        </select>
      </label>
      <div class="mp-form-actions">
        <button type="submit" class="btn primary">Save SRS Limits</button>
      </div>
    </form>`;
}

export function palaceSettingsCard() {
  const prefs = state.settings?.palacePrefs || { showRoutePath: true, showLegend: true, recallScope: "all" };
  return html`
    <div class="mp-prefs-panel">
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Schematic route path</b><small>Draw the connecting line between stops in order (1 → N) on the schematic overlay.</small></span>
        <input type="checkbox" data-mp-pref="showRoutePath"${prefs.showRoutePath !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Pin status legend</b><small>Show the Due / Learning / Mastered key under the schematic overlay.</small></span>
        <input type="checkbox" data-mp-pref="showLegend"${prefs.showLegend !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Discover book shelf</b><small>Display saved and ongoing Discover books on a compact shelf inside each room map.</small></span>
        <input type="checkbox" data-mp-pref="showDiscoverShelf"${prefs.showDiscoverShelf !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Illustrated room backdrop</b><small>Use the illustrated SVG room instead of the clean monochrome grid on the schematic overlay.</small></span>
        <input type="checkbox" data-mp-pref="useIllustratedBackdrop"${prefs.useIllustratedBackdrop !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Recall deck scope</b><small>Review only the open palace or combine due items across all palaces.</small></span>
        <select data-mp-pref="recallScope" aria-label="Recall deck scope">
          <option value="all"${prefs.recallScope !== "active" ? " selected" : ""}>All palaces</option>
          <option value="active"${prefs.recallScope === "active" ? " selected" : ""}>Active palace only</option>
        </select>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Template naming style</b><small>Choose familiar names (Romanized Bangla, Bangla script, or English).</small></span>
        <select data-mp-pref="localeStyle" aria-label="Template naming style">
          <option value="bn-roman"${(prefs.localeStyle || "bn-roman") === "bn-roman" ? " selected" : ""}>Romanized Bangla (Uthan, Bagan)</option>
          <option value="bn"${prefs.localeStyle === "bn" ? " selected" : ""}>Bangla script (উঠান, বাগান)</option>
          <option value="en"${prefs.localeStyle === "en" ? " selected" : ""}>English (Courtyard, Garden)</option>
        </select>
      </label>
      <div class="mp-pref-row">
        <span class="mp-pref-copy"><b>Coach AI prompt</b><small>Copies structured bulk-import prompt using only your active palace context.</small></span>
        <button type="button" class="btn-ghost" data-mp-copy-coach>Copy prompt</button>
      </div>
    </div>`;
}

function palaceGeneratorCard() {
  return html`
    <form id="mp-gen-sample-form" class="mp-prefs-panel">
      <div class="mp-inline-edit-single">
        <select name="preset" aria-label="Sample deck preset">
          ${Object.entries(SAMPLE_PRESETS).map(([id, spec]) => html`<option value="${id}">${spec.label}</option>`)}
        </select>
        <select name="totalStops" aria-label="Number of stops">
          <option value="250">250 stops</option>
          <option value="500" selected>500 stops</option>
          <option value="1000">1,000 stops</option>
        </select>
        <select name="zoneCount" aria-label="Number of zones">
          <option value="8">8 zones</option>
          <option value="15" selected>15 zones</option>
          <option value="24">24 zones</option>
        </select>
        <button type="submit" class="btn primary">Generate Deck</button>
      </div>
      <p class="muted mp-subtitle">Generates realistic zones, anchors, cues, cloze facts, and mixed SRS states (new, overdue, due, learning, mastered, leeches, suspended) procedurally.</p>
    </form>`;
}

export function palaceMoreTab(activePalace, onImported) {
  return html`
    <div class="mp-more-grid">
      <details class="los-card mp-tool-card" open>
        <summary class="mp-tool-sum">
          <span class="mp-tool-copy"><b>SRS Deck Limits &amp; Queue Order</b><small class="muted">Configure daily caps and review priority for ${activePalace.name}</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceSrsCard(activePalace)}</div>
      </details>
      <details class="los-card mp-tool-card">
        <summary class="mp-tool-sum">
          <span class="mp-tool-copy"><b>Sample Deck Generator</b><small class="muted">Generate 250–1,000 procedural stops for stress-testing without bloating data files</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceGeneratorCard()}</div>
      </details>
      <details class="los-card mp-tool-card">
        <summary class="mp-tool-sum">
          <span class="mp-tool-copy"><b>Palace Settings</b><small class="muted">Configure schematic overlay, backdrop style, and recall scope</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceSettingsCard()}</div>
      </details>
      <details class="los-card mp-tool-card">
        <summary class="mp-tool-sum">
          <span class="mp-tool-copy"><b>Share &amp; Import</b><small class="muted">Export or import a .json palace copy offline</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceShareCard(activePalace, onImported)}</div>
      </details>
      ${palaceDangerCard(activePalace)}
    </div>`;
}
