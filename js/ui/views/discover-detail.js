import { state, ui } from "#domain/state.js";
import { bottomPager } from "#ui/kit/bottom-pager.js";
import { navigateTo } from "#ui/kit/nav.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { gl } from "#domain/goals-logic.js";
import {
    CATALOG_STATUSES,
    CATALOG_TYPES,
    catalogDetailProfile,
    catalogTypeMeta,
    detectPlatform,
    normalizeDiscoverCatalog,
} from "#domain/discover-catalog.js";
import { TODAY, formatDate } from "#domain/time-math.js";

import { dispatch } from "#application/dispatcher.js";
import {
    addDiscoverCatalogHistory,
    removeDiscoverCatalogHistory,
    removeDiscoverCatalogItem,
    updateDiscoverCatalogItem,
} from "#application/settings-commands.js";

import { confirmDialog } from "#ui/kit/confirm.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { discoverIcon } from "./discover-icons.js";
import { planIcon } from "./plan-icons.js";
import { openPlanCreator } from "./plan-creator.js";

/* discover-detail.js: Level-3 Entity Detail Page for all Discover Library types
   (books, movies, shows, songs, hobbies, techniques, and wiki/text items).
   Shows read-only information by default and reveals edit/log forms on demand,
   matching the .los-section-header + .pd-grid pattern from plan-detail.js. */

const detailUi = {
    playingId: "",
    editingKey: "",
    logOpenId: "",
};

const isEditingSection = (id, section) => detailUi.editingKey === `${id}:${section}`;
const isEditingAny = id => detailUi.editingKey.startsWith(`${id}:`);

function siblingStep(catalog, id) {
    const target = catalog.find(it => it.id === id);
    if (!target) { return null; }
    const sameType = catalog.filter(it => it.type === target.type);
    if (sameType.length < 2) { return null; }
    const idx = sameType.findIndex(it => it.id === id);
    if (idx < 0) { return null; }
    return {
        index: idx,
        total: sameType.length,
        prevId: idx > 0 ? sameType[idx - 1].id : "",
        nextId: idx < sameType.length - 1 ? sameType[idx + 1].id : "",
        prevTitle: idx > 0 ? sameType[idx - 1].title : "",
        nextTitle: idx < sameType.length - 1 ? sameType[idx + 1].title : "",
    };
}

function detailVisual(it, isPlaying) {
    const meta = catalogTypeMeta(it.type);
    const thumbCls = it.type === "book" ? "disc-thumb is-book" : "disc-thumb";
    if (it.videoId && isPlaying) {
        return html`
          <div class="disc-thumb">
            <iframe
              src="https://www.youtube-nocookie.com/embed/${it.videoId}?rel=0&autoplay=1"
              title="${it.title}"
              referrerpolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
            ></iframe>
          </div>`;
    }
    if (it.videoId) {
        return html`
          <div class="disc-thumb${it.thumbnailUrl ? "" : " is-fallback"}" data-disc-fallback-label="${meta.singular}">
            ${it.thumbnailUrl ? html`<img src="${it.thumbnailUrl}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}
            <button type="button" class="disc-play-btn" data-dd-play="${it.id}" aria-label="Play ${it.title}">
              <span class="disc-play-pill">▶ Play video</span>
            </button>
          </div>`;
    }
    if (it.thumbnailUrl) {
        return html`
          <div class="${thumbCls}" data-disc-fallback-label="${meta.singular}">
            <img src="${it.thumbnailUrl}" alt="" loading="lazy" referrerpolicy="no-referrer">
          </div>`;
    }
    return "";
}

function detailHeader(it, catalog, isEditing) {
    const meta = catalogTypeMeta(it.type);
    const platform = detectPlatform(it);
    const step = siblingStep(catalog, it.id);
    const nextStatus = it.status === "done" ? "ongoing" : "done";
    const primaryLabel = it.status === "done" ? "Reopen" : "Mark done";
    const metaParts = [
        meta.singular,
        it.creator,
        platform.id !== "local" ? platform.label : "",
        it.year,
        it.rating ? `★ ${it.rating}/5` : "",
        it.progress,
        it.addedAt ? `Added ${formatDate(it.addedAt)}` : "",
    ].filter(Boolean);
    const stepper = step ? html`
      <div class="mp-stepper" role="group" aria-label="Navigate Library items">
        <button type="button" class="btn-ghost" data-disc-detail="${step.prevId}"${step.prevId ? "" : " disabled"} aria-label="Previous item" title="Previous">‹</button>
        <span class="meta mp-tabular" style="padding:0 2px;white-space:nowrap">${step.index + 1}/${step.total}</span>
        <button type="button" class="btn-ghost" data-disc-detail="${step.nextId}"${step.nextId ? "" : " disabled"} aria-label="Next item" title="Next">›</button>
      </div>` : "";
    const overflowItems = [
        { label: isEditing ? "Done editing" : "Edit details", attr: "data-dd-edit-toggle", value: it.id },
        it.url ? { label: "Open source link ↗", href: it.url } : null,
        { label: "+ Add task to Plan", attr: "data-dd-to-plan", value: it.id },
        { label: "Save to Knowledge Bank", attr: "data-dd-to-brain", value: it.id },
        { label: "Delete item", attr: "data-dd-delete", value: it.id, tone: "danger" },
    ];
    return html`
      <div class="los-card los-section-header" style="min-width:0;max-width:100%">
        <div class="los-sh-top" style="flex-wrap:wrap;gap:6px">
          <button type="button" class="btn-ghost" data-disc-detail-back="1" aria-label="Back to Library">← Library</button>
          <div class="los-sh-actions">
            ${stepper}
            <button type="button" class="btn primary" data-dd-quick-status="${it.id}" data-dd-next-status="${nextStatus}">${primaryLabel}</button>
            ${overflowMenu({
                label: `More options for ${it.title}`,
                items: overflowItems,
            })}
          </div>
        </div>
        <div class="row wrap" style="gap:8px;align-items:center;min-width:0">
          <h2 class="los-sh-title has-icon" style="min-width:0;overflow-wrap:anywhere">${discoverIcon(it.type, "los-icon-badge")}<span>${it.title}</span></h2>
          <span class="los-badge${it.status === "ongoing" ? " los-badge-active" : ""}">${it.status}</span>
        </div>
        ${metaParts.length ? html`<p class="meta" style="margin:0;overflow-wrap:anywhere">${metaParts.join(" · ")}</p>` : ""}
      </div>`;
}

function overviewCard(it, profile, isPlaying, isEditing) {
    const visual = detailVisual(it, isPlaying);
    const tags = Array.isArray(it.tags) ? it.tags : [];
    const tagsStr = tags.join(", ");
    return html`
      <section class="los-card pd-card" aria-label="Overview and notes">
        ${visual ? html`
          <div style="margin-bottom:10px">
            ${visual}
            ${isPlaying ? html`<button type="button" class="btn-ghost" data-dd-stop="1" style="margin-top:6px">Close player</button>` : ""}
          </div>` : ""}
        ${isEditing ? html`
          <form id="dd-notes-form" data-dd-item-id="${it.id}" class="disc-clip-form" style="margin-top:0">
            <label class="meta">Summary
              <textarea name="summary" rows="2" placeholder="Brief overview or description…" style="width:100%;margin-top:2px">${it.summary || ""}</textarea>
            </label>
            <label class="meta">${profile.notesLabel}
              <textarea name="notes" rows="4" placeholder="${profile.notesPlaceholder}" style="width:100%;margin-top:2px">${it.notes || ""}</textarea>
            </label>
            <label class="meta">Tags (comma separated)
              <input name="tags" type="text" value="${tagsStr}" placeholder="e.g. focus, habits, sci-fi" style="width:100%;margin-top:2px">
            </label>
            <div class="row wrap" style="gap:6px">
              <button type="submit" class="btn">Save notes</button>
              <button type="button" class="btn-ghost" data-dd-edit-section="${it.id}:overview">Cancel</button>
            </div>
          </form>` : html`
          <div class="row wrap" style="justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px">
            <span class="meta"><b>Overview &amp; ${profile.notesLabel.toLowerCase()}</b></span>
            <button type="button" class="btn-ghost" data-dd-edit-section="${it.id}:overview">${it.summary || it.notes ? "Edit" : "Add notes"}</button>
          </div>
          ${it.summary ? html`<p style="margin:0 0 8px;line-height:1.5;overflow-wrap:anywhere">${it.summary}</p>` : ""}
          ${it.notes ? html`
            <div style="margin:0 0 8px">
              <span class="meta" style="display:block;margin-bottom:2px"><b>${profile.notesLabel}</b></span>
              <p style="margin:0;white-space:pre-wrap;line-height:1.5;overflow-wrap:anywhere">${it.notes}</p>
            </div>` : ""}
          ${!it.summary && !it.notes ? html`<p class="empty" style="margin:0 0 8px">No summary or notes yet.</p>` : ""}
          ${tags.length ? html`<div class="disc-tags">${tags.map(t => html`<button type="button" class="nb chip" data-tag-open="${t}">#${t}</button>`)}</div>` : ""}`}
      </section>`;
}

function historyCard(it, profile) {
    const history = Array.isArray(it.history) ? it.history : [];
    const logOpen = detailUi.logOpenId === it.id;
    return html`
      <section class="los-card pd-card" aria-label="${profile.historyLabel}">
        <div class="los-plan-card-head" style="margin-bottom:${logOpen || history.length ? "8px" : "4px"}">
          <span class="meta"><b>${profile.historyLabel}</b> (${history.length})</span>
          <button type="button" class="btn-ghost" data-dd-log-toggle="${it.id}" aria-expanded="${String(logOpen)}">${logOpen ? "Cancel" : `+ ${profile.historyAction}`}</button>
        </div>
        ${logOpen ? html`
          <form id="dd-history-form" class="disc-clip-form" data-dd-item-id="${it.id}" style="margin-top:0;margin-bottom:10px">
            <div class="disc-clip-row">
              <input name="date" type="date" value="${TODAY()}" aria-label="Entry date" style="width:auto">
              <input name="progress" type="text" placeholder="${profile.progressPlaceholder}" aria-label="Progress update" class="disc-progress-input">
            </div>
            <div class="disc-clip-row">
              <input name="note" type="text" placeholder="${profile.historyPlaceholder}" aria-label="History note" class="disc-clip-url">
              <button type="submit" class="btn">${profile.historyAction}</button>
            </div>
          </form>` : ""}
        ${history.length ? html`
          <ul class="los-list" style="margin:0">
            ${history.map(entry => html`
              <li class="los-list-item mh" style="align-items:flex-start;gap:8px">
                <div class="grow" style="min-width:0">
                  <div class="row wrap" style="gap:6px;align-items:center">
                    ${entry.date ? html`<span class="meta mp-tabular"><b>${formatDate(entry.date)}</b></span>` : ""}
                    ${entry.progress ? html`<span class="los-badge">${entry.progress}</span>` : ""}
                  </div>
                  ${entry.note ? html`<p style="margin:2px 0 0;font-size:.9rem;overflow-wrap:anywhere">${entry.note}</p>` : ""}
                </div>
                <button type="button" class="btn-ghost" data-dd-hist-remove="${it.id}" data-dd-hist-entry="${entry.id}" aria-label="Remove log entry" title="Remove">×</button>
              </li>`)}
          </ul>` : html`<p class="empty" style="margin:0">No entries logged yet.</p>`}
      </section>`;
}

function trackingEditForm(it, profile) {
    return html`
      <form id="dd-meta-form" data-dd-item-id="${it.id}" class="disc-clip-form" style="margin-top:0">
        <label class="meta">Type
          <select name="type" data-dd-field="${it.id}" data-dd-key="type" style="width:100%;margin-top:2px">
            ${CATALOG_TYPES.map(t => html`<option value="${t.id}"${it.type === t.id ? " selected" : ""}>${t.singular}</option>`)}
          </select>
        </label>
        <div class="row wrap" style="gap:8px">
          <label class="meta grow">Status
            <select name="status" data-dd-field="${it.id}" data-dd-key="status" style="width:100%;margin-top:2px">
              ${CATALOG_STATUSES.map(s => html`<option value="${s.id}"${it.status === s.id ? " selected" : ""}>${s.label}</option>`)}
            </select>
          </label>
          <label class="meta grow">Rating
            <select name="rating" data-dd-field="${it.id}" data-dd-key="rating" style="width:100%;margin-top:2px">
              <option value="">Unrated</option>
              ${[5, 4, 3, 2, 1].map(n => html`<option value="${n}"${it.rating === n ? " selected" : ""}>${n} ★</option>`)}
            </select>
          </label>
        </div>
        <label class="meta">Progress
          <input name="progress" type="text" value="${it.progress || ""}" placeholder="${profile.progressPlaceholder}" style="width:100%;margin-top:2px">
        </label>
        <label class="meta">${profile.creatorLabel}
          <input name="creator" type="text" value="${it.creator || ""}" placeholder="${profile.creatorLabel}" style="width:100%;margin-top:2px">
        </label>
        <label class="meta">Year
          <input name="year" type="text" value="${it.year || ""}" placeholder="e.g. 2024" style="width:100%;margin-top:2px">
        </label>
        <label class="meta">Source URL
          <input name="url" type="url" value="${it.url || ""}" placeholder="https://…" style="width:100%;margin-top:2px">
        </label>
        <div class="row wrap" style="gap:6px;margin-top:2px">
          <button type="submit" class="btn">Save details</button>
          <button type="button" class="btn-ghost" data-dd-edit-section="${it.id}:tracking">Cancel</button>
        </div>
      </form>`;
}

function trackingReadList(it, rows) {
    return html`
      <ul class="los-list" style="margin:0">
        ${rows.map(([label, val]) => html`
          <li class="los-list-item mh" style="flex-wrap:wrap;gap:6px">
            <span class="meta">${label}</span>
            <span style="overflow-wrap:anywhere">${val}</span>
          </li>`)}
        ${it.url ? html`
          <li class="los-list-item mh" style="flex-wrap:wrap;gap:6px">
            <span class="meta">Source</span>
            <a class="btn-ghost" href="${it.url}" target="_blank" rel="noopener noreferrer" style="padding:0;min-height:0">Open link ↗</a>
          </li>` : ""}
      </ul>`;
}

function trackingCard(it, profile, isEditing) {
    const typeLabel = catalogTypeMeta(it.type).singular;
    const statusLabel = CATALOG_STATUSES.find(s => s.id === it.status)?.label || it.status;
    const rows = [
        ["Type", typeLabel],
        ["Status", statusLabel],
        it.rating ? ["Rating", `★ ${it.rating}/5`] : null,
        it.progress ? ["Progress", it.progress] : null,
        it.creator ? [profile.creatorLabel, it.creator] : null,
        it.year ? ["Year", it.year] : null,
        it.addedAt ? ["Added", formatDate(it.addedAt)] : null,
    ].filter(Boolean);
    return html`
      <section class="los-card pd-card" aria-label="Tracking and metadata">
        <div class="mh" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
          <span class="meta"><b>Details &amp; tracking</b></span>
          ${isEditing ? "" : html`<button type="button" class="btn-ghost" data-dd-edit-section="${it.id}:tracking">Edit</button>`}
        </div>
        ${isEditing ? trackingEditForm(it, profile) : trackingReadList(it, rows)}
      </section>`;
}

function connectionsCard(it, isEditing) {
    const activeHabits = (state.habits || []).filter(h => h && h.type !== "group" && !h.archived && !h.arch);
    const activeGoals = gl().filter(Boolean);
    const linkedHabit = activeHabits.find(h => h.id === it.linkedHabitId) || null;
    const linkedGoal = activeGoals.find(g => g.id === it.linkedGoalId) || null;
    return html`
      <section class="los-card pd-card" aria-label="Linked habits and goals">
        <div class="mh" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
          <span class="meta"><b>Plan connections</b></span>
          ${isEditing ? html`<button type="button" class="btn-ghost" data-dd-edit-section="${it.id}:connections">Done</button>` : html`<button type="button" class="btn-ghost" data-dd-edit-section="${it.id}:connections">${linkedHabit || linkedGoal ? "Edit" : "Link"}</button>`}
        </div>
        ${isEditing ? html`
          <div class="disc-clip-form" style="margin-top:0">
            <label class="meta">Linked habit
              <select data-dd-field="${it.id}" data-dd-key="linkedHabitId" aria-label="Link habit for ${it.title}" style="width:100%;margin-top:2px">
                <option value="">None</option>
                ${activeHabits.map(h => html`<option value="${h.id}"${it.linkedHabitId === h.id ? " selected" : ""}>${h.name}</option>`)}
              </select>
            </label>
            <label class="meta">Linked goal
              <select data-dd-field="${it.id}" data-dd-key="linkedGoalId" aria-label="Link goal for ${it.title}" style="width:100%;margin-top:2px">
                <option value="">None</option>
                ${activeGoals.map(g => html`<option value="${g.id}"${it.linkedGoalId === g.id ? " selected" : ""}>${g.name}</option>`)}
              </select>
            </label>
          </div>` : html`
          <div class="disc-clip-form" style="margin-top:0;gap:6px">
            ${linkedHabit ? html`
              <button type="button" class="btn-ghost pd-link-btn" data-dd-open-plan="hab" data-dd-plan-id="${linkedHabit.id}">${planIcon("hab")}${linkedHabit.name} →</button>` : ""}
            ${linkedGoal ? html`
              <button type="button" class="btn-ghost pd-link-btn" data-dd-open-plan="goals" data-dd-plan-id="${linkedGoal.id}">${planIcon("goals")}${linkedGoal.name} →</button>` : ""}
            ${!linkedHabit && !linkedGoal ? html`<p class="empty" style="margin:0">Not linked to a habit or goal yet.</p>` : ""}
            <button type="button" class="btn-ghost pd-link-btn" data-dd-to-plan="${it.id}">${planIcon("plus")}Create task in Plan</button>
          </div>`}
      </section>`;
}

export function discoverDetailView(itemId) {
    const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
    const it = catalog.find(x => x.id === itemId);
    if (!it) {
        return html`
          <div class="los-section-header">
            <div class="los-card los-section-header">
              <div class="los-sh-top">
                <button type="button" class="btn-ghost" data-disc-detail-back="1">← Library</button>
              </div>
              <p class="empty" style="margin:0">This Library item could not be found.</p>
            </div>
          </div>`;
    }
    const profile = catalogDetailProfile(it.type);
    const isPlaying = Boolean(it.videoId && detailUi.playingId === it.id);
    const editingAny = isEditingAny(it.id);
    const step = siblingStep(catalog, it.id);
    const footerNav = step ? bottomPager({
        label: "Library items",
        index: step.index,
        total: step.total,
        prevAttrs: `data-dd-step="prev" data-disc-detail="${step.prevId}"`,
        nextAttrs: `data-dd-step="next" data-disc-detail="${step.nextId}"`,
        prevTitle: step.prevTitle,
        nextTitle: step.nextTitle,
        hasPrev: Boolean(step.prevId),
        hasNext: Boolean(step.nextId),
    }) : "";
    return html`
      <div class="pd-shell"${step ? html` data-dd-swipe` : ""}>
        <div class="los-section-header">
          ${detailHeader(it, catalog, editingAny)}
          <div class="pd-grid">
            <div class="pd-main">
              ${overviewCard(it, profile, isPlaying, isEditingSection(it.id, "overview"))}
              ${historyCard(it, profile)}
            </div>
            <aside class="pd-side">
              ${trackingCard(it, profile, isEditingSection(it.id, "tracking"))}
              ${connectionsCard(it, isEditingSection(it.id, "connections"))}
            </aside>
          </div>
        </div>
        ${footerNav}
      </div>`;
}

function getItemById(id) {
    return normalizeDiscoverCatalog(state.settings?.discoverCatalog).find(x => x.id === id) || null;
}

onAction("data-dd-play", el => {
    detailUi.playingId = el.dataset.ddPlay || "";
    render();
});

onAction("data-dd-stop", () => {
    detailUi.playingId = "";
    render();
});

onAction("data-dd-edit-toggle", el => {
    const id = el.dataset.ddEditToggle || "";
    if (!id) { return; }
    detailUi.editingKey = isEditingAny(id) ? "" : `${id}:tracking`;
    render();
});

onAction("data-dd-edit-section", el => {
    const key = el.dataset.ddEditSection || "";
    if (!key) { return; }
    detailUi.editingKey = detailUi.editingKey === key ? "" : key;
    render();
});

onAction("data-dd-log-toggle", el => {
    const id = el.dataset.ddLogToggle || "";
    detailUi.logOpenId = detailUi.logOpenId === id ? "" : id;
    render();
});

onAction("data-dd-quick-status", el => {
    const id = el.dataset.ddQuickStatus || "";
    const status = el.dataset.ddNextStatus || "done";
    const res = updateDiscoverCatalogItem(id, { status });
    if (res?.ok) {
        toast(`Marked as ${status}.`, false, { tone: "ok", duration: 1500 });
        render();
    }
});

onAction("data-dd-to-plan", el => {
    const it = getItemById(el.dataset.ddToPlan || "");
    if (!it) { return; }
    openPlanCreator({ kind: "task", step: 1, title: it.title });
});

onAction("data-dd-to-brain", el => {
    const it = getItemById(el.dataset.ddToBrain || "");
    if (!it) { return; }
    const res = dispatch("knowledge/create", { title: it.title, summary: it.notes || it.summary || it.creator || "" });
    if (res?.ok) {
        toast(`Saved “${it.title}” to Knowledge Bank.`, false, { tone: "ok", duration: 2000 });
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onAction("data-dd-delete", async el => {
    const it = getItemById(el.dataset.ddDelete || "");
    if (!it) { return; }
    const ok = await confirmDialog(`Delete “${it.title}” from your Library?`, {
        title: "Delete Library item",
        confirmLabel: "Delete",
        tone: "danger",
    });
    if (!ok) { return; }
    removeDiscoverCatalogItem(it.id);
    toast(`Deleted “${it.title}”.`, false, { tone: "info", duration: 1800 });
    const backBtn = document.querySelector("[data-disc-detail-back]");
    if (backBtn) { backBtn.click(); } else { render(); }
});

onAction("data-dd-open-plan", el => {
    const tab = el.dataset.ddOpenPlan || "hab";
    const id = el.dataset.ddPlanId || "";
    if (!id) { return; }
    ui.planTab = tab;
    ui.planDetail = { tab, id };
    ui.exploreHome = false;
    navigateTo("plan", { push: true });
});

onAction("data-dd-hist-remove", el => {
    const id = el.dataset.ddHistRemove || "";
    const entryId = el.dataset.ddHistEntry || "";
    const res = removeDiscoverCatalogHistory(id, entryId);
    if (res?.ok) { render(); }
});

onChange("data-dd-field", el => {
    const id = el.dataset.ddField || "";
    const key = el.dataset.ddKey || "";
    if (!id || !key) { return; }
    const value = key === "rating" ? (el.value ? Number(el.value) : null) : el.value;
    const res = updateDiscoverCatalogItem(id, { [key]: value });
    if (res?.ok) { render(); }
});

onSubmit("dd-notes-form", form => {
    const id = form.dataset.ddItemId || "";
    const fd = new FormData(form);
    const res = updateDiscoverCatalogItem(id, {
        summary: String(fd.get("summary") || "").trim(),
        notes: String(fd.get("notes") || "").trim(),
        tags: String(fd.get("tags") || "").split(",").map(t => t.trim()).filter(Boolean),
    });
    if (res?.ok) {
        detailUi.editingKey = "";
        toast("Notes saved.", false, { tone: "ok", duration: 1400 });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onSubmit("dd-meta-form", form => {
    const id = form.dataset.ddItemId || "";
    const fd = new FormData(form);
    const res = updateDiscoverCatalogItem(id, {
        progress: String(fd.get("progress") || "").trim(),
        creator: String(fd.get("creator") || "").trim(),
        year: String(fd.get("year") || "").trim(),
        url: String(fd.get("url") || "").trim(),
    });
    if (res?.ok) {
        detailUi.editingKey = "";
        toast("Details saved.", false, { tone: "ok", duration: 1400 });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onSubmit("dd-history-form", form => {
    const id = form.dataset.ddItemId || "";
    const fd = new FormData(form);
    const res = addDiscoverCatalogHistory(id, {
        date: String(fd.get("date") || TODAY()),
        progress: String(fd.get("progress") || "").trim(),
        note: String(fd.get("note") || "").trim(),
    });
    if (res?.ok) {
        detailUi.logOpenId = "";
        form.reset();
        toast("Logged entry.", false, { tone: "ok", duration: 1400 });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "warn" });
    }
});

onSwipe("[data-dd-swipe]", {
    onLeft: el => el.querySelector("[data-dd-step='next']:not(:disabled)")?.click(),
    onRight: el => el.querySelector("[data-dd-step='prev']:not(:disabled)")?.click(),
});
