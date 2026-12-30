import { state, getViewState } from "#domain/state.js";
import { computeEcologySnapshot, getZoneEvidence } from "#domain/garden-ecology.js";
import { getPetState } from "#domain/pets.js";
import { normalizeInventory } from "#domain/cosmetics.js";
import { simulateScenario } from "#domain/intelligence/counterfactual.js";
import { estimatePersonalState } from "#domain/intelligence/state-estimator.js";
import { getIntensityAttributes } from "#domain/intensity.js";
import { TODAY } from "#domain/time-math.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { livingMemoryTreeSvg, pillarHarmonyRingSvg } from "./garden-tree-svg.js";

/* garden-card.js: Interactive Living Memory Tree, ecological harmony ring,
   anatomical evidence receipt inspector, and offline What-If rest preview. */

const KIND_LABELS = { water: "Water", sunlight: "Sunlight", nutrients: "Nutrients", roots: "Roots" };
const SPECIES_META = [
  ["oak", "Oak"],
  ["cherry", "Cherry"],
  ["willow", "Willow"],
  ["pine", "Pine"],
];

const gardenUi = () => getViewState("gardenCard", { zone: "canopy", simMode: "live" });

function evidenceZonePanel(g, activeZone) {
  const info = getZoneEvidence(g, activeZone);
  return html`
    <div class="ltree-inspector" aria-live="polite">
      <div class="ltree-inspector-head">
        <b>${info.title}</b>
        <span class="los-badge">${info.totalReceipts} receipt${info.totalReceipts === 1 ? "" : "s"}</span>
      </div>
      ${info.receipts.length ? html`
        <ul class="ltree-receipt-list">
          ${info.receipts.slice(0, 5).map(item => html`
            <li class="ltree-receipt-item">
              <span class="los-badge">${KIND_LABELS[item.kind] || item.kind} +${Number(item.amount || 1).toFixed(item.amount % 1 ? 2 : 0)}</span>
              <span class="grow">${item.reason}</span>
              ${item.dateKey ? html`<small class="meta">${item.dateKey}</small>` : ""}
            </li>`)}
        </ul>` : html`<p class="meta ltree-empty">No receipts in this zone yet. Tap another part of the tree or complete one gentle step.</p>`}
      ${info.rings.length ? html`
        <div class="ltree-rings" aria-label="Compacted epoch rings">
          <small class="meta">Permanent epoch rings:</small>
          ${info.rings.map(r => html`<span class="los-badge" title="${r.milestones?.join(" · ") || r.period}">${r.period} · ${r.dayCount || 0}d</span>`)}
        </div>` : ""}
    </div>`;
}

function simulationStrip(simMode, eco) {
  const sim = simMode === "rest3"
    ? simulateScenario(state, { kind: "rest_days", days: 3 })
    : simMode === "micro5"
      ? simulateScenario(state, { kind: "micro_rep_mode", days: 5 })
      : null;

  return html`
    <div class="ltree-sim-bar" role="group" aria-label="Preview rest or micro-rep impact">
      <span class="meta">Preview:</span>
      <button type="button" class="btn-ghost${simMode === "live" ? " is-on" : ""}" data-ltree-sim="live" aria-pressed="${String(simMode === "live")}">Live</button>
      <button type="button" class="btn-ghost${simMode === "rest3" ? " is-on" : ""}" data-ltree-sim="rest3" aria-pressed="${String(simMode === "rest3")}">3d rest</button>
      <button type="button" class="btn-ghost${simMode === "micro5" ? " is-on" : ""}" data-ltree-sim="micro5" aria-pressed="${String(simMode === "micro5")}">5d micro-reps</button>
      ${sim ? html`
        <p class="meta ltree-sim-note">
          ${sim.summary} Roots: <b>${Math.round(eco.rootDepth * 100)}% → ${Math.round(sim.projected.rootDepth * 100)}%</b> · Vigor: <b>${Math.round(sim.projected.vigor * 100)}%</b> (${sim.guarantees[0]}).
        </p>` : ""}
    </div>`;
}

function gardenGatesBlock(eco, stageInfo) {
  const bottleneckText = stageInfo.nextStage
    ? `Next: ${stageInfo.nextStage.label} · Care ${stageInfo.carePct}% · Roots ${stageInfo.rootPct}%`
    : "Ancient canopy reached — every day deepens your rings";
  const rootPct = Math.round(eco.rootDepth * 100);
  return html`
    <div class="ltree-gates" aria-label="Dual-gate botanical progression">
      <div class="ltree-gate-row">
        <span class="meta">Care (${Math.round(eco.totalCare * 10) / 10})</span>
        <div class="los-bar"><div class="los-bar-fill" style="width:${stageInfo.carePct}%"></div></div>
        <span class="meta ltree-num">${stageInfo.carePct}%</span>
      </div>
      <div class="ltree-gate-row">
        <span class="meta">Roots (${eco.distinctRootDays}d)</span>
        <div class="los-bar"><div class="los-bar-fill ltree-fill-roots" style="width:${rootPct}%"></div></div>
        <span class="meta ltree-num">${rootPct}%</span>
      </div>
      <small class="meta">${bottleneckText} · ${eco.season.description}</small>
    </div>`;
}

function gardenFooterBlock(eco, pet, petBondPoints) {
  return html`
    <div class="ltree-footer">
      <div class="row wrap" aria-label="Choose tree species">
        ${SPECIES_META.map(([key, label]) => html`
          <button type="button" class="btn-ghost${key === eco.species ? " is-on" : ""}" aria-pressed="${String(key === eco.species)}" data-garden-species="${key}">${label}</button>`)}
      </div>
      <div class="garden-pet">
        <span class="meta">${pet.emoji || "🐾"} ${pet.name || "Pet"} is ${pet.mood} · ${pet.bond} (${petBondPoints})</span>
        <button type="button" class="btn-ghost" data-pet-care="feed">Feed</button>
        <button type="button" class="btn-ghost" data-pet-care="play">Play</button>
        <button type="button" class="btn-ghost" data-pet-care="rest">Rest</button>
      </div>
    </div>`;
}

export function gardenCard() {
  const g = state.garden || {};
  const today = TODAY();
  const vs = gardenUi();
  const inv = normalizeInventory(state.cosmetics);
  const est = estimatePersonalState(state, { today });
  const { suppressCooling } = getIntensityAttributes(state.settings);
  const eco = computeEcologySnapshot(g, {
    country: state.settings?.place?.country || "BD",
    isRestDay: state.rough?.[today] === 2,
    suppressCooling,
    regime: est.regime,
  });
  const pet = getPetState(g);
  const petBondPoints = Math.max(0, Number(g.petBondPoints || 0));

  return html`
    <section class="los-card garden-card" aria-label="Living garden">
      <div class="ltree-head">
        <div class="grow">
          <h3>Living memory tree</h3>
          <p class="muted">${eco.stageLabel} · ${eco.season.label} · ${eco.harmony.hintLabel}</p>
        </div>
        <div class="ltree-harmony-box" title="Pillar harmony (Shannon entropy across Water, Sunlight, Nutrients, and Roots)">
          ${pillarHarmonyRingSvg(eco)}
          <span class="meta">Harmony</span>
        </div>
      </div>

      <div class="ltree-stage-wrap">
        ${livingMemoryTreeSvg(eco, { activeZone: vs.zone, equipped: inv.equipped, showRestPreview: vs.simMode === "rest3" })}
        <div class="ltree-zone-tabs" role="tablist" aria-label="Inspect tree anatomy">
          ${[["roots", "Roots"], ["trunk", "Rings"], ["canopy", "Canopy"], ["blossoms", "Blossoms"]].map(([id, label]) => html`
            <button type="button" class="btn-ghost${vs.zone === id ? " is-on" : ""}" role="tab" aria-selected="${String(vs.zone === id)}" data-ltree-zone="${id}">${label}</button>`)}
        </div>
      </div>

      ${gardenGatesBlock(eco, eco.stageInfo)}
      ${evidenceZonePanel(g, vs.zone)}
      ${simulationStrip(vs.simMode, eco)}
      ${gardenFooterBlock(eco, pet, petBondPoints)}
    </section>`;
}

export function gardenMetricsCard() {
  const g = state.garden || {};
  const eco = computeEcologySnapshot(g);
  return html`
    <div class="garden-metrics" aria-label="Garden foundations">
      <span>Water <b>${Math.round(eco.water * 10) / 10}</b></span>
      <span>Sunlight <b>${Math.round(eco.sunlight * 10) / 10}</b></span>
      <span>Nutrients <b>${Math.round(eco.nutrients * 10) / 10}</b></span>
      <span>Roots <b>${Math.round(eco.roots * 10) / 10}</b> · <b>${Math.round(eco.rootDepth * 100)}%</b></span>
      <span>Vigor <b>${Math.round(eco.vigor * 100)}%</b></span>
    </div>`;
}

onAction("data-garden-species", el => dispatch("garden/setSpecies", { species: el.dataset.gardenSpecies }));
onAction("data-pet-care", el => dispatch("garden/petCare", { action: el.dataset.petCare }));
onAction("data-ltree-zone", el => {
  const zone = el.dataset.ltreeZone;
  if (!["roots", "trunk", "canopy", "blossoms"].includes(zone)) { return; }
  gardenUi().zone = zone;
  render();
});
onAction("data-ltree-sim", el => {
  const mode = el.dataset.ltreeSim;
  if (!["live", "rest3", "micro5"].includes(mode)) { return; }
  gardenUi().simMode = mode;
  render();
});

if (typeof document !== "undefined" && !document.documentElement.dataset.ltreeKeyBound) {
  document.documentElement.dataset.ltreeKeyBound = "1";
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") { return; }
    const target = e.target?.closest?.("[data-ltree-zone]");
    if (!target || target.tagName === "BUTTON") { return; }
    e.preventDefault();
    const zone = target.dataset.ltreeZone;
    if (["roots", "trunk", "canopy", "blossoms"].includes(zone)) {
      gardenUi().zone = zone;
      render();
    }
  });
}
