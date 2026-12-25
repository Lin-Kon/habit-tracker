/* chat-registry.js: zero-dependency provider registry factory for the modular chat shell.
   Any chat participant type — AI coach, pets, friends, support inbox, or real people —
   plugs in via registerChatProvider(provider) without changing the dialog shell.

   Provider contract:
   - kind: string ("coach" | "pet" | "friend" | "support" | "person" | ...)
   - listTargets(): Array<{ kind, id, name, emoji, color? }>
   - resolve(id): { kind, id, name, emoji, color?, meta? } | null
   - getStatus(target, ctx): { label: string, state: "on" | "pending" | "off" }
   - getStarters(target): string[]
   - getEmptyCopy(target, ctx): { title: string, subtitle: string }
   - getHistory(target, ctx): Array<{ role: "user" | "assistant", content: string, createdAt?: string|number, evidenceSummary?: string }>
   - getPlaceholder(target, ctx): string
   - getSendLabel(target): string
   - capabilities: { streaming?, clear?, copy?, regenerate? }
   - send(target, text, ctx): Promise<void> | void
   - renderHeaderActions?(target, ctx): string
   - renderCustomBody?(target, ctx): string
   - renderActionBar?(target, ctx): string
   - onOpen?(target, ctx): Promise<void> | void
   - onSelect?(target, ctx): void
   - onClose?(): void
   - onClear?(target, ctx): void
   - onRegenerate?(target, ctx): Promise<void> | void
   - bindEvents?(dlg, target, ctx): void */

export { esc, formatReply } from "./chat-markdown.js";

export function createChatRegistry() {
    const providers = new Map();

    function register(provider) {
        if (!provider || typeof provider.kind !== "string" || !provider.kind.trim()) {
            throw new Error("Chat provider must define a kind");
        }
        providers.set(provider.kind, provider);
        return provider;
    }

    function unregister(kind) {
        return providers.delete(kind);
    }

    function get(kind) {
        return providers.get(kind) || null;
    }

    function list() {
        return [...providers.values()];
    }

    function listTargets() {
        const out = [];
        for (const p of providers.values()) {
            if (typeof p.listTargets === "function") {
                out.push(...p.listTargets());
            }
        }
        return out;
    }

    function clear() {
        providers.clear();
    }

    return { register, unregister, get, list, listTargets, clear };
}

export const defaultRegistry = createChatRegistry();
export const registerChatProvider = provider => defaultRegistry.register(provider);
export const unregisterChatProvider = kind => defaultRegistry.unregister(kind);
export const getChatProvider = kind => defaultRegistry.get(kind);
export const listChatTargets = () => defaultRegistry.listTargets();
