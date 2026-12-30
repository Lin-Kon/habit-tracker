/* settings-discover-commands.js: Discover unified library catalog, Home palace shelf
   management, presets, caps, and custom SVG template commands.
   Re-exported by settings-commands.js for backward compatibility. */

import { state } from "#domain/state.js";
import {
    ALLOWED_MAX_CATALOG_PER_TYPE,
    ALLOWED_MAX_SHELVES,
    ALLOWED_MAX_ZONES_PER_PALACE,
    createPalace,
    getPalaceTemplate,
} from "#domain/memory-palace.js";
import {
    CATALOG_STATUSES,
    buildDiscoverCatalogEntry,
    normalizeCatalogItem,
    normalizeDiscoverCatalog,
    normalizeHistoryEntry,
} from "#domain/discover-catalog.js";
import { makeSampleDiscoverCatalog } from "#domain/sample/discover-sample.js";
import { selectGoals } from "#domain/selectors.js";
import { TODAY } from "#domain/time-math.js";
import { commit } from "./commit.js";

export function getPalaceZoneCap() {
    const raw = state.settings?.palacePrefs?.maxZonesPerPalace;
    const parsed = raw === undefined ? 12 : Number(raw);
    return ALLOWED_MAX_ZONES_PER_PALACE.includes(parsed) ? parsed : 12;
}

export function getDiscoverShelfCap() {
    const raw = state.settings?.palacePrefs?.maxShelves;
    const parsed = raw === undefined ? 10 : Number(raw);
    return ALLOWED_MAX_SHELVES.includes(parsed) ? parsed : 10;
}

export function getDiscoverTypeCap(typeId) {
    const key = String(typeId || "").trim();
    const raw = state.settings?.discoverTypeCaps?.[key];
    const parsed = raw === undefined ? 0 : Number(raw);
    return ALLOWED_MAX_CATALOG_PER_TYPE.includes(parsed) ? parsed : 0;
}

export function setDiscoverTypeCap(typeId, value) {
    const key = String(typeId || "").trim();
    if (!key) { return { ok: false }; }
    const parsed = Number(value);
    const nextMax = ALLOWED_MAX_CATALOG_PER_TYPE.includes(parsed) ? parsed : 0;
    const cur = state.settings.discoverTypeCaps && typeof state.settings.discoverTypeCaps === "object"
        ? state.settings.discoverTypeCaps
        : {};
    state.settings.discoverTypeCaps = { ...cur, [key]: nextMax };
    commit();
    return { ok: true, value: nextMax };
}

/* ---- custom Memory Palace SVG templates */
export function addCustomSvgTemplate(template) {
    if (!template || typeof template !== "object" || !template.id) {
        return { ok: false, error: "Invalid custom SVG template." };
    }
    const existing = Array.isArray(state.settings.customSvgTemplates) ? state.settings.customSvgTemplates : [];
    state.settings.customSvgTemplates = [template, ...existing.filter(t => t && t.id !== template.id)];
    commit();
    return { ok: true, template };
}

export function removeCustomSvgTemplate(id) {
    const cleanId = String(id || "").trim();
    if (!cleanId) {
        return { ok: false, error: "Template id is required." };
    }
    const existing = Array.isArray(state.settings.customSvgTemplates) ? state.settings.customSvgTemplates : [];
    state.settings.customSvgTemplates = existing.filter(t => t && t.id !== cleanId);
    commit();
    return { ok: true };
}

/* ---- Discover unified library catalog (Admin dev seeder & habit links) */
const VALID_CATALOG_STATUS = new Set(CATALOG_STATUSES.map(s => s.id));

export function addDiscoverCatalogItem(input = {}) {
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    const ids = new Set(cur.map(it => it.id));
    const res = buildDiscoverCatalogEntry(input, ids);
    if (!res.ok) { return res; }
    const typeCap = getDiscoverTypeCap(res.item.type);
    const typeCount = cur.filter(it => it.type === res.item.type).length;
    if (typeCap > 0 && typeCount >= typeCap) {
        return { ok: false, error: `Category limit reached (${typeCount}/${typeCap} ${res.item.type}s). Remove one or raise the cap in Admin Console.` };
    }
    state.settings.discoverCatalog = [res.item, ...cur];
    commit();
    return { ok: true, item: res.item };
}

export function updateDiscoverCatalogItem(id, patch = {}) {
    const cleanId = String(id || "").trim();
    if (!cleanId) { return { ok: false, error: "Item id is required." }; }
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    let found = false;
    state.settings.discoverCatalog = cur.map(it => {
        if (it.id !== cleanId) { return it; }
        found = true;
        return normalizeCatalogItem({
            ...it,
            type: patch.type !== undefined ? patch.type : it.type,
            title: patch.title !== undefined ? patch.title : it.title,
            creator: patch.creator !== undefined ? patch.creator : it.creator,
            summary: patch.summary !== undefined ? patch.summary : it.summary,
            tags: patch.tags !== undefined ? patch.tags : it.tags,
            status: VALID_CATALOG_STATUS.has(patch.status) ? patch.status : it.status,
            progress: patch.progress !== undefined ? patch.progress : it.progress,
            linkedHabitId: patch.linkedHabitId !== undefined ? patch.linkedHabitId : it.linkedHabitId,
            linkedGoalId: patch.linkedGoalId !== undefined ? patch.linkedGoalId : it.linkedGoalId,
            url: patch.url !== undefined ? patch.url : it.url,
            thumbnailUrl: patch.thumbnailUrl !== undefined ? patch.thumbnailUrl : it.thumbnailUrl,
            videoId: patch.videoId !== undefined ? patch.videoId : it.videoId,
            year: patch.year !== undefined ? patch.year : it.year,
            siteName: patch.siteName !== undefined ? patch.siteName : it.siteName,
            rating: patch.rating !== undefined ? patch.rating : it.rating,
            notes: patch.notes !== undefined ? patch.notes : it.notes,
            history: patch.history !== undefined ? patch.history : it.history,
        }) || it;
    });
    if (!found) { return { ok: false, error: "Catalog item not found." }; }
    commit();
    return { ok: true };
}

export function addDiscoverCatalogHistory(id, entryInput = {}) {
    const cleanId = String(id || "").trim();
    if (!cleanId) { return { ok: false, error: "Item id is required." }; }
    const entry = normalizeHistoryEntry({
        date: entryInput.date || TODAY(),
        note: entryInput.note || "",
        progress: entryInput.progress || "",
        id: `hist_${Math.random().toString(36).slice(2, 9)}`,
    });
    if (!entry) { return { ok: false, error: "Add a note or progress milestone." }; }
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    let found = false;
    state.settings.discoverCatalog = cur.map(it => {
        if (it.id !== cleanId) { return it; }
        found = true;
        const nextHistory = [entry, ...(Array.isArray(it.history) ? it.history : [])].slice(0, 100);
        return normalizeCatalogItem({
            ...it,
            progress: entry.progress || it.progress,
            history: nextHistory,
        }) || it;
    });
    if (!found) { return { ok: false, error: "Catalog item not found." }; }
    commit();
    return { ok: true, entry };
}

export function removeDiscoverCatalogHistory(id, entryId) {
    const cleanId = String(id || "").trim();
    const cleanEntryId = String(entryId || "").trim();
    if (!cleanId || !cleanEntryId) { return { ok: false, error: "Item and entry ids are required." }; }
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    let found = false;
    state.settings.discoverCatalog = cur.map(it => {
        if (it.id !== cleanId) { return it; }
        found = true;
        const nextHistory = (Array.isArray(it.history) ? it.history : []).filter(e => e.id !== cleanEntryId);
        return normalizeCatalogItem({ ...it, history: nextHistory }) || it;
    });
    if (!found) { return { ok: false, error: "Catalog item not found." }; }
    commit();
    return { ok: true };
}

function syncLegacyShelfItemIds(shelves) {
    const seen = new Set();
    const out = [];
    for (const s of shelves) {
        for (const id of (s.itemIds || [])) {
            if (id && !seen.has(id)) {
                seen.add(id);
                out.push(id);
            }
        }
    }
    state.settings.discoverShelfItemIds = out;
}

export function removeDiscoverCatalogItem(id) {
    const cleanId = String(id || "").trim();
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    state.settings.discoverCatalog = cur.filter(it => it.id !== cleanId);
    if (Array.isArray(state.settings.discoverShelves)) {
        const nextShelves = state.settings.discoverShelves.map(s => (
            s && Array.isArray(s.itemIds)
                ? { ...s, itemIds: s.itemIds.filter(x => x !== cleanId) }
                : s
        ));
        state.settings.discoverShelves = nextShelves;
        syncLegacyShelfItemIds(nextShelves);
    } else if (Array.isArray(state.settings.discoverShelfItemIds)) {
        state.settings.discoverShelfItemIds = state.settings.discoverShelfItemIds.filter(x => x !== cleanId);
    }
    commit();
    return { ok: true };
}

export function moveDiscoverCatalogItem(fromId, toId) {
    const srcId = String(fromId || "").trim();
    const dstId = String(toId || "").trim();
    if (!srcId || !dstId || srcId === dstId) { return { ok: false }; }
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    const fromIdx = cur.findIndex(it => it.id === srcId);
    const toIdx = cur.findIndex(it => it.id === dstId);
    if (fromIdx < 0 || toIdx < 0) { return { ok: false }; }
    const next = [...cur];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    state.settings.discoverCatalog = next;
    commit();
    return { ok: true };
}

function normalizeShelfPresets(raw) {
    if (!Array.isArray(raw)) { return []; }
    return raw
        .filter(p => p && typeof p === "object" && String(p.name || "").trim())
        .map(p => ({
            id: String(p.id || `preset_${Math.random().toString(36).slice(2, 8)}`).trim(),
            name: String(p.name || "").trim().slice(0, 48),
            typeId: String(p.typeId || "book").trim(),
            orderedIds: Array.isArray(p.orderedIds) ? p.orderedIds.map(x => String(x || "").trim()).filter(Boolean) : [],
            sortMode: String(p.sortMode || "custom").trim(),
            updatedAt: String(p.updatedAt || new Date().toISOString()),
        }));
}

function defaultShelfZone(palace) {
    const rooms = Array.isArray(palace?.rooms) ? palace.rooms : [];
    const preferred = rooms.find(r => /shelf|book/i.test(String(r?.name || "")));
    return preferred || rooms[rooms.length - 1] || rooms[0] || null;
}

export function ensureDefaultHomePalace() {
    if (!Array.isArray(state.memoryPalaces)) { state.memoryPalaces = []; }
    const curPrefs = state.settings.palacePrefs || {
        showRoutePath: true,
        showLegend: true,
        showDiscoverShelf: true,
        useIllustratedBackdrop: true,
        recallScope: "all",
        layout: "grid",
        homePalaceId: null,
    };
    const existingHome = curPrefs.homePalaceId
        ? state.memoryPalaces.find(p => p && p.id === curPrefs.homePalaceId)
        : null;
    if (existingHome) { return existingHome; }
    if (state.memoryPalaces.length > 0) {
        const namedHome = state.memoryPalaces.find(p => /^home$/i.test(String(p?.name || "").trim())) || state.memoryPalaces[0];
        state.settings.palacePrefs = { ...curPrefs, homePalaceId: namedHome.id };
        commit();
        return namedHome;
    }
    const tpl = getPalaceTemplate("home", { style: "en" });
    const now = Date.now();
    const rooms = (tpl.starterZones || ["Entryway", "Study Desk", "Bookshelf Wall"]).map((zoneName, i) => ({
        id: `rm_home_${now}_${i}`,
        name: zoneName,
        color: ["indigo", "amber", "emerald"][i % 3],
        props: [{
            id: `prop_shelf_${now}_${i}`,
            kind: "bookshelf",
            label: `Shelf ${i + 1}`,
            variant: "classic",
            x: 140,
            y: 120,
        }],
        loci: [],
    }));
    const res = createPalace({
        name: "Home",
        theme: "home",
        subtitle: "Default home palace for your shelves and daily anchors",
        rooms,
    });
    if (!res?.ok || !res.palace) { return null; }
    state.memoryPalaces.push(res.palace);
    state.settings.palacePrefs = { ...curPrefs, homePalaceId: res.palace.id };
    commit();
    return res.palace;
}

export function normalizeDiscoverShelves(raw, legacyIds = [], homePalace = null) {
    const cleanLegacy = Array.isArray(legacyIds)
        ? [...new Set(legacyIds.map(x => String(x || "").trim()).filter(Boolean))]
        : [];
    const fallbackZone = defaultShelfZone(homePalace);
    const list = Array.isArray(raw)
        ? raw
            .filter(s => s && typeof s === "object" && String(s.id || "").trim())
            .map((s, idx) => {
                const num = Math.max(1, parseInt(s.number, 10) || idx + 1);
                const rawName = String(s.name || "").trim().slice(0, 40);
                return {
                    id: String(s.id).trim(),
                    number: num,
                    name: rawName || `Shelf ${num}`,
                    palaceId: String(s.palaceId || homePalace?.id || "").trim(),
                    zoneId: String(s.zoneId || fallbackZone?.id || "").trim(),
                    itemIds: Array.isArray(s.itemIds)
                        ? [...new Set(s.itemIds.map(x => String(x || "").trim()).filter(Boolean))]
                        : [],
                };
            })
        : [];
    if (!list.length) {
        return [{
            id: "shelf_default_1",
            number: 1,
            name: "Shelf 1",
            palaceId: String(homePalace?.id || "").trim(),
            zoneId: String(fallbackZone?.id || "").trim(),
            itemIds: cleanLegacy,
        }];
    }
    if (cleanLegacy.length && !list.some(s => s.itemIds.length > 0)) {
        list[0] = { ...list[0], itemIds: cleanLegacy };
    }
    return list;
}

function ensureShelvesState() {
    const home = ensureDefaultHomePalace();
    const shelves = normalizeDiscoverShelves(state.settings.discoverShelves, state.settings.discoverShelfItemIds, home);
    state.settings.discoverShelves = shelves;
    return { home, shelves };
}

export function createDiscoverShelf({ name = "", zoneId = "" } = {}) {
    const { home, shelves } = ensureShelvesState();
    const cap = getDiscoverShelfCap();
    if (cap > 0 && shelves.length >= cap) {
        return { ok: false, error: `Shelf limit reached (${shelves.length}/${cap}). Delete a shelf or raise the cap in Admin Console.` };
    }
    const maxNum = shelves.reduce((m, s) => Math.max(m, s.number || 0), 0);
    const number = maxNum + 1;
    const cleanName = String(name || "").trim().slice(0, 40) || `Shelf ${number}`;
    const fallbackZone = defaultShelfZone(home);
    const resolvedZoneId = String(zoneId || fallbackZone?.id || "").trim();
    const shelf = {
        id: `shelf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        number,
        name: cleanName,
        palaceId: String(home?.id || "").trim(),
        zoneId: resolvedZoneId,
        itemIds: [],
    };
    state.settings.discoverShelves = [...shelves, shelf];
    commit();
    return { ok: true, shelf };
}

export function renameDiscoverShelf(shelfId, name = "") {
    const { shelves } = ensureShelvesState();
    const id = String(shelfId || "").trim();
    const idx = shelves.findIndex(s => s.id === id);
    if (idx < 0) { return { ok: false, error: "Shelf not found." }; }
    const target = shelves[idx];
    const nextName = String(name || "").trim().slice(0, 40) || `Shelf ${target.number}`;
    const updated = { ...target, name: nextName };
    const next = [...shelves];
    next[idx] = updated;
    state.settings.discoverShelves = next;
    commit();
    return { ok: true, shelf: updated };
}

export function setDiscoverShelfZone(shelfId, zoneId = "") {
    const { shelves } = ensureShelvesState();
    const id = String(shelfId || "").trim();
    const idx = shelves.findIndex(s => s.id === id);
    if (idx < 0) { return { ok: false, error: "Shelf not found." }; }
    const next = [...shelves];
    next[idx] = { ...next[idx], zoneId: String(zoneId || "").trim() };
    state.settings.discoverShelves = next;
    commit();
    return { ok: true, shelf: next[idx] };
}

export function deleteDiscoverShelf(shelfId) {
    const { shelves } = ensureShelvesState();
    const id = String(shelfId || "").trim();
    if (shelves.length <= 1) {
        return { ok: false, error: "Keep at least one default shelf." };
    }
    const target = shelves.find(s => s.id === id);
    if (!target) { return { ok: false, error: "Shelf not found." }; }
    const remaining = shelves.filter(s => s.id !== id);
    if (target.itemIds.length && remaining.length) {
        remaining[0] = {
            ...remaining[0],
            itemIds: [...new Set([...remaining[0].itemIds, ...target.itemIds])],
        };
    }
    state.settings.discoverShelves = remaining;
    syncLegacyShelfItemIds(remaining);
    commit();
    return { ok: true, fallbackShelfId: remaining[0]?.id || "" };
}

export function moveDiscoverShelfItemToShelf(itemId, targetShelfId) {
    const cleanItem = String(itemId || "").trim();
    const cleanTarget = String(targetShelfId || "").trim();
    if (!cleanItem || !cleanTarget) { return { ok: false }; }
    const { shelves } = ensureShelvesState();
    const target = shelves.find(s => s.id === cleanTarget);
    if (!target) { return { ok: false, error: "Target shelf not found." }; }
    const next = shelves.map(s => {
        if (s.id === cleanTarget) {
            return { ...s, itemIds: [cleanItem, ...s.itemIds.filter(x => x !== cleanItem)] };
        }
        return { ...s, itemIds: s.itemIds.filter(x => x !== cleanItem) };
    });
    state.settings.discoverShelves = next;
    syncLegacyShelfItemIds(next);
    commit();
    return { ok: true, shelfName: target.name };
}

export function toggleDiscoverShelfItem(id, targetShelfId = "") {
    const cleanId = String(id || "").trim();
    if (!cleanId) { return { ok: false, onShelf: false }; }
    const { shelves } = ensureShelvesState();
    const explicitTarget = String(targetShelfId || "").trim();
    if (explicitTarget) {
        const idx = shelves.findIndex(s => s.id === explicitTarget);
        if (idx < 0) { return { ok: false, onShelf: false }; }
        const target = shelves[idx];
        const exists = target.itemIds.includes(cleanId);
        const next = [...shelves];
        next[idx] = {
            ...target,
            itemIds: exists ? target.itemIds.filter(x => x !== cleanId) : [cleanId, ...target.itemIds],
        };
        state.settings.discoverShelves = next;
        syncLegacyShelfItemIds(next);
        commit();
        return { ok: true, onShelf: !exists, shelfName: target.name };
    }
    const currentlyOnAny = shelves.some(s => s.itemIds.includes(cleanId));
    const defaultShelf = shelves[0];
    const next = currentlyOnAny
        ? shelves.map(s => ({ ...s, itemIds: s.itemIds.filter(x => x !== cleanId) }))
        : shelves.map((s, i) => (i === 0 ? { ...s, itemIds: [cleanId, ...s.itemIds.filter(x => x !== cleanId)] } : s));
    state.settings.discoverShelves = next;
    syncLegacyShelfItemIds(next);
    commit();
    return { ok: true, onShelf: !currentlyOnAny, shelfName: defaultShelf.name };
}

export function saveDiscoverShelfPreset(name, typeId, orderedIds = [], sortMode = "custom") {
    const cleanName = String(name || "").trim().slice(0, 48);
    const cleanType = String(typeId || "").trim();
    if (!cleanName) { return { ok: false, error: "Preset name is required." }; }
    if (!cleanType) { return { ok: false, error: "Pick a category shelf first." }; }
    const cleanIds = Array.isArray(orderedIds) ? [...new Set(orderedIds.map(x => String(x || "").trim()).filter(Boolean))] : [];
    const cur = normalizeShelfPresets(state.settings.discoverShelfPresets);
    const existingIdx = cur.findIndex(p => p.typeId === cleanType && p.name.toLowerCase() === cleanName.toLowerCase());
    const now = new Date().toISOString();
    let preset;
    let updated = false;
    if (existingIdx >= 0) {
        preset = { ...cur[existingIdx], name: cleanName, orderedIds: cleanIds, sortMode, updatedAt: now };
        cur[existingIdx] = preset;
        updated = true;
    } else {
        preset = {
            id: `preset_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            name: cleanName,
            typeId: cleanType,
            orderedIds: cleanIds,
            sortMode,
            updatedAt: now,
        };
        cur.push(preset);
    }
    state.settings.discoverShelfPresets = cur;
    commit();
    return { ok: true, preset, updated };
}

export function applyDiscoverShelfPreset(presetId) {
    const id = String(presetId || "").trim();
    const presets = normalizeShelfPresets(state.settings.discoverShelfPresets);
    const preset = presets.find(p => p.id === id);
    if (!preset) { return { ok: false, error: "Preset not found." }; }
    const catalog = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    const byId = new Map(catalog.map(it => [it.id, it]));
    const placed = new Set();
    const ordered = [];
    for (const itemId of preset.orderedIds) {
        const it = byId.get(itemId);
        if (it && !placed.has(itemId)) {
            ordered.push(it);
            placed.add(itemId);
        }
    }
    for (const it of catalog) {
        if (!placed.has(it.id)) {
            ordered.push(it);
        }
    }
    state.settings.discoverCatalog = ordered;
    commit();
    return { ok: true, preset };
}

export function deleteDiscoverShelfPreset(presetId) {
    const id = String(presetId || "").trim();
    const presets = normalizeShelfPresets(state.settings.discoverShelfPresets);
    state.settings.discoverShelfPresets = presets.filter(p => p.id !== id);
    commit();
    return { ok: true };
}

export function resetDiscoverCatalog() {
    const items = makeSampleDiscoverCatalog(state.habits || [], selectGoals(state));
    state.settings.discoverCatalog = items;
    commit();
    return { ok: true, count: items.length };
}

export function setDiscoverPref(key, value) {
    const cur = state.settings.discoverPrefs || { liveLookupEnabled: false, provider: "open-library-wikipedia", ogProxyUrl: "" };
    if (key === "liveLookupEnabled") {
        state.settings.discoverPrefs = { ...cur, liveLookupEnabled: Boolean(value) };
        commit();
        return { ok: true, state: state.settings.discoverPrefs };
    }
    if (key === "provider") {
        const next = value === "open-library-wikipedia" ? "open-library-wikipedia" : "offline-sample";
        state.settings.discoverPrefs = { ...cur, provider: next };
        commit();
        return { ok: true, state: state.settings.discoverPrefs };
    }
    if (key === "ogProxyUrl") {
        const raw = String(value || "").trim();
        if (!raw) {
            state.settings.discoverPrefs = { ...cur, ogProxyUrl: "" };
            commit();
            return { ok: true, state: state.settings.discoverPrefs };
        }
        try {
            const parsed = new URL(raw);
            if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
                return { ok: false, error: "Proxy URL must start with http:// or https://." };
            }
            const clean = parsed.href.replace(/\/+$/, "");
            state.settings.discoverPrefs = { ...cur, ogProxyUrl: clean };
            commit();
            return { ok: true, state: state.settings.discoverPrefs };
        } catch {
            return { ok: false, error: "Invalid proxy URL." };
        }
    }
    return { ok: false };
}
