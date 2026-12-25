/* chat-memory.js: zero-dependency localStorage conversation memory for confirmed plans and user preferences.
   Enables natural cross-session follow-ups inside the standalone chat core. */

const MAX_PLANS = 10;

export function createChatMemory(storageKey = "cchat-memory-v1") {
    function read() {
        try {
            const raw = typeof localStorage !== "undefined" ? localStorage.getItem(storageKey) : null;
            const parsed = raw ? JSON.parse(raw) : {};
            return {
                confirmedPlans: Array.isArray(parsed?.confirmedPlans) ? parsed.confirmedPlans : [],
                notes: Array.isArray(parsed?.notes) ? parsed.notes : [],
            };
        } catch {
            return { confirmedPlans: [], notes: [] };
        }
    }

    function write(data) {
        const clean = {
            confirmedPlans: (data?.confirmedPlans || []).slice(-MAX_PLANS),
            notes: (data?.notes || []).slice(-20),
        };
        try {
            if (typeof localStorage !== "undefined") {
                localStorage.setItem(storageKey, JSON.stringify(clean));
            }
        } catch { }
        return clean;
    }

    function recordConfirmedAction(card) {
        if (!card || !card.type) { return; }
        const cur = read();
        cur.confirmedPlans.push({
            type: card.type,
            title: String(card.title || card.type),
            items: Array.isArray(card.items) ? card.items.slice(0, 8) : [],
            at: new Date().toISOString(),
        });
        write(cur);
    }

    function addNote(note) {
        const clean = String(note || "").trim();
        if (!clean) { return; }
        const cur = read();
        cur.notes.push({ text: clean, at: new Date().toISOString() });
        write(cur);
    }

    function clear() {
        return write({ confirmedPlans: [], notes: [] });
    }

    function summarizeForPrompt() {
        const cur = read();
        const parts = [];
        if (cur.confirmedPlans.length) {
            const recent = cur.confirmedPlans.slice(-3)
                .map(p => `${p.title}${p.items.length ? ` [${p.items.join(", ")}]` : ""}`)
                .join("; ");
            parts.push(`Recently confirmed in chat: ${recent}.`);
        }
        if (cur.notes.length) {
            const notes = cur.notes.slice(-3).map(n => n.text).join("; ");
            parts.push(`User notes: ${notes}.`);
        }
        return parts.join(" ");
    }

    return { read, recordConfirmedAction, addNote, clear, summarizeForPrompt };
}
