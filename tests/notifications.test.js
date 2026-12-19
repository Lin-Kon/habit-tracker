import test from "node:test";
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
    removeNotification,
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
