import { buildLifeOsViewModel } from "#domain/lifeos-logic.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onInput, onSubmit, render, ring } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* view-memory-palace.js: Interactive Spatial Memory Palace & Active-Recall Studio (MEM-001).
   Reads ONLY via buildLifeOsViewModel() and writes ONLY via dispatch(). */

const ROOM_ACCENTS = {
    indigo: "#6c5ce7",
    emerald: "#00b894",
    amber: "#fdcb6e",
    rose: "#e84393",
    cyan: "#00cec9",
};

const SENSORY_CHANNELS = ["👁️ Visual", "🔊 Sound", "👃 Smell", "✋ Touch", "⚡ Motion"];

const uiState = {
    selectedPalaceId: null,
    revealedLoci: new Set(),
    filter: "all", // "all" | "due" | "mastered"
    searchQuery: "",
    tourActive: false,
    tourIndex: 0,
    roomColors: new Map(),
};

function reportResult(res, okMsg) {
    if (res && res.ok) {
        if (okMsg) { toast(okMsg); }
    } else if (res && res.error) {
        toast(res.error);
    }
}

export function memoryPalaceView() {
    const vm = buildLifeOsViewModel();
    const palaces = vm.palaces || [];
    const dueLoci = vm.dueLoci || [];

    const activePalace = palaces.find(p => p.id === uiState.selectedPalaceId) || palaces[0] || null;
    const allLoci = activePalace
        ? (activePalace.rooms || []).flatMap(r => (r.loci || []).map(l => ({ ...l, roomName: r.name, roomId: r.id })))
        : [];
    const masteredCount = allLoci.filter(l => (l.reps || 0) >= 3).length;
    const masteryPct = allLoci.length ? Math.round((masteredCount / allLoci.length) * 100) : 0;

    const tourItem = uiState.tourActive && allLoci.length
        ? allLoci[Math.max(0, Math.min(allLoci.length - 1, uiState.tourIndex))]
        : null;

    return html`
    <section class="los-palace" aria-label="Memory Palace Studio" style="display:grid;gap:16px">
      <div class="card" style="background:linear-gradient(135deg,rgba(108,92,231,0.14),rgba(0,206,201,0.08));border:1px solid rgba(108,92,231,0.28)">
        <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div class="row" style="gap:12px;align-items:center">
            ${ring(masteryPct, "#6c5ce7", 56, "mp-mastery")}
            <div>
              <h3 style="margin:0">Memory Palace Studio</h3>
              <p class="muted" style="margin:4px 0 0">Spatial loci, sensory cues &amp; effort-first SM-2 recall</p>
            </div>
          </div>
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <span class="badge">Palaces: <b>${palaces.length}</b></span>
            <span class="badge">Due Now: <b>${dueLoci.length}</b></span>
            <span class="badge">Mastered: <b>${masteredCount}/${allLoci.length}</b></span>
          </div>
        </div>

        <form id="mp-create-form" class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap">
          <input name="name" type="text" placeholder="New palace (e.g. Childhood Home)" required style="flex:1;min-width:180px">
          <select name="theme" aria-label="Palace theme">
            <option value="home">🏠 Home</option>
            <option value="library">📚 Library</option>
            <option value="garden">🌿 Garden</option>
            <option value="observatory">🔭 Observatory</option>
          </select>
          <button type="submit" class="btn primary">+ Create Palace</button>
        </form>
      </div>

      ${tourItem ? html`
        <div class="card" style="border:2px solid var(--accent,#6c5ce7);background:linear-gradient(135deg,rgba(108,92,231,0.1),rgba(232,67,147,0.06))">
          <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px">
            <span class="badge">🚶 Guided Walk-Through · Stop ${uiState.tourIndex + 1} of ${allLoci.length}</span>
            <button type="button" class="btn" data-mp-tour="exit">Exit Tour</button>
          </div>
          <div style="margin:6px 0"><b>Room:</b> ${tourItem.roomName} · <b>Anchor:</b> ${tourItem.anchor}</div>
          ${tourItem.cue ? html`<div class="muted" style="margin:4px 0"><i>Cue: ${tourItem.cue}</i></div>` : ""}
          ${uiState.revealedLoci.has(tourItem.id) ? html`
            <div style="margin:10px 0;padding:12px;border-radius:10px;background:rgba(108,92,231,0.08)">
              <b>Fact:</b> ${tourItem.fact}
            </div>` : html`
            <button type="button" class="btn primary" data-mp-reveal="${tourItem.id}" style="margin:8px 0">Reveal Fact</button>`}
          <div class="row" style="justify-content:space-between;margin-top:8px">
            <button type="button" class="btn" data-mp-tour-step="-1"${uiState.tourIndex <= 0 ? " disabled" : ""}>← Prev Stop</button>
            <button type="button" class="btn primary" data-mp-tour-step="1"${uiState.tourIndex >= allLoci.length - 1 ? " disabled" : ""}>Next Stop →</button>
          </div>
        </div>` : ""}

      ${dueLoci.length > 0 ? html`
        <div class="card" style="border-left:4px solid var(--accent,#6c5ce7)">
          <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px">
            <h3 style="margin:0">Active Recall Queue (${dueLoci.length})</h3>
            <small class="muted">Tap to reveal, then rate recall</small>
          </div>
          ${dueLoci.slice(0, 3).map(item => {
              const isRevealed = uiState.revealedLoci.has(item.locus.id);
              return html`
              <div style="border-top:1px solid var(--line,#ddd);padding:10px 0">
                <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                  <div>
                    <span class="badge">${item.palaceName} · ${item.roomName}</span>
                    <div style="margin-top:4px;font-size:1.05em"><b>Anchor:</b> ${item.locus.anchor}</div>
                    ${item.locus.cue ? html`<div class="muted" style="margin-top:2px"><i>Cue: ${item.locus.cue}</i></div>` : ""}
                  </div>
                  ${!isRevealed ? html`
                    <button type="button" class="btn primary" data-mp-reveal="${item.locus.id}">Reveal Fact</button>
                  ` : ""}
                </div>
                ${isRevealed ? html`
                  <div style="margin-top:10px;padding:12px;border-radius:10px;background:rgba(108,92,231,0.08)">
                    <div style="margin-bottom:8px"><b>Fact:</b> ${item.locus.fact}</div>
                    <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
                      <small class="muted" style="margin-right:4px">Rate recall:</small>
                      <button type="button" class="btn" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="1">Blanked (1d)</button>
                      <button type="button" class="btn" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="3">Hard</button>
                      <button type="button" class="btn" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="4">Good</button>
                      <button type="button" class="btn primary" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="5">Vivid</button>
                    </div>
                  </div>` : ""}
              </div>`;
          })}
        </div>` : ""}

      ${palaces.length > 0 ? html`
        <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;justify-content:space-between">
          <div class="row" style="gap:6px;flex-wrap:wrap">
            ${palaces.map(p => html`
              <button type="button" class="btn${activePalace && activePalace.id === p.id ? " primary" : ""}" data-mp-select-palace="${p.id}">
                ${p.name} (${(p.rooms || []).length})
              </button>`)}
          </div>
          ${allLoci.length > 0 && !uiState.tourActive ? html`
            <button type="button" class="btn primary" data-mp-tour="start">🚶 Start Walk-Through</button>
          ` : ""}
        </div>` : ""}

      ${activePalace ? html`
        <div class="card">
          <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <div>
              <h3 style="margin:0">${activePalace.name} <small class="muted">(${activePalace.theme})</small></h3>
              <small class="muted">${allLoci.length} total loci · ${masteredCount} mastered</small>
            </div>
            <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
              <input id="mp-search" type="search" placeholder="Search loci..." value="${uiState.searchQuery}" style="width:150px">
              <button type="button" class="btn${uiState.filter === "all" ? " primary" : ""}" data-mp-filter="all">All</button>
              <button type="button" class="btn${uiState.filter === "due" ? " primary" : ""}" data-mp-filter="due">Due</button>
              <button type="button" class="btn${uiState.filter === "mastered" ? " primary" : ""}" data-mp-filter="mastered">Mastered</button>
            </div>
          </div>

          <form id="mp-room-form" data-mp-palace-id="${activePalace.id}" class="row" style="gap:8px;margin:12px 0;flex-wrap:wrap">
            <input name="name" type="text" placeholder="Add spatial room (e.g. Front Door, Study)" required style="flex:1;min-width:180px">
            <button type="submit" class="btn">+ Add Room</button>
          </form>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:12px;margin-top:10px">
            ${(activePalace.rooms || []).map(room => {
                const q = uiState.searchQuery.trim().toLowerCase();
                const accentKey = uiState.roomColors.get(room.id) || "indigo";
                const accentColor = ROOM_ACCENTS[accentKey] || ROOM_ACCENTS.indigo;
                const loci = (room.loci || []).filter(l => {
                    if (uiState.filter === "due" && l.nextReview && l.nextReview > vm.today) { return false; }
                    if (uiState.filter === "mastered" && (l.reps || 0) < 3) { return false; }
                    if (q && !`${l.anchor} ${l.cue} ${l.fact}`.toLowerCase().includes(q)) { return false; }
                    return true;
                });
                return html`
                <div style="border:1px solid var(--line,#ddd);border-top:4px solid ${accentColor};border-radius:12px;padding:12px">
                  <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px">
                    <h4 style="margin:0">${room.name}</h4>
                    <div class="row" style="gap:5px;align-items:center">
                      ${Object.keys(ROOM_ACCENTS).map(c => html`
                        <button type="button" title="${c}" data-mp-room-color="${room.id}" data-mp-color-val="${c}" style="width:14px;height:14px;border-radius:50%;border:${accentKey === c ? "2px solid currentColor" : "none"};background:${ROOM_ACCENTS[c]};cursor:pointer;padding:0"></button>`)}
                      <span class="badge">${(room.loci || []).length}</span>
                    </div>
                  </div>
                  <form class="mp-locus-form" data-mp-palace-id="${activePalace.id}" data-mp-room-id="${room.id}" style="display:grid;gap:6px;margin-bottom:8px">
                    <input name="anchor" type="text" placeholder="Anchor (e.g. Brass Doorknob)" required>
                    <div class="row" style="gap:6px">
                      <select name="sensory" aria-label="Sensory channel" style="width:115px">
                        ${SENSORY_CHANNELS.map(s => html`<option value="${s}">${s}</option>`)}
                      </select>
                      <input name="cue" type="text" placeholder="Vivid sensory cue" style="flex:1">
                    </div>
                    <input name="fact" type="text" placeholder="Fact to remember" required>
                    <button type="submit" class="btn primary">Attach Locus</button>
                  </form>
                  ${loci.map(l => html`
                    <div style="border-top:1px solid var(--line,#eee);padding:8px 0;font-size:0.92em">
                      <div><b>${l.anchor}:</b> ${l.fact}</div>
                      ${l.cue ? html`<div class="muted" style="font-size:0.88em"><i>${l.cue}</i></div>` : ""}
                      <small class="muted">Reps: ${l.reps || 0} · Ease: ${l.ease || 2.5} · Next: ${l.nextReview || "today"}</small>
                    </div>`)}
                </div>`;
            })}
          </div>
        </div>` : ""}
    </section>`;
}

export function bindMemoryPalace() {
    // Handlers are registered once via ui-kit.js global delegation below.
}

onInput("mp-search", el => {
    uiState.searchQuery = el.value || "";
    render();
});

onSubmit("mp-create-form", async form => {
    const fd = new FormData(form);
    const res = await dispatch("palace/create", {
        name: String(fd.get("name") || "").trim(),
        theme: String(fd.get("theme") || "home").trim(),
    });
    reportResult(res, "Memory Palace created.");
    if (res && res.ok && res.palace) {
        uiState.selectedPalaceId = res.palace.id;
        render();
    }
});

onSubmit("mp-room-form", async form => {
    const fd = new FormData(form);
    const res = await dispatch("palace/addRoom", {
        palaceId: form.dataset.mpPalaceId,
        name: String(fd.get("name") || "").trim(),
    });
    reportResult(res, "Room added.");
    if (res && res.ok) { render(); }
});

if (typeof document !== "undefined" && !document.documentElement.dataset.mpLocusBound) {
    document.documentElement.dataset.mpLocusBound = "1";
    document.addEventListener("submit", async e => {
        const form = e.target;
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
        reportResult(res, "Locus attached.");
        if (res && res.ok) { render(); }
    });
}

onAction("data-mp-select-palace", el => {
    uiState.selectedPalaceId = el.dataset.mpSelectPalace;
    uiState.tourActive = false;
    uiState.tourIndex = 0;
    render();
});

onAction("data-mp-filter", el => {
    uiState.filter = el.dataset.mpFilter || "all";
    render();
});

onAction("data-mp-room-color", el => {
    uiState.roomColors.set(el.dataset.mpRoomColor, el.dataset.mpColorVal);
    render();
});

onAction("data-mp-tour", el => {
    uiState.tourActive = el.dataset.mpTour === "start";
    uiState.tourIndex = 0;
    render();
});

onAction("data-mp-tour-step", el => {
    uiState.tourIndex = Math.max(0, uiState.tourIndex + (Number(el.dataset.mpTourStep) || 0));
    render();
});

onAction("data-mp-reveal", el => {
    uiState.revealedLoci.add(el.dataset.mpReveal);
    render();
});

onAction("data-mp-recall-q", async el => {
    const locusId = el.dataset.mpRecallL;
    const res = await dispatch("palace/recall", {
        palaceId: el.dataset.mpRecallP,
        roomId: el.dataset.mpRecallR,
        locusId,
        quality: Number(el.dataset.mpRecallQ),
    });
    uiState.revealedLoci.delete(locusId);
    reportResult(res, "Recall logged & next interval scheduled.");
    if (res && res.ok) { render(); }
});
