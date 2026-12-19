/* focus.js: Notifications queue & Focus Mode silencing (pure domain module).
   Queues non-urgent notifications while Focus Mode is active and exposes only
   allowed alerts (e.g. urgent) until Focus Mode ends. */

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

/**
 * Enqueue a notification, automatically deferring it if Focus Mode silences it.
 */
export function enqueueNotification(notifications = [], focusMode = DEFAULT_FOCUS_STATE, {
    id,
    title,
    body = "",
    priority = "normal",
    at = new Date().toISOString(),
} = {}) {
    if (!title || typeof title !== "string" || !title.trim()) {
        return { ok: false, error: "Alert title is required.", notifications };
    }
    const active = isFocusActive(focusMode, at);
    const silenced = active && !(priority === "urgent" && focusMode.allowUrgent !== false);
    const item = {
        id: id || `ntf_${Date.now()}`,
        title: title.trim(),
        body: String(body || ""),
        priority: ["low", "normal", "urgent"].includes(priority) ? priority : "normal",
        at,
        status: silenced ? "deferred" : "queued",
        read: false,
    };
    return {
        ok: true,
        notification: item,
        silenced,
        notifications: [...(Array.isArray(notifications) ? notifications : []), item],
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
