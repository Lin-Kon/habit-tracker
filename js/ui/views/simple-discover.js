/* simple-discover.js: Temporary beginner-friendly Discover screen.
   Uses the exact same discoverCatalog slice as view-discover.js.
   Users can switch to the full Discover hub anytime with one tap. */

import { state } from "#domain/state.js";
import { normalizeDiscoverCatalog } from "#domain/discover-catalog.js";
import { shouldSuggestFullView } from "#domain/ui-mode.js";
import { addDiscoverCatalogItem, updateDiscoverCatalogItem } from "#application/settings-commands.js";
import { setScreenMode } from "#application/ui-mode-commands.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { discoverIcon } from "./discover-icons.js";

function simpleDiscoverRow(it) {
    const done = it.status === "done";
    const nextStatus = done ? "planned" : "done";
    return html`
      <li class="los-list-item mh" style="gap:8px;min-width:0">
        <span style="display:inline-flex;align-items:center;gap:8px;min-width:0;flex:1">
          <button type="button" class="chk" data-sd-toggle="${it.id}" data-sd-next="${nextStatus}" aria-pressed="${String(done)}" aria-label="${it.title}: mark ${nextStatus}" style="flex:0 0 auto">${done ? "✓" : ""}</button>
          <span style="overflow-wrap:anywhere">${discoverIcon(it.type)}${done ? html`<s>${it.title}</s>` : it.title}</span>
        </span>
      </li>`;
}

export function simpleDiscoverView() {
    const items = normalizeDiscoverCatalog(state.settings?.discoverCatalog).slice(0, 20);
    const readyForFull = shouldSuggestFullView("discover", state);

    return html`
      <div class="los-section-header">
        <section class="los-card" aria-label="Simple Discover">
          <div class="mh" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <h2 class="los-sh-title" style="margin:0">Discover</h2>
            <button type="button" class="btn-ghost" data-sd-full="1">Full view</button>
          </div>
          <form id="simple-discover-form" class="row" style="gap:8px;align-items:center">
            <input type="text" name="title" placeholder="Save a book, movie, or idea…" aria-label="Save a book, movie, or idea" autocomplete="off" style="flex:1;min-width:0">
            <button type="submit" class="add">Save</button>
          </form>
          ${readyForFull ? html`<p class="hint" style="margin:8px 0 0">Ready for filters, shelves, and bulk add? <button type="button" class="btn-ghost" data-sd-full="1" style="padding:0 4px">Open Full view →</button></p>` : ""}
        </section>

        <section class="los-card" aria-label="Saved ideas">
          ${items.length
              ? html`<ul class="los-list" style="margin:0">${items.map(simpleDiscoverRow)}</ul>`
              : html`<p class="empty" style="margin:0">Save one book, movie, or idea to start your list.</p>`}
        </section>
      </div>`;
}

onSubmit("simple-discover-form", form => {
    const title = String(new FormData(form).get("title") || "").trim();
    if (!title) { return; }
    const res = addDiscoverCatalogItem({ type: "book", title, status: "planned" });
    if (!res?.ok) {
        toast(res?.error || "Could not save item.", false, { tone: "warn" });
        return;
    }
    form.reset();
    toast("Saved to Discover.", false, { tone: "ok", duration: 1500 });
    render();
});

onAction("data-sd-toggle", el => {
    const id = el.dataset.sdToggle || "";
    const nextStatus = el.dataset.sdNext || "done";
    if (!id) { return; }
    const res = updateDiscoverCatalogItem(id, { status: nextStatus });
    if (res?.ok) { render(); }
});

onAction("data-sd-full", () => {
    setScreenMode("discover", "full");
    toast("Full Discover view enabled.", false, { tone: "ok", duration: 1600 });
});
