import { state } from "#domain/state.js";
import { getNotificationFeed } from "#domain/focus.js";
import { ds } from "#domain/dates.js";
import { TODAY, formatDate } from "#domain/time-math.js";
import { planToday } from "#domain/today-logic.js";
import { dispatch } from "#application/dispatcher.js";
import { navigateTo } from "#ui/kit/nav.js";
import { html } from "#ui/kit/template.js";
import { onAction } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* notifications.js: Modern Notification Center popover/drawer.
   Displays recent & unread notifications, grouped by Today / Yesterday / Earlier,
   backed by the 50-item / 30-day history in state.notifications. */

let notifOpen = false;
let notifFilter = "all";
let lastClearedSnapshot = null;

const KIND_ICONS = {
    reminder: "⏰",
    sleep: "🌙",
    badge: "🏆",
    focus: "🔕",
    timer: "🍅",
    info: "🔔",
};

function fmtRelativeTime(iso) {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) { return ""; }
    const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (diffSec < 60) { return "Just now"; }
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) { return `${diffMin}m ago`; }
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) { return `${diffHr}h ago`; }
    return formatDate(ds(new Date(ms)));
}

function renderGroup(groupName, items) {
    if (!items.length) { return ""; }
    return html`
      <div class="notif-group">
        <div class="notif-group-title">${groupName}</div>
        <ul class="notif-list" role="list">
          ${items.map(n => {
              const icon = KIND_ICONS[n.kind] || "🔔";
              const isDeferred = n.status === "deferred";
              const isUrgent = n.priority === "urgent";
              return html`
                <li class="notif-item${n.read ? "" : " unread"}${isDeferred ? " deferred" : ""}">
                  <button type="button" class="notif-row" data-notif-read="${n.id}" data-notif-view="${n.actionView || ""}">
                    <span class="notif-icon" aria-hidden="true">${icon}</span>
                    <div class="notif-content">
                      <div class="notif-row-head">
                        <span class="notif-title">${n.title}</span>
                        <span class="notif-time">${fmtRelativeTime(n.at)}</span>
                      </div>
                      ${n.body ? html`<p class="notif-body">${n.body}</p>` : ""}
                      ${isDeferred || isUrgent ? html`
                        <div class="notif-tags">
                          ${isDeferred ? html`<span class="los-badge los-badge-warn">Deferred</span>` : ""}
                          ${isUrgent ? html`<span class="los-badge los-badge-active">Urgent</span>` : ""}
                        </div>` : ""}
                    </div>
                    ${n.read ? "" : html`<span class="notif-dot" aria-label="Unread"></span>`}
                  </button>
                  <button type="button" class="notif-dismiss" data-notif-dismiss="${n.id}" aria-label="Dismiss notification">✕</button>
                </li>`;
          })}
        </ul>
      </div>`;
}

export function notificationPanelHtml() {
    const feed = getNotificationFeed(state.notifications, { filter: notifFilter });
    const groups = { Today: [], Yesterday: [], Earlier: [] };
    for (const item of feed.items) {
        (groups[item.group] || groups.Earlier).push(item);
    }
    const hasRead = feed.totalCount > feed.unreadCount;
    return html`
      <div class="notif-head">
        <div class="notif-head-title">
          <b>Notifications</b>
          ${feed.unreadCount > 0 ? html`<span class="los-badge los-badge-active">${feed.unreadCount} unread</span>` : ""}
        </div>
        <div class="notif-head-actions">
          ${feed.unreadCount > 0 ? html`<button type="button" class="link notif-action" data-notif-allread="1">Mark all read</button>` : ""}
          <button type="button" class="nb notif-close" data-notif-close="1" aria-label="Close notifications">✕</button>
        </div>
      </div>
      <div class="notif-tabs" role="tablist" aria-label="Filter notifications">
        <button type="button" class="nb notif-tab" role="tab" aria-selected="${String(notifFilter === "all")}" data-notif-filter="all">All (${feed.totalCount})</button>
        <button type="button" class="nb notif-tab" role="tab" aria-selected="${String(notifFilter === "unread")}" data-notif-filter="unread">Unread (${feed.unreadCount})</button>
      </div>
      <div class="notif-scroll">
        ${feed.items.length
            ? html`${renderGroup("Today", groups.Today)}${renderGroup("Yesterday", groups.Yesterday)}${renderGroup("Earlier", groups.Earlier)}`
            : html`<div class="notif-empty">
                <span aria-hidden="true">${notifFilter === "unread" ? "✨" : "🔔"}</span>
                <b>${notifFilter === "unread" ? "You're all caught up" : "No notifications yet"}</b>
                <p class="meta">Alerts, reminders, and deferred Focus Mode notices appear here.</p>
              </div>`}
      </div>
      <div class="notif-foot">
        <span class="meta">Last 50 or 30 days</span>
        ${feed.totalCount > 0 ? html`
          <div class="notif-foot-actions">
            ${hasRead ? html`<button type="button" class="link" data-notif-clear="read">Clear read</button>` : ""}
            <button type="button" class="link" data-notif-clear="all">Clear all</button>
          </div>` : ""}
      </div>`;
}

/**
 * Feature-detected App Badge sync tied to unread alerts, due habits, open tasks, and active promises.
 * @param {number | { unread?: number, habits?: number, tasks?: number, promises?: number }} unreadOrCounts
 * @param {number} [dueCount]
 */
export function syncAppBadge(unreadOrCounts, dueCount = 0) {
    if (typeof navigator === "undefined") { return; }
    const total = (unreadOrCounts && typeof unreadOrCounts === "object")
        ? ["unread", "habits", "tasks", "promises"].reduce((sum, key) => sum + Math.max(0, Math.round(Number(unreadOrCounts[key]) || 0)), 0)
        : Math.max(0, Math.round(Number(unreadOrCounts) || 0)) + Math.max(0, Math.round(Number(dueCount) || 0));
    try {
        if (total > 0 && typeof navigator.setAppBadge === "function") {
            const p = navigator.setAppBadge(total);
            if (p && typeof p.catch === "function") { p.catch(() => {}); }
        } else if (total === 0 && typeof navigator.clearAppBadge === "function") {
            const p = navigator.clearAppBadge();
            if (p && typeof p.catch === "function") { p.catch(() => {}); }
        }
    } catch {
        /* Badge API unsupported or denied in this browser context. */
    }
}

export function syncNotifications({ focusPanel = false } = {}) {
    if (typeof document === "undefined") { return; }
    const btn = document.getElementById("notif-btn");
    const badge = document.getElementById("notif-badge");
    const panel = document.getElementById("notif-panel");
    const feed = getNotificationFeed(state.notifications, { filter: "all" });

    let dueHabits;
    try {
        const plan = planToday({ t: TODAY() });
        dueHabits = Array.isArray(plan?.pending) ? plan.pending.length : 0;
    } catch {
        dueHabits = 0;
    }
    const openTasks = Array.isArray(state.tasks)
        ? state.tasks.filter(t => t && !t.done && t.status !== "done").length
        : 0;
    const activePromises = Array.isArray(state.promises)
        ? state.promises.filter(p => p && p.status !== "kept" && p.status !== "broken" && p.status !== "archived").length
        : 0;
    syncAppBadge({ unread: feed.unreadCount, habits: dueHabits, tasks: openTasks, promises: activePromises });

    if (badge) {
        badge.textContent = feed.unreadCount > 99 ? "99+" : String(feed.unreadCount);
        badge.hidden = feed.unreadCount === 0;
    }
    if (btn) {
        btn.setAttribute("aria-expanded", String(notifOpen));
        btn.setAttribute("aria-label", feed.unreadCount > 0 ? `Notifications, ${feed.unreadCount} unread` : "Notifications");
    }
    if (panel) {
        panel.hidden = !notifOpen;
        if (notifOpen) {
            // html-safe: notificationPanelHtml() uses the escaping html`...` tagged template
            panel.innerHTML = notificationPanelHtml();
            if (focusPanel) {
                panel.querySelector("[data-notif-close]")?.focus({ preventScroll: true });
            }
        }
    }
}

export function closeNotifications() {
    if (!notifOpen) { return; }
    notifOpen = false;
    syncNotifications();
}

onAction("data-notif-toggle", () => {
    notifOpen = !notifOpen;
    syncNotifications({ focusPanel: notifOpen });
});

onAction("data-notif-close", () => {
    closeNotifications();
    document.getElementById("notif-btn")?.focus();
});

onAction("data-notif-filter", el => {
    notifFilter = el.dataset.notifFilter === "unread" ? "unread" : "all";
    syncNotifications();
});

onAction("data-notif-dismiss", (el, e) => {
    if (e && e.stopPropagation) { e.stopPropagation(); }
    const id = el.dataset.notifDismiss;
    if (id) {
        dispatch("notifications/remove", { id });
    }
    syncNotifications();
});

onAction("data-notif-read", el => {
    const id = el.dataset.notifRead;
    const view = el.dataset.notifView;
    if (id) {
        dispatch("notifications/markRead", { id });
    }
    if (view && ["home", "day", "plan", "insights", "guide", "set", "prof", "palace"].includes(view)) {
        notifOpen = false;
        navigateTo(view, { push: true });
    }
    syncNotifications();
});

onAction("data-notif-allread", () => {
    const res = dispatch("notifications/markAllRead", {});
    if (res && res.count > 0) {
        toast(`Marked ${res.count} notification${res.count === 1 ? "" : "s"} as read.`, false, { tone: "ok" });
    }
    syncNotifications();
});

onAction("data-notif-clear", el => {
    const onlyRead = el.dataset.notifClear === "read";
    lastClearedSnapshot = (state.notifications || []).map(n => ({ ...n }));
    const res = dispatch("notifications/clear", { onlyRead });
    if (res && res.removed > 0) {
        toast(onlyRead ? "Cleared read notifications." : "Cleared notification history.", false, {
            tone: "warn",
            onUndo: () => {
                if (lastClearedSnapshot) {
                    dispatch("notifications/restore", { items: lastClearedSnapshot });
                    lastClearedSnapshot = null;
                    syncNotifications();
                }
            },
        });
    }
    syncNotifications();
});

if (typeof document !== "undefined") {
    document.addEventListener("click", e => {
        if (!notifOpen) { return; }
        const panel = document.getElementById("notif-panel");
        const btn = document.getElementById("notif-btn");
        const path = typeof e.composedPath === "function" ? e.composedPath() : null;
        if (path && ((panel && path.includes(panel)) || (btn && path.includes(btn)))) { return; }
        if (e.target && e.target.isConnected === false) { return; }
        if (e.target && e.target.closest && (e.target.closest("#notif-panel") || e.target.closest("#notif-btn"))) { return; }
        closeNotifications();
    });
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && notifOpen) {
            closeNotifications();
            document.getElementById("notif-btn")?.focus();
        }
    });
}
