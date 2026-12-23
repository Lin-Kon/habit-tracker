import { state } from "#domain/state.js";
import { safeColor } from "#domain/habits.js";
import { FRIEND_STYLE_TIPS } from "#domain/dialogue/friend-dialogue.js";
import { dispatch } from "#application/dispatcher.js";
import { toast } from "#ui/kit/toast.js";
import { mentor } from "../mentor.js";
import { esc, registerChatProvider } from "./registry.js";

/* friend-provider.js: authored offline companion chat provider. */
const FRIEND_STARTERS = [
    "I want a quiet evening",
    "I learned something interesting today",
    "Tell me something light",
    "How is the garden doing?"
];

registerChatProvider({
    kind: "friend",
    capabilities: { streaming: false, clear: false, copy: true },
    listTargets() {
        return (state.friends || []).filter(Boolean).map(f => ({
            kind: "friend",
            id: f.id,
            name: f.name,
            emoji: f.emoji,
            color: mentor().color
        }));
    },
    resolve(id) {
        const list = state.friends || [];
        const f = list.find(x => x && x.id === id) || list[0] || null;
        if (!f) { return null; }
        return { kind: "friend", id: f.id, name: f.name, emoji: f.emoji, color: safeColor(mentor().color), meta: f };
    },
    getStatus: target => ({ label: `${target.meta.style} · Offline-ready`, state: "on" }),
    getStarters: () => FRIEND_STARTERS,
    getEmptyCopy: target => ({
        title: `Chat with ${target.name}`,
        subtitle: FRIEND_STYLE_TIPS[target.meta.style] || target.meta.line || "No agenda. Say whatever feels natural."
    }),
    getHistory(target) {
        return (state.friendMessages || [])
            .filter(msg => msg.friendId === target.id)
            .map(msg => ({ role: msg.from === "user" ? "user" : "assistant", content: msg.text }));
    },
    getPlaceholder: target => `Message ${target.name}...`,
    getSendLabel: () => "Send",
    renderHeaderActions: target => `<button type="button" class="cchat-iconbtn" data-cc-suggest="${esc(target.id)}">Idea</button>`,
    bindEvents(dlg) {
        dlg.querySelectorAll("[data-cc-suggest]").forEach(b => b.addEventListener("click", () => {
            const res = dispatch("friends/recommend", { id: b.dataset.ccSuggest });
            if (res?.ok && res.ideas?.length) {
                toast(`${res.friend.name} (${res.style}): ${res.ideas[0]}`);
            }
        }));
    },
    onSelect(target) {
        dispatch("friends/select", { id: target.id });
    },
    send(target, prompt, ctx) {
        if (!prompt) { return; }
        const res = dispatch("friends/chat", { id: target.id, text: prompt });
        if (res?.ok) {
            ctx.renderDialog();
            ctx.redrawApp();
        }
    }
});
