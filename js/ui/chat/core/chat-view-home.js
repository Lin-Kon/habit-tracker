/* chat-view-home.js: pure view renderers for the Chats inbox homepage and New/Connect picker. */

import { ICONS } from "./chat-icons.js";
import { esc } from "./chat-markdown.js";

export function parseMs(value) {
    if (!value) { return 0; }
    const ms = value instanceof Date ? value.getTime() : Date.parse(value);
    return Number.isFinite(ms) ? ms : 0;
}

export function plainPreview(text, audio) {
    const clean = String(text || "")
        .replace(/\x60\x60\x60[\s\S]*?\x60\x60\x60/g, "[code]")
        .replace(/[*_\x60~#>]/g, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
    if (clean) { return clean; }
    if (audio) { return audio.label ? `Voice · ${audio.label}` : "Voice message"; }
    return "";
}

export function roleLabelFor(kind) {
    if (!kind) { return ""; }
    const map = { coach: "Coach", pet: "Pet", friend: "Friend", support: "Support", person: "Direct" };
    return map[kind] || `${kind.charAt(0).toUpperCase()}${kind.slice(1)}`;
}

export function buildConversationList({
    registry,
    ctx,
    getCombinedHistory,
    drafts,
    targetKey,
    query,
}) {
    const rawTargets = registry.listTargets();
    const rows = rawTargets.map((item, idx) => {
        const provider = registry.get(item.kind);
        const resolved = provider?.resolve(item.id) || item;
        const history = getCombinedHistory(provider, resolved, ctx);
        const lastMsg = history.length ? history[history.length - 1] : null;
        const status = provider?.getStatus?.(resolved, ctx) || { label: "", state: "on" };
        const draft = drafts.get(targetKey(resolved)) || "";
        const emptySub = provider?.getEmptyCopy?.(resolved, ctx)?.subtitle || "";
        const previewText = draft.trim()
            ? `Draft: ${plainPreview(draft)}`
            : (lastMsg ? plainPreview(lastMsg.content, lastMsg.audio) : plainPreview(emptySub) || "Start a conversation");
        const lastAt = lastMsg?.createdAt || lastMsg?.timestamp || null;
        return {
            target: resolved,
            status,
            previewText,
            isDraft: Boolean(draft.trim()),
            lastAt,
            lastMs: parseMs(lastAt),
            msgCount: history.length,
            roleLabel: resolved.roleLabel || roleLabelFor(resolved.kind),
            order: idx,
        };
    });

    rows.sort((a, b) => {
        if (a.lastMs !== b.lastMs) { return b.lastMs - a.lastMs; }
        if ((a.msgCount > 0) !== (b.msgCount > 0)) { return b.msgCount > 0 ? 1 : -1; }
        return a.order - b.order;
    });

    const q = String(query || "").trim().toLowerCase();
    if (!q) { return rows; }
    return rows.filter(r => (
        String(r.target.name || "").toLowerCase().includes(q)
        || String(r.roleLabel || "").toLowerCase().includes(q)
        || String(r.previewText || "").toLowerCase().includes(q)
    ));
}

function renderConversationRow(r, { prefs, resolveAccent, getDefaultAccent, formatTime }) {
    const accent = resolveAccent(r.target.color || getDefaultAccent());
    const timeStr = prefs.showTimestamps && r.lastAt ? formatTime(r.lastAt) : "";
    const idAttr = r.target.id ? ` data-cc-fid="${esc(r.target.id)}"` : "";
    return `<button type="button" class="cchat-row" data-cc-open="${esc(r.target.kind)}"${idAttr} style="--m:${accent}">
        <span class="cchat-row-av" aria-hidden="true">
            <span>${esc(r.target.emoji)}</span>
            <i class="cchat-dot ${esc(r.status.state)}"></i>
        </span>
        <span class="cchat-row-body">
            <span class="cchat-row-top">
                <span class="cchat-row-name">${esc(r.target.name)}</span>
                <span class="cchat-row-meta">
                    ${timeStr ? `<time class="cchat-time">${esc(timeStr)}</time>` : ""}
                </span>
            </span>
            <span class="cchat-row-sub">
                <span class="cchat-row-prev${r.isDraft ? " is-draft" : ""}">${esc(r.previewText)}</span>
                <span class="cchat-row-role">${esc(r.roleLabel)}</span>
            </span>
        </span>
    </button>`;
}

export function renderHomeView({
    allRows,
    state,
    prefs,
    resolveAccent,
    getDefaultAccent,
    formatTime,
}) {
    const kinds = [...new Set(allRows.map(r => r.target.kind))];
    const chips = [
        { id: "all", label: "All" },
        { id: "active", label: "Active" },
        ...kinds.map(k => ({ id: `kind:${k}`, label: roleLabelFor(k) })),
    ];

    const filtered = allRows.filter(r => {
        if (state.filter === "active") { return r.msgCount > 0 || r.isDraft; }
        if (state.filter.startsWith("kind:")) { return r.target.kind === state.filter.slice(5); }
        return true;
    });

    const recent = filtered.filter(r => r.msgCount > 0 || r.isDraft);
    const others = filtered.filter(r => r.msgCount === 0 && !r.isDraft);
    const showSections = state.filter === "all" && !state.query.trim() && recent.length > 0 && others.length > 0;
    const rowOpts = { prefs, resolveAccent, getDefaultAccent, formatTime };

    let rowsHtml;
    if (!filtered.length) {
        rowsHtml = `<div class="cchat-home-empty">
            <p>${state.query ? `No chats matching "${esc(state.query)}".` : "No chats in this view yet."}</p>
            ${(state.query || state.filter !== "all") ? `<button type="button" class="cchat-chip" data-cc-clear-search="1">Show all chats</button>` : ""}
        </div>`;
    } else if (showSections) {
        rowsHtml = `<div class="cchat-section-lbl">Recent</div>${recent.map(r => renderConversationRow(r, rowOpts)).join("")}<div class="cchat-section-lbl">More chats</div>${others.map(r => renderConversationRow(r, rowOpts)).join("")}`;
    } else {
        rowsHtml = filtered.map(r => renderConversationRow(r, rowOpts)).join("");
    }

    const activeCount = allRows.filter(r => r.msgCount > 0).length;

    return `
        <div class="cchat-shell" data-density="${esc(prefs.density)}">
            <header class="cchat-hd cchat-hd-home">
                <div class="cchat-hd-top">
                    <div class="cchat-id">
                        <div class="cchat-id-text">
                            <h2 id="cchatTitle">Chats</h2>
                            <span class="cchat-pill on"><i></i>${activeCount ? `${activeCount} active · ` : ""}${allRows.length} total</span>
                        </div>
                    </div>
                    <div class="cchat-hd-acts">
                        <button type="button" class="cchat-iconbtn cchat-gear-btn" data-cc-settings="1" aria-label="Chat settings" title="Chat settings">${ICONS.gear}</button>
                        <button type="button" class="cchat-new-btn" data-cc-new="1" aria-label="New or connect chat">${ICONS.plus}<span>New</span></button>
                        <button type="button" class="cchat-iconbtn cchat-close" data-cc-close="1" aria-label="Close chat">${ICONS.close}</button>
                    </div>
                </div>
                <label class="cchat-search">
                    ${ICONS.search}
                    <input type="search" id="cchatSearch" placeholder="Search chats..." value="${esc(state.query)}" aria-label="Search chats" />
                </label>
                <div class="cchat-filters" role="tablist" aria-label="Filter chats">
                    ${chips.map(c => `<button type="button" class="cchat-filter${state.filter === c.id ? " on" : ""}" data-cc-filter="${esc(c.id)}" aria-pressed="${state.filter === c.id ? "true" : "false"}">${esc(c.label)}</button>`).join("")}
                </div>
            </header>
            <div class="cchat-inbox" id="cchatInbox" role="list" aria-label="Chat history">${rowsHtml}</div>
        </div>`;
}

export function renderConnectView({
    targets,
    actions,
    resolveAccent,
    getDefaultAccent,
}) {
    const targetsHtml = targets.map(t => {
        const accent = resolveAccent(t.color || getDefaultAccent());
        const idAttr = t.id ? ` data-cc-fid="${esc(t.id)}"` : "";
        return `<button type="button" class="cchat-row" data-cc-open="${esc(t.kind)}"${idAttr} style="--m:${accent}">
            <span class="cchat-row-av" aria-hidden="true"><span>${esc(t.emoji)}</span></span>
            <span class="cchat-row-body">
                <span class="cchat-row-top">
                    <span class="cchat-row-name">${esc(t.name)}</span>
                    <span class="cchat-row-role">${esc(roleLabelFor(t.kind))}</span>
                </span>
                <span class="cchat-row-prev">Open conversation</span>
            </span>
            <span class="cchat-row-chev">${ICONS.chevron}</span>
        </button>`;
    }).join("");

    const actionsHtml = actions.length
        ? `<div class="cchat-section-lbl">Connect or add</div>` + actions.map((a, idx) => `
            <button type="button" class="cchat-row cchat-connect-act" data-cc-connect-idx="${idx}">
                <span class="cchat-row-av" aria-hidden="true"><span>${esc(a.emoji || "➕")}</span></span>
                <span class="cchat-row-body">
                    <span class="cchat-row-top"><span class="cchat-row-name">${esc(a.title)}</span></span>
                    <span class="cchat-row-prev">${esc(a.subtitle || "")}</span>
                </span>
                <span class="cchat-row-chev">${ICONS.chevron}</span>
            </button>`).join("")
        : "";

    return `
        <div class="cchat-shell">
            <header class="cchat-hd">
                <div class="cchat-hd-top">
                    <div class="cchat-id">
                        <button type="button" class="cchat-iconbtn cchat-back" data-cc-home="1" aria-label="Back to chats">${ICONS.back}</button>
                        <div class="cchat-id-text">
                            <h2 id="cchatTitle">New chat</h2>
                            <span class="cchat-pill">Choose a participant or connect a new one</span>
                        </div>
                    </div>
                    <div class="cchat-hd-acts">
                        <button type="button" class="cchat-iconbtn cchat-close" data-cc-close="1" aria-label="Close chat">${ICONS.close}</button>
                    </div>
                </div>
            </header>
            <div class="cchat-inbox">
                <div class="cchat-section-lbl">Available chats</div>
                ${targetsHtml}
                ${actionsHtml}
            </div>
        </div>`;
}
