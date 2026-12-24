import { state } from "#domain/state.js";
import { gardenProgress, gardenSeason, gardenStageLabel, summarizeGardenEvidence } from "#domain/garden.js";
import { getPetState } from "#domain/pets.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction } from "#ui/kit/ui-kit.js";

/* garden-card.js: Living Garden & companion pet care cards for Home. */
function gardenEvidenceDetails(history, kindLabels, evidenceSummaryItems) {
  if (!history.length) { return ""; }
  return html`
    <details>
      <summary>Garden evidence history (${history.length})</summary>
      ${evidenceSummaryItems.length ? html`
      <div class="garden-metrics" aria-label="Care evidence breakdown">
        ${evidenceSummaryItems}
      </div>` : ""}
      <ul class="nl">${history.map(item => html`
        <li>
          <span class="los-badge">${kindLabels[item.kind] || item.kind} +${item.amount || 1}</span> ${item.reason}${item.at ? html`
          <small class="meta">(${new Date(item.at).toLocaleString()})</small>` : ""}
        </li>`)}
      </ul>
    </details>`;
}

export function gardenCard() {
  const g = state.garden || {};
  const trees = { oak: ["🌳", "Oak"], cherry: ["🌸", "Cherry"], willow: ["🌿", "Willow"], pine: ["🌲", "Pine"] };
  const [tree, species] = trees[g.species] || trees.oak;
  const season = gardenSeason(g);
  const prog = gardenProgress(g);
  const history = Array.isArray(g.history) ? g.history : [];
  const evidence = summarizeGardenEvidence(g);
  const kindLabels = { water: "💧 Water", sunlight: "☀️ Sunlight", nutrients: "🧠 Nutrients", roots: "🌱 Roots" };
  const pet = getPetState(g);
  const petBondPoints = Math.max(0, Number(g.petBondPoints || 0));

  const evidenceSummaryItems = Object.entries(kindLabels)
    .filter(([key]) => evidence.counts[key] > 0)
    .map(([key, label]) => {
      const reasons = evidence.recentReasons[key];
      const detail = reasons.length ? `: ${reasons.join(", ")}` : "";
      return html`<span><b>${label} (${evidence.counts[key]})</b>${detail}</span>`;
    });

  return html`
    <section class="los-card garden-card" aria-label="Living garden">
      <div class="mp-head">
        <div>
          <h3>${tree} Living garden</h3>
          <p class="muted">${species} · ${gardenStageLabel(prog.stage)} · ${g.lastReason || "Your seed is waiting"}</p>
        </div>
        <div class="row wrap">
          <span class="los-badge">${season.label}</span>
          <span class="los-badge">Care: ${prog.totalCare}</span>
        </div>
      </div>
      <div class="los-bar" aria-label="Progress to next garden stage">
        <div class="los-bar-fill" style="width:${prog.pct}%"></div>
      </div>
      <div class="meta">${prog.progressIntoStage}/5 care to next stage · ${prog.rootsNote}</div>
      <div class="meta">${season.description} This space grows from habits, tasks, learning, and recovery. You can visit without completing anything.</div>
      <div class="row wrap" aria-label="Choose tree species">
        ${Object.entries(trees).map(([key, val]) => html`
        <button type="button" class="nb${key === (g.species || "oak") ? " on" : ""}" data-garden-species="${key}">${val[0]} ${val[1]}</button>`)}
      </div>
      <div class="garden-pet">
        <span>${pet.emoji || "🐾"} ${pet.name || "Pet"} the ${pet.type || "cat"} is ${pet.mood}.</span>
        <span class="los-badge">${pet.bond}</span>
        <span class="los-badge">All pets: ${petBondPoints}</span>
        <button type="button" class="nb" data-pet-care="feed">Feed</button>
        <button type="button" class="nb" data-pet-care="play">Play</button>
        <button type="button" class="nb" data-pet-care="rest">Rest</button>
      </div>
      ${gardenEvidenceDetails(history, kindLabels, evidenceSummaryItems)}
    </section>`;
}

export function gardenMetricsCard() {
  const g = state.garden || {};
  return html`
    <div class="garden-metrics" aria-label="Garden foundations">
      <span>💧 Water <b>${g.water || 0}</b></span>
      <span>☀️ Sunlight <b>${g.sunlight || 0}</b></span>
      <span>🧠 Nutrients <b>${g.nutrients || 0}</b></span>
      <span>🌱 Roots <b>${g.roots || 0}</b></span>
    </div>`;
}

onAction("data-garden-species", el => dispatch("garden/setSpecies", { species: el.dataset.gardenSpecies }));
onAction("data-pet-care", el => dispatch("garden/petCare", { action: el.dataset.petCare }));
