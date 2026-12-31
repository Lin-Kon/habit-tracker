/* discover-bulk-commands.js: Batch-link and batch-create Discover catalog items
   in a single commit() so adding 50+ books to a Goal stays fast and atomic. */

import { state } from "#domain/state.js";
import {
    CATALOG_STATUSES,
    buildDiscoverCatalogEntry,
    normalizeCatalogItem,
    normalizeDiscoverCatalog,
} from "#domain/discover-catalog.js";
import { getDiscoverTypeCap } from "./settings-discover-commands.js";
import { commit } from "./commit.js";

const VALID_CATALOG_STATUS = new Set(CATALOG_STATUSES.map(s => s.id));

export function bulkLinkDiscoverCatalogToGoal(ids = [], goalId = "") {
    const idSet = new Set((Array.isArray(ids) ? ids : []).map(x => String(x || "").trim()).filter(Boolean));
    if (!idSet.size) { return { ok: false, error: "Select at least one item." }; }
    const cleanGoalId = String(goalId || "").trim();
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    let count = 0;
    state.settings.discoverCatalog = cur.map(it => {
        if (!idSet.has(it.id)) { return it; }
        count += 1;
        return normalizeCatalogItem({ ...it, linkedGoalId: cleanGoalId }) || it;
    });
    if (!count) { return { ok: false, error: "No matching catalog items found." }; }
    commit();
    return { ok: true, count };
}

export function bulkAddDiscoverCatalogItems(entries = [], { linkedGoalId = "", type = "book" } = {}) {
    const list = Array.isArray(entries) ? entries : [];
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    const ids = new Set(cur.map(it => it.id));
    const cleanGoalId = String(linkedGoalId || "").trim();
    const defaultType = String(type || "book").trim() || "book";
    const existingByKey = new Map();
    for (const it of cur) {
        const key = `${it.type}:${String(it.title || "").trim().toLowerCase()}`;
        if (!existingByKey.has(key)) { existingByKey.set(key, it); }
    }
    const created = [];
    const createdKeys = new Set();
    const linkedIds = new Set();
    let skipped = 0;
    for (const raw of list) {
        const input = typeof raw === "string" ? { title: raw } : (raw && typeof raw === "object" ? raw : null);
        const title = String(input?.title || "").trim();
        if (!title) { continue; }
        const itemType = String(input?.type || defaultType).trim() || "book";
        const key = `${itemType}:${title.toLowerCase()}`;
        if (createdKeys.has(key)) {
            skipped += 1;
            continue;
        }
        const existing = existingByKey.get(key);
        if (existing) {
            if (cleanGoalId && existing.linkedGoalId !== cleanGoalId) {
                linkedIds.add(existing.id);
            } else {
                skipped += 1;
            }
            continue;
        }
        const typeCap = getDiscoverTypeCap(itemType);
        const curCount = cur.filter(it => it.type === itemType).length + created.filter(it => it.type === itemType).length;
        if (typeCap > 0 && curCount >= typeCap) {
            skipped += 1;
            continue;
        }
        const res = buildDiscoverCatalogEntry({
            type: itemType,
            title,
            creator: String(input?.creator || "").trim(),
            status: VALID_CATALOG_STATUS.has(input?.status) ? input.status : "planned",
            linkedGoalId: input?.linkedGoalId !== undefined ? String(input.linkedGoalId || "").trim() : cleanGoalId,
        }, ids);
        if (!res.ok) {
            skipped += 1;
            continue;
        }
        ids.add(res.item.id);
        createdKeys.add(key);
        created.push(res.item);
    }
    const nextExisting = linkedIds.size
        ? cur.map(it => (linkedIds.has(it.id) ? (normalizeCatalogItem({ ...it, linkedGoalId: cleanGoalId }) || it) : it))
        : cur;
    if (!created.length && !linkedIds.size) {
        return { ok: false, error: skipped ? "No new items added (duplicates or category limit reached)." : "Enter at least one title." };
    }
    state.settings.discoverCatalog = [...created, ...nextExisting];
    commit();
    return { ok: true, added: created.length, linked: linkedIds.size, skipped };
}
