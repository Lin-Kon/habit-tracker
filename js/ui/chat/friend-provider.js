import { state } from "#domain/state.js";
import { FRIEND_STYLE_TIPS } from "#domain/dialogue/friend-dialogue.js";
import { dispatch } from "#application/dispatcher.js";
import { getVault } from "#application/ports.js";
import { mentor } from "../mentor.js";
import { esc, registerChatProvider } from "./registry.js";

/* friend-provider.js: authored offline companion chat provider using unified chat features. */
const FRIEND_COLORS = ["var(--indigo)", "var(--pink)", "var(--moss)", "var(--emerald)"];
const friendColorFor = (id, index = 0) => {
    const idx = index >= 0 ? index : 0;
    return FRIEND_COLORS[(idx + String(id || "").length) % FRIEND_COLORS.length];
};

const FRIEND_STARTERS = [
    "I want a quiet evening",
    "I learned something interesting today",
    "Tell me something light",
    "How is the garden doing?"
];

const friendIdeasById = new Map();
const pendingFriendTurns = new Map();
const pendingFriendTimers = new Map();

function clearPendingFriendTurn(friendId) {
    const timer = pendingFriendTimers.get(friendId);
    if (timer) {
        clearTimeout(timer);
        pendingFriendTimers.delete(friendId);
    }
    pendingFriendTurns.delete(friendId);
}

registerChatProvider({
    kind: "friend",
    capabilities: { streaming: false, clear: false, copy: true },
    listTargets() {
        return (state.friends || []).filter(Boolean).map((f, i) => ({
            kind: "friend",
            id: f.id,
            name: f.name,
            emoji: f.emoji,
            gender: f.gender || "",
            color: friendColorFor(f.id, i) || mentor().color
        }));
    },
    resolve(id) {
        const list = (state.friends || []).filter(Boolean);
        const idx = list.findIndex(x => x.id === id);
        const f = idx >= 0 ? list[idx] : (list[0] || null);
        if (!f) { return null; }
        return {
            kind: "friend",
            id: f.id,
            name: f.name,
            emoji: f.emoji,
            gender: f.gender || "",
            color: friendColorFor(f.id, idx >= 0 ? idx : 0),
            meta: f
        };
    },
    getStatus: target => ({ label: `${target.meta.style} · Offline-ready`, state: "on" }),
    getStarters: () => FRIEND_STARTERS,
    getEmptyCopy: target => ({
        title: `Chat with ${target.name}`,
        subtitle: FRIEND_STYLE_TIPS[target.meta.style] || target.meta.line || "No agenda. Say whatever feels natural."
    }),
    getHistory(target) {
        const vault = getVault();
        const base = (state.friendMessages || [])
            .filter(msg => msg.friendId === target.id)
            .map(msg => ({
                role: msg.from === "user" ? "user" : "assistant",
                content: vault.fieldLocked(msg, "text")
                    ? "🔒 Locked message — unlock the Vault to read."
                    : vault.fieldGet(msg, "text", vault.friendMsgKey(msg)),
                createdAt: msg.at || null,
            }));
        const ideas = friendIdeasById.get(target.id) || [];
        const sorted = !ideas.length
            ? base
            : [...base, ...ideas].sort((a, b) => (Date.parse(a.createdAt || "") || 0) - (Date.parse(b.createdAt || "") || 0));
        const pending = pendingFriendTurns.get(target.id);
        if (!pending) { return sorted; }
        return [
            ...sorted,
            pending,
            { role: "assistant", content: "", createdAt: null },
        ];
    },
    getPlaceholder: target => `Message ${target.name}...`,
    getSendLabel: () => "Send",
    renderHeaderActions: target => `<button type="button" class="cchat-iconbtn" data-cc-suggest="${esc(target.id)}">Idea</button>`,
    bindEvents(dlg, target, ctx) {
        dlg.querySelectorAll("[data-cc-suggest]").forEach(b => b.addEventListener("click", () => {
            const friendId = b.dataset.ccSuggest;
            const res = dispatch("friends/recommend", { id: friendId });
            if (res?.ok && res.ideas?.length) {
                const list = friendIdeasById.get(friendId) || [];
                list.push({
                    role: "assistant",
                    content: `**Idea (${res.style}):** ${res.ideas[0]}`,
                    createdAt: new Date().toISOString(),
                });
                friendIdeasById.set(friendId, list);
                ctx.renderDialog();
            }
        }));
    },
    onSelect(target) {
        dispatch("friends/select", { id: target.id });
    },
    onClose() {
        for (const friendId of pendingFriendTimers.keys()) {
            clearPendingFriendTurn(friendId);
        }
    },
    send(target, prompt, ctx) {
        if (!prompt || pendingFriendTimers.has(target.id)) { return; }
        pendingFriendTurns.set(target.id, {
            role: "user",
            content: prompt,
            createdAt: new Date().toISOString(),
        });
        ctx.renderDialog();
        const timer = setTimeout(() => {
            pendingFriendTimers.delete(target.id);
            pendingFriendTurns.delete(target.id);
            const res = dispatch("friends/chat", { id: target.id, text: prompt });
            if (res?.ok) {
                ctx.renderDialog();
                ctx.redrawApp();
            } else {
                ctx.renderDialog();
            }
        }, 420);
        pendingFriendTimers.set(target.id, timer);
    }
});
