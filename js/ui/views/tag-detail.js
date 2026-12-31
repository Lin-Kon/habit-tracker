import { state, ui } from "#domain/state.js";
import { catalogTypeMeta } from "#domain/discover-catalog.js";
import { buildTagDetail, normalizeTag } from "#domain/tags.js";
import { formatDate } from "#domain/time-math.js";

import { html } from "#ui/kit/template.js";
import { navigateTo } from "#ui/kit/nav.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { discoverIcon } from "./discover-icons.js";
import { planIcon } from "./plan-icons.js";

/* tag-detail.js: System-wide Tag Detail Page.
   Aggregates every item tagged (or keyword-matched) with #tag across Discover
   Library, Knowledge Bank, Mood Logs, Curated Picks, Plan (Habits, Goals,
   Tasks, Promises), and Experiments, plus co-occurring and similar tags. */

const TAG_PAGE_SIZE = 10;
const tagUi = {
    filter: "all",
    pages: {},
};

function resetTagPages() {
    tagUi.pages = {};
}

function paginateTagSection(key, list, label) {
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / TAG_PAGE_SIZE));
    const page = Math.max(1, Math.min(totalPages, Number(tagUi.pages[key]) || 1));
    tagUi.pages[key] = page;
    const start = (page - 1) * TAG_PAGE_SIZE;
    const slice = list.slice(start, start + TAG_PAGE_SIZE);
    const pager = paginationBar({
        page,
        totalPages,
        total,
        summary: total > TAG_PAGE_SIZE ? `${start + 1}–${Math.min(total, start + slice.length)} of ${total}` : "",
        attr: `data-tag-page-${key}`,
        label,
    });
    return { slice, pager };
}

function tagChip(tagName, count = null, extra = "") {
    return html`<button type="button" class="nb chip" data-tag-open="${tagName}">#${tagName}${count != null ? html` <span class="meta">${count}</span>` : ""}${extra ? html` <span class="meta">· ${extra}</span>` : ""}</button>`;
}

function tagHeader(detail) {
    const b = detail.breakdown;
    const metaParts = [
        b.library ? `${b.library} library` : "",
        b.knowledge ? `${b.knowledge} ${b.knowledge === 1 ? "note" : "notes"}` : "",
        b.moods ? `${b.moods} ${b.moods === 1 ? "check-in" : "check-ins"}` : "",
        b.picks ? `${b.picks} ${b.picks === 1 ? "pick" : "picks"}` : "",
        b.plan ? `${b.plan} in Plan` : "",
        b.experiments ? `${b.experiments} ${b.experiments === 1 ? "experiment" : "experiments"}` : "",
    ].filter(Boolean);
    const filterTabs = [
        ["all", "All"],
        b.library ? ["library", `Library (${b.library})`] : null,
        b.knowledge ? ["knowledge", `Notes (${b.knowledge})`] : null,
        b.plan ? ["plan", `Plan (${b.plan})`] : null,
        b.moods ? ["moods", `Moods (${b.moods})`] : null,
        b.picks ? ["picks", `Picks (${b.picks})`] : null,
        b.experiments ? ["experiments", `Experiments (${b.experiments})`] : null,
    ].filter(Boolean);
    return html`
      <div class="los-card los-section-header" style="min-width:0;max-width:100%">
        <div class="los-sh-top" style="flex-wrap:wrap;gap:6px">
          <button type="button" class="btn-ghost" data-tag-back="1" aria-label="Back">← Back</button>
          <span class="los-badge los-badge-active">${detail.totalCount} tagged${detail.relatedCount ? ` · ${detail.relatedCount} related` : ""}</span>
        </div>
        <h2 class="los-sh-title has-icon" style="min-width:0;overflow-wrap:anywhere">${discoverIcon("tag", "los-icon-badge")}<span>${detail.label || "Tags"}</span></h2>
        ${metaParts.length ? html`<p class="meta" style="margin:0">${metaParts.join(" · ")}</p>` : html`<p class="meta" style="margin:0">System-wide tag view across Library, Notes, Plan, Moods, Picks &amp; Experiments.</p>`}
        ${filterTabs.length > 2 ? html`
          <div class="row wrap" role="group" aria-label="Filter tag contents" style="gap:6px;margin-top:4px">
            ${filterTabs.map(([id, lbl]) => html`<button type="button" class="nb chip" data-tag-filter="${id}" aria-pressed="${String(tagUi.filter === id)}">${lbl}</button>`)}
          </div>` : ""}
      </div>`;
}

function librarySection(items) {
    if (!items.length) { return ""; }
    const paged = paginateTagSection("library", items, "Tagged library pagination");
    return html`
      <section class="los-card pd-card" aria-label="Tagged Library items">
        <span class="meta" style="display:block;margin-bottom:8px"><b>Library</b> (${items.length})</span>
        <ul class="los-list" style="margin:0">
          ${paged.slice.map(it => html`
            <li class="los-list-item mh" style="flex-wrap:wrap;gap:6px">
              <button type="button" class="btn-ghost pd-link-btn" data-disc-detail="${it.id}">
                ${discoverIcon(it.type)}<b>${it.title}</b>
                <span class="meta">· ${catalogTypeMeta(it.type).singular}${it.creator ? ` · ${it.creator}` : ""}${it.progress ? ` · ${it.progress}` : ""}</span> →
              </button>
              <span class="los-badge${it.status === "ongoing" ? " los-badge-active" : ""}">${it.status}</span>
            </li>`)}
        </ul>${paged.pager}
      </section>`;
}

function knowledgeSection(items) {
    if (!items.length) { return ""; }
    const paged = paginateTagSection("knowledge", items, "Tagged notes pagination");
    return html`
      <section class="los-card pd-card" aria-label="Tagged Knowledge Bank notes">
        <span class="meta" style="display:block;margin-bottom:8px"><b>Knowledge Bank</b> (${items.length})</span>
        <ul class="los-list" style="margin:0">
          ${paged.slice.map(k => html`
            <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:4px">
              <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                <b class="grow">${k.title || "Untitled note"}</b>
                <span class="los-badge">${k.appliedAt ? "Applied" : (k.type || "Note")}</span>
              </div>
              ${k.summary ? html`<p class="meta" style="margin:0;overflow-wrap:anywhere">${k.summary}</p>` : ""}
              ${Array.isArray(k.tags) && k.tags.length ? html`
                <div class="disc-tags">${k.tags.slice(0, 5).map(t => tagChip(normalizeTag(t)))}</div>` : ""}
            </li>`)}
        </ul>${paged.pager}
      </section>`;
}

function planRow(kind, id, title, metaText, explicit) {
    return html`
      <li class="los-list-item mh" style="flex-wrap:wrap;gap:6px">
        <button type="button" class="btn-ghost pd-link-btn" data-tag-open-plan="${kind}" data-tag-plan-id="${id}">
          ${planIcon(kind)}<b>${title}</b>
          ${metaText ? html` <span class="meta">· ${metaText}</span>` : ""} →
        </button>
        <span class="los-badge">${explicit ? "tagged" : "related"}</span>
      </li>`;
}

function planSection(detail) {
    const rows = [
        ...detail.relatedHabits.map(({ item, explicit }) => planRow("hab", item.id, item.name || item.title || "Habit", item.cat || "Habit", explicit)),
        ...detail.relatedGoals.map(({ item, explicit }) => planRow("goals", item.id, item.name || "Goal", item.status || "Goal", explicit)),
        ...detail.relatedTasks.map(({ item, explicit }) => planRow("tasks", item.id, item.title || "Task", item.status || "Task", explicit)),
        ...detail.relatedPromises.map(({ item, explicit }) => planRow("promises", item.id, item.title || "Promise", item.status || "Promise", explicit)),
    ];
    if (!rows.length) { return ""; }
    const paged = paginateTagSection("plan", rows, "Tagged plan pagination");
    return html`
      <section class="los-card pd-card" aria-label="Related items in Plan">
        <span class="meta" style="display:block;margin-bottom:8px"><b>Plan</b> (${rows.length})</span>
        <ul class="los-list" style="margin:0">${paged.slice}</ul>${paged.pager}
      </section>`;
}

function moodsSection(detail) {
    if (!detail.moods.length) { return ""; }
    const paged = paginateTagSection("moods", detail.moods, "Tagged mood check-ins pagination");
    return html`
      <section class="los-card pd-card" aria-label="Tagged mood check-ins">
        <div class="los-plan-card-head" style="margin-bottom:8px">
          <span class="meta"><b>Mood &amp; Energy check-ins</b> (${detail.moods.length})</span>
          <span class="meta">${detail.avgMood != null ? `Avg mood ${detail.avgMood}/5` : ""}${detail.avgEnergy != null ? ` · Energy ${detail.avgEnergy}/5` : ""}</span>
        </div>
        <ul class="los-list" style="margin:0">
          ${paged.slice.map(m => html`
            <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:2px">
              <div class="row wrap" style="gap:6px;align-items:center">
                ${m.date ? html`<button type="button" class="btn-ghost pd-link-btn" data-feeling-detail="${m.date}"><b class="meta mp-tabular">${formatDate(m.date)}</b> →</button>` : html`<b class="meta mp-tabular">Check-in</b>`}
                <span class="los-badge">Mood ${m.mood}/5</span>
                <span class="los-badge">Energy ${m.energy}/5</span>
              </div>
              ${typeof m.note === "string" && m.note ? html`<p class="meta" style="margin:0;overflow-wrap:anywhere">${m.note}</p>` : ""}
            </li>`)}
        </ul>${paged.pager}
      </section>`;
}

function picksSection(items) {
    if (!items.length) { return ""; }
    const paged = paginateTagSection("picks", items, "Tagged picks pagination");
    return html`
      <section class="los-card pd-card" aria-label="Curated picks with this tag">
        <span class="meta" style="display:block;margin-bottom:8px"><b>Curated Picks</b> (${items.length})</span>
        <ul class="los-list" style="margin:0">
          ${paged.slice.map(r => html`
            <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:4px">
              <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                <b class="grow">${r.title}</b>
                ${r.creatorOrType ? html`<span class="los-badge">${r.creatorOrType}</span>` : ""}
              </div>
              ${r.summary ? html`<p class="meta" style="margin:0;overflow-wrap:anywhere">${r.summary}</p>` : ""}
            </li>`)}
        </ul>${paged.pager}
      </section>`;
}

function experimentsSection(items) {
    if (!items.length) { return ""; }
    const paged = paginateTagSection("experiments", items, "Tagged experiments pagination");
    return html`
      <section class="los-card pd-card" aria-label="Experiments mentioning this tag">
        <span class="meta" style="display:block;margin-bottom:8px"><b>Experiments</b> (${items.length})</span>
        <ul class="los-list" style="margin:0">
          ${paged.slice.map(e => html`
            <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:2px">
              <b>${e.question || e.idea || "Experiment"}</b>
              ${e.learning ? html`<span class="meta">${e.learning}</span>` : ""}
            </li>`)}
        </ul>${paged.pager}
      </section>`;
}

function sidebarCards(detail) {
    const b = detail.breakdown;
    const breakdownRows = [
        ["Library items", b.library],
        ["Knowledge Bank notes", b.knowledge],
        ["Mood check-ins", b.moods],
        ["Curated picks", b.picks],
        ["Plan matches", b.plan],
        ["Experiments", b.experiments],
    ].filter(([, count]) => count > 0);
    return html`
      <aside class="pd-side">
        ${breakdownRows.length ? html`
          <section class="los-card pd-card" aria-label="Tag breakdown by area">
            <span class="meta" style="display:block;margin-bottom:8px"><b>Across the app</b></span>
            <ul class="los-list" style="margin:0">
              ${breakdownRows.map(([label, count]) => html`
                <li class="los-list-item mh">
                  <span class="meta">${label}</span>
                  <b class="mp-tabular">${count}</b>
                </li>`)}
            </ul>
          </section>` : ""}
        ${detail.coOccurringTags.length ? html`
          <section class="los-card pd-card" aria-label="Co-occurring tags">
            <span class="meta" style="display:block;margin-bottom:8px"><b>Often tagged together</b></span>
            <div class="disc-tags">
              ${detail.coOccurringTags.map(c => tagChip(c.tag, c.count))}
            </div>
          </section>` : ""}
        ${detail.similarTags.length ? html`
          <section class="los-card pd-card" aria-label="Similar tags">
            <span class="meta" style="display:block;margin-bottom:8px"><b>Similar tags</b></span>
            <div class="disc-tags">
              ${detail.similarTags.map(s => tagChip(s.tag, s.count, s.reason))}
            </div>
          </section>` : ""}
        ${detail.allTags.length ? html`
          <section class="los-card pd-card" aria-label="Browse all system tags">
            <span class="meta" style="display:block;margin-bottom:8px"><b>All tags</b> (${detail.allTags.length})</span>
            <div class="disc-tags">
              ${detail.allTags.map(t => tagChip(t.tag, t.count))}
            </div>
          </section>` : ""}
      </aside>`;
}

export function tagDetailView(rawTag) {
    const detail = buildTagDetail(state, rawTag);
    const f = tagUi.filter;
    const show = key => f === "all" || f === key;
    const sections = [
        show("library") ? librarySection(detail.library) : "",
        show("knowledge") ? knowledgeSection(detail.knowledge) : "",
        show("plan") ? planSection(detail) : "",
        show("moods") ? moodsSection(detail) : "",
        show("picks") ? picksSection(detail.picks) : "",
        show("experiments") ? experimentsSection(detail.relatedExperiments) : "",
    ].filter(Boolean);

    return html`
      <div class="los-section-header">
        ${tagHeader(detail)}
        <div class="pd-grid">
          <div class="pd-main">
            ${sections.length ? sections : html`
              <section class="los-card pd-card">
                <p class="empty" style="margin:0">No items matched <b>${detail.label || "this tag"}</b> yet. Add this tag to a Library item, note, or check-in to collect everything here.</p>
              </section>`}
          </div>
          ${sidebarCards(detail)}
        </div>
      </div>`;
}

onAction("data-tag-open", el => {
    const tag = normalizeTag(el.dataset.tagOpen || "");
    if (!tag) { return; }
    if (!ui.tagDetail) {
        ui.tagReturn = {
            view: ui.view,
            discoverDetailId: ui.discoverDetailId || "",
        };
    }
    tagUi.filter = "all";
    resetTagPages();
    ui.tagDetail = tag;
    ui.discoverDetailId = "";
    ui.exploreHome = false;
    navigateTo("discover", { push: true });
});

onAction("data-tag-back", () => {
    const ret = ui.tagReturn || null;
    ui.tagDetail = "";
    ui.tagReturn = null;
    tagUi.filter = "all";
    resetTagPages();
    if (ret?.discoverDetailId) {
        ui.discoverDetailId = ret.discoverDetailId;
        navigateTo("discover");
    } else if (ret?.view) {
        navigateTo(ret.view);
    } else {
        navigateTo(ui.view);
    }
});

onAction("data-tag-filter", el => {
    tagUi.filter = el.dataset.tagFilter || "all";
    resetTagPages();
    render();
});

for (const key of ["library", "knowledge", "plan", "moods", "picks", "experiments"]) {
    const attr = `data-tag-page-${key}`;
    onAction(attr, el => {
        const next = Number(el.getAttribute(attr));
        if (Number.isFinite(next) && next >= 1) {
            tagUi.pages[key] = Math.floor(next);
            render();
        }
    });
}

onAction("data-tag-open-plan", el => {
    const tab = el.dataset.tagOpenPlan || "hab";
    const id = el.dataset.tagPlanId || "";
    if (!id) { return; }
    ui.tagDetail = "";
    ui.tagReturn = null;
    ui.planTab = tab;
    ui.planDetail = { tab, id };
    ui.exploreHome = false;
    navigateTo("plan", { push: true });
});
