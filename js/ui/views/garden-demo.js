/* garden-demo.js: Demo sandbox constants, synthetic stage generator, and controls for Living Memory Tree. */

import { normalizeGarden, ECOLOGY_STAGES } from "#domain/garden-ecology.js";
import { TODAY } from "#domain/time-math.js";
import { html } from "#ui/kit/template.js";

export const KIND_LABELS = { water: "Water", sunlight: "Sunlight", nutrients: "Nutrients", roots: "Roots" };

export const SPECIES_META = [
  ["oak", "Oak"],
  ["cherry", "Cherry"],
  ["willow", "Willow"],
  ["pine", "Pine"],
  ["mango", "Mango"],
  ["banana", "Banana"],
  ["banyan", "Banyan"],
];

export const DEMO_SHORT_LABELS = ["Seed", "Sprout", "Sapling", "Young", "Established", "Ancient"];

export const DEMO_CARE_META = [
  ["water", "+ Water", "Completed a daily habit"],
  ["sunlight", "+ Sunlight", "Finished a focus task"],
  ["nutrients", "+ Nutrients", "Reviewed a learning note"],
  ["roots", "+ Roots", "Logged a gentle reflection"],
];

export const DEMO_SEASON_META = [
  ["auto", "Auto", "Uses your real local calendar season."],
  ["spring", "Spring", "Fresh buds forming from steady care."],
  ["summer", "Summer", "Recently tended with steady care."],
  ["autumn", "Autumn", "Turning accumulated effort into deep roots."],
  ["winter", "Winter", "Crisp winter sky — deep roots stay steady."],
  ["solstice_rest", "Rest", "Dormancy pause active — everything you grew stays safe."],
];

export const DEMO_TIME_META = [
  ["auto", "Auto"],
  ["dawn", "Dawn"],
  ["day", "Day"],
  ["dusk", "Dusk"],
  ["night", "Night"],
];

export const DEMO_WEATHER_META = [
  ["auto", "Auto"],
  ["clear", "Clear"],
  ["rain", "Rain"],
  ["snow", "Snow"],
];

export const DEMO_COSMETIC_META = [
  ["light_lantern", "lighting", "light_default", "Lanterns"],
  ["decor_bench", "decor", "decor_none", "Bench"],
  ["decor_windchime", "decor", "decor_none", "Wind Chime"],
  ["outfit_scarf", "pet_outfit", "outfit_none", "Scarf"],
];

export function demoDateKey(dayOffset = 0) {
  const base = new Date(`${TODAY()}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + Math.max(0, dayOffset));
  return base.toISOString().slice(0, 10);
}

export function makeDemoGardenForStage(stageIdx, species = "oak") {
  const targetStage = Math.max(0, Math.min(5, Number(stageIdx) || 0));
  const stageMeta = ECOLOGY_STAGES[targetStage];
  const base = normalizeGarden({ species, stage: 0, legacyStageFloor: 0 });
  if (targetStage === 0) {
    base.lastReason = "Demo seed — tap a care action or stage to grow";
    return base;
  }

  const totalCare = stageMeta.minCare + Math.max(2, Math.round(stageMeta.minCare * 0.12));
  const perPillar = Number((totalCare / 4).toFixed(2));
  const rootDaysCount = Math.max(targetStage * 3, Math.ceil((Math.log(1 / Math.max(0.05, 1 - stageMeta.minRootDepth)) / 0.032)));
  const rootDays = [];
  const todayMs = Date.parse(`${TODAY()}T12:00:00Z`);
  for (let i = Math.min(rootDaysCount, 60) - 1; i >= 0; i -= 1) {
    rootDays.push(new Date(todayMs - i * 86400000).toISOString().slice(0, 10));
  }

  const dateKey = TODAY();
  const epochRings = [];
  const ringCount = Math.min(6, targetStage);
  for (let r = 1; r <= ringCount; r += 1) {
    const d = new Date(todayMs - r * 30 * 86400000);
    epochRings.push({
      id: `demo-ring-${r}`,
      period: d.toISOString().slice(0, 7),
      totals: { water: perPillar, sunlight: perPillar, nutrients: perPillar, roots: perPillar },
      distinctDays: [],
      dayCount: 12 + r * 3,
      entryCount: 16 + r * 4,
      milestones: [`Demo milestone for ${stageMeta.label}`],
      dominantPillar: ["water", "sunlight", "nutrients", "roots"][r % 4],
    });
  }

  const evidenceLog = [
    { id: "demo-ev-1", kind: "water", amount: 1, reason: "Demo: morning walk completed", dateKey, at: new Date(todayMs).toISOString() },
    { id: "demo-ev-2", kind: "sunlight", amount: 1, reason: "Demo: finished deep-work block", dateKey, at: new Date(todayMs).toISOString() },
    { id: "demo-ev-3", kind: "nutrients", amount: 1, reason: "Demo: active recall review", dateKey, at: new Date(todayMs).toISOString() },
    { id: "demo-ev-4", kind: "roots", amount: 1, reason: "Demo: evening reflection saved", dateKey, at: new Date(todayMs).toISOString() },
    { id: "demo-ev-5", kind: "roots", amount: 1, reason: "Demo: gentle return after rest day", dateKey: new Date(todayMs - 2 * 86400000).toISOString().slice(0, 10), at: new Date(todayMs - 2 * 86400000).toISOString() },
    { id: "demo-ev-6", kind: "roots", amount: 1, reason: "Demo: weekly grounding check-in", dateKey: new Date(todayMs - 7 * 86400000).toISOString().slice(0, 10), at: new Date(todayMs - 7 * 86400000).toISOString() },
  ];

  const todayBucket = { water: Math.min(4, perPillar), sunlight: Math.min(4, perPillar), nutrients: Math.min(4, perPillar), roots: Math.min(2, perPillar) };
  return normalizeGarden({
    species,
    stage: targetStage,
    legacyStageFloor: 0,
    water: perPillar,
    sunlight: perPillar,
    nutrients: perPillar,
    roots: perPillar,
    rootDays,
    epochRings,
    evidenceLog,
    dailyCaps: { [dateKey]: todayBucket },
    lastCareAt: new Date(todayMs).toISOString(),
    lastReason: `Demo preview: ${stageMeta.label}`,
    returnCount: targetStage >= 2 ? 1 : 0,
  });
}

function demoSelectField(label, attr, ariaLabel, items, activeValue) {
  return html`
    <label class="ltree-select-field">
      <span class="meta">${label}</span>
      <select class="ltree-select" ${attr} aria-label="${ariaLabel}">
        ${items.map(([key, text]) => html`
          <option value="${key}"${activeValue === key ? " selected" : ""}>${text}</option>`)}
      </select>
    </label>`;
}

function demoSelectGrid(vs) {
  return html`
    <div class="ltree-demo-grid ltree-demo-grid-3">
      ${demoSelectField("Season", "data-ltree-demo-season-select", "Preview seasonal atmosphere", DEMO_SEASON_META, vs.demoSeason || "auto")}
      ${demoSelectField("Time", "data-ltree-demo-time-select", "Preview time of day", DEMO_TIME_META, vs.demoTime || "auto")}
      ${demoSelectField("Weather", "data-ltree-demo-weather-select", "Preview weather layer", DEMO_WEATHER_META, vs.demoWeather || "auto")}
    </div>`;
}

function demoActionRows(activeEquipped) {
  return html`
    <div class="ltree-chip-row" role="group" aria-label="Simulate care actions in demo">
      ${DEMO_CARE_META.map(([kind, label]) => html`
        <button type="button" class="ltree-chip" data-ltree-demo-care="${kind}">${label}</button>`)}
      <button type="button" class="ltree-chip ltree-chip-accent" data-ltree-demo="next-day" title="Advance demo clock by 7 days to deepen roots">+7d</button>
    </div>
    <div class="ltree-chip-row" role="group" aria-label="Preview cosmetics in demo">
      ${DEMO_COSMETIC_META.map(([id, cat, , label]) => {
        const isOn = activeEquipped?.[cat] === id;
        return html`
          <button type="button" class="ltree-chip${isOn ? " is-on" : ""}" data-ltree-demo-cosmetic="${id}" aria-pressed="${String(isOn)}">${label}</button>`;
      })}
    </div>`;
}

export function demoControlPanel(vs, eco, activeEquipped) {
  const playing = Boolean(vs.demoPlaying);
  return html`
    <div class="ltree-demo-panel" role="region" aria-label="Interactive tree demo sandbox">
      <div class="ltree-demo-head">
        <span class="los-badge ltree-demo-badge">Demo sandbox</span>
        <span class="meta grow">Unsaved preview</span>
        <button type="button" class="ltree-chip${playing ? " is-on" : ""}" data-ltree-demo="timelapse" aria-pressed="${String(playing)}">${playing ? "Stop" : "Play"}</button>
        <button type="button" class="ltree-chip" data-ltree-demo="reset">Reset</button>
      </div>
      <div class="ltree-segmented ltree-stage-seg" role="group" aria-label="Jump to demo growth stage">
        ${DEMO_SHORT_LABELS.map((label, idx) => html`
          <button type="button" class="ltree-seg-btn${eco.stage === idx ? " is-on" : ""}" data-ltree-demo-stage="${idx}" aria-pressed="${String(eco.stage === idx)}">${label}</button>`)}
      </div>
      ${demoSelectGrid(vs)}
      ${demoActionRows(activeEquipped)}
      ${vs.demoNote ? html`<p class="meta ltree-demo-note" aria-live="polite">${vs.demoNote}</p>` : ""}
    </div>`;
}
