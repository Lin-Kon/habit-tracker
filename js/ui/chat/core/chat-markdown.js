/* chat-markdown.js: zero-dependency, XSS-safe lightweight markdown formatter for chat messages. */

const SAFE_URL_RE = /^(?:https?:\/\/|mailto:|\/(?!\/)|#)/i;

export function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => (
        { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]
    ));
}

function sanitizeUrl(rawUrl) {
    const trimmed = String(rawUrl || "").trim();
    if (!SAFE_URL_RE.test(trimmed)) { return ""; }
    return trimmed;
}

function formatInline(escaped) {
    const tokens = [];
    const stash = html => {
        const idx = tokens.push(html) - 1;
        return `@@CCHAT_TOK_${idx}@@`;
    };

    let out = escaped.replace(/\x60([^\x60]+)\x60/g, (_m, code) => stash(`<code>${code}</code>`));

    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, url) => {
        const raw = url.replace(/&amp;/g, "&");
        const safe = sanitizeUrl(raw);
        if (!safe) { return match; }
        return stash(`<a href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    });

    out = out
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/~~(.+?)~~/g, "<del>$1</del>")
        .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1<em>$2</em>");

    return out.replace(/@@CCHAT_TOK_(\d+)@@/g, (m, i) => tokens[Number(i)] ?? m);
}

function renderBlock(block) {
    const trimmed = block.trim();
    if (!trimmed) { return ""; }

    const lines = block.split("\n");

    const headingMatch = lines.length === 1 && lines[0].match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
        const level = headingMatch[1].length;
        const tag = level === 1 ? "h3" : level === 2 ? "h4" : "h5";
        return `<${tag} class="cchat-md-h">${formatInline(headingMatch[2])}</${tag}>`;
    }

    if (lines.every(l => /^\s*[-*•]\s+/.test(l))) {
        return `<ul>${lines.map(l => `<li>${formatInline(l.replace(/^\s*[-*•]\s+/, ""))}</li>`).join("")}</ul>`;
    }

    if (lines.every(l => /^\s*\d+[.)]\s+/.test(l))) {
        return `<ol>${lines.map(l => `<li>${formatInline(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("")}</ol>`;
    }

    if (lines.every(l => /^\s*&gt;\s?/.test(l))) {
        const inner = lines.map(l => formatInline(l.replace(/^\s*&gt;\s?/, ""))).join("<br>");
        return `<blockquote>${inner}</blockquote>`;
    }

    return `<p>${lines.map(formatInline).join("<br>")}</p>`;
}

export function formatReply(text) {
    const source = String(text ?? "");
    if (!source) { return ""; }

    const parts = [];
    const fenceRe = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
    let cursor = 0;
    let match;

    while ((match = fenceRe.exec(source)) !== null) {
        const before = source.slice(cursor, match.index);
        if (before) {
            parts.push(...esc(before).split(/\n{2,}/).map(renderBlock).filter(Boolean));
        }
        const lang = esc(match[1] || "");
        const code = esc(match[2].replace(/\n$/, ""));
        const langBadge = lang ? `<div class="cchat-code-hd"><span>${lang}</span></div>` : "";
        parts.push(`<div class="cchat-code">${langBadge}<pre><code>${code}</code></pre></div>`);
        cursor = match.index + match[0].length;
    }

    const tail = source.slice(cursor);
    if (tail) {
        parts.push(...esc(tail).split(/\n{2,}/).map(renderBlock).filter(Boolean));
    }

    return parts.join("");
}
