import { state } from "#domain/state.js";
import { clearNotifications, enqueueNotification, markAllNotificationsRead, markNotificationRead, pruneNotifications, releaseDeferredNotifications, releaseExpiredSnoozes, removeNotification, snoozeNotification, unsnoozeNotification } from "#domain/focus.js";
import { calibrateHonesty, composeMentorLine, deepenCloseness, normalizeMentorState } from "#domain/mentor-engine.js";
import { awardEffortXp, purchaseUpgrade } from "#domain/base.js";
import { registerCommand } from "./dispatcher.js";

/* focus-commands.js: application-layer commands for Focus Mode, notifications, mentor tuning, and base progression.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

export function registerFocusCommands() {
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
    registerCommand("notifications/removeGroup", (payload, ctx) => {
        const ids = Array.isArray(payload?.ids) ? payload.ids.filter(Boolean) : [];
        let removed = 0;
        let next = state.notifications;
        for (const id of ids) {
            const res = removeNotification(next, id);
            next = res.notifications;
            removed += res.removed;
        }
        state.notifications = next;
        if (removed > 0) { ctx.emit("notification/removed", { ids, removed }); }
        return { ok: true, removed };
    });
    registerCommand("notifications/snooze", (payload, ctx) => {
        const res = snoozeNotification(state.notifications, payload?.id, {
            minutes: payload?.minutes,
            untilIso: payload?.untilIso,
        });
        state.notifications = res.notifications;
        if (res.ok) { ctx.emit("notification/snoozed", { id: payload?.id, snoozedUntil: res.snoozedUntil }); }
        return res;
    });
    registerCommand("notifications/unsnooze", (payload, ctx) => {
        const res = unsnoozeNotification(state.notifications, payload?.id);
        state.notifications = res.notifications;
        if (res.ok) { ctx.emit("notification/unsnoozed", { id: payload?.id }); }
        return res;
    });
    registerCommand("notifications/releaseSnoozes", (_payload, ctx) => {
        const res = releaseExpiredSnoozes(state.notifications);
        state.notifications = res.notifications;
        if (res.released > 0) { ctx.emit("notification/snoozesReleased", { released: res.released }); }
        return { ok: true, released: res.released, skipCommit: res.released === 0 };
    });
    registerCommand("notifications/restore", (payload, ctx) => {
        const items = pruneNotifications(payload?.items || []);
        state.notifications = items;
        ctx.emit("notification/restored", { count: items.length });
        return { ok: true, count: items.length };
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
