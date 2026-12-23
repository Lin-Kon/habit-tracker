import { state } from "#domain/state.js";
import { buildAdaptiveSchedule } from "#domain/scheduler.js";
import { createPromise, evaluatePromise, isCooldownActive } from "#domain/promises.js";
import { addLiking, logMoodEntry } from "#domain/mood.js";
import { addLocus, addRoom, createPalace, recordRecall } from "#domain/memory-palace.js";
import { decideProposal, generateWrappedReview } from "#domain/reviews.js";
import { recommendTechniques } from "#domain/techniques.js";
import { clearNotifications, enqueueNotification, markAllNotificationsRead, markNotificationRead, pruneNotifications, releaseDeferredNotifications, removeNotification } from "#domain/focus.js";
import { calibrateHonesty, composeMentorLine, deepenCloseness, normalizeMentorState } from "#domain/mentor-engine.js";
import { awardEffortXp, purchaseUpgrade } from "#domain/base.js";
import { registerCommand } from "./dispatcher.js";
import { createTask, updateTask } from "#domain/tasks.js";
import { createKnowledgeItem, recordApplication } from "#domain/knowledge-bank.js";
import { careForPet, recordGardenCare, selectPet, proactivePetMessage } from "#domain/garden.js";
import { greetAsFriend, replyAsFriend } from "#domain/friends.js";
import { COSMETIC_CATALOG, equipCosmetic, grantCosmetic, normalizeInventory } from "#domain/cosmetics.js";
import { createPeriodReflection } from "#domain/period-reflections.js";
import { createPeriodPlan } from "#domain/period-plans.js";
import { findRelevantKnowledge } from "#domain/knowledge-retrieval.js";

/* life-os-commands.js: application-layer command handlers for Phase 3 & 4 Life OS engines.
   Call registerLifeOsCommands() once at startup to expose them through dispatcher.js.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

/**
 * Register all Life OS domain commands with the central dispatcher.
 */
export function registerLifeOsCommands() {
    registerCommand("knowledge/findRelevant", payload => ({ ok: true, skipCommit: true, matches: findRelevantKnowledge(state.knowledgeBank, payload?.query, payload?.limit) }));
    registerCommand("reflections/createPeriod", (payload, ctx) => {
        const res = createPeriodReflection(payload);
        if (!res.ok) { return res };
        state.periodReflections.push(res.reflection);
        state.garden = recordGardenCare(state.garden, "roots", 1, `Recorded a ${res.reflection.period} reflection`);
        ctx.emit("reflection/created", res.reflection);
        return { ok: true, reflection: res.reflection };
    });
    registerCommand("reflections/updatePeriod", (payload, ctx) => {
        const idx = state.periodReflections.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Reflection not found." } };
        const text = String(payload?.text ?? state.periodReflections[idx].text).trim();
        if (!text) { return { ok: false, error: "Reflection text is required." } };
        state.periodReflections[idx] = { ...state.periodReflections[idx], text, whatMattered: String(payload?.whatMattered ?? state.periodReflections[idx].whatMattered).trim(), learned: String(payload?.learned ?? state.periodReflections[idx].learned).trim(), updatedAt: new Date().toISOString() };
        ctx.emit("reflection/updated", state.periodReflections[idx]);
        return { ok: true, reflection: state.periodReflections[idx] };
    });
    registerCommand("reflections/deletePeriod", (payload, ctx) => {
        const idx = state.periodReflections.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Reflection not found." } };
        const [reflection] = state.periodReflections.splice(idx, 1);
        ctx.emit("reflection/deleted", reflection);
        return { ok: true, reflection };
    });
    registerCommand("plans/createPeriod", (payload, ctx) => {
        const res = createPeriodPlan(payload);
        state.periodPlans.push(res.plan);
        ctx.emit("plan/periodCreated", res.plan);
        return { ok: true, plan: res.plan };
    });
    registerCommand("plans/createFromReflection", (payload, ctx) => {
        const reflection = state.periodReflections.find(item => item && item.id === payload?.reflectionId);
        if (!reflection) { return { ok: false, error: "Reflection not found." } };
        const res = createPeriodPlan({ period: reflection.period, periodKey: reflection.periodKey, title: `Next ${reflection.period} direction`, notes: reflection.next || reflection.learned || reflection.whatMattered || "Review this reflection and choose a next direction." });
        state.periodPlans.push(res.plan);
        ctx.emit("plan/periodCreatedFromReflection", { plan: res.plan, reflection });
        return { ok: true, plan: res.plan, reflection };
    });
    registerCommand("plans/suggestRevision", payload => {
        const reflection = state.periodReflections.find(item => item && item.id === payload?.reflectionId);
        if (!reflection) { return { ok: false, error: "Reflection not found." }};
        const suggestions = [];
        if (reflection.learned) { suggestions.push({ kind: "learning", text: `Carry this learning into your next ${reflection.period} plan: ${reflection.learned}` })};
        if (reflection.next) { suggestions.push({ kind: "direction", text: `Consider making this the next ${reflection.period} direction: ${reflection.next}` })};
        if (reflection.whatMattered) { suggestions.push({ kind: "continuity", text: `Keep space for what mattered: ${reflection.whatMattered}` })};
        if (!suggestions.length) { suggestions.push({ kind: "review", text: "Review the reflection and choose one small direction to carry forward." })};
        return { ok: true, skipCommit: true, reflection, suggestions };
    });
    registerCommand("plans/createFromSuggestion", (payload, ctx) => {
        const period = ["daily", "weekly", "monthly", "yearly"].includes(payload?.period) ? payload.period : "daily";
        const text = String(payload?.text || "").trim();
        if (!text) { return { ok: false, error: "Suggestion text is required." }};
        const res = createPeriodPlan({ period, title: `Next ${period} direction`, notes: text });
        state.periodPlans.push(res.plan);
        ctx.emit("plan/periodCreatedFromSuggestion", res.plan);
        return { ok: true, plan: res.plan };
    });
    registerCommand("plans/setStatus", (payload, ctx) => {
        const idx = state.periodPlans.findIndex(plan => plan && plan.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Plan not found." } };
        const status = ["draft", "approved", "archived"].includes(payload?.status) ? payload.status : "draft";
        state.periodPlans[idx] = { ...state.periodPlans[idx], status, updatedAt: new Date().toISOString() };
        ctx.emit("plan/statusChanged", state.periodPlans[idx]);
        return { ok: true, plan: state.periodPlans[idx] };
    });
    registerCommand("plans/updatePeriod", (payload, ctx) => {
        const idx = state.periodPlans.findIndex(plan => plan && plan.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Plan not found." } };
        state.periodPlans[idx] = { ...state.periodPlans[idx], title: String(payload?.title ?? state.periodPlans[idx].title).trim(), notes: String(payload?.notes ?? state.periodPlans[idx].notes).trim(), goalIds: payload?.goalIds ?? state.periodPlans[idx].goalIds, taskIds: payload?.taskIds ?? state.periodPlans[idx].taskIds, habitIds: payload?.habitIds ?? state.periodPlans[idx].habitIds, knowledgeIds: payload?.knowledgeIds ?? state.periodPlans[idx].knowledgeIds, updatedAt: new Date().toISOString() };
        ctx.emit("plan/periodUpdated", state.periodPlans[idx]);
        return { ok: true, plan: state.periodPlans[idx] };
    });
    registerCommand("garden/recordCare", (payload, ctx) => {
        state.garden = recordGardenCare(state.garden, payload?.kind, payload?.amount, payload?.reason);
        ctx.emit("garden/grown", state.garden.history[0]);
        return { ok: true, garden: state.garden };
    });
    registerCommand("garden/setSpecies", (payload, ctx) => {
        const allowed = ["oak", "cherry", "willow", "pine"];
        if (!allowed.includes(payload?.species)) { return { ok: false, error: "Unknown tree species." } };
        state.garden = { ...state.garden, species: payload.species };
        ctx.emit("garden/speciesChanged", state.garden);
        return { ok: true, garden: state.garden };
    });
    registerCommand("garden/petProactive", (_payload, ctx) => {
        const res = proactivePetMessage(state.garden);
        if (!res.ok) { return res; }
        state.garden = res.garden;
        ctx.emit("garden/petProactive", res.pet);
        return { ok: true, pet: res.pet, entry: res.entry };
    });
    registerCommand("garden/petCare", (payload, ctx) => {
        const res = careForPet(state.garden, payload?.action, undefined, payload?.userLine);
        if (!res.ok) { return res; }
        state.garden = res.garden;
        ctx.emit("garden/petCared", res.pet);
        return { ok: true, pet: res.pet, petBondPoints: res.garden.petBondPoints };
    });
    registerCommand("garden/setPet", (payload, ctx) => {
        const res = selectPet(state.garden, payload?.type);
        if (!res.ok) { return res; }
        state.garden = res.garden;
        ctx.emit("garden/petChanged", res.pet);
        return { ok: true, pet: res.pet, petBondPoints: res.garden.petBondPoints };
    });
    registerCommand("friends/greet", (payload, ctx) => {
        const friend = state.friends.find(entry => entry && entry.id === payload?.id) || state.friends[0];
        if (!friend) { return { ok: false, error: "Friend not found." } };
        const visits = Number(friend.visits || 0) + 1;
        const line = greetAsFriend(friend, visits);
        const next = { ...friend, line, lastSeenAt: new Date().toISOString(), visits };
        state.friends = state.friends.map(entry => entry.id === next.id ? next : entry);
        ctx.emit("friend/greeted", next);
        return { ok: true, friend: next };
    });
    registerCommand("friends/select", (payload, ctx) => {
        const friend = state.friends.find(entry => entry && entry.id === payload?.id);
        if (!friend) { return { ok: false, error: "Friend not found." } };
        state.settings.selectedFriendId = friend.id;
        ctx.emit("friend/selected", friend);
        return { ok: true, friend };
    });
    registerCommand("friends/chat", (payload, ctx) => {
        const friend = state.friends.find(entry => entry && entry.id === payload?.id);
        const text = String(payload?.text || "").trim();
        if (!friend || !text) { return { ok: false, error: "A friend and message are required." } };
        const now = new Date().toISOString();
        const priorCount = (state.friendMessages || []).filter(m => m.friendId === friend.id).length;
        const message = { id: `msg-${Date.now()}`, friendId: friend.id, from: "user", text, at: now };
        const { intent, text: replyText } = replyAsFriend(friend, text, priorCount);
        const reply = { id: `msg-${Date.now()}-reply`, friendId: friend.id, from: "friend", text: replyText, intent, at: new Date().toISOString() };
        state.friendMessages.push(message, reply);
        state.friends = state.friends.map(entry => entry.id === friend.id ? { ...entry, line: reply.text } : entry);
        ctx.emit("friend/messageSent", message);
        ctx.emit("friend/messageReceived", reply);
        return { ok: true, message, reply };
    });
    registerCommand("friends/recommend", (payload) => {
        const friend = state.friends.find(entry => entry && entry.id === payload?.id);
        if (!friend) { return { ok: false, error: "Friend not found." } };
        const byStyle = {
            curious: [
                "Revisit one saved idea in your Knowledge Bank and notice what still feels true.",
                "Pick one tiny question you want to explore without finishing it today.",
            ],
            playful: [
                "Try a 5-minute experiment just to see what happens—no scoreboard.",
                "Give your pet a quick play break and rename your next task something lighter.",
            ],
            quiet: [
                "Stay in the garden for a minute. Returning without doing anything still counts.",
                "If something feels heavy, write one honest sentence in Reflection and stop there.",
            ],
        };
        const ideas = byStyle[friend.style] || byStyle.quiet;
        return { ok: true, friend, style: friend.style, ideas, note: "Optional draft — you choose whether to use any of these." };
    });
    registerCommand("mentor/recommend", () => {
        const tone = state.mentorState?.tone || "compassionate";
        const byTone = {
            compassionate: "Start with one gentle step that respects your energy today. Returning counts.",
            neutral: "Choose the single highest-value task or habit and review it after 10 minutes.",
            strict: "Pick one concrete commitment now, set a timer, and finish it without negotiation.",
            dark_humor: "Your to-do list isn’t going to defeat itself—pick one small dragon to poke first.",
        };
        const suggestion = byTone[tone] || byTone.compassionate;
        return { ok: true, tone, suggestion, note: "Draft suggestion only — no records changed." };
    });
    registerCommand("knowledge/create", (payload, ctx) => {
        const res = createKnowledgeItem(payload);
        if (!res.ok) { return res };
        state.knowledgeBank.push(res.item);
        ctx.emit("knowledge/created", res.item);
        return { ok: true, item: res.item };
    });
    registerCommand("knowledge/recordApplication", (payload, ctx) => {
        const idx = state.knowledgeBank.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Knowledge item not found." } };
        const res = recordApplication(state.knowledgeBank[idx], payload?.note);
        state.knowledgeBank[idx] = res.item;
        state.garden = recordGardenCare(state.garden, "nutrients", 1, `Applied idea: ${res.item.title}`);
        ctx.emit("knowledge/applied", res.item);
        return { ok: true, item: res.item };
    });
    registerCommand("knowledge/placeInPalace", (payload, ctx) => {
        const item = state.knowledgeBank.find(entry => entry && entry.id === payload?.id);
        const pIdx = state.memoryPalaces.findIndex(p => p && p.id === payload?.palaceId);
        if (!item) { return { ok: false, error: "Knowledge item not found." } };
        if (pIdx < 0) { return { ok: false, error: "Palace not found." } };
        const res = addLocus(state.memoryPalaces[pIdx], payload.roomId, {
            anchor: payload.anchor || item.title,
            cue: payload.cue || item.summary,
            fact: item.summary || item.notes || item.title,
            today: payload.today,
        });
        if (!res.ok) { return res };
        state.memoryPalaces[pIdx] = res.palace;
        const nextItem = { ...item, palaceLink: { palaceId: payload.palaceId, roomId: payload.roomId, locusId: res.locus.id } };
        state.knowledgeBank = state.knowledgeBank.map(entry => entry.id === item.id ? nextItem : entry);
        ctx.emit("knowledge/placedInPalace", { item: nextItem, locus: res.locus });
        return { ok: true, item: nextItem, locus: res.locus };
    });
    registerCommand("knowledge/update", (payload, ctx) => {
        const idx = state.knowledgeBank.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Knowledge item not found." } };
        const current = state.knowledgeBank[idx];
        const title = String(payload?.title ?? current.title).trim();
        if (!title) { return { ok: false, error: "Knowledge item title is required." } };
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
        if (idx < 0) { return { ok: false, error: "Knowledge item not found." } };
        const [item] = state.knowledgeBank.splice(idx, 1);
        ctx.emit("knowledge/deleted", item);
        return { ok: true, item };
    });
    registerCommand("cosmetics/list", () => {
        const inventory = normalizeInventory(state.cosmetics);
        return { ok: true, catalog: COSMETIC_CATALOG, inventory };
    });
    registerCommand("cosmetics/grant", (payload, ctx) => {
        const res = grantCosmetic(state.cosmetics, payload?.id);
        if (!res.ok) { return res; }
        state.cosmetics = res.inventory;
        ctx.emit("cosmetics/granted", res.item);
        return { ok: true, item: res.item, inventory: res.inventory };
    });
    registerCommand("cosmetics/equip", (payload, ctx) => {
        const res = equipCosmetic(state.cosmetics, payload?.id);
        if (!res.ok) { return res; }
        state.cosmetics = res.inventory;
        ctx.emit("cosmetics/equipped", res.item);
        return { ok: true, item: res.item, inventory: res.inventory };
    });
    registerCommand("tasks/create", (payload, ctx) => {
        const res = createTask(payload);
        if (!res.ok) { return res };
        state.tasks.push(res.task);
        ctx.emit("task/created", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("tasks/update", (payload, ctx) => {
        const idx = state.tasks.findIndex(t => t && t.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Task not found." } };
        const res = updateTask(state.tasks[idx], payload?.patch || payload);
        if (!res.ok) { return res };
        state.tasks[idx] = res.task;
        ctx.emit("task/updated", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("tasks/complete", (payload, ctx) => {
        const idx = state.tasks.findIndex(t => t && t.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Task not found." } };
        const res = updateTask(state.tasks[idx], { status: "completed" });
        state.tasks[idx] = res.task;
        state.garden = recordGardenCare(state.garden, "sunlight", 1, `Completed task: ${res.task.title}`);
        ctx.emit("task/completed", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("scheduler/build", payload => ({
        ok: true,
        skipCommit: true,
        schedule: buildAdaptiveSchedule({
            habits: state.habits,
            routineBaseline: payload?.routineBaseline ?? null,
            mood: payload?.mood ?? 3,
            energy: payload?.energy ?? 3,
            availableMinutes: payload?.availableMinutes ?? null,
            shock: payload?.shock ?? "none",
        }),
    }));

    registerCommand("mood/log", (payload, ctx) => {
        const res = logMoodEntry(state.moodLogs, payload);
        state.moodLogs = res.entries;
        ctx.emit("mood/logged", res.entry);
        return { ok: true, entry: res.entry };
    });

    registerCommand("likings/add", (payload, ctx) => {
        const res = addLiking(state.likings, payload);
        if (!res.ok) { return res; }
        state.likings = res.likings;
        ctx.emit("liking/added", res.liking);
        return { ok: true, liking: res.liking };
    });

    registerCommand("promises/create", (payload, ctx) => {
        const res = createPromise(payload);
        if (!res.ok) { return res; }
        state.promises.push(res.promise);
        ctx.emit("promise/created", res.promise);
        return { ok: true, promise: res.promise };
    });

    registerCommand("promises/progress", (payload, ctx) => {
        const idx = state.promises.findIndex(p => p && p.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Promise not found." }; }
        const current = state.promises[idx];
        if (current.status !== "active") { return { ok: false, error: "Promise is not active." }; }
        const target = Math.max(1, Number(current.target || 1));
        if (Number(current.progress || 0) >= target) {
            return { ok: false, error: "Target already reached. Click Complete to finish." };
        }
        const today = payload?.today || new Date().toISOString().slice(0, 10);
        if (Number(current.periodDays || 1) > 1 && target <= Number(current.periodDays || 1) && current.lastLoggedDate === today) {
            return { ok: false, error: "Already logged today. Come back tomorrow!" };
        }
        const delta = Number(payload?.delta ?? 1);
        const nextProgress = Math.min(target, Math.max(0, Number(current.progress || 0) + (Number.isFinite(delta) ? delta : 1)));
        state.promises[idx] = { ...current, progress: nextProgress, lastLoggedDate: today };
        ctx.emit("promise/progressed", { id: current.id, progress: nextProgress });
        return { ok: true, promise: state.promises[idx] };
    });

    registerCommand("promises/evaluate", (payload, ctx) => {
        const idx = state.promises.findIndex(p => p && p.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Promise not found." }; }
        const res = evaluatePromise(state.promises[idx], payload);
        if (!res.ok) { return res; }
        state.promises[idx] = { ...state.promises[idx], status: res.status };
        if (res.cooldown) {
            state.cooldowns.push(res.cooldown);
            ctx.emit("cooldown/applied", res.cooldown);
        }
        ctx.emit("promise/evaluated", { id: state.promises[idx].id, outcome: res.outcome });
        const pTitle = state.promises[idx].title || "Promise";
        const pMsg = res.outcome === "kept"
            ? `Kept: ${pTitle}`
            : res.outcome === "forgiven"
                ? `Protected: ${pTitle}`
                : `Missed: ${pTitle}`;
        const nRes = enqueueNotification(state.notifications, state.focusMode, {
            title: pMsg,
            body: res.message || "",
            priority: res.cooldown ? "urgent" : "normal",
            kind: "reminder",
            actionView: "plan",
        });
        if (nRes.ok) { state.notifications = nRes.notifications; }
        return { ok: true, ...res };
    });

    registerCommand("promises/isCooldownActive", payload => ({
        ok: true,
        skipCommit: true,
        active: isCooldownActive(state.cooldowns, payload?.type, payload?.today),
    }));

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

    registerCommand("reviews/generate", (payload, ctx) => {
        const review = generateWrappedReview({
            period: payload?.period ?? "weekly",
            habits: state.habits,
            moodEntries: state.moodLogs,
            roughDays: Object.keys(state.rough || {}).length,
            label: payload?.label ?? "",
        });
        state.reviews.push(review);
        ctx.emit("review/generated", review);
        return { ok: true, review };
    });

    registerCommand("reviews/decideProposal", (payload, ctx) => {
        const idx = state.reviews.findIndex(r => r && r.id === payload?.reviewId);
        if (idx < 0) { return { ok: false, error: "Review not found." }; }
        const res = decideProposal(state.reviews[idx], payload.proposalId, payload.decision);
        if (!res.ok) { return res; }
        state.reviews[idx] = res.review;
        ctx.emit("review/proposalDecided", { reviewId: payload.reviewId, proposal: res.proposal });
        return { ok: true, proposal: res.proposal };
    });

    registerCommand("GENERATE_REVIEW", (payload, ctx) => {
        const review = generateWrappedReview({
            period: payload?.period ?? "weekly",
            habits: state.habits,
            moodEntries: state.moodLogs,
            roughDays: Object.keys(state.rough || {}).length,
            label: payload?.label ?? "",
        });
        state.reviews.push(review);
        ctx.emit("review/generated", review);
        return { ok: true, review };
    });

    registerCommand("DISMISS_REVIEW", (payload, ctx) => {
        const idx = state.reviews.findIndex(r => r && r.id === payload?.reviewId);
        if (idx < 0) { return { ok: false, error: "Review not found." }; }
        state.reviews[idx] = { ...state.reviews[idx], dismissed: true };
        ctx.emit("review/dismissed", { reviewId: payload.reviewId });
        return { ok: true, review: state.reviews[idx] };
    });

    registerCommand("APPLY_REVIEW_PLAN_REVISION", (payload, ctx) => {
        const idx = state.reviews.findIndex(r => r && r.id === payload?.reviewId);
        if (idx < 0) { return { ok: false, error: "Review not found." }; }
        const res = decideProposal(state.reviews[idx], payload?.proposalId, "approved");
        if (!res.ok) { return res; }
        state.reviews[idx] = res.review;
        const prop = res.proposal;
        if (prop && prop.habitId && Number.isFinite(prop.suggestedTarget)) {
            const habit = (state.habits || []).find(h => h && h.id === prop.habitId);
            if (habit) {
                habit.target = prop.suggestedTarget;
            }
        }
        ctx.emit("review/planRevisionApplied", { reviewId: payload.reviewId, proposal: prop });
        return { ok: true, proposal: prop };
    });

    registerCommand("techniques/recommend", payload => ({
        ok: true,
        skipCommit: true,
        techniques: recommendTechniques(payload),
    }));

    registerCommand("focus/set", (payload, ctx) => {
        const nextActive = Boolean(payload?.active);
        const wasActive = Boolean(state.focusMode?.active);
        state.focusMode = {
            active: nextActive,
            until: payload?.until ?? null,
            label: String(payload?.label ?? ""),
            allowUrgent: payload?.allowUrgent !== false,
        };
        let released = 0;
        if (wasActive && !nextActive) {
            const rel = releaseDeferredNotifications(state.notifications);
            state.notifications = rel.notifications;
            released = rel.released;
            if (released > 0) {
                const nRes = enqueueNotification(state.notifications, state.focusMode, {
                    title: "Focus Mode ended",
                    body: `${released} deferred alert${released === 1 ? "" : "s"} released.`,
                    priority: "low",
                    kind: "focus",
                    actionView: "home",
                });
                if (nRes.ok) { state.notifications = nRes.notifications; }
            }
        }
        ctx.emit("focus/changed", { ...state.focusMode, released });
        return { ok: true, focusMode: state.focusMode, released };
    });

    registerCommand("notifications/enqueue", (payload, ctx) => {
        const res = enqueueNotification(state.notifications, state.focusMode, payload);
        if (!res.ok) { return res; }
        state.notifications = res.notifications;
        ctx.emit(res.silenced ? "notification/deferred" : "notification/queued", res.notification);
        return { ok: true, notification: res.notification, silenced: res.silenced };
    });

    registerCommand("notifications/markRead", (payload, ctx) => {
        const res = markNotificationRead(state.notifications, payload?.id);
        state.notifications = res.notifications;
        if (res.changed) { ctx.emit("notification/read", { id: payload?.id }); }
        return { ok: true, changed: res.changed };
    });

    registerCommand("notifications/markAllRead", (_payload, ctx) => {
        const res = markAllNotificationsRead(state.notifications);
        state.notifications = res.notifications;
        if (res.count > 0) { ctx.emit("notification/allRead", { count: res.count }); }
        return { ok: true, count: res.count };
    });

    registerCommand("notifications/clear", (payload, ctx) => {
        const res = clearNotifications(state.notifications, { onlyRead: Boolean(payload?.onlyRead) });
        state.notifications = res.notifications;
        if (res.removed > 0) { ctx.emit("notification/cleared", { removed: res.removed, onlyRead: Boolean(payload?.onlyRead) }); }
        return { ok: true, removed: res.removed };
    });

    registerCommand("notifications/remove", (payload, ctx) => {
        const res = removeNotification(state.notifications, payload?.id);
        state.notifications = res.notifications;
        if (res.removed > 0) { ctx.emit("notification/removed", { id: payload?.id }); }
        return { ok: true, removed: res.removed };
    });

    registerCommand("notifications/restore", (payload, ctx) => {
        const items = pruneNotifications(payload?.items || []);
        state.notifications = items;
        ctx.emit("notification/restored", { count: items.length });
        return { ok: true, count: items.length };
    });

    registerCommand("mentor/configure", (payload, ctx) => {
        state.mentorState = normalizeMentorState({ ...state.mentorState, ...payload });
        ctx.emit("mentor/configured", state.mentorState);
        return { ok: true, mentorState: state.mentorState };
    });

    registerCommand("mentor/react", (payload, ctx) => {
        state.mentorState = calibrateHonesty(state.mentorState, payload?.reaction);
        ctx.emit("mentor/calibrated", state.mentorState);
        return { ok: true, mentorState: state.mentorState };
    });

    registerCommand("mentor/bond", (payload, ctx) => {
        state.mentorState = deepenCloseness(state.mentorState, payload);
        ctx.emit("mentor/bonded", state.mentorState);
        return { ok: true, mentorState: state.mentorState };
    });

    registerCommand("mentor/compose", payload => ({
        ok: true,
        skipCommit: true,
        message: composeMentorLine(state.mentorState, payload?.situation ?? "missed"),
    }));

    registerCommand("base/awardXp", (payload, ctx) => {
        const res = awardEffortXp(state.baseProgression, payload?.amount ?? 10, {
            conditionWeight: payload?.conditionWeight ?? 1,
        });
        state.baseProgression = res.base;
        ctx.emit("xp/awarded", { gained: res.gained, xp: res.base.xp, level: res.base.level });
        for (const id of res.newUnlocks) {
            ctx.emit("feature/unlocked", { id });
        }
        for (const cel of res.celebrations) {
            ctx.emit("celebration/triggered", cel);
        }
        return { ok: true, ...res };
    });

    registerCommand("base/purchaseUpgrade", (payload, ctx) => {
        const res = purchaseUpgrade(state.baseProgression, payload?.upgradeId);
        if (!res.ok) { return res; }
        state.baseProgression = res.base;
        ctx.emit("base/upgraded", res.upgrade);
        ctx.emit("celebration/triggered", res.celebration);
        return { ok: true, ...res };
    });
}
