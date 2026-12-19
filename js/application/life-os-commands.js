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

/* life-os-commands.js: application-layer command handlers for Phase 3 & 4 Life OS engines.
   Call registerLifeOsCommands() once at startup to expose them through dispatcher.js.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

/**
 * Register all Life OS domain commands with the central dispatcher.
 */
export function registerLifeOsCommands() {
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
