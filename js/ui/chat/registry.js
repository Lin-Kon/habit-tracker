/* registry.js: extensible provider registry and shared text formatting for the standalone chat dialog (chat.js).
   Any chat participant type — AI coach, garden pet, authored friends, developer support,
   or future real people / circle partners — plugs in via registerChatProvider(provider)
   without adding branching to the dialog shell.

   Provider contract:
   - kind: string ("coach" | "pet" | "friend" | "support" | "person" | ...)
   - listTargets(): Array<{ kind, id, name, emoji, color? }>
   - resolve(id): { kind, id, name, emoji, color?, meta? } | null
   - getStatus(target, ctx): { label: string, state: "on" | "pending" | "off" }
   - getStarters(target): string[]
   - getEmptyCopy(target, ctx): { title: string, subtitle: string }
   - getHistory(target, ctx): Array<{ role: "user" | "assistant", content: string }>
   - getPlaceholder(target, ctx): string
   - getSendLabel(target): string
   - capabilities: { streaming?, clear?, copy? }
   - send(target, text, ctx): Promise<void> | void
   - renderHeaderActions?(target, ctx): string
   - renderCustomBody?(target, ctx): string
   - renderActionBar?(target, ctx): string
   - onSelect?(target, ctx): void
   - onClose?(): void
   - onClear?(target, ctx): void
   - bindEvents?(dlg, target, ctx): void */

const providers = new Map();

export function registerChatProvider(provider) {
    if (!provider || !provider.kind) {
        throw new Error("Chat provider must define a kind");
    }
    providers.set(provider.kind, provider);
    return provider;
}

export const getChatProvider = kind => providers.get(kind) || null;

export function listChatTargets() {
    const out = [];
    for (const p of providers.values()) {
        if (typeof p.listTargets === "function") {
            out.push(...p.listTargets());
        }
    }
    return out;
}

export function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
}

export function formatReply(text) {
    const safe = esc(text);
    return safe
        .split(/\n{2,}/)
        .map(block => {
            const lines = block.split("\n");
            const isList = lines.every(l => /^\s*[-*•]\s+/.test(l));
            const inline = s => s
                .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
                .replace(/`([^`]+)`/g, "<code>$1</code>");
            if (isList) {
                return `<ul>${lines.map(l => `<li>${inline(l.replace(/^\s*[-*•]\s+/, ""))}</li>`).join("")}</ul>`;
            }
            return `<p>${lines.map(inline).join("<br>")}</p>`;
        })
        .join("");
}
