import { state } from "#domain/state.js";
import { addLocus, addRoom, createPalace, recordRecall } from "#domain/memory-palace.js";
import { recommendTechniques } from "#domain/techniques.js";
import { createKnowledgeItem, recordApplication } from "#domain/knowledge-bank.js";
import { recordGardenCare } from "#domain/garden.js";
import { findRelevantKnowledge } from "#domain/knowledge-retrieval.js";
import { registerCommand } from "./dispatcher.js";

/* knowledge-commands.js: application-layer commands for the Knowledge Bank, Memory Palace, and techniques.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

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
        const res = recordApplication(state.knowledgeBank[idx], payload?.note);
        state.knowledgeBank[idx] = res.item;
        state.garden = recordGardenCare(state.garden, "nutrients", 1, `Applied idea: ${res.item.title}`);
        ctx.emit("knowledge/applied", res.item);
        return { ok: true, item: res.item };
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
            today: payload.today,
        });
        if (!res.ok) { return res; }
        state.memoryPalaces[pIdx] = res.palace;
        const nextItem = { ...item, palaceLink: { palaceId: payload.palaceId, roomId: payload.roomId, locusId: res.locus.id } };
        state.knowledgeBank = state.knowledgeBank.map(entry => entry.id === item.id ? nextItem : entry);
        ctx.emit("knowledge/placedInPalace", { item: nextItem, locus: res.locus });
        return { ok: true, item: nextItem, locus: res.locus };
    });
    registerCommand("knowledge/update", (payload, ctx) => {
        const idx = state.knowledgeBank.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Knowledge item not found." }; }
        const current = state.knowledgeBank[idx];
        const title = String(payload?.title ?? current.title).trim();
        if (!title) { return { ok: false, error: "Knowledge item title is required." }; }
        const tags = Array.isArray(payload?.tags)
            ? payload.tags.map(t => String(t).trim()).filter(Boolean)
            : current.tags;
        const goalId = payload && Object.prototype.hasOwnProperty.call(payload, "goalId")
            ? (payload.goalId || null)
            : (current.goalId || null);
        const taskId = payload && Object.prototype.hasOwnProperty.call(payload, "taskId")
            ? (payload.taskId || null)
            : (current.taskId || null);
        state.knowledgeBank[idx] = { ...current, title, summary: String(payload?.summary ?? current.summary).trim(), notes: String(payload?.notes ?? current.notes).trim(), source: String(payload?.source ?? current.source).trim(), tags, goalId, taskId, updatedAt: new Date().toISOString() };
        ctx.emit("knowledge/updated", state.knowledgeBank[idx]);
        return { ok: true, item: state.knowledgeBank[idx] };
    });
    registerCommand("knowledge/delete", (payload, ctx) => {
        const idx = state.knowledgeBank.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Knowledge item not found." }; }
        const [item] = state.knowledgeBank.splice(idx, 1);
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
