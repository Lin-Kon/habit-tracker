/* chat-actions.js: zero-dependency, plug-and-play data query & confirm-gated action bridge
   for the standalone companion chat core. Host apps inject their own queries and actions
   via createChatShell({ bridge }) so the chat works intelligently in any app. */

const CONFIRM_RE = /^(?:yes|yeah|yep|yup|sure|ok|okay|confirm|confirmed|do it|go ahead|create it|save it|add it|sounds good|approved|please do|let'?s do it)[.!]?$/i;
const ACTION_BLOCK_RE = /```action\s*\n([\s\S]*?)```/i;
const QUERY_BLOCK_RE = /```query\s*\n([\s\S]*?)```/i;

export function isConfirmPhrase(text) {
    return CONFIRM_RE.test(String(text || "").trim());
}

export function extractQueryRequest(text) {
    const raw = String(text || "");
    const match = QUERY_BLOCK_RE.exec(raw);
    if (!match) { return null; }
    try {
        const parsed = JSON.parse(match[1].trim());
        if (!parsed || typeof parsed !== "object" || typeof parsed.name !== "string") { return null; }
        return {
            name: parsed.name.trim(),
            params: parsed.params && typeof parsed.params === "object" ? parsed.params : {},
            cleanText: raw.replace(match[0], "").trim(),
        };
    } catch {
        return null;
    }
}

export function extractActionProposal(text) {
    const raw = String(text || "");
    const match = ACTION_BLOCK_RE.exec(raw);
    if (!match) { return { cleanText: raw, proposal: null }; }
    try {
        const parsed = JSON.parse(match[1].trim());
        if (!parsed || typeof parsed !== "object" || typeof parsed.type !== "string") {
            return { cleanText: raw, proposal: null };
        }
        const cleanText = raw.replace(match[0], "").replace(/\n{3,}/g, "\n\n").trim();
        return {
            cleanText,
            proposal: {
                type: parsed.type,
                title: String(parsed.title || parsed.type),
                subtitle: String(parsed.subtitle || ""),
                items: Array.isArray(parsed.items) ? parsed.items.map(String).slice(0, 8) : [],
                payload: parsed.payload && typeof parsed.payload === "object" ? parsed.payload : {},
            },
        };
    } catch {
        return { cleanText: raw, proposal: null };
    }
}

export function createActionBridge({ queries = {}, actions = {} } = {}) {
    async function runQuery(name, params = {}) {
        const fn = queries[name];
        if (typeof fn !== "function") {
            return { ok: false, error: `Unknown query: ${name}` };
        }
        try {
            const data = await fn(params);
            return { ok: true, data };
        } catch (err) {
            return { ok: false, error: err?.message || "Query failed." };
        }
    }

    function listQueries() {
        return Object.keys(queries);
    }

    function listActions() {
        return Object.entries(actions).map(([type, def]) => ({
            type,
            label: def?.label || type,
            description: def?.description || "",
        }));
    }

    function propose(type, payload = {}, meta = {}) {
        const def = actions[type];
        if (!def || typeof def.execute !== "function") { return null; }
        if (typeof def.validate === "function" && !def.validate(payload)) { return null; }
        return {
            kind: "action",
            id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type,
            title: String(meta.title || def.label || type),
            subtitle: String(meta.subtitle || def.description || ""),
            items: Array.isArray(meta.items) ? meta.items.map(String).slice(0, 8) : [],
            payload,
            status: "pending",
        };
    }

    async function executeProposal(proposal) {
        if (!proposal || !proposal.type) {
            return { ok: false, error: "Invalid action proposal." };
        }
        const def = actions[proposal.type];
        if (!def || typeof def.execute !== "function") {
            return { ok: false, error: `Action "${proposal.type}" is not registered.` };
        }
        if (typeof def.validate === "function" && !def.validate(proposal.payload)) {
            return { ok: false, error: "Action payload is invalid." };
        }
        try {
            const res = await def.execute(proposal.payload);
            if (res && typeof res === "object" && "ok" in res) { return res; }
            return { ok: true, result: res };
        } catch (err) {
            return { ok: false, error: err?.message || "Action failed." };
        }
    }

    function describeCapabilities() {
        const qList = listQueries();
        const aList = listActions();
        const lines = [];
        if (qList.length) {
            lines.push(`Available live app data queries: ${qList.join(", ")}.`);
            lines.push("If you need live data before answering, reply with only a fenced ```query JSON block like {\"name\":\"tasks.open\"}.");
        }
        if (aList.length) {
            lines.push(`Available confirm-gated actions: ${aList.map(a => `${a.type} (${a.description || a.label})`).join("; ")}.`);
            lines.push("When the user asks to create a task, habit, goal, or plan, explain it briefly and append a fenced ```action JSON block with { type, title, subtitle, items, payload }. Never claim it is already created until the user confirms.");
        }
        return lines.join(" ");
    }

    return {
        runQuery,
        listQueries,
        listActions,
        propose,
        executeProposal,
        describeCapabilities,
    };
}

export function buildSmartSuggestions({ lastMessage, provider, target, history = [], ctx = null } = {}) {
    if (typeof provider?.getFollowUps === "function") {
        const custom = provider.getFollowUps(target, lastMessage, ctx);
        if (Array.isArray(custom) && custom.length) { return custom.slice(0, 3); }
    }
    if (lastMessage?.card?.kind === "action" && lastMessage.card.status === "pending") {
        return ["Confirm", "Adjust this plan", "Make it simpler"];
    }
    const text = String(lastMessage?.content || "").toLowerCase();
    if (/\b(plan|schedule|step|task|priority|morning|evening)\b/.test(text)) {
        return ["Turn this into tasks", "Break down step 1", "Make it lighter"];
    }
    if (/\b(streak|habit|consistency|focus|missed)\b/.test(text)) {
        return ["Which habit needs focus?", "How do I keep momentum?", "Plan my remaining day"];
    }
    if (/\b(tired|energy|overwhelm|stress|rest|low)\b/.test(text)) {
        return ["Give me a 2-minute reset", "Smallest win for today?", "Suggest a lighter plan"];
    }
    const starters = typeof provider?.getStarters === "function" ? (provider.getStarters(target) || []) : [];
    const used = new Set(history.filter(m => m?.role === "user").map(m => String(m.content || "").trim().toLowerCase()));
    const fresh = starters.filter(s => !used.has(String(s || "").trim().toLowerCase()));
    return (fresh.length ? fresh : starters).slice(0, 3);
}

export async function routeLocalIntent(prompt, bridge) {
    if (!bridge) { return null; }
    const text = String(prompt || "").trim();
    if (!text) { return null; }

    // 1. Confirm-gated habit creation
    const habitMatch = text.match(/^(?:create|add|new)\s+habit\s+(.+)$/i);
    if (habitMatch) {
        const name = habitMatch[1].trim();
        const card = bridge.propose("habit.create", { name }, {
            title: "Create habit",
            subtitle: "Ready to add to your daily habits",
            items: [name],
        });
        if (card) {
            return { content: "Ready to add this habit. Tap **Confirm** or reply **confirm**.", card };
        }
    }

    // 2. Confirm-gated goal creation
    const goalMatch = text.match(/^(?:create|add|new)\s+goal\s+(.+)$/i);
    if (goalMatch) {
        const name = goalMatch[1].trim();
        const card = bridge.propose("goal.create", { name }, {
            title: "Create goal",
            subtitle: "Ready to add to your active goals",
            items: [name],
        });
        if (card) {
            return { content: "Ready to add this goal. Tap **Confirm** or reply **confirm**.", card };
        }
    }

    // 2a. Confirm-gated promise creation
    const promiseMatch = text.match(/^(?:create|add|new|make)\s+promise\s+(.+)$/i);
    if (promiseMatch) {
        const title = promiseMatch[1].trim();
        const card = bridge.propose("promise.create", { title, target: 1, periodDays: 7, consequenceType: "habit_cooldown" }, {
            title: "Create promise",
            subtitle: "Evidence-gated 7-day commitment (accepts bounded cooldown)",
            items: [title],
        });
        if (card) {
            return { content: "Ready to create this 7-day promise (1x target, bounded cooldown if missed; rough/illness days are protected). Tap **Confirm** or reply **confirm**.", card };
        }
    }

    // 2b. Confirm-gated knowledge note
    const ideaMatch = text.match(/^(?:save\s+idea|add\s+knowledge|save\s+note)\s+(.+)$/i);
    if (ideaMatch) {
        const title = ideaMatch[1].trim();
        const card = bridge.propose("knowledge.create", { title }, {
            title: "Save to Knowledge Bank",
            subtitle: "Keep this idea for later",
            items: [title],
        });
        if (card) {
            return { content: "Ready to save this idea. Tap **Confirm** or reply **confirm**.", card };
        }
    }

    // 2c. Confirm-gated mood check-in
    const moodMatch = text.match(/^(?:log\s+mood|i\s+feel)\s+(.+)$/i);
    if (moodMatch) {
        const mood = moodMatch[1].trim();
        const card = bridge.propose("mood.log", { mood }, {
            title: "Log mood",
            subtitle: "Save a quick check-in",
            items: [mood],
        });
        if (card) {
            return { content: "Ready to log your mood. Tap **Confirm** or reply **confirm**.", card };
        }
    }

    // 3. Confirm-gated task creation
    const createMatch = text.match(/^(?:create|add|new)\s+task\s+(.+)$/i);
    if (createMatch) {
        const title = createMatch[1].trim();
        const card = bridge.propose("task.create", { title }, {
            title: "Create task",
            subtitle: "Ready to add to your tasks",
            items: [title],
        });
        if (card) {
            return { content: "Ready to add this task. Tap **Confirm** or reply **confirm**.", card };
        }
    }

    // 2. Confirm-gated task completion
    const doneMatch = text.match(/^(?:complete|finish|done|mark\s+done)\s+(?:task\s+)?(.+)$/i);
    if (doneMatch) {
        const query = doneMatch[1].trim().toLowerCase();
        const q = await bridge.runQuery("tasks.open");
        if (q.ok && Array.isArray(q.data)) {
            const match = q.data.find(t => String(t.title || "").toLowerCase().includes(query));
            if (match) {
                const card = bridge.propose("task.complete", { id: match.id, title: match.title }, {
                    title: "Complete task",
                    subtitle: "Mark this task as done",
                    items: [match.title],
                });
                if (card) {
                    return { content: "Found this open task. Tap **Confirm** to mark it done.", card };
                }
            }
        }
    }

    // 3. Instant read-only data queries
    if (/\b(?:my\s+tasks|open\s+tasks|what'?s\s+left\s+today|show\s+tasks|pending\s+tasks)\b/i.test(text)) {
        const q = await bridge.runQuery("tasks.open");
        if (q.ok && Array.isArray(q.data)) {
            const items = q.data.slice(0, 8).map(t => t.title || "Untitled task");
            return {
                content: items.length ? `You have **${q.data.length}** open ${q.data.length === 1 ? "task" : "tasks"}.` : "No open tasks right now — nice and clear.",
                card: items.length ? { kind: "data", title: "Open tasks", subtitle: `${q.data.length} remaining`, items, status: "done" } : null,
            };
        }
    }

    if (/\b(?:my\s+habits|habits\s+today|show\s+habits|my\s+streaks|review\s+my\s+streaks)\b/i.test(text)) {
        const q = await bridge.runQuery("habits.today");
        if (q.ok && Array.isArray(q.data)) {
            const items = q.data.slice(0, 8).map(h => `${h.name}${h.streak ? ` · ${h.streak}d streak` : ""}`);
            return {
                content: items.length ? `Here are your **${q.data.length}** active ${q.data.length === 1 ? "habit" : "habits"}.` : "No habits set up yet.",
                card: items.length ? { kind: "data", title: "Habits & streaks", subtitle: `${q.data.length} active`, items, status: "done" } : null,
            };
        }
    }

    if (/\b(?:my\s+goals|active\s+goals|show\s+goals)\b/i.test(text)) {
        const q = await bridge.runQuery("goals.active");
        if (q.ok && Array.isArray(q.data)) {
            const items = q.data.slice(0, 8).map(g => g.name || "Untitled goal");
            return {
                content: items.length ? `You're tracking **${q.data.length}** active ${q.data.length === 1 ? "goal" : "goals"}.` : "No active goals yet.",
                card: items.length ? { kind: "data", title: "Active goals", subtitle: `${q.data.length} in progress`, items, status: "done" } : null,
            };
        }
    }

    if (/\b(?:my\s+promises|active\s+promises|show\s+promises)\b/i.test(text)) {
        const q = await bridge.runQuery("promises.active");
        if (q.ok && Array.isArray(q.data)) {
            const items = q.data.slice(0, 8).map(p => `${p.title} (${p.progress}/${p.target})`);
            return {
                content: items.length ? `You have **${q.data.length}** active ${q.data.length === 1 ? "promise" : "promises"}.` : "No active promises right now.",
                card: items.length ? { kind: "data", title: "Active promises", subtitle: `${q.data.length} active`, items, status: "done" } : null,
            };
        }
    }

    return null;
}
