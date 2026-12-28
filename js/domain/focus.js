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

function localDayKey(iso) {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) { return ""; }
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Stable deduplication key for collapsing repeated reminders on the same day.
 * @param {any} n
 */
export function notificationDedupeKey(n) {
    if (!n || typeof n !== "object") { return ""; }
    if (n.dedupeKey && typeof n.dedupeKey === "string") { return n.dedupeKey; }
    const titleNorm = String(n.title || "").trim().toLowerCase();
    const kind = String(n.kind || "info").toLowerCase();
    const day = localDayKey(n.at || n.createdAt);
    return `${kind}|${titleNorm}|${day}`;
}

/**
 * Enqueue a notification, automatically deduplicating same-day repeats,
 * respecting active snoozes, deferring when Focus Mode silences it,
 * and pruning history to the latest 50 items / 30 days.
 * @param {any[]} [notifications]
 * @param {any} [focusMode]
 * @param {{ id?: string, title?: string, body?: string, priority?: string, kind?: string, actionView?: string, dedupeKey?: string, meta?: object, at?: string }} [opts]
 */
export function enqueueNotification(notifications = [], focusMode = DEFAULT_FOCUS_STATE, {
    id,
    title,
    body = "",
    priority = "normal",
    kind = "info",
    actionView = "",
    dedupeKey = "",
    meta = null,
    at = new Date().toISOString(),
} = {}) {
    if (!title || typeof title !== "string" || !title.trim()) {
        return { ok: false, error: "Alert title is required.", notifications };
    }
    const list = Array.isArray(notifications) ? notifications.filter(Boolean) : [];
    const active = isFocusActive(focusMode, at);
    const silenced = active && !(priority === "urgent" && focusMode.allowUrgent !== false);
    const normTitle = title.trim();
    const normKind = String(kind || "info");
    const resolvedKey = dedupeKey || notificationDedupeKey({ title: normTitle, kind: normKind, at });

    // If an active reminder with the same dedupeKey already exists, update it in place instead of duplicating.
    const existingIdx = list.findIndex(n => notificationDedupeKey(n) === resolvedKey);
    if (existingIdx >= 0) {
        const existing = list[existingIdx];
        const snoozeMs = existing.snoozedUntil ? Date.parse(existing.snoozedUntil) : NaN;
        const atMs = Date.parse(at);
        if (existing.status === "snoozed" && Number.isFinite(snoozeMs) && Number.isFinite(atMs) && snoozeMs > atMs) {
            return {
                ok: true,
                notification: existing,
                silenced: true,
                deduped: true,
                notifications: list,
            };
        }
        const updated = {
            ...existing,
            title: normTitle,
            body: String(body || existing.body || ""),
            priority: ["low", "normal", "urgent"].includes(priority) ? priority : existing.priority,
            actionView: String(actionView || existing.actionView || ""),
            dedupeKey: resolvedKey,
            ...(meta && typeof meta === "object" ? { meta: { ...(existing.meta || {}), ...meta } } : {}),
            at,
            updatedAt: at,
            repeatCount: Math.max(1, Number(existing.repeatCount) || 1) + 1,
            status: silenced ? "deferred" : "queued",
            read: false,
            snoozedUntil: null,
        };
        const nextList = list.slice();
        nextList[existingIdx] = updated;
        return {
            ok: true,
            notification: updated,
            silenced,
            deduped: true,
            notifications: pruneNotifications(nextList, { nowIso: at }),
        };
    }

    const item = {
        id: id || `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: normTitle,
        body: String(body || ""),
        priority: ["low", "normal", "urgent"].includes(priority) ? priority : "normal",
        kind: normKind,
        actionView: String(actionView || ""),
        dedupeKey: resolvedKey,
        repeatCount: 1,
        ...(meta && typeof meta === "object" ? { meta: { ...meta } } : {}),
        at,
        createdAt: at,
        updatedAt: at,
        status: silenced ? "deferred" : "queued",
        read: false,
    };
    const next = pruneNotifications([...list, item], { nowIso: at });
    return {
        ok: true,
        notification: item,
        silenced,
        deduped: false,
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
 * Snooze a notification (and collapse any same-key legacy duplicates) until `untilIso` or `minutes` from now.
 */
export function snoozeNotification(notifications = [], id, {
    minutes = 30,
    untilIso = null,
    nowIso = new Date().toISOString(),
} = {}) {
    const list = Array.isArray(notifications) ? notifications.filter(Boolean) : [];
    const target = list.find(n => n.id === id);
    if (!target) { return { ok: false, error: "Alert not found.", notifications: list }; }
    const nowMs = Date.parse(nowIso);
    const computedUntil = untilIso && Number.isFinite(Date.parse(untilIso))
        ? untilIso
        : new Date((Number.isFinite(nowMs) ? nowMs : Date.now()) + Math.max(1, Number(minutes) || 30) * 60000).toISOString();
    const key = notificationDedupeKey(target);
    const next = list
        .filter(n => n.id === id || notificationDedupeKey(n) !== key)
        .map(n => n.id === id
            ? {
                ...n,
                status: "snoozed",
                snoozedUntil: computedUntil,
                read: true,
                updatedAt: nowIso,
            }
            : n);
    return { ok: true, snoozedUntil: computedUntil, notifications: next };
}

/**
 * Wake a snoozed notification immediately.
 */
export function unsnoozeNotification(notifications = [], id, { nowIso = new Date().toISOString() } = {}) {
    const list = Array.isArray(notifications) ? notifications.filter(Boolean) : [];
    let found = false;
    const next = list.map(n => {
        if (n.id === id) {
            found = true;
            return {
                ...n,
                status: "queued",
                snoozedUntil: null,
                read: false,
                at: nowIso,
                updatedAt: nowIso,
            };
        }
        return n;
    });
    return { ok: found, notifications: next };
}

/**
 * Release any snoozed notifications whose snooze window has passed.
 */
export function releaseExpiredSnoozes(notifications = [], { nowIso = new Date().toISOString() } = {}) {
    const nowMs = Date.parse(nowIso);
    let released = 0;
    const next = (Array.isArray(notifications) ? notifications : []).map(n => {
        if (n && n.status === "snoozed" && n.snoozedUntil) {
            const untilMs = Date.parse(n.snoozedUntil);
            if (Number.isFinite(untilMs) && Number.isFinite(nowMs) && untilMs <= nowMs) {
                released++;
                return {
                    ...n,
                    status: "queued",
                    snoozedUntil: null,
                    read: false,
                    at: nowIso,
                    updatedAt: nowIso,
                };
            }
        }
        return n;
    });
    return { released, notifications: next };
}

/**
 * Build a sorted, deduplicated, filtered view model of notifications (newest first).
 * Collapses same-day duplicate reminders so only the latest shows action buttons,
 * and separates actively snoozed reminders into `snoozedItems`.
 */
export function getNotificationFeed(notifications = [], {
    filter = "all",
    nowIso = new Date().toISOString(),
} = {}) {
    const pruned = pruneNotifications(notifications, { nowIso });
    const nowMs = Date.parse(nowIso);
    const newestFirst = pruned.slice().reverse();

    const byKey = new Map();
    const snoozedItems = [];
    for (const n of newestFirst) {
        const key = notificationDedupeKey(n);
        const untilMs = n.snoozedUntil ? Date.parse(n.snoozedUntil) : NaN;
        const isActiveSnooze = n.status === "snoozed" && Number.isFinite(untilMs) && Number.isFinite(nowMs) && untilMs > nowMs;
        if (isActiveSnooze) {
            if (!byKey.has(key)) {
                byKey.set(key, { item: n, snoozed: true, count: Math.max(1, Number(n.repeatCount) || 1), ids: [n.id] });
                snoozedItems.push({ ...n, group: dayBucket(n.at, nowMs), collapsedIds: [n.id] });
            } else {
                byKey.get(key).ids.push(n.id);
            }
            continue;
        }
        if (!byKey.has(key)) {
            byKey.set(key, {
                item: {
                    ...n,
                    group: dayBucket(n.at, nowMs),
                    repeatCount: Math.max(1, Number(n.repeatCount) || 1),
                    collapsedIds: [n.id],
                },
                snoozed: false,
                count: Math.max(1, Number(n.repeatCount) || 1),
                ids: [n.id],
            });
        } else {
            const entry = byKey.get(key);
            if (!entry.snoozed) {
                entry.count += Math.max(1, Number(n.repeatCount) || 1);
                entry.ids.push(n.id);
                entry.item.repeatCount = entry.count;
                entry.item.collapsedIds = entry.ids;
                if (!n.read) { entry.item.read = false; }
            }
        }
    }

    const ordered = [...byKey.values()].filter(e => !e.snoozed).map(e => e.item);
    const unreadCount = ordered.filter(n => !n.read).length;
    const deferredCount = ordered.filter(n => n.status === "deferred").length;
    const items = filter === "unread" ? ordered.filter(n => !n.read) : ordered;
    return {
        items,
        snoozedItems,
        snoozedCount: snoozedItems.length,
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
