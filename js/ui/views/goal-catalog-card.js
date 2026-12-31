/* goal-catalog-card.js: Paginated Linked Library card rendered inside Goal detail.
   Shows live reading/media progress derived from discoverCatalog items linked via linkedGoalId. */

import { CATALOG_STATUSES } from "#domain/discover-catalog.js";
import { updateDiscoverCatalogItem } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { discoverIcon } from "./discover-icons.js";

const CAT_STATUS_CYCLE = ["planned", "ongoing", "done"];
const statusLabelOf = id => CATALOG_STATUSES.find(s => s.id === id)?.label || id;

let goalCatalogFilter = "all";

export function getGoalCatalogFilter() {
    return goalCatalogFilter;
}

export function resetGoalCatalogFilter() {
    goalCatalogFilter = "all";
}

function catalogRow(it) {
    const nextStatus = CAT_STATUS_CYCLE[(CAT_STATUS_CYCLE.indexOf(it.status) + 1) % CAT_STATUS_CYCLE.length];
    const nextLabel = statusLabelOf(nextStatus);
    const subParts = [it.creator, it.progress].filter(Boolean);
    const done = it.status === "done";
    return html`
      <li class="los-list-item mh" style="gap:8px;min-width:0">
        <span style="display:inline-flex;align-items:center;min-width:0;flex:1;gap:6px">
          <button type="button" class="chk" data-pd-cat-status="${it.id}" data-pd-cat-next="${nextStatus}" aria-pressed="${String(done)}" aria-label="${it.title}: ${statusLabelOf(it.status)}. Mark ${nextLabel}" title="Mark ${nextLabel}" style="flex:0 0 auto">${done ? "✓" : ""}</button>
          <button type="button" class="btn-ghost" data-disc-detail="${it.id}" style="text-align:left;padding:2px 0;min-width:0;overflow-wrap:anywhere;white-space:normal">
            ${discoverIcon(it.type)}${done ? html`<s>${it.title}</s>` : it.title}
            ${subParts.length ? html`<br><small class="meta">${subParts.join(" · ")}</small>` : ""}
          </button>
        </span>
        <span class="los-badge${it.status === "ongoing" ? " los-badge-active" : ""}" style="flex:0 0 auto;white-space:nowrap">${statusLabelOf(it.status)}</span>
      </li>`;
}

function filterChip(id, label, count) {
    return html`<button type="button" class="nb chip" data-pd-gcat-filter="${id}" aria-pressed="${String(goalCatalogFilter === id)}">${label} (${count})</button>`;
}

export function goalLinkedCatalogCard(col, catSummary, paginateDetail) {
    if (!catSummary.total) { return ""; }
    const filtered = goalCatalogFilter === "all"
        ? catSummary.items
        : catSummary.items.filter(it => it.status === goalCatalogFilter);
    const catPaged = paginateDetail("gcat", filtered, 10, "data-pd-gcat-page", "Linked library pagination");
    const summaryText = `${catSummary.done}/${catSummary.target} done`
        + (catSummary.ongoing ? ` · ${catSummary.ongoing} ongoing` : "")
        + (catSummary.planned ? ` · ${catSummary.planned} planned` : "");
    return html`
      <section class="los-card" aria-label="Linked reading and library" style="min-width:0">
        <div class="mh" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
          <span class="meta"><b>Linked Library</b> (${catSummary.total})</span>
          <span class="meta" style="font-variant-numeric:tabular-nums">${summaryText}</span>
        </div>
        <div class="los-bar" style="margin-bottom:10px"><div class="los-bar-fill" style="width:${catSummary.pct}%;background:${col}"></div></div>
        <div class="row wrap" role="group" aria-label="Filter linked library by status" style="gap:4px;margin-bottom:8px">
          ${filterChip("all", "All", catSummary.total)}
          ${filterChip("ongoing", "Ongoing", catSummary.ongoing)}
          ${filterChip("planned", "Planned", catSummary.planned)}
          ${filterChip("done", "Done", catSummary.done)}
        </div>
        ${catPaged.slice.length
            ? html`<ul class="los-list" style="margin:0">${catPaged.slice.map(catalogRow)}</ul>${catPaged.pager}`
            : html`<p class="hint" style="margin:0">No items with this status.</p>`}
      </section>`;
}

onAction("data-pd-gcat-filter", el => {
    const next = el.dataset.pdGcatFilter || "all";
    goalCatalogFilter = ["all", "ongoing", "planned", "done"].includes(next) ? next : "all";
    el.dispatchEvent(new CustomEvent("pd-gcat-reset", { bubbles: true }));
    render();
});

onAction("data-pd-cat-status", (el, e) => {
    e?.stopPropagation?.();
    const id = el.dataset.pdCatStatus || "";
    const nextStatus = el.dataset.pdCatNext || "done";
    if (!id) { return; }
    const res = updateDiscoverCatalogItem(id, { status: nextStatus });
    if (res?.ok) {
        toast(`Marked as ${statusLabelOf(nextStatus)}.`, false, { tone: "ok", duration: 1500 });
        render();
    }
});
