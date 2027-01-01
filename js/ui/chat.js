import { state } from "#domain/state.js";
import { gl } from "#domain/goals-logic.js";
import { buildNewHabit, safeColor } from "#domain/habits.js";
import { formatTime } from "#domain/time-math.js";
import { normalizeVoiceSettings, voiceLangToBcp47 } from "#domain/voice-prefs.js";
import { dispatch } from "#application/dispatcher.js";
import { addGoal } from "#application/goals-commands.js";
import { addHabit } from "#application/habit-commands.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { mentor } from "./mentor.js";
import { createActionBridge, createChatShell, defaultRegistry } from "./chat/core/chat-core.js";
import { createMediaAudioStore } from "./chat/media-audio-adapter.js";
import { createDualDictationController, voiceErrorMessage } from "./kit/voice-input.js";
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
        "habits.today": () => (state.habits || []).filter(h => h && !h.archived && !h.arch).map(h => ({ id: h.id, name: h.name, type: h.type, tier: h.tier || "growth", streak: h.streak || 0 })),
        "tasks.open": () => (state.tasks || []).filter(t => t && t.status === "open").map(t => ({ id: t.id, title: t.title, priority: t.priority || "normal", dueAt: t.dueAt || null, goalId: t.goalId || null })),
        "goals.active": () => gl().filter(g => g && g.status !== "done").map(g => ({ id: g.id, name: g.name, status: g.status || "active", due: g.due || null, objectives: (g.obj || []).length })),
        "promises.active": () => (state.promises || []).filter(p => p && p.status === "active").map(p => ({ id: p.id, title: p.title, progress: p.progress || 0, target: p.target || 1, endDate: p.endDate || null })),
    },
    actions: {
        "task.create": {
            label: "Create task",
            description: "Create a new task with { title, notes?, priority?, estMinutes?, dueAt?, goalId? }",
            validate: payload => Boolean(payload && String(payload.title || "").trim()),
            execute: payload => dispatch("tasks/create", {
                title: String(payload.title).trim(),
                notes: String(payload.notes || "").trim(),
                priority: payload.priority || "normal",
                estMinutes: Number.isFinite(Number(payload.estMinutes)) && Number(payload.estMinutes) > 0 ? Number(payload.estMinutes) : null,
                dueAt: payload.dueAt || null,
                goalId: payload.goalId || null,
            }),
        },
        "task.complete": {
            label: "Complete task",
            description: "Mark an open task completed with { id }",
            validate: payload => Boolean(payload && payload.id),
            execute: payload => dispatch("tasks/complete", { id: payload.id }),
        },
        "habit.create": {
            label: "Create habit",
            description: "Create a new habit with { name, type?, unit?, target?, time?, tier?, cue?, obj?, color? }",
            validate: payload => Boolean(payload && String(payload.name || "").trim()),
            execute: payload => {
                const defaultCat = state.cats?.[0]?.id || "general";
                const made = buildNewHabit({
                    name: String(payload.name).trim(),
                    type: ["yes", "num", "time", "group"].includes(payload.type) ? payload.type : "yes",
                    cat: payload.cat || defaultCat,
                    unit: payload.unit || "",
                    goal: Number.isFinite(Number(payload.target ?? payload.goal)) ? Number(payload.target ?? payload.goal) : undefined,
                    time: payload.time || "",
                });
                if (made.error) { return { ok: false, error: made.error }; }
                made.habit.color = safeColor(payload.color || mentor().color);
                if (["anchor", "growth", "optional"].includes(payload.tier)) { made.habit.tier = payload.tier; }
                if (payload.cue) { made.habit.cue = String(payload.cue).trim().slice(0, 140); }
                if (payload.obj) { made.habit.obj = String(payload.obj).trim(); }
                addHabit(made.habit);
                return { ok: true, habit: made.habit };
            },
        },
        "goal.create": {
            label: "Create goal",
            description: "Create a new active goal with { name, desc?, due? }",
            validate: payload => Boolean(payload && String(payload.name || "").trim()),
            execute: payload => addGoal({ name: String(payload.name).trim(), desc: String(payload.desc || "").trim(), due: payload.due || "" }),
        },
        "promise.create": {
            label: "Create promise",
            description: "Create an evidence-gated promise with { title, target?, periodDays?, consequenceType? }",
            validate: payload => Boolean(payload && String(payload.title || "").trim()),
            execute: payload => dispatch("promises/create", {
                title: String(payload.title).trim(),
                target: Number(payload.target || 1),
                periodDays: Number(payload.periodDays || 7),
                consequenceType: payload.consequenceType === "timer_freeze" ? "timer_freeze" : "habit_cooldown",
                consentAcknowledged: true,
            }),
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

const getVoicePrefs = () => normalizeVoiceSettings(state.settings?.voice, {
    settings: state.settings,
    browserLang: typeof navigator !== "undefined" ? navigator.language : "",
});

const shell = createChatShell({
    registry: defaultRegistry,
    defaultKind: "coach",
    bridge: lifeOsBridge,
    audioStore: createMediaAudioStore(),
    getDictationLang: () => voiceLangToBcp47(getVoicePrefs().lang, typeof navigator !== "undefined" ? navigator.language : ""),
    createDictationEngine: opts => createDualDictationController({ ...opts, getPrefs: getVoicePrefs }),
    formatDictationError: voiceErrorMessage,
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
