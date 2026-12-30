/* garden-panels.js: Sub-panels and dialog bodies for the Living Memory Tree card. */

import { getZoneEvidence } from "#domain/garden-ecology.js";
import { simulateScenario } from "#domain/intelligence/counterfactual.js";
import { html } from "#ui/kit/template.js";
import { pillarHarmonyRingSvg } from "./garden-tree-svg.js";
import { KIND_LABELS, SPECIES_META } from "./garden-demo.js";

const BALANCE_PILLARS = [
  ["water", "lring-dot-water", "Habits", "Daily check-ins"],
  ["sunlight", "lring-dot-sunlight", "Tasks", "Focus blocks finished"],
  ["nutrients", "lring-dot-nutrients", "Learning", "Notes & recall reviews"],
  ["roots", "lring-dot-roots", "Rest & reflection", "Gentle pauses or returns"],
];

export const ZONE_HINTS = {
  roots: "Rest, reflections, and coming back after a break deepen your roots.",
  trunk: "Your past months stack into rings that never disappear.",
  canopy: "Daily habits and finished tasks keep your leaves full.",
  blossoms: "Reviewing notes and learning ideas help blossoms open.",
};

export function evidenceContent(g, activeZone, selectedReceiptId = "", selectedRingId = "", showZoneWhenDetailed = false) {
  const isFiltered = Boolean(selectedReceiptId || selectedRingId);
  const info = getZoneEvidence(g, (isFiltered || showZoneWhenDetailed) ? activeZone : "trunk");
  const baseList = info.receipts.slice(0, 5);
  const selectedRec = selectedReceiptId
    ? info.receipts.find((item, idx) => (item.id || `root-${idx}`) === selectedReceiptId)
    : null;
  const visibleReceipts = selectedRec && !baseList.includes(selectedRec)
    ? [selectedRec, ...baseList.slice(0, 4)]
    : baseList;

  return html`
    <div class="ltree-inspector" aria-live="polite">
      <div class="ltree-inspector-head">
        <b>${isFiltered || showZoneWhenDetailed ? info.title : "Recent moments"}</b>
        <span class="los-badge">${info.totalReceipts}</span>
      </div>
      ${isFiltered ? html`<button type="button" class="link-btn ltree-harmony-more" data-ltree-clear-selection>Show all recent moments</button>` : ""}
      ${visibleReceipts.length ? html`
        <ul class="ltree-receipt-list">
          ${visibleReceipts.map((item, idx) => {
            const itemId = item.id || `root-${idx}`;
            const isHi = Boolean(selectedReceiptId && itemId === selectedReceiptId);
            return html`
              <li class="ltree-receipt-item${isHi ? " is-highlighted" : ""}" data-receipt-id="${itemId}">
                <span class="ltree-receipt-pill">${KIND_LABELS[item.kind] || item.kind} +${Number(item.amount || 1).toFixed(item.amount % 1 ? 2 : 0)}</span>
                <span class="grow">${item.reason}</span>
                ${item.dateKey ? html`<small class="meta ltree-num">${item.dateKey}</small>` : ""}
              </li>`;
          })}
        </ul>` : html`<p class="meta ltree-empty">Nothing logged yet. Complete one small step and it will appear here.</p>`}
      ${info.rings.length ? html`
        <div class="ltree-rings" aria-label="Past months">
          <small class="meta">Past months:</small>
          ${info.rings.map((r, idx) => {
            const ringId = r.id || r.period || `ring-${idx}`;
            const isHi = Boolean(selectedRingId && ringId === selectedRingId);
            return html`<span class="los-badge ltree-ring-badge${isHi ? " is-highlighted" : ""}" data-ring-id="${ringId}" title="${r.milestones?.join(" · ") || r.period}">${r.period} · ${r.dayCount || 0}d</span>`;
          })}
        </div>` : ""}
    </div>`;
}

export function harmonyDialogBody(eco) {
  const shares = eco.harmony?.shares || {};
  const pct = Math.round((eco.harmony?.index || 0) * 100);
  const fillCls = {
    water: "lring-fill-water",
    sunlight: "lring-fill-sunlight",
    nutrients: "lring-fill-nutrients",
    roots: "lring-fill-roots",
  };
  return html`
    <div class="ltree-harmony-dialog">
      <div class="ltree-harmony-hero">
        ${pillarHarmonyRingSvg(eco)}
        <div class="grow">
          <b>${pct}% harmony</b>
          <p class="meta ltree-empty">${eco.harmony?.hintLabel || "Waiting for your first care signal"}</p>
        </div>
      </div>
      <p class="meta ltree-empty">Harmony measures how evenly your care spreads across four parts of life — habits, tasks, learning, and rest. A balanced mix brings soft ambient fireflies around your canopy.</p>
      <div class="ltree-harmony-bars">
        ${BALANCE_PILLARS.map(([key, dotCls, label, desc]) => {
          const sharePct = eco.totalCare > 0 ? Math.round((shares[key] || 0) * 100) : 0;
          const rawVal = Math.round((Number(eco[key] || 0)) * 10) / 10;
          return html`
            <div class="ltree-harmony-row">
              <div class="ltree-gate-top">
                <span><span class="ltree-pillar-dot ${dotCls}" aria-hidden="true"></span> <b>${label}</b> <small class="meta">(${KIND_LABELS[key]})</small></span>
                <small class="meta ltree-num">${rawVal} · ${sharePct}%</small>
              </div>
              <div class="los-bar"><div class="los-bar-fill ${fillCls[key]}" style="width:${sharePct}%"></div></div>
              <small class="meta">${desc}</small>
            </div>`;
        })}
      </div>
      <p class="meta ltree-empty">Resting or missing a day never shrinks your tree, erases past rings, or punishes your roots.</p>
    </div>`;
}

export function simulationStrip(simMode, eco, targetState) {
  const sim = simMode === "rest3"
    ? simulateScenario(targetState, { kind: "rest_days", days: 3 })
    : simMode === "micro5"
      ? simulateScenario(targetState, { kind: "micro_rep_mode", days: 5 })
      : null;

  return html`
    <div class="ltree-sim-bar">
      <div class="ltree-sim-head">
        <span class="meta">Preview a break</span>
        <div class="ltree-segmented ltree-sim-seg" role="group" aria-label="Preview rest or micro-rep impact">
          <button type="button" class="ltree-seg-btn${simMode === "live" ? " is-on" : ""}" data-ltree-sim="live" aria-pressed="${String(simMode === "live")}">Now</button>
          <button type="button" class="ltree-seg-btn${simMode === "rest3" ? " is-on" : ""}" data-ltree-sim="rest3" aria-pressed="${String(simMode === "rest3")}">3d rest</button>
          <button type="button" class="ltree-seg-btn${simMode === "micro5" ? " is-on" : ""}" data-ltree-sim="micro5" aria-pressed="${String(simMode === "micro5")}">5d light</button>
        </div>
      </div>
      ${sim ? html`
        <p class="meta ltree-sim-note">
          ${sim.summary} Roots: <b>${Math.round(eco.rootDepth * 100)}% → ${Math.round(sim.projected.rootDepth * 100)}%</b> (${sim.guarantees[0]}).
        </p>` : ""}
    </div>`;
}

export function gardenGatesBlock(eco, stageInfo) {
  const bottleneckText = stageInfo.nextStage
    ? `Next stage: ${stageInfo.nextStage.label} — keep showing up gently.`
    : "Fully grown canopy — every ring and root stays safe.";
  const rootPct = Math.round(eco.rootDepth * 100);
  return html`
    <div class="ltree-gates" aria-label="Progress to next tree stage">
      <div class="ltree-gate-grid">
        <div class="ltree-gate-card">
          <div class="ltree-gate-top">
            <span class="meta">Daily actions</span>
            <span class="meta ltree-num">${stageInfo.carePct}%</span>
          </div>
          <div class="los-bar"><div class="los-bar-fill" style="width:${stageInfo.carePct}%"></div></div>
        </div>
        <div class="ltree-gate-card">
          <div class="ltree-gate-top">
            <span class="meta">Steady days · ${eco.distinctRootDays}d</span>
            <span class="meta ltree-num">${rootPct}%</span>
          </div>
          <div class="los-bar"><div class="los-bar-fill ltree-fill-roots" style="width:${rootPct}%"></div></div>
        </div>
      </div>
      <small class="meta ltree-gate-caption">${bottleneckText}</small>
    </div>`;
}

export function petBarBlock(pet, petBondPoints, demoActive) {
  if (demoActive) { return ""; }
  return html`
    <div class="ltree-pet-bar">
      <span class="meta grow">${pet.emoji || "🐾"} <b>${pet.name || "Pet"}</b> · ${pet.mood} · ${pet.bond} (${petBondPoints})</span>
      <div class="ltree-pet-actions">
        <button type="button" class="ltree-chip" data-pet-care="feed">Feed</button>
        <button type="button" class="ltree-chip" data-pet-care="play">Play</button>
        <button type="button" class="ltree-chip" data-pet-care="rest">Rest</button>
      </div>
    </div>`;
}

export function styleContent(eco, simMode, simState) {
  return html`
    <div class="ltree-footer">
      <div class="ltree-species-group" role="group" aria-label="Choose tree species">
        ${SPECIES_META.map(([key, label]) => html`
          <button type="button" class="ltree-chip${key === eco.species ? " is-on" : ""}" aria-pressed="${String(key === eco.species)}" data-garden-species="${key}">${label}</button>`)}
      </div>
      ${simulationStrip(simMode, eco, simState)}
    </div>`;
}
