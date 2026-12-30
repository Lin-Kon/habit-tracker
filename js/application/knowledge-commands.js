import { state } from "#domain/state.js";
import {
    ALLOWED_MAX_PALACES,
    addLocus,
    addRoom,
    addRoomProp,
    bulkAddLoci,
    createPalace,
    deleteLociBulk,
    deleteLocus,
    deleteRoom,
    moveLoci,
    recordRecall,
    removeRoomProp,
    reorderLocus,
    resetLociProgress,
    restoreLocus,
    setLociSuspended,
    updateLocus,
    updatePalaceMeta,
    updateRoomProp,
} from "#domain/memory-palace.js";
import { importPalacePack } from "#domain/palace-share.js";
import { importTopicPack } from "#domain/knowledge-export.js";
import { recommendTechniques } from "#domain/techniques.js";
import {
    createKnowledgeItem,
    deriveAutoListIds,
    normalizePublishedDate,
    parseLinkMetadata,
    recordApplication,
    recordKnowledgeRecall,
} from "#domain/knowledge-bank.js";
import { applyGardenEvidence } from "./evidence-seam.js";
import { findRelevantKnowledge } from "#domain/knowledge-retrieval.js";
import { registerCommand } from "./dispatcher.js";
import { getVault } from "./ports.js";

/* knowledge-commands.js: application-layer commands for the Knowledge Bank, Memory Palace, and techniques.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

function isMasteredInPalace(link) {
    if (!link || !link.palaceId || !link.roomId || !link.locusId) { return false; }
    const palace = (state.memoryPalaces || []).find(p => p && p.id === link.palaceId);
    const room = (palace?.rooms || []).find(r => r && r.id === link.roomId);
    const locus = (room?.loci || []).find(l => l && l.id === link.locusId);
    return Boolean(locus && (locus.reps || 0) >= 3);
}

function syncLocusFromKnowledge(item) {
    const link = item?.palaceLink;
    if (!link || !link.palaceId || !link.roomId || !link.locusId) { return; }
    const pIdx = state.memoryPalaces.findIndex(p => p && p.id === link.palaceId);
    if (pIdx < 0) { return; }
    const palace = state.memoryPalaces[pIdx];
    const safeNotes = typeof item.notes === "string" ? item.notes : "";
    const nextFact = item.summary || safeNotes || item.title;
    const rooms = (palace.rooms || []).map(r => {
        if (r.id !== link.roomId) { return r; }
        return {
            ...r,
            loci: (r.loci || []).map(l => {
                if (l.id !== link.locusId) { return l; }
                return {
                    ...l,
                    ...(l.factCustomized ? {} : { fact: nextFact }),
                    knowledgeId: item.id,
                };
            }),
        };
    });
    state.memoryPalaces[pIdx] = { ...palace, rooms };
}

function detachLocusForKnowledge(link, { removeLocus = false } = {}) {
    if (!link || !link.palaceId || !link.roomId || !link.locusId) { return; }
    const pIdx = state.memoryPalaces.findIndex(p => p && p.id === link.palaceId);
    if (pIdx < 0) { return; }
    const palace = state.memoryPalaces[pIdx];
    const rooms = (palace.rooms || []).map(r => {
        if (r.id !== link.roomId) { return r; }
        const loci = removeLocus
            ? (r.loci || []).filter(l => l.id !== link.locusId)
            : (r.loci || []).map(l => l.id === link.locusId ? { ...l, knowledgeId: null } : l);
        return { ...r, loci };
    });
    state.memoryPalaces[pIdx] = { ...palace, rooms };
}

function detachKnowledgeLinksForLoci(locusIds) {
    if (!locusIds || !locusIds.size) { return; }
    state.knowledgeBank = (state.knowledgeBank || []).map(item => {
        if (!item?.palaceLink || !locusIds.has(item.palaceLink.locusId)) { return item; }
        const nextItem = { ...item, palaceLink: null, updatedAt: new Date().toISOString() };
        if (nextItem.autoListEnabled !== false) {
            nextItem.autoListIds = deriveAutoListIds(nextItem);
        }
        return nextItem;
    });
}

export function registerKnowledgeCommands() {
    registerCommand("knowledge/findRelevant", payload => {
        const activeGoalIds = new Set(
            (state.goals || [])
                .filter(g => g && !g.archived && g.status !== "done")
                .map(g => g.id)
        );
        return {
            ok: true,
            skipCommit: true,
            matches: findRelevantKnowledge(state.knowledgeBank, payload?.query, payload?.limit, {
                dismissedIds: payload?.dismissedIds,
                activeGoalIds: payload?.activeGoalIds ?? activeGoalIds,
            }),
        };
    });
    registerCommand("knowledge/create", (payload, ctx) => {
        const vault = getVault();
        const rawNotes = typeof payload?.notes === "string" ? payload.notes.trim() : "";
        const sealNotes = Boolean(rawNotes && vault.vaultOn());
        if (sealNotes && vault.vaultLocked()) {
            return { ok: false, error: "Unlock the Vault to save private knowledge notes." };
        }
        const res = createKnowledgeItem(sealNotes ? { ...payload, notes: "" } : payload);
        if (!res.ok) { return res; }
        state.knowledgeBank.push(res.item);
        if (sealNotes) {
            vault.fieldSet(res.item, "notes", vault.kbNoteKey(res.item), rawNotes);
        }
        ctx.emit("knowledge/created", res.item);
        return { ok: true, item: res.item };
    });
    registerCommand("knowledge/recordApplication", (payload, ctx) => {
        const idx = state.knowledgeBank.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Knowledge item not found." }; }
        const res = recordApplication(state.knowledgeBank[idx], payload?.note, undefined, {
            goalId: payload?.goalId,
            taskId: payload?.taskId,
        });
        state.knowledgeBank[idx] = res.item;
        applyGardenEvidence(ctx, { kind: "nutrients", amount: 1, reason: `Applied idea: ${res.item.title}`, sourceKind: "knowledge", sourceId: res.item.id, actionKind: "apply" });
        ctx.emit("knowledge/applied", res.item);
        return { ok: true, item: res.item, application: res.application };
    });
    registerCommand("knowledge/placeInPalace", (payload, ctx) => {
        const item = state.knowledgeBank.find(entry => entry && entry.id === payload?.id);
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (!item) { return { ok: false, error: "Knowledge item not found." }; }
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        if (item.palaceLink) {
            detachLocusForKnowledge(item.palaceLink, { removeLocus: false });
        }
        const res = addLocus(state.memoryPalaces[pIdx], payload.roomId, {
            anchor: payload.anchor || item.title,
            cue: payload.cue || item.summary,
            fact: item.summary || (typeof item.notes === "string" ? item.notes : "") || item.title,
            knowledgeId: item.id,
            today: payload.today,
        });
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        const nextItem = {
            ...item,
            palaceLink: { palaceId: payload.palaceId, roomId: payload.roomId, locusId: res.locus.id },
            updatedAt: new Date().toISOString(),
        };
        if (nextItem.autoListEnabled !== false) {
            nextItem.autoListIds = deriveAutoListIds(nextItem);
        }
        state.knowledgeBank = state.knowledgeBank.map(entry => entry.id === item.id ? nextItem : entry);
        ctx.emit("knowledge/placedInPalace", { item: nextItem, locus: res.locus });
        return { ok: true, item: nextItem, locus: res.locus };
    });
    registerCommand("knowledge/unplaceFromPalace", (payload, ctx) => {
        const idx = state.knowledgeBank.findIndex(entry => entry && entry.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Knowledge item not found." }; }
        const current = state.knowledgeBank[idx];
        const prevLink = current.palaceLink;
        if (prevLink) {
            detachLocusForKnowledge(prevLink, { removeLocus: Boolean(payload?.removeLocus) });
        }
        const nextItem = { ...current, palaceLink: null, updatedAt: new Date().toISOString() };
        if (nextItem.autoListEnabled !== false) {
            nextItem.autoListIds = deriveAutoListIds(nextItem);
        }
        state.knowledgeBank[idx] = nextItem;
        ctx.emit("knowledge/unplacedFromPalace", { item: nextItem, prevLink });
        return { ok: true, item: nextItem };
    });
    registerCommand("knowledge/update", (payload, ctx) => {
        const idx = state.knowledgeBank.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Knowledge item not found." }; }
        const current = state.knowledgeBank[idx];
        const title = String(payload?.title ?? current.title).trim();
        if (!title) { return { ok: false, error: "Knowledge item title is required." }; }
        const hasUrl = payload && Object.prototype.hasOwnProperty.call(payload, "url");
        const nextSource = String(payload?.source ?? current.source).trim();
        const linkMeta = hasUrl ? parseLinkMetadata(payload.url) : (payload?.source ? parseLinkMetadata(nextSource) : null);
        const tags = Array.isArray(payload?.tags)
            ? payload.tags.map(t => String(t).trim()).filter(Boolean)
            : current.tags;
        const relatedIds = Array.isArray(payload?.relatedIds)
            ? [...new Set(payload.relatedIds.map(v => String(v).trim()).filter(v => v && v !== current.id))]
            : (current.relatedIds || []);
        const listIds = Array.isArray(payload?.listIds)
            ? [...new Set(payload.listIds.map(v => String(v).trim()).filter(Boolean))]
            : (current.listIds || []);
        const goalId = payload && Object.prototype.hasOwnProperty.call(payload, "goalId")
            ? (payload.goalId || null)
            : (current.goalId || null);
        const taskId = payload && Object.prototype.hasOwnProperty.call(payload, "taskId")
            ? (payload.taskId || null)
            : (current.taskId || null);
        const autoListEnabled = payload && Object.prototype.hasOwnProperty.call(payload, "autoListEnabled")
            ? Boolean(payload.autoListEnabled)
            : current.autoListEnabled !== false;
        const vault = getVault();
        const hasNotesPatch = Boolean(payload && Object.prototype.hasOwnProperty.call(payload, "notes"));
        if (hasNotesPatch && vault.vaultLocked()) {
            return { ok: false, error: "Unlock the Vault to edit private knowledge notes." };
        }
        const currentNotes = typeof current.notes === "string" ? current.notes : "";
        const nextPlainNotes = hasNotesPatch ? String(payload.notes ?? "").trim() : currentNotes;
        const sealNotes = hasNotesPatch && vault.vaultOn();
        const nextItem = {
            ...current,
            kind: payload?.kind || current.kind || (linkMeta || current.url ? "link" : "idea"),
            title,
            summary: String(payload?.summary ?? current.summary).trim(),
            notes: sealNotes ? current.notes : (hasNotesPatch ? nextPlainNotes : current.notes),
            source: nextSource,
            url: hasUrl ? (linkMeta ? linkMeta.url : null) : (linkMeta ? linkMeta.url : (current.url || null)),
            domain: hasUrl ? (linkMeta ? linkMeta.domain : null) : (linkMeta ? linkMeta.domain : (current.domain || null)),
            platform: payload?.platform
                ? String(payload.platform).trim().toLowerCase()
                : (hasUrl ? (linkMeta ? linkMeta.platform : null) : (linkMeta ? linkMeta.platform : (current.platform || null))),
            publishedAt: payload && Object.prototype.hasOwnProperty.call(payload, "publishedAt")
                ? normalizePublishedDate(payload.publishedAt)
                : (current.publishedAt || null),
            visibility: payload?.visibility === "shareable" ? "shareable" : (payload?.visibility === "private" ? "private" : (current.visibility || "private")),
            tags,
            relatedIds,
            listIds,
            autoListEnabled,
            goalId,
            taskId,
            updatedAt: new Date().toISOString(),
        };
        if (autoListEnabled) {
            nextItem.autoListIds = deriveAutoListIds(nextItem, { mastered: isMasteredInPalace(nextItem.palaceLink) });
        } else if (payload && Object.prototype.hasOwnProperty.call(payload, "autoListIds") && Array.isArray(payload.autoListIds)) {
            nextItem.autoListIds = [...new Set(payload.autoListIds.map(v => String(v || "").trim()).filter(Boolean))];
        }
        state.knowledgeBank[idx] = nextItem;
        if (sealNotes) {
            vault.fieldSet(nextItem, "notes", vault.kbNoteKey(nextItem), nextPlainNotes);
        }
        syncLocusFromKnowledge(nextItem);
        ctx.emit("knowledge/updated", nextItem);
        return { ok: true, item: nextItem };
    });
    registerCommand("knowledge/delete", (payload, ctx) => {
        const idx = state.knowledgeBank.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Knowledge item not found." }; }
        const [item] = state.knowledgeBank.splice(idx, 1);
        if (item.palaceLink) {
            detachLocusForKnowledge(item.palaceLink, { removeLocus: Boolean(payload?.removeLocus) });
        }
        state.knowledgeBank = state.knowledgeBank.map(entry => {
            if (!entry || !Array.isArray(entry.relatedIds) || !entry.relatedIds.includes(item.id)) { return entry; }
            return { ...entry, relatedIds: entry.relatedIds.filter(refId => refId !== item.id) };
        });
        ctx.emit("knowledge/deleted", item);
        return { ok: true, item };
    });
    registerCommand("knowledge/importPack", (payload, ctx) => {
        const res = importTopicPack(payload?.rawPack, {
            existingItems: state.knowledgeBank,
            now: payload?.now,
        });
        if (!res.ok) { return res; }
        state.knowledgeBank.push(...res.items);
        ctx.emit("knowledge/packImported", { topic: res.topic, count: res.items.length, skippedDuplicates: res.skippedDuplicates });
        return res;
    });
    const checkPalaceCap = () => {
        const raw = Number(state.settings?.palacePrefs?.maxPalaces);
        const max = ALLOWED_MAX_PALACES.includes(raw) ? raw : ALLOWED_MAX_PALACES[0];
        const count = (state.memoryPalaces || []).length;
        if (count >= max) {
            return { ok: false, error: `Palace limit reached (${count}/${max}). Delete a palace or raise the cap in Admin Console.` };
        }
        return null;
    };
    registerCommand("palace/create", (payload, ctx) => {
        const capErr = checkPalaceCap();
        if (capErr) { return capErr; }
        const res = createPalace(payload);
        if (!res.ok) { return res; }
        state.memoryPalaces.push(res.palace);
        ctx.emit("palace/created", res.palace);
        return { ok: true, palace: res.palace };
    });
    registerCommand("palace/addRoom", (payload, ctx) => {
        const idx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (idx < 0) { return { ok: false, error: "Palace not found." }; }
        const rawCap = state.settings?.palacePrefs?.maxZonesPerPalace;
        const zoneCap = rawCap === undefined ? 12 : Number(rawCap);
        const curCount = (state.memoryPalaces[idx].rooms || []).length;
        if (zoneCap > 0 && curCount >= zoneCap) {
            return { ok: false, error: `Zone limit reached (${curCount}/${zoneCap}). Delete a zone or raise the cap in Admin Console.` };
        }
        const res = addRoom(state.memoryPalaces[idx], payload);
        if (!res.ok) { return res; }
        state.memoryPalaces[idx] = res.palace;
        ctx.emit("palace/roomAdded", { palaceId: payload.palaceId, room: res.room });
        return { ok: true, room: res.room };
    });
    registerCommand("palace/setRoomColor", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const palace = state.memoryPalaces[pIdx];
        const color = String(payload?.color || "indigo").trim();
        let updated = false;
        const rooms = (palace.rooms || []).map(r => {
            if (r.id !== payload?.roomId) { return r; }
            updated = true;
            return { ...r, color };
        });
        if (!updated) { return { ok: false, error: "Room not found." }; }
        state.memoryPalaces[pIdx] = { ...palace, rooms };
        ctx.emit("palace/roomColorUpdated", { palaceId: payload.palaceId, roomId: payload.roomId, color });
        return { ok: true, color };
    });
    registerCommand("palace/addLocus", (payload, ctx) => {
        const idx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (idx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = addLocus(state.memoryPalaces[idx], payload.roomId, payload);
        if (!res.ok) { return res; }
        state.memoryPalaces[idx] = res.palace;
        ctx.emit("palace/locusAdded", { palaceId: payload.palaceId, roomId: payload.roomId, locus: res.locus });
        return { ok: true, locus: res.locus };
    });
    registerCommand("palace/recall", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const palace = state.memoryPalaces[pIdx];
        let previousLocus = null;
        let updatedLocus = null;
        const rooms = (palace.rooms || []).map(r => {
            if (r.id !== payload.roomId) { return r; }
            return {
                ...r,
                loci: (r.loci || []).map(l => {
                    if (l.id !== payload.locusId) { return l; }
                    previousLocus = { ...l };
                    updatedLocus = recordRecall(l, payload.quality, payload.today);
                    return updatedLocus;
                }),
            };
        });
        if (!updatedLocus) { return { ok: false, error: "Locus not found." }; }
        state.memoryPalaces[pIdx] = { ...palace, rooms };
        if (updatedLocus.knowledgeId) {
            const kIdx = state.knowledgeBank.findIndex(entry => entry && entry.id === updatedLocus.knowledgeId);
            if (kIdx >= 0) {
                const syncRes = recordKnowledgeRecall(
                    state.knowledgeBank[kIdx],
                    payload.quality,
                    undefined,
                    { mastered: (updatedLocus.reps || 0) >= 3 }
                );
                if (syncRes.ok) {
                    state.knowledgeBank[kIdx] = syncRes.item;
                }
            }
        }
        const q = Math.round(Number(payload.quality) || 0);
        const justMastered = (updatedLocus.reps || 0) === 3 && q >= 3;
        const care = justMastered
            ? { kind: "nutrients", amount: 2, reason: `Mastered "${updatedLocus.anchor}" in Memory Palace`, note: "Garden nourished (+2 nutrients) — pin mastered!" }
            : q < 3
                ? { kind: "roots", amount: 1, reason: `Showed up for a hard recall on "${updatedLocus.anchor}"`, note: "Roots deepened (+1) — trying even when you blank builds lasting memory." }
                : q === 3
                    ? { kind: "water", amount: 1, reason: `Worked through a tricky recall on "${updatedLocus.anchor}"`, note: "Garden watered (+1) — effortful recall keeps memories alive." }
                    : { kind: "nutrients", amount: 1, reason: `Strengthened "${updatedLocus.anchor}" in Memory Palace`, note: "Garden nourished (+1 nutrient) — vivid recall logged." };
        applyGardenEvidence(ctx, { kind: care.kind, amount: care.amount, reason: care.reason, sourceKind: "palace", sourceId: updatedLocus.id, actionKind: justMastered ? "master" : q < 3 ? "hard_recall" : "recall" });
        ctx.emit("palace/recalled", { palaceId: payload.palaceId, locus: updatedLocus, companionNote: care.note });
        return { ok: true, locus: updatedLocus, previousLocus, companionNote: care.note };
    });
    registerCommand("palace/updateMeta", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = updatePalaceMeta(state.memoryPalaces[pIdx], payload);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/metaUpdated", res.palace);
        return { ok: true, palace: res.palace };
    });
    registerCommand("palace/addProp", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = addRoomProp(state.memoryPalaces[pIdx], payload.roomId, payload);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/propAdded", { palaceId: payload.palaceId, roomId: payload.roomId, prop: res.prop });
        return { ok: true, prop: res.prop };
    });
    registerCommand("palace/updateProp", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = updateRoomProp(state.memoryPalaces[pIdx], payload.roomId, payload.propId, {
            x: payload.x,
            y: payload.y,
            label: payload.label,
            variant: payload.variant,
            templateId: payload.templateId,
        });
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/propUpdated", { palaceId: payload.palaceId, roomId: payload.roomId, prop: res.prop });
        return { ok: true, prop: res.prop };
    });
    registerCommand("palace/removeProp", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = removeRoomProp(state.memoryPalaces[pIdx], payload.roomId, payload.propId);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/propRemoved", { palaceId: payload.palaceId, roomId: payload.roomId, propId: payload.propId });
        return { ok: true };
    });
    registerCommand("palace/importPack", (payload, ctx) => {
        const capErr = checkPalaceCap();
        if (capErr) { return capErr; }
        const res = importPalacePack(payload?.rawPack, { today: payload?.today });
        if (!res.ok) { return res; }
        state.memoryPalaces.push(res.palace);
        ctx.emit("palace/imported", res.palace);
        return { ok: true, palace: res.palace };
    });
    registerCommand("palace/updateLocus", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = updateLocus(state.memoryPalaces[pIdx], payload.roomId, payload.locusId, {
            anchor: payload.anchor,
            cue: payload.cue,
            fact: payload.fact,
            propId: payload.propId,
            x: payload.x,
            y: payload.y,
        });
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/locusUpdated", { palaceId: payload.palaceId, roomId: payload.roomId, locus: res.locus });
        return { ok: true, locus: res.locus };
    });
    registerCommand("palace/reorderLocus", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = reorderLocus(state.memoryPalaces[pIdx], payload.roomId, payload.locusId, payload.direction);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/locusReordered", { palaceId: payload.palaceId, roomId: payload.roomId, locusId: payload.locusId });
        return { ok: true, palace: res.palace };
    });
    registerCommand("palace/deleteLocus", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = deleteLocus(state.memoryPalaces[pIdx], payload.roomId, payload.locusId);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        detachKnowledgeLinksForLoci(new Set([payload.locusId]));
        ctx.emit("palace/locusDeleted", { palaceId: payload.palaceId, roomId: payload.roomId, locusId: payload.locusId });
        return { ok: true, locus: res.locus };
    });
    registerCommand("palace/bulkAddLoci", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = bulkAddLoci(state.memoryPalaces[pIdx], payload.roomId, payload.entries, {
            today: payload?.today,
            duplicateMode: payload?.duplicateMode || "add",
        });
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/lociBulkAdded", {
            palaceId: payload.palaceId,
            roomId: payload.roomId,
            count: res.count,
            updatedCount: res.updatedCount || 0,
            skippedCount: res.skippedCount || 0,
        });
        return {
            ok: true,
            count: res.count,
            updatedCount: res.updatedCount || 0,
            skippedCount: res.skippedCount || 0,
            loci: res.loci,
        };
    });
    registerCommand("palace/moveLoci", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = moveLoci(state.memoryPalaces[pIdx], payload.locusIds, payload.targetRoomId);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/lociMoved", { palaceId: payload.palaceId, targetRoomId: payload.targetRoomId, count: res.count });
        return { ok: true, count: res.count };
    });
    registerCommand("palace/deleteLociBulk", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = deleteLociBulk(state.memoryPalaces[pIdx], payload.locusIds);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        detachKnowledgeLinksForLoci(new Set((res.removed || []).map(l => l.id)));
        ctx.emit("palace/lociDeletedBulk", { palaceId: payload.palaceId, count: res.count });
        return { ok: true, count: res.count };
    });
    registerCommand("palace/setLociSuspended", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = setLociSuspended(state.memoryPalaces[pIdx], payload.locusIds, payload.suspended);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/lociSuspendedUpdated", { palaceId: payload.palaceId, count: res.count, suspended: Boolean(payload.suspended) });
        return { ok: true, count: res.count };
    });
    registerCommand("palace/resetLociProgress", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = resetLociProgress(state.memoryPalaces[pIdx], payload.locusIds, payload?.today);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/lociProgressReset", { palaceId: payload.palaceId, count: res.count });
        return { ok: true, count: res.count };
    });
    registerCommand("palace/restoreLocus", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = restoreLocus(state.memoryPalaces[pIdx], payload.roomId, payload.snapshot);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        ctx.emit("palace/locusRestored", { palaceId: payload.palaceId, roomId: payload.roomId, locus: res.locus });
        return { ok: true, locus: res.locus };
    });
    registerCommand("palace/deleteRoom", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = deleteRoom(state.memoryPalaces[pIdx], payload.roomId);
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        detachKnowledgeLinksForLoci(new Set((res.room.loci || []).map(l => l.id)));
        ctx.emit("palace/roomDeleted", { palaceId: payload.palaceId, roomId: payload.roomId });
        return { ok: true, room: res.room };
    });
    registerCommand("palace/deletePalace", (payload, ctx) => {
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const [removed] = state.memoryPalaces.splice(pIdx, 1);
        const locusIds = new Set();
        for (const room of removed?.rooms || []) {
            for (const locus of room?.loci || []) {
                if (locus?.id) { locusIds.add(locus.id); }
            }
        }
        detachKnowledgeLinksForLoci(locusIds);
        ctx.emit("palace/deleted", { palaceId: payload.palaceId });
        return { ok: true, palace: removed };
    });
    registerCommand("techniques/recommend", payload => ({
        ok: true,
        skipCommit: true,
        techniques: recommendTechniques(payload),
    }));
}
