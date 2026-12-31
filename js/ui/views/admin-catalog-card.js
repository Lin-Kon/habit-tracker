/* admin-catalog-card.js: Paginated Discover Library (Dev Seeder) card for Admin Console.
   Uses the global paginationBar component with page-size selection (10 / 20 / 50 / All). */

import { CATALOG_STATUSES, CATALOG_TYPES, catalogTypeMeta } from "#domain/discover-catalog.js";
import {
    addDiscoverCatalogItem,
    removeDiscoverCatalogItem,
    resetDiscoverCatalog,
    updateDiscoverCatalogItem,
} from "#application/settings-commands.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";

const PAGE_SIZE_OPTIONS = [10, 20, 50, { value: 0, label: "All" }];
let adminCatPage = 1;
let adminCatPageSize = 10;
let bound = false;

export function bindAdminCatalogSeeder() {
    if (bound) { return; }
    bound = true;

    onSubmit("admin-cat-add-form", form => {
        const fd = new FormData(form);
        const res = addDiscoverCatalogItem({
            type: String(fd.get("type") || "book"),
            title: String(fd.get("title") || ""),
            creator: String(fd.get("creator") || ""),
            summary: String(fd.get("summary") || ""),
            tags: String(fd.get("tags") || ""),
            status: String(fd.get("status") || "planned"),
            progress: String(fd.get("progress") || ""),
            source: "admin",
        });
        if (res?.ok) {
            form.reset();
            adminCatPage = 1;
            toast(`Added “${res.item.title}” to Discover library.`, false, { tone: "ok", duration: 1800 });
            render();
        } else if (res?.error) {
            toast(res.error, false, { tone: "err" });
        }
    });

    onChange("data-admin-cat-status", el => {
        const id = el.dataset.adminCatStatus;
        if (id) {
            updateDiscoverCatalogItem(id, { status: el.value });
            render();
        }
    });

    onAction("data-admin-cat-del", el => {
        const id = el.dataset.adminCatDel;
        if (id) {
            removeDiscoverCatalogItem(id);
            toast("Removed catalog item.", false, { tone: "ok", duration: 1600 });
            render();
        }
    });

    onAction("data-admin-cat-reset", () => {
        const res = resetDiscoverCatalog();
        adminCatPage = 1;
        const count = res?.count || 0;
        toast(`Reset Discover library to ${count} sample items.`, false, { tone: "ok", duration: 2000 });
        render();
    });

    onAction("data-admin-cat-page", el => {
        const next = Number(el.dataset.adminCatPage);
        if (Number.isFinite(next) && next >= 1) {
            adminCatPage = Math.floor(next);
            render();
        }
    });

    onChange("data-admin-cat-page-size", el => {
        const next = Number(el.value);
        if (Number.isFinite(next) && next >= 0) {
            adminCatPageSize = Math.floor(next);
            adminCatPage = 1;
            render();
        }
    });
}

export function adminCatalogSeederCard(catalog = []) {
    const total = catalog.length;
    const effSize = adminCatPageSize > 0 ? adminCatPageSize : Math.max(1, total);
    const totalPages = Math.max(1, Math.ceil(total / effSize));
    adminCatPage = Math.max(1, Math.min(totalPages, adminCatPage));
    const start = (adminCatPage - 1) * effSize;
    const pageItems = adminCatPageSize > 0 ? catalog.slice(start, start + effSize) : catalog;
    const pager = paginationBar({
        page: adminCatPage,
        totalPages,
        total,
        summary: total > 0 ? `${start + 1}–${Math.min(total, start + pageItems.length)} of ${total}` : "",
        attr: "data-admin-cat-page",
        label: "Discover Library pagination",
        pageSize: adminCatPageSize,
        pageSizeOptions: PAGE_SIZE_OPTIONS,
        pageSizeAttr: "data-admin-cat-page-size",
        pageSizeLabel: "Items per page",
    });

    return html`
        <div class="los-card">
          <div class="los-sh-top">
            <div class="los-pref-copy">
              <b>Discover Library (Dev Seeder)</b>
              <small>Seed and edit books, movies, shows, songs, hobbies, techniques, and wiki items before external APIs ship.</small>
            </div>
            <button type="button" class="btn-ghost" data-admin-cat-reset>Reset samples</button>
          </div>
          <form id="admin-cat-add-form" class="los-form-panel" style="display:grid;gap:8px;margin-top:8px">
            <div class="row wrap" style="gap:6px">
              <select name="type" aria-label="Catalog item type">
                ${CATALOG_TYPES.map(t => html`<option value="${t.id}">${t.singular}</option>`)}
              </select>
              <input name="title" required placeholder="Title (e.g. Dune, Reading note…)" aria-label="Catalog item title" style="flex:2;min-width:160px">
              <input name="creator" placeholder="Author / director / artist" aria-label="Creator" style="flex:1;min-width:130px">
            </div>
            <div class="row wrap" style="gap:6px">
              <input name="summary" placeholder="Short summary or idea" aria-label="Summary" style="flex:2;min-width:160px">
              <input name="tags" placeholder="Tags (comma-separated)" aria-label="Tags" style="flex:1;min-width:120px">
              <select name="status" aria-label="Status">
                ${CATALOG_STATUSES.map(s => html`<option value="${s.id}">${s.label}</option>`)}
              </select>
              <input name="progress" placeholder="Progress (e.g. Ch. 3)" aria-label="Progress" style="width:120px">
              <button type="submit" class="btn primary">+ Add item</button>
            </div>
          </form>
          ${pageItems.length
              ? html`<ul class="los-list" style="margin:8px 0 0">
                  ${pageItems.map(it => {
                      const meta = catalogTypeMeta(it.type);
                      return html`
                        <li class="los-list-item" style="gap:8px;flex-wrap:wrap">
                          <div class="grow" style="min-width:180px">
                            <b>${it.title}</b> <span class="los-badge">${meta.singular}</span>${it.progress ? html` <span class="meta">${it.progress}</span>` : ""}
                            <div class="meta">${[it.creator, it.summary].filter(Boolean).join(" · ")}</div>
                          </div>
                          <div class="row" style="gap:6px;align-items:center">
                            <select data-admin-cat-status="${it.id}" aria-label="Status for ${it.title}">
                              ${CATALOG_STATUSES.map(s => html`<option value="${s.id}"${it.status === s.id ? " selected" : ""}>${s.label}</option>`)}
                            </select>
                            <button type="button" class="btn-ghost" data-admin-cat-del="${it.id}" aria-label="Remove ${it.title}">Remove</button>
                          </div>
                        </li>`;
                  })}
                </ul>${pager}`
              : html`<p class="empty" style="margin:8px 0 0">No catalog items yet.</p>`}
        </div>`;
}
