import { state } from "#domain/state.js";
import { addLocus, addRoom, createPalace, recordRecall } from "#domain/memory-palace.js";
import { recommendTechniques } from "#domain/techniques.js";
import {
    createKnowledgeItem,
    deriveAutoListIds,
    normalizePublishedDate,
    parseLinkMetadata,
    recordApplication,
    recordKnowledgeRecall,
} from "#domain/knowledge-bank.js";
import { recordGardenCare } from "#domain/garden.js";
import { findRelevantKnowledge } from "#domain/knowledge-retrieval.js";
import { registerCommand } from "./dispatcher.js";

/* knowledge-commands.js: application-layer commands for the Knowledge Bank, Memory Palace, and techniques.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

function syncLocusFromKnowledge(item) {
    const link = item?.palaceLink;
    if (!link || !link.palaceId || !link.roomId || !link.locusId) { return; }
    const pIdx = state.memoryPalaces.findIndex(p => p && p.id === link.palaceId);
    if (pIdx < 0) { return; }
    const palace = state.memoryPalaces[pIdx];
    const nextFact = item.summary || item.notes || item.title;
    const rooms = (palace.rooms || []).map(r => {
        if (r.id !== link.roomId) { return r; }
        return {
            ...r,
            loci: (r.loci || []).map(l => {
                if (l.id !== link.locusId) { return l; }
                return { ...l, fact: nextFact, knowledgeId: item.id };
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

export function registerKnowledgeCommands() {
    registerCommand("knowledge/findRelevant", payload => ({
        ok: true,
        skipCommit: true,
        matches: findRelevantKnowledge(state.knowledgeBank, payload?.query, payload?.limit, {
            dismissedIds: payload?.dismissedIds,
        }),
    }));
    registerCommand("knowledge/create", (payload, ctx) => {
        const res = createKnowledgeItem(payload);
        if (!res.ok) { return res; }
        state.knowledgeBank.push(res.item);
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
        state.garden = recordGardenCare(state.garden, "nutrients", 1, `Applied idea: ${res.item.title}`);
        ctx.emit("knowledge/applied", res.item);
        return { ok: true, item: res.item, application: res.application };
    });
    registerCommand("knowledge/placeInPalace", (payload, ctx) => {
        const item = state.knowledgeBank.find(entry => entry && entry.id === payload?.id);
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (!item) { return { ok: false, error: "Knowledge item not found." }; }
        if (pIdx < 0) { return { ok: false, error: "Palace not found." }; }
        const res = addLocus(state.memoryPalaces[pIdx], payload.roomId, {
            anchor: payload.anchor || item.title,
            cue: payload.cue || item.summary,
            fact: item.summary || item.notes || item.title,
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
        nextItem.autoListIds = deriveAutoListIds(nextItem);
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
        nextItem.autoListIds = deriveAutoListIds(nextItem);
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
            ? [...new Set(payload.relatedIds.map(v => String(v).trim()).filter(Boolean))]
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
        const nextItem = {
            ...current,
            kind: payload?.kind || current.kind || (linkMeta || current.url ? "link" : "idea"),
            title,
            summary: String(payload?.summary ?? current.summary).trim(),
            notes: String(payload?.notes ?? current.notes).trim(),
            source: nextSource,
            url: hasUrl ? (linkMeta ? linkMeta.url : null) : (linkMeta ? linkMeta.url : (current.url || null)),
            domain: hasUrl ? (linkMeta ? linkMeta.domain : null) : (linkMeta ? linkMeta.domain : (current.domain || null)),
            platform: payload?.platform
                ? String(payload.platform).trim().toLowerCase()
                : (linkMeta ? linkMeta.platform : (current.platform || null)),
            publishedAt: payload && Object.prototype.hasOwnProperty.call(payload, "publishedAt")
                ? normalizePublishedDate(payload.publishedAt)
                : (current.publishedAt || null),
            visibility: payload?.visibility === "shareable" ? "shareable" : (payload?.visibility === "private" ? "private" : (current.visibility || "private")),
            tags,
            relatedIds,
            listIds,
            goalId,
            taskId,
            updatedAt: new Date().toISOString(),
        };
        if (payload?.autoListEnabled !== false) {
            nextItem.autoListIds = deriveAutoListIds(nextItem);
        }
        state.knowledgeBank[idx] = nextItem;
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
        ctx.emit("knowledge/deleted", item);
        return { ok: true, item };
    });
    registerCommand("palace/create", (payload, ctx) => {
        const res = createPalace(payload);
        if (!res.ok) { return res; }
        state.memoryPalaces.push(res.palace);
        ctx.emit("palace/created", res.palace);
        return { ok: true, palace: res.palace };
    });
    registerCommand("palace/addRoom", (payload, ctx) => {
        const idx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (idx < 0) { return { ok: false, error: "Palace not found." }; }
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
        let updatedLocus = null;
        const rooms = (palace.rooms || []).map(r => {
            if (r.id !== payload.roomId) { return r; }
            return {
                ...r,
                loci: (r.loci || []).map(l => {
                    if (l.id !== payload.locusId) { return l; }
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
        state.garden = recordGardenCare(state.garden, "nutrients", 1, "Completed a Memory Palace recall");
        ctx.emit("palace/recalled", { palaceId: payload.palaceId, locus: updatedLocus });
        return { ok: true, locus: updatedLocus };
    });
    registerCommand("techniques/recommend", payload => ({
        ok: true,
        skipCommit: true,
        techniques: recommendTechniques(payload),
    }));
}
