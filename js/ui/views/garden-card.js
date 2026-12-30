import { state, getViewState } from "#domain/state.js";
import { computeEcologySnapshot, getZoneEvidence, recordEcologyEvidence } from "#domain/garden-ecology.js";
import { getPetState } from "#domain/pets.js";
import { normalizeInventory } from "#domain/cosmetics.js";
import { estimatePersonalState } from "#domain/intelligence/state-estimator.js";
import { getIntensityAttributes } from "#domain/intensity.js";
import { TODAY, formatTime } from "#domain/time-math.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { openFormDialog } from "#ui/kit/dialog.js";
import { livingMemoryTreeSvg, pillarHarmonyRingSvg, resolveDayPhase, resolveWeatherState } from "./garden-tree-svg.js";
import {
  KIND_LABELS,
  DEMO_SHORT_LABELS,
  DEMO_CARE_META,
  DEMO_SEASON_META,
  DEMO_TIME_META,
  DEMO_WEATHER_META,
  DEMO_COSMETIC_META,
  demoDateKey,
  makeDemoGardenForStage,
  demoControlPanel,
} from "./garden-demo.js";
import {
  ZONE_HINTS,
  evidenceContent,
  harmonyDialogBody,
  gardenGatesBlock,
  petBarBlock,
  styleContent,
} from "./garden-panels.js";

/* garden-card.js: Interactive Living Memory Tree, ecological harmony ring,
   anatomical evidence receipt inspector, offline What-If rest preview, and
   zero-side-effect interactive Demo sandbox. */

const SOUTHERN_COUNTRIES = new Set(["AU", "NZ", "ZA", "AR", "CL", "BR", "UY", "PY", "PE", "BO"]);

function realCalendarSeason(country = "BD", now = new Date()) {
  const month = now.getMonth();
  const isSouth = SOUTHERN_COUNTRIES.has(String(country || "").toUpperCase());
  const adj = isSouth ? (month + 6) % 12 : month;
  if (adj >= 2 && adj <= 4) { return { key: "spring", label: "Spring", description: "Fresh buds forming from steady care." }; }
  if (adj >= 5 && adj <= 7) { return { key: "summer", label: "Summer", description: "Full canopy in warm growing season." }; }
  if (adj >= 8 && adj <= 10) { return { key: "autumn", label: "Autumn", description: "Turning accumulated effort into deep roots." }; }
  return { key: "winter", label: "Winter", description: "Quiet winter sky — deep roots stay steady." };
}

function formatClock(now = new Date()) {
  return formatTime(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
}

const gardenUi = () => getViewState("gardenCard", {
  zone: "canopy",
  detailed: false,
  simMode: "live",
  demoActive: false,
  demoGarden: null,
  demoDayOffset: 0,
  demoSeason: "auto",
  demoTime: "auto",
  demoWeather: "auto",
  demoCosmetics: null,
  demoNote: "",
  pulseZone: "",
  selectedReceiptId: "",
  selectedRingId: "",
});

function resolveGardenDisplayModel() {
  const realGarden = state.garden || {};
  const today = TODAY();
  const vs = gardenUi();
  const isDemo = Boolean(vs.demoActive && vs.demoGarden);
  const g = isDemo ? vs.demoGarden : realGarden;
  const inv = normalizeInventory(state.cosmetics);
  const activeEquipped = isDemo && vs.demoCosmetics ? vs.demoCosmetics : inv.equipped;
  const est = estimatePersonalState(state, { today });
  const { suppressCooling } = getIntensityAttributes(state.settings);
  const now = new Date();
  const country = state.settings?.place?.country || "BD";
  const rawEco = computeEcologySnapshot(g, {
    country,
    isRestDay: !isDemo && state.rough?.[today] === 2,
    suppressCooling,
    regime: isDemo ? "" : est.regime,
  });
  const liveSeason = rawEco.season?.key === "solstice_rest"
    ? rawEco.season
    : { ...rawEco.season, ...realCalendarSeason(country, now) };
  const demoSeasonMeta = isDemo && vs.demoSeason && vs.demoSeason !== "auto"
    ? DEMO_SEASON_META.find(([k]) => k === vs.demoSeason)
    : null;
  const activeSeason = demoSeasonMeta
    ? { ...rawEco.season, key: demoSeasonMeta[0], label: demoSeasonMeta[1], description: demoSeasonMeta[2] }
    : liveSeason;
  const eco = { ...rawEco, season: activeSeason };
  const dayPhaseOverride = isDemo && vs.demoTime && vs.demoTime !== "auto" ? vs.demoTime : "";
  const dayInfo = resolveDayPhase(now, dayPhaseOverride);
  const weatherOverride = isDemo && vs.demoWeather && vs.demoWeather !== "auto" ? vs.demoWeather : "";
  const weatherInfo = resolveWeatherState({ country, now, seasonKey: activeSeason.key, override: weatherOverride });
  const timeChip = dayPhaseOverride ? dayInfo.label : `${dayInfo.label} ${formatClock(now)}`;
  const pet = getPetState(realGarden);
  const petBondPoints = Math.max(0, Number(realGarden.petBondPoints || 0));
  return {
    vs, isDemo, g, activeEquipped, now, country, eco, dayPhaseOverride, weatherOverride,
    weatherInfo, timeChip, pet, petBondPoints,
    simState: isDemo ? { ...state, garden: g } : state,
    rootZoneInfo: getZoneEvidence(g, "roots"),
    trunkZoneInfo: getZoneEvidence(g, "trunk"),
  };
}

function gardenCardHeader(m) {
  const { vs, isDemo, eco, timeChip, weatherInfo } = m;
  const weatherChip = weatherInfo.isRain || weatherInfo.isSnow ? html`<span class="ltree-meta-pill">${weatherInfo.label}</span>` : "";
  const harmonyPct = Math.round((eco.harmony?.index || 0) * 100);
  return html`
    <div class="ltree-head">
      <div class="grow ltree-head-info">
        <h3>Living memory tree</h3>
        <p class="meta ltree-hint">Your daily habits, tasks, learning, and rest grow this tree. Nothing you build ever shrinks.</p>
        <div class="ltree-meta-chips">
          <span class="ltree-meta-pill">${eco.stageLabel}</span>
          <span class="ltree-meta-pill">${eco.season.label}</span>
          <span class="ltree-meta-pill">${timeChip}</span>
          ${weatherChip}
        </div>
      </div>
      <div class="ltree-head-actions">
        <button type="button" class="ltree-chip${vs.detailed ? " is-on" : ""}" data-ltree-detail="toggle" aria-pressed="${String(Boolean(vs.detailed))}">${vs.detailed ? "Detailed" : "Simple"}</button>
        <button type="button" class="ltree-chip${isDemo ? " is-on" : ""}" data-ltree-demo="toggle" aria-pressed="${String(isDemo)}">${isDemo ? "Exit demo" : "Try demo"}</button>
        <button type="button" class="ltree-harmony-box" data-ltree-harmony aria-label="View harmony details (${harmonyPct}%)" title="Tap to see full harmony breakdown">
          ${pillarHarmonyRingSvg(eco)}
          <span class="meta">Harmony</span>
        </button>
      </div>
    </div>`;
}

function gardenZoneTabs(zone) {
  return html`
    <div class="ltree-segmented ltree-zone-tabs" role="tablist" aria-label="Explore tree parts">
      ${[["roots", "Roots"], ["trunk", "History"], ["canopy", "Leaves"], ["blossoms", "Blossoms"]].map(([id, label]) => html`
        <button type="button" class="ltree-seg-btn${zone === id ? " is-on" : ""}" role="tab" aria-selected="${String(zone === id)}" data-ltree-zone="${id}">${label}</button>`)}
    </div>
    <small class="meta ltree-zone-hint">${ZONE_HINTS[zone] || ZONE_HINTS.canopy}</small>`;
}

export function gardenCard() {
  const m = resolveGardenDisplayModel();
  const { vs, isDemo, g, activeEquipped, now, country, eco, dayPhaseOverride, weatherOverride, pet, petBondPoints, simState, rootZoneInfo, trunkZoneInfo } = m;
  const body = vs.detailed
    ? html`<div class="ltree-detailed-body">${evidenceContent(g, vs.zone, vs.selectedReceiptId || "", vs.selectedRingId || "", true)}${styleContent(eco, vs.simMode, simState)}</div>`
    : html`<div class="ltree-quick-links" role="group" aria-label="Garden details"><button type="button" class="link-btn" data-ltree-moments>Recent moments${trunkZoneInfo.totalReceipts ? ` (${trunkZoneInfo.totalReceipts})` : ""}</button><button type="button" class="link-btn" data-ltree-style>Tree style</button></div>`;
  return html`
    <section class="los-card garden-card${isDemo ? " is-demo" : ""}" aria-label="${isDemo ? "Living garden (demo sandbox)" : "Living garden"}">
      ${gardenCardHeader(m)}
      <div class="ltree-stage-wrap">
        ${livingMemoryTreeSvg(eco, {
          activeZone: vs.zone, pulseZone: isDemo ? vs.pulseZone : "", equipped: activeEquipped,
          showRestPreview: vs.simMode === "rest3", dayPhase: dayPhaseOverride, now, pet, isDemo,
          weatherMode: weatherOverride || "auto", country, rootReceipts: rootZoneInfo.receipts,
          trunkRings: trunkZoneInfo.rings, activeReceiptId: vs.selectedReceiptId || "", activeRingId: vs.selectedRingId || "",
        })}
        ${vs.detailed ? gardenZoneTabs(vs.zone) : ""}
      </div>
      ${isDemo ? demoControlPanel(vs, eco, activeEquipped) : ""}
      ${gardenGatesBlock(eco, eco.stageInfo)}
      ${petBarBlock(pet, petBondPoints, isDemo)}
      ${body}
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

function openMomentsDialog(vs) {
  const isDemo = Boolean(vs.demoActive && vs.demoGarden);
  const g = isDemo ? vs.demoGarden : (state.garden || {});
  openFormDialog({
    title: "Recent moments",
    bodyHtml: evidenceContent(g, vs.zone, vs.selectedReceiptId || "", vs.selectedRingId || "", false),
  });
}

function computeDialogEco(vs) {
  const isDemo = Boolean(vs.demoActive && vs.demoGarden);
  const g = isDemo ? vs.demoGarden : (state.garden || {});
  const country = state.settings?.place?.country || "BD";
  const { suppressCooling } = getIntensityAttributes(state.settings);
  const eco = computeEcologySnapshot(g, { country, isRestDay: !isDemo && state.rough?.[TODAY()] === 2, suppressCooling });
  return { eco, simState: isDemo ? { ...state, garden: g } : state };
}

onAction("data-ltree-detail", () => { gardenUi().detailed = !gardenUi().detailed; render(); });
onAction("data-ltree-moments", () => openMomentsDialog(gardenUi()));
onAction("data-ltree-style", () => {
  const vs = gardenUi();
  const { eco, simState } = computeDialogEco(vs);
  openFormDialog({ title: "Tree style & break preview", bodyHtml: styleContent(eco, vs.simMode, simState) });
});
onAction("data-ltree-harmony", () => {
  const { eco } = computeDialogEco(gardenUi());
  openFormDialog({ title: "Tree harmony", bodyHtml: harmonyDialogBody(eco) });
});
onAction("data-garden-species", el => {
  const species = el.dataset.gardenSpecies;
  const vs = gardenUi();
  if (vs.demoActive && vs.demoGarden) { vs.demoGarden = { ...vs.demoGarden, species }; render(); return; }
  dispatch("garden/setSpecies", { species });
});
onAction("data-pet-care", el => {
  if (!gardenUi().demoActive) { dispatch("garden/petCare", { action: el.dataset.petCare }); }
});
onAction("data-ltree-clear-selection", () => {
  const vs = gardenUi();
  vs.selectedReceiptId = "";
  vs.selectedRingId = "";
  render();
});
onAction("data-ltree-node-receipt", el => {
  const vs = gardenUi();
  vs.zone = "roots";
  vs.selectedReceiptId = el.dataset.ltreeNodeReceipt || "";
  vs.selectedRingId = "";
  render();
  if (!vs.detailed) { openMomentsDialog(vs); }
});
onAction("data-ltree-ring-id", el => {
  const vs = gardenUi();
  vs.zone = "trunk";
  vs.selectedRingId = el.dataset.ltreeRingId || "";
  vs.selectedReceiptId = "";
  render();
  if (!vs.detailed) { openMomentsDialog(vs); }
});
onAction("data-ltree-zone", el => {
  const zone = el.dataset.ltreeZone;
  if (!["roots", "trunk", "canopy", "blossoms"].includes(zone)) { return; }
  const vs = gardenUi();
  vs.zone = zone;
  vs.selectedReceiptId = "";
  vs.selectedRingId = "";
  render();
});
onAction("data-ltree-sim", el => {
  const mode = el.dataset.ltreeSim;
  if (!["live", "rest3", "micro5"].includes(mode)) { return; }
  gardenUi().simMode = mode;
  render();
});

let demoTimer = null;
function stopDemoTimelapse(vs) {
  if (demoTimer != null) { clearInterval(demoTimer); demoTimer = null; }
  if (vs) { vs.demoPlaying = false; }
}

onAction("data-ltree-demo", el => {
  const act = el.dataset.ltreeDemo;
  const vs = gardenUi();
  if (act === "toggle") {
    vs.demoActive = !vs.demoActive;
    if (!vs.demoActive) { stopDemoTimelapse(vs); }
    if (vs.demoActive && !vs.demoGarden) {
      vs.demoDayOffset = 0; vs.demoSeason = "auto"; vs.demoTime = "auto";
      vs.demoGarden = makeDemoGardenForStage(3, state.garden?.species || "oak");
      vs.demoNote = "Showing Young tree using your real local time & season.";
    }
    vs.pulseZone = ""; vs.simMode = "live"; render(); return;
  }
  if (act === "timelapse" && vs.demoActive) {
    if (vs.demoPlaying) { stopDemoTimelapse(vs); vs.demoNote = "Timelapse paused."; render(); return; }
    const species = vs.demoGarden?.species || state.garden?.species || "oak";
    let step = 0;
    vs.demoPlaying = true; vs.demoDayOffset = 0;
    vs.demoGarden = makeDemoGardenForStage(0, species);
    vs.pulseZone = "roots"; vs.demoNote = `Timelapse: ${DEMO_SHORT_LABELS[0]} (1/6)`; render();
    demoTimer = setInterval(() => {
      const cur = gardenUi();
      if (!cur.demoActive || !cur.demoPlaying) { stopDemoTimelapse(cur); return; }
      step += 1;
      if (step > 5) { stopDemoTimelapse(cur); cur.demoNote = "Timelapse complete — Ancient canopy reached."; render(); return; }
      cur.demoGarden = makeDemoGardenForStage(step, cur.demoGarden?.species || species);
      cur.pulseZone = step === 0 ? "roots" : "canopy";
      cur.demoNote = `Timelapse: ${DEMO_SHORT_LABELS[step]} (${step + 1}/6)`;
      render();
    }, 1100);
    return;
  }
  if (act === "reset") {
    stopDemoTimelapse(vs);
    vs.demoDayOffset = 0; vs.demoSeason = "auto"; vs.demoTime = "auto"; vs.demoCosmetics = null;
    vs.pulseZone = "roots"; vs.demoGarden = makeDemoGardenForStage(0, vs.demoGarden?.species || state.garden?.species || "oak");
    vs.demoNote = "Reset to a fresh Seed synced to real local time & season."; vs.simMode = "live"; render(); return;
  }
  if (act === "next-day" && vs.demoActive && vs.demoGarden) {
    stopDemoTimelapse(vs);
    vs.demoDayOffset = (vs.demoDayOffset || 0) + 7;
    const dateKey = demoDateKey(vs.demoDayOffset);
    const res = recordEcologyEvidence(vs.demoGarden, {
      kind: "roots", amount: 1, reason: `Demo: gentle return on ${dateKey}`,
      sourceKind: "demo", dateKey, now: `${dateKey}T12:00:00Z`,
    });
    vs.demoGarden = res.garden; vs.zone = "roots"; vs.pulseZone = "roots";
    vs.demoNote = `Advanced +7 days (${dateKey}) — new root day deepened your foundation.`; render();
  }
});

onAction("data-ltree-demo-stage", el => {
  const vs = gardenUi();
  const stageIdx = Number(el.dataset.ltreeDemoStage);
  if (!vs.demoActive || !Number.isFinite(stageIdx) || stageIdx < 0 || stageIdx > 5) { return; }
  stopDemoTimelapse(vs); vs.demoDayOffset = 0;
  vs.demoGarden = makeDemoGardenForStage(stageIdx, vs.demoGarden?.species || state.garden?.species || "oak");
  vs.pulseZone = stageIdx === 0 ? "roots" : "canopy";
  vs.demoNote = `Previewing ${DEMO_SHORT_LABELS[stageIdx]} stage (rings, canopy, and root spread updated).`;
  render();
});

onAction("data-ltree-demo-season", el => {
  const vs = gardenUi();
  const meta = DEMO_SEASON_META.find(([k]) => k === el.dataset.ltreeDemoSeason);
  if (!vs.demoActive || !meta) { return; }
  vs.demoSeason = meta[0]; vs.pulseZone = "canopy";
  vs.demoNote = meta[0] === "auto" ? "Season synced back to your real local calendar." : `${meta[1]} atmosphere active — ${meta[2]}`;
  render();
});

onAction("data-ltree-demo-time", el => {
  const vs = gardenUi();
  const meta = DEMO_TIME_META.find(([k]) => k === el.dataset.ltreeDemoTime);
  if (!vs.demoActive || !meta) { return; }
  vs.demoTime = meta[0];
  vs.demoNote = meta[0] === "auto" ? "Sky synced back to your real local clock." : `Previewing ${meta[1]} sky.`;
  render();
});

onAction("data-ltree-demo-cosmetic", el => {
  const vs = gardenUi();
  const id = el.dataset.ltreeDemoCosmetic;
  const meta = DEMO_COSMETIC_META.find(([k]) => k === id);
  if (!vs.demoActive || !meta) { return; }
  const [, cat, fallbackId, label] = meta;
  const base = vs.demoCosmetics ? { ...vs.demoCosmetics } : { ...normalizeInventory(state.cosmetics).equipped };
  const turningOn = base[cat] !== id;
  base[cat] = turningOn ? id : fallbackId;
  vs.demoCosmetics = base;
  vs.demoNote = turningOn ? `Previewing ${label} (demo only — not unlocked in real state).` : `Hid ${label} preview.`;
  render();
});

onAction("data-ltree-demo-care", el => {
  const vs = gardenUi();
  const kind = el.dataset.ltreeDemoCare;
  const meta = DEMO_CARE_META.find(([k]) => k === kind);
  if (!vs.demoActive || !vs.demoGarden || !meta) { return; }
  const dateKey = demoDateKey(vs.demoDayOffset || 0);
  const res = recordEcologyEvidence(vs.demoGarden, {
    kind, amount: 2, reason: `Demo: ${meta[2]}`, sourceKind: "demo", dateKey, now: `${dateKey}T12:00:00Z`,
  });
  vs.demoGarden = res.garden;
  vs.zone = kind === "roots" ? "roots" : kind === "nutrients" ? "blossoms" : "canopy";
  vs.pulseZone = vs.zone;
  vs.demoNote = `${KIND_LABELS[kind]} +${res.effectiveAmount.toFixed(2)} added (${res.effectiveAmount < 1.5 ? "daily soft cap smoothing in effect" : "fresh daily yield"})!`;
  render();
});

if (typeof document !== "undefined" && !document.documentElement.dataset.ltreeKeyBound) {
  document.documentElement.dataset.ltreeKeyBound = "1";
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") { return; }
    const nodeTarget = e.target?.closest?.("[data-ltree-node-receipt]");
    if (nodeTarget) {
      e.preventDefault(); e.stopPropagation();
      const vs = gardenUi(); vs.zone = "roots"; vs.selectedReceiptId = nodeTarget.dataset.ltreeNodeReceipt || ""; vs.selectedRingId = ""; render(); return;
    }
    const ringTarget = e.target?.closest?.("[data-ltree-ring-id]");
    if (ringTarget) {
      e.preventDefault(); e.stopPropagation();
      const vs = gardenUi(); vs.zone = "trunk"; vs.selectedRingId = ringTarget.dataset.ltreeRingId || ""; vs.selectedReceiptId = ""; render(); return;
    }
    const petTarget = e.target?.closest?.("[data-pet-care]");
    if (petTarget && petTarget.tagName !== "BUTTON") {
      e.preventDefault();
      if (!gardenUi().demoActive) { dispatch("garden/petCare", { action: petTarget.dataset.petCare }); }
      return;
    }
    const target = e.target?.closest?.("[data-ltree-zone]");
    if (!target || target.tagName === "BUTTON") { return; }
    e.preventDefault();
    const zone = target.dataset.ltreeZone;
    if (["roots", "trunk", "canopy", "blossoms"].includes(zone)) {
      const vs = gardenUi(); vs.zone = zone; vs.selectedReceiptId = ""; vs.selectedRingId = ""; render();
    }
  });
  document.addEventListener("change", e => {
    const t = e.target;
    const vs = gardenUi();
    if (!(t instanceof HTMLSelectElement) || !vs.demoActive) { return; }
    if (t.hasAttribute("data-ltree-demo-season-select")) {
      const meta = DEMO_SEASON_META.find(([k]) => k === t.value);
      if (!meta) { return; }
      vs.demoSeason = meta[0]; vs.pulseZone = "canopy";
      vs.demoNote = meta[0] === "auto" ? "Season synced back to your real local calendar." : `${meta[1]} atmosphere active — ${meta[2]}`;
      render();
    } else if (t.hasAttribute("data-ltree-demo-time-select")) {
      const meta = DEMO_TIME_META.find(([k]) => k === t.value);
      if (!meta) { return; }
      vs.demoTime = meta[0];
      vs.demoNote = meta[0] === "auto" ? "Sky synced back to your real local clock." : `Previewing ${meta[1]} sky.`;
      render();
    } else if (t.hasAttribute("data-ltree-demo-weather-select")) {
      const meta = DEMO_WEATHER_META.find(([k]) => k === t.value);
      if (!meta) { return; }
      vs.demoWeather = meta[0];
      vs.demoNote = meta[0] === "auto" ? "Weather synced to your saved location." : `Previewing ${meta[1]} weather.`;
      render();
    }
  });
}
