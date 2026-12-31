/* simple-palace.js: Temporary beginner-friendly Memory Palace screen.
   Opens straight to a single default palace with minimal controls; multi-palace
   creation, templates, and shelves stay behind the one-tap Full view toggle. */

import { state } from "#domain/state.js";
import { shouldSuggestFullView } from "#domain/ui-mode.js";
import { ensureDefaultHomePalace } from "#application/settings-commands.js";
import { setScreenMode } from "#application/ui-mode-commands.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";

function palaceStats(palace) {
    const rooms = Array.isArray(palace?.rooms) ? palace.rooms : [];
    let pins = 0;
    for (const r of rooms) {
        pins += (Array.isArray(r?.loci) ? r.loci : []).filter(Boolean).length;
    }
    return { rooms: rooms.length, pins };
}

export function simplePalaceView() {
    const palaces = Array.isArray(state.memoryPalaces) ? state.memoryPalaces.filter(Boolean) : [];
    const homeId = state.settings?.palacePrefs?.homePalaceId || "";
    const active = (homeId && palaces.find(p => p.id === homeId)) || palaces[0] || null;
    const readyForFull = shouldSuggestFullView("palace", state);

    if (!active) {
        return html`
          <div class="los-section-header">
            <section class="los-card" aria-label="Simple Memory Palace">
              <div class="mh" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">
                <h2 class="los-sh-title" style="margin:0">Memory Palace</h2>
                <button type="button" class="btn-ghost" data-spal-full="1">Full view</button>
              </div>
              <p class="meta" style="margin:0 0 12px">Start with one default home palace to remember ideas by place.</p>
              <button type="button" class="add" data-spal-create="1">Open my default palace</button>
            </section>
          </div>`;
    }

    const st = palaceStats(active);
    return html`
      <div class="los-section-header">
        <section class="los-card" aria-label="Simple Memory Palace">
          <div class="mh" style="gap:8px;flex-wrap:wrap;margin-bottom:6px">
            <h2 class="los-sh-title" style="margin:0">${active.name || "My Palace"}</h2>
            <button type="button" class="btn-ghost" data-spal-full="1">Full view</button>
          </div>
          <p class="meta" style="margin:0 0 12px">${st.rooms} ${st.rooms === 1 ? "room" : "rooms"} · ${st.pins} ${st.pins === 1 ? "pin" : "pins"} saved.</p>
          <button type="button" class="add" data-spal-full="1">Open room map &amp; add a pin</button>
          ${readyForFull ? html`<p class="hint" style="margin:10px 0 0">Ready to build more palaces or shelves? <button type="button" class="btn-ghost" data-spal-full="1" style="padding:0 4px">Open Full view →</button></p>` : ""}
        </section>
      </div>`;
}

onAction("data-spal-create", () => {
    ensureDefaultHomePalace();
    toast("Default palace ready.", false, { tone: "ok", duration: 1500 });
    render();
});

onAction("data-spal-full", () => {
    setScreenMode("palace", "full");
    toast("Full Memory Palace view enabled.", false, { tone: "ok", duration: 1600 });
});
