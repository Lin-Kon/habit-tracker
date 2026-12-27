/* focus.js: Notifications queue, history retention & Focus Mode silencing (pure domain module).
   Queues non-urgent notifications while Focus Mode is active, retains the most recent
   50 items or 30 days of history, and supports read/unread inbox management. */

export const MAX_NOTIFICATION_HISTORY = 50;
export const NOTIFICATION_RETENTION_DAYS = 30;

export const DEFAULT_FOCUS_STATE = {
    active: false,
    until: null,
    label: "",
    allowUrgent: true,
};

/**
 * Check whether Focus Mode is currently active at `nowIso`.
 */
export function isFocusActive(focusMode = DEFAULT_FOCUS_STATE, nowIso = new Date().toISOString()) {
    if (!focusMode || !focusMode.active) { return false; }
    if (focusMode.until && nowIso >= focusMode.until) { return false; }
    return true;
}

function parseHmMinutes(hm) {
    if (typeof hm !== "string") { return NaN; }
    const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
    if (!m) { return NaN; }
    const h = Number(m[1]), min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) { return NaN; }
    return h * 60 + min;
}

export function isQuietHoursActive(quietHours = {}, nowMinutes = null) {
    if (!quietHours || !quietHours.enabled) { return false; }
    const start = parseHmMinutes(quietHours.start);
    const end = parseHmMinutes(quietHours.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start === end) { return false; }

    const mins = Number.isFinite(Number(nowMinutes))
        ? ((Math.floor(Number(nowMinutes)) % 1440) + 1440) % 1440
        : (() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); })();

    return start < end
        ? mins >= start && mins < end
        : mins >= start || mins < end;
}

/**
 * Prune notification history to the last `max` items within `maxAgeDays`.
 */
export function pruneNotifications(notifications = [], {
    max = MAX_NOTIFICATION_HISTORY,
    maxAgeDays = NOTIFICATION_RETENTION_DAYS,
    nowIso = new Date().toISOString(),
} = {}) {
    const list = Array.isArray(notifications) ? notifications.filter(Boolean) : [];
    const nowMs = Date.parse(nowIso);
    const cutoffMs = Number.isFinite(nowMs) ? nowMs - (maxAgeDays * 86400000) : NaN;
    const withinAge = list.filter(n => {
        if (!Number.isFinite(cutoffMs)) { return true; }
        const t = Date.parse(n.at);
        return !Number.isFinite(t) || t >= cutoffMs;
    });
    withinAge.sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));
    return withinAge.length > max ? withinAge.slice(withinAge.length - max) : withinAge;
}

/**
 * Enqueue a notification, automatically deferring it if Focus Mode silences it,
 * and pruning history to the latest 50 items / 30 days.
 * @param {any[]} [notifications]
 * @param {any} [focusMode]
 * @param {{ id?: string, title?: string, body?: string, priority?: string, kind?: string, actionView?: string, at?: string }} [opts]
 */
export function enqueueNotification(notifications = [], focusMode = DEFAULT_FOCUS_STATE, {
    id,
    title,
    body = "",
    priority = "normal",
    kind = "info",
    actionView = "",
    at = new Date().toISOString(),
} = {}) {
    if (!title || typeof title !== "string" || !title.trim()) {
        return { ok: false, error: "Alert title is required.", notifications };
    }
    const active = isFocusActive(focusMode, at);
    const silenced = active && !(priority === "urgent" && focusMode.allowUrgent !== false);
    const item = {
        id: id || `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        body: String(body || ""),
        priority: ["low", "normal", "urgent"].includes(priority) ? priority : "normal",
        kind: String(kind || "info"),
        actionView: String(actionView || ""),
        at,
        createdAt: at,
        updatedAt: at,
        status: silenced ? "deferred" : "queued",
        read: false,
    };
    const next = pruneNotifications(
        [...(Array.isArray(notifications) ? notifications : []), item],
        { nowIso: at },
    );
    return {
        ok: true,
        notification: item,
        silenced,
        notifications: next,
    };
}

/**
 * Mark a single notification as read by id.
 */
export function markNotificationRead(notifications = [], id) {
    let changed = false;
    const next = (Array.isArray(notifications) ? notifications : []).map(n => {
        if (n && n.id === id && !n.read) {
            changed = true;
            return { ...n, read: true };
        }
        return n;
    });
    return { changed, notifications: next };
}

/**
 * Mark all notifications as read.
 */
export function markAllNotificationsRead(notifications = []) {
    let count = 0;
    const next = (Array.isArray(notifications) ? notifications : []).map(n => {
        if (n && !n.read) {
            count++;
            return { ...n, read: true };
        }
        return n;
    });
    return { count, notifications: next };
}

/**
 * Remove a single notification by id.
 */
export function removeNotification(notifications = [], id) {
    const list = Array.isArray(notifications) ? notifications : [];
    const next = list.filter(n => !(n && n.id === id));
    return { removed: list.length - next.length, notifications: next };
}

/**
 * Clear either read notifications or all notifications.
 */
export function clearNotifications(notifications = [], { onlyRead = false } = {}) {
    const list = Array.isArray(notifications) ? notifications : [];
    const next = onlyRead ? list.filter(n => n && !n.read) : [];
    return { removed: list.length - next.length, notifications: next };
}

function dayBucket(iso, nowMs) {
    const t = Date.parse(iso);
    if (!Number.isFinite(t) || !Number.isFinite(nowMs)) { return "Earlier"; }
    const dItem = new Date(t);
    const dNow = new Date(nowMs);
    const startNow = new Date(dNow.getFullYear(), dNow.getMonth(), dNow.getDate()).getTime();
    const startItem = new Date(dItem.getFullYear(), dItem.getMonth(), dItem.getDate()).getTime();
    const diffDays = Math.round((startNow - startItem) / 86400000);
    if (diffDays <= 0) { return "Today"; }
    if (diffDays === 1) { return "Yesterday"; }
    return "Earlier";
}

/**
 * Build a sorted, filtered view model of notifications (newest first).
 */
export function getNotificationFeed(notifications = [], {
    filter = "all",
    nowIso = new Date().toISOString(),
} = {}) {
    const pruned = pruneNotifications(notifications, { nowIso });
    const nowMs = Date.parse(nowIso);
    const ordered = pruned.slice().reverse().map(n => ({
        ...n,
        group: dayBucket(n.at, nowMs),
    }));
    const unreadCount = ordered.filter(n => !n.read).length;
    const deferredCount = ordered.filter(n => n.status === "deferred").length;
    const items = filter === "unread" ? ordered.filter(n => !n.read) : ordered;
    return {
        items,
        unreadCount,
        deferredCount,
        totalCount: ordered.length,
    };
}

/**
 * Release all deferred notifications when Focus Mode turns off.
 */
export function releaseDeferredNotifications(notifications = []) {
    let released = 0;
    const next = (Array.isArray(notifications) ? notifications : []).map(n => {
        if (n && n.status === "deferred") {
            released++;
            return { ...n, status: "queued" };
        }
        return n;
    });
    return { released, notifications: next };
}
