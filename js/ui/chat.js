import { state } from "#domain/state.js";
import { buildNewHabit, safeColor } from "#domain/habits.js";
import { formatTime } from "#domain/time-math.js";
import { dispatch } from "#application/dispatcher.js";
import { addGoal } from "#application/goals-commands.js";
import { addHabit } from "#application/habit-commands.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { mentor } from "./mentor.js";
import { createActionBridge, createChatShell, defaultRegistry } from "./chat/core/chat-core.js";
import { createMediaAudioStore } from "./chat/media-audio-adapter.js";
import "./chat-providers.js";

/* chat.js: minimal Life OS host adapter for the standalone, self-contained chat shell (chat/core/).
   Passes read-only data queries and confirm-gated write actions via a plug-and-play bridge API. */

function formatMessageTime(value) {
    if (!value) { return ""; }
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) { return ""; }
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return formatTime(`${hh}:${mm}`);
}

const lifeOsBridge = createActionBridge({
    queries: {
        "habits.today": () => (state.habits || []).filter(Boolean).map(h => ({ id: h.id, name: h.name, streak: h.streak || 0 })),
        "tasks.open": () => (state.tasks || []).filter(t => t && t.status !== "completed").map(t => ({ id: t.id, title: t.title })),
        "goals.active": () => (state.goals || []).filter(g => g && !g.archived).map(g => ({ id: g.id, name: g.name })),
    },
    actions: {
        "task.create": {
            label: "Create task",
            description: "Create a new task with { title, notes? }",
            validate: payload => Boolean(payload && String(payload.title || "").trim()),
            execute: payload => dispatch("tasks/create", { title: String(payload.title).trim(), notes: String(payload.notes || "").trim() }),
        },
        "task.complete": {
            label: "Complete task",
            description: "Mark an open task completed with { id }",
            validate: payload => Boolean(payload && payload.id),
            execute: payload => dispatch("tasks/complete", { id: payload.id }),
        },
        "habit.create": {
            label: "Create habit",
            description: "Create a new daily habit with { name, color? }",
            validate: payload => Boolean(payload && String(payload.name || "").trim()),
            execute: payload => {
                const defaultCat = state.cats?.[0]?.id || "general";
                const habit = buildNewHabit({
                    name: String(payload.name).trim(),
                    cat: payload.cat || defaultCat,
                    color: safeColor(payload.color || mentor().color),
                    ft: "daily",
                });
                return addHabit(habit);
            },
        },
        "goal.create": {
            label: "Create goal",
            description: "Create a new active goal with { name, desc?, due? }",
            validate: payload => Boolean(payload && String(payload.name || "").trim()),
            execute: payload => addGoal({ name: String(payload.name).trim(), desc: String(payload.desc || "").trim(), due: payload.due || "" }),
        },
        "knowledge.create": {
            label: "Save idea to Knowledge Bank",
            description: "Save a learning note or idea with { title, summary? }",
            validate: payload => Boolean(payload && String(payload.title || "").trim()),
            execute: payload => dispatch("knowledge/create", { title: String(payload.title).trim(), summary: String(payload.summary || "").trim() }),
        },
        "mood.log": {
            label: "Log mood",
            description: "Record a quick mood check-in with { mood, note? }",
            validate: payload => Boolean(payload && String(payload.mood || "").trim()),
            execute: payload => dispatch("mood/log", { mood: String(payload.mood).trim(), note: String(payload.note || "").trim() }),
        },
        "plan.create": {
            label: "Save plan as tasks",
            description: "Create multiple tasks from { steps: string[] }",
            validate: payload => Array.isArray(payload?.steps) && payload.steps.some(s => String(s || "").trim()),
            execute: payload => {
                const created = [];
                for (const raw of payload.steps) {
                    const title = String(raw || "").trim();
                    if (!title) { continue; }
                    const res = dispatch("tasks/create", { title });
                    if (res?.ok) { created.push(res.task); }
                }
                return { ok: created.length > 0, count: created.length, error: created.length ? "" : "Could not create plan tasks." };
            },
        },
    },
});

const shell = createChatShell({
    registry: defaultRegistry,
    defaultKind: "coach",
    bridge: lifeOsBridge,
    audioStore: createMediaAudioStore(),
    resolveAccent: color => (typeof color === "string" && color.startsWith("var(--") ? color : safeColor(color || mentor().color)),
    getDefaultAccent: () => "var(--moss)",
    onRedrawHost: render,
    formatTime: formatMessageTime,
    getConnectActions: () => [
        {
            emoji: "⚙️",
            title: "Configure AI provider",
            subtitle: "Connect a local server, Google API key, or proxy in Settings",
            onSelect: () => {
                shell.close();
                const settingsBtn = document.querySelector("#settings-btn");
                if (settingsBtn) { settingsBtn.click(); }
            },
        },
    ],
});

export const openChatHome = () => shell.openHome();
export const openChat = (kind = "coach", id = null) => shell.open(kind, id);
export const openCoachChat = () => openChat("coach", null);
export const openFriendChat = friendId => openChat("friend", friendId);
export const openPetChat = () => openChat("pet", null);
export const openSupportChat = () => openChat("support", "dev");
export const closeChat = () => shell.close();

onAction("data-chat-coach", () => {
    openCoachChat();
});

onAction("data-chat-home", () => {
    openChatHome();
});

onAction("data-open-chat", el => {
    openChat(el.dataset.chatKind || "coach", el.dataset.chatId || null);
});
