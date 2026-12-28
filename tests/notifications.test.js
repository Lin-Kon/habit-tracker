import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    MAX_NOTIFICATION_HISTORY,
    NOTIFICATION_RETENTION_DAYS,
    clearNotifications,
    enqueueNotification,
    getNotificationFeed,
    markAllNotificationsRead,
    markNotificationRead,
    pruneNotifications,
    releaseExpiredSnoozes,
    removeNotification,
    snoozeNotification,
    unsnoozeNotification,
} from "#domain/focus.js";

test("pruneNotifications caps history at 50 items and drops items older than 30 days", () => {
    const nowIso = "2026-12-20T12:00:00.000Z";
    const nowMs = Date.parse(nowIso);
    const items = [];
    for (let i = 0; i < 60; i++) {
        items.push({
            id: `n_${i}`,
            title: `Alert ${i}`,
            at: new Date(nowMs - (60 - i) * 60000).toISOString(),
            read: false,
        });
    }
    items.push({
        id: "n_old",
        title: "Expired alert",
        at: new Date(nowMs - (NOTIFICATION_RETENTION_DAYS + 2) * 86400000).toISOString(),
        read: false,
    });

    const pruned = pruneNotifications(items, { nowIso });
    assert.equal(pruned.length, MAX_NOTIFICATION_HISTORY);
    assert.equal(pruned.some(n => n.id === "n_old"), false);
    assert.equal(pruned[0].id, "n_10");
    assert.equal(pruned[pruned.length - 1].id, "n_59");
});

test("enqueueNotification auto-prunes and defers non-urgent alerts during Focus Mode", () => {
    const nowIso = "2026-12-20T12:00:00.000Z";
    const focus = { active: true, until: null, label: "Deep work", allowUrgent: true };
    const normal = enqueueNotification([], focus, { id: "a", title: "Reminder", priority: "normal", at: nowIso });
    assert.equal(normal.ok, true);
    assert.equal(normal.silenced, true);
    assert.equal(normal.notification.status, "deferred");

    const urgent = enqueueNotification(normal.notifications, focus, { id: "b", title: "Urgent", priority: "urgent", at: nowIso });
    assert.equal(urgent.ok, true);
    assert.equal(urgent.silenced, false);
    assert.equal(urgent.notification.status, "queued");
});

test("markNotificationRead, markAllNotificationsRead, removeNotification, and clearNotifications work", () => {
    const base = [
        { id: "1", title: "One", at: "2026-12-20T10:00:00.000Z", read: false },
        { id: "2", title: "Two", at: "2026-12-20T11:00:00.000Z", read: false },
        { id: "3", title: "Three", at: "2026-12-20T11:30:00.000Z", read: false },
    ];

    const r1 = markNotificationRead(base, "1");
    assert.equal(r1.changed, true);
    assert.equal(r1.notifications.find(n => n.id === "1").read, true);

    const rm = removeNotification(r1.notifications, "2");
    assert.equal(rm.removed, 1);
    assert.equal(rm.notifications.length, 2);

    const clearedRead = clearNotifications(rm.notifications, { onlyRead: true });
    assert.equal(clearedRead.removed, 1);
    assert.equal(clearedRead.notifications[0].id, "3");

    const allRead = markAllNotificationsRead(clearedRead.notifications);
    assert.equal(allRead.count, 1);
    assert.equal(allRead.notifications[0].read, true);

    const clearedAll = clearNotifications(allRead.notifications);
    assert.equal(clearedAll.removed, 1);
    assert.equal(clearedAll.notifications.length, 0);
});

test("getNotificationFeed groups newest-first and filters unread items", () => {
    const now = new Date(2026, 11, 20, 12, 0, 0);
    const nowIso = now.toISOString();
    const list = [
        { id: "old", title: "Earlier alert", at: new Date(2026, 11, 17, 9, 0, 0).toISOString(), read: true, status: "queued" },
        { id: "yest", title: "Yesterday alert", at: new Date(2026, 11, 19, 15, 0, 0).toISOString(), read: false, status: "deferred" },
        { id: "now", title: "Today alert", at: new Date(2026, 11, 20, 11, 30, 0).toISOString(), read: false, status: "queued" },
    ];

    const all = getNotificationFeed(list, { filter: "all", nowIso });
    assert.equal(all.totalCount, 3);
    assert.equal(all.unreadCount, 2);
    assert.equal(all.deferredCount, 1);
    assert.deepEqual(all.items.map(n => n.group), ["Today", "Yesterday", "Earlier"]);

    const unread = getNotificationFeed(list, { filter: "unread", nowIso });
    assert.equal(unread.items.length, 2);
    assert.deepEqual(unread.items.map(n => n.id), ["now", "yest"]);
});

describe("intelligent notifications (dedupe, collapse, snooze)", () => {
    it("deduplicates same-day repeats in place and increments repeatCount", () => {
        const t1 = "2026-12-28T08:00:00.000Z";
        const t2 = "2026-12-28T08:15:00.000Z";

        const first = enqueueNotification([], {}, {
            id: "ntf_1",
            title: "Behind schedule: Drink water (Morning)",
            body: "Due by 9:00 AM",
            kind: "reminder",
            dedupeKey: "2026-12-28|water|am",
            at: t1,
        });
        assert.equal(first.ok, true);
        assert.equal(first.deduped, false);
        assert.equal(first.notifications.length, 1);

        const second = enqueueNotification(first.notifications, {}, {
            title: "Behind schedule: Drink water (Morning)",
            body: "Due by 9:00 AM",
            kind: "reminder",
            dedupeKey: "2026-12-28|water|am",
            at: t2,
        });
        assert.equal(second.ok, true);
        assert.equal(second.deduped, true);
        assert.equal(second.notifications.length, 1);
        assert.equal(second.notifications[0].id, "ntf_1");
        assert.equal(second.notifications[0].repeatCount, 2);
        assert.equal(second.notifications[0].at, t2);
    });

    it("keeps a snoozed reminder silenced when re-enqueued before snoozedUntil", () => {
        const now = "2026-12-28T08:00:00.000Z";
        const enq = enqueueNotification([], {}, {
            id: "ntf_s1",
            title: "Behind schedule: Drink water (Morning)",
            kind: "reminder",
            dedupeKey: "2026-12-28|water|am",
            at: now,
        });
        const snoozed = snoozeNotification(enq.notifications, "ntf_s1", {
            minutes: 30,
            nowIso: now,
        });
        assert.equal(snoozed.ok, true);
        assert.equal(snoozed.notifications[0].status, "snoozed");
        assert.equal(snoozed.notifications[0].read, true);

        const retry = enqueueNotification(snoozed.notifications, {}, {
            title: "Behind schedule: Drink water (Morning)",
            kind: "reminder",
            dedupeKey: "2026-12-28|water|am",
            at: "2026-12-28T08:10:00.000Z",
        });
        assert.equal(retry.deduped, true);
        assert.equal(retry.silenced, true);
        assert.equal(retry.notifications[0].status, "snoozed");
    });

    it("collapses legacy duplicates in getNotificationFeed and separates active snoozes", () => {
        const list = [
            { id: "old_1", title: "Behind schedule: Drink water (Morning)", kind: "reminder", at: "2026-12-28T08:00:00.000Z", read: false, status: "queued" },
            { id: "old_2", title: "Behind schedule: Drink water (Morning)", kind: "reminder", at: "2026-12-28T08:14:00.000Z", read: false, status: "queued" },
            { id: "latest", title: "Behind schedule: Drink water (Morning)", kind: "reminder", at: "2026-12-28T08:17:00.000Z", read: false, status: "queued" },
            { id: "snz_1", title: "Behind schedule: Stretch", kind: "reminder", at: "2026-12-28T08:10:00.000Z", read: true, status: "snoozed", snoozedUntil: "2026-12-28T09:00:00.000Z" },
        ];

        const feed = getNotificationFeed(list, { nowIso: "2026-12-28T08:20:00.000Z" });
        assert.equal(feed.items.length, 1);
        assert.equal(feed.items[0].id, "latest");
        assert.equal(feed.items[0].repeatCount, 3);
        assert.deepEqual(feed.items[0].collapsedIds, ["latest", "old_2", "old_1"]);
        assert.equal(feed.snoozedCount, 1);
        assert.equal(feed.snoozedItems[0].id, "snz_1");
        assert.equal(feed.unreadCount, 1);
    });

    it("unsnoozes immediately and releases only expired snoozes", () => {
        const list = [
            { id: "exp", title: "Expired", kind: "reminder", at: "2026-12-28T08:00:00.000Z", read: true, status: "snoozed", snoozedUntil: "2026-12-28T08:30:00.000Z" },
            { id: "fut", title: "Future", kind: "reminder", at: "2026-12-28T08:00:00.000Z", read: true, status: "snoozed", snoozedUntil: "2026-12-28T10:00:00.000Z" },
        ];

        const rel = releaseExpiredSnoozes(list, { nowIso: "2026-12-28T08:45:00.000Z" });
        assert.equal(rel.released, 1);
        const expItem = rel.notifications.find(n => n.id === "exp");
        const futItem = rel.notifications.find(n => n.id === "fut");
        assert.equal(expItem.status, "queued");
        assert.equal(expItem.read, false);
        assert.equal(futItem.status, "snoozed");

        const woke = unsnoozeNotification(rel.notifications, "fut", { nowIso: "2026-12-28T08:46:00.000Z" });
        assert.equal(woke.ok, true);
        assert.equal(woke.notifications.find(n => n.id === "fut").status, "queued");
    });
});
