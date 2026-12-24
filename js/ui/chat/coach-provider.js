import { state } from "#domain/state.js";
import { coachContextSnapshot } from "#domain/coach.js";
import { normalizeMentorState } from "#domain/mentor-engine.js";
import { recommendTechniques } from "#domain/techniques.js";
import { findRelevantKnowledge } from "#domain/knowledge-retrieval.js";
import { retrieveRelevantHistory } from "#domain/history-retrieval.js";
import { detectNarrativeScenario, narrativeSystemHint, normalizeNarrativeState } from "#domain/narrative-mentors.js";
import { buildMomentGuidance } from "#domain/moment-coach.js";
import { summarizeSupportHypotheses } from "#domain/support-preferences.js";
import { TODAY } from "#domain/time-math.js";
import { offlineCoachReply } from "#domain/coach-offline.js";
import { getAI } from "#application/ports.js";
import { recordCompanionInteraction } from "#application/settings-commands.js";
import { mentor } from "../mentor.js";
import { esc, registerChatProvider } from "./registry.js";

/* coach-provider.js: AI habit coach chat provider with offline local fallback. */
const COACH_STARTERS = [
    "Plan my remaining day",
    "Which habit needs focus?",
    "I'm low on energy today",
    "Suggest a focus technique",
    "Review my streaks"
];

const formatModelName = id => String(id || "").split(/[/\\]/).pop().replace(/\.gguf$/i, "");

function isLocalEndpoint(url) {
    if (!url) { return false; }
    try {
        const { hostname } = new URL(url, window.location.href);
        return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname.endsWith(".local");
    } catch {
        return false;
    }
}

function getPrivacyNote() {
    const mode = String(getAI().getAIMode() || "").toLowerCase();
    if (mode === "local" && isLocalEndpoint(getAI().getAIBaseUrl())) {
        return "Grounded in your habits, streaks, and today’s plan. Runs locally on your configured local server.";
    }
    if (mode === "byok" || mode === "google") {
        return "Grounded in your habits, streaks, and today’s plan. Prompts and habit context are sent to Google.";
    }
    if (mode === "proxy") {
        return "Grounded in your habits, streaks, and today’s plan. Prompts and habit context are sent to your configured proxy.";
    }
    return "Grounded in your habits, streaks, and today’s plan. Prompts and habit context are sent to your configured AI provider.";
}

function renderModelControl(ctx) {
    if (!getAI().getShowModelInChat() || !ctx.online || !ctx.models.length) { return ""; }
    if (ctx.models.length === 1) {
        const id = ctx.models[0];
        return `<span class="cchat-model-name" title="${esc(getAI().describeModel(id))}">${esc(formatModelName(id))}</span>`;
    }
    return `<select class="cchat-model" id="cchatModel" aria-label="AI model"${ctx.streaming ? " disabled" : ""}>${ctx.models.map(id => {
        const label = formatModelName(id);
        const tag = getAI().describeModel(id);
        return `<option value="${esc(id)}"${id === getAI().getSelectedModel() ? " selected" : ""}>${esc(label)} (${esc(tag)})</option>`;
    }).join("")}</select>`;
}

registerChatProvider({
    kind: "coach",
    capabilities: { streaming: true, clear: true, copy: true },
    listTargets() {
        const m = mentor();
        return [{ kind: "coach", id: null, name: "Coach", emoji: m.emoji, color: m.color }];
    },
    resolve() {
        const m = mentor();
        return { kind: "coach", id: null, name: m.name, emoji: m.emoji, color: m.color };
    },
    getStatus(_target, ctx) {
        if (ctx.online === null) { return { label: "Checking...", state: "pending" }; }
        return ctx.online ? { label: "Online · AI", state: "on" } : { label: "Offline · Local backup", state: "pending" };
    },
    getStarters: () => COACH_STARTERS,
    getEmptyCopy() {
        const m = mentor();
        return { title: `Ask ${m.name}`, subtitle: getPrivacyNote() };
    },
    getHistory: (_target, ctx) => ctx.history,
    getPlaceholder(target, ctx) {
        return ctx.online === false ? `Ask ${target.name} (offline backup)...` : `Message ${target.name}...`;
    },
    getSendLabel: () => "Send",
    renderHeaderActions: (_target, ctx) => renderModelControl(ctx),
    bindEvents(dlg) {
        const modelSel = dlg.querySelector("#cchatModel");
        if (modelSel) {
            modelSel.addEventListener("change", () => getAI().setSelectedModel(modelSel.value));
        }
    },
    onClear(_target, ctx) {
        ctx.history = [];
        ctx.renderDialog();
    },
    async onOpen(_target, ctx) {
        ctx.online = null;
        ctx.renderDialog();
        ctx.online = await getAI().checkLocalAI();
        if (ctx.online && String(getAI().getAIMode() || "").toLowerCase() === "local") {
            ctx.models = await getAI().getAvailableModels();
            if (ctx.models.length && !ctx.models.includes(getAI().getSelectedModel())) {
                getAI().setSelectedModel(ctx.models[0]);
            }
        } else {
            ctx.models = [];
        }
        if (ctx.open && !ctx.streaming) { ctx.renderDialog(); }
    },
    async send(_target, prompt, ctx) {
        if (!prompt || ctx.streaming) { return; }
        ctx.history.push({ role: "user", content: prompt });
        const ms = normalizeMentorState(state.mentorState || {});
        const narrative = normalizeNarrativeState(state.settings?.narrative);
        const scenario = detectNarrativeScenario(prompt);
        const historyEvidence = retrieveRelevantHistory(prompt, state, { vaultLocked: true, limit: 6 });
        const dateKey = TODAY();
        const moment = buildMomentGuidance({
            prompt,
            dateKey,
            habits: state.habits,
            tasks: state.tasks,
            goals: state.goals,
            promises: state.promises,
            moods: state.moods,
            knowledgeBank: state.knowledgeBank,
            settings: state.settings,
        });
        if (ctx.online === false) {
            const reply = offlineCoachReply(prompt, {
                tone: ms.tone,
                dateKey,
                habits: state.habits,
                tasks: state.tasks,
                goals: state.goals,
                promises: state.promises,
                moods: state.moods,
                settings: state.settings,
                knowledgeBank: state.knowledgeBank,
                garden: state.garden,
                narrativeMode: narrative.enabled,
                narrativePersona: narrative.selectedPersona,
            });
            ctx.history.push({ role: "assistant", content: reply, evidenceSummary: historyEvidence.evidenceSummary });
            recordCompanionInteraction(narrative.selectedPersona || "companion", 0.25);
            ctx.renderDialog();
            return;
        }
        ctx.history.push({ role: "assistant", content: "", evidenceSummary: historyEvidence.evidenceSummary });
        ctx.streaming = true;
        ctx.abort = new AbortController();
        ctx.renderDialog();
        const toneGuide = ms.tone === "dark_humor"
            ? "Use witty, light-hearted dark humor while staying genuinely helpful and kind."
            : ms.tone === "strict"
                ? "Use a direct, firm, no-excuses tone."
                : ms.tone === "neutral"
                    ? "Use a calm, concise, objective tone."
                    : "Use a supportive, compassionate tone.";
        const narrativeHint = narrativeSystemHint(narrative.selectedPersona, { scenario, enabled: narrative.enabled });
        const recs = recommendTechniques({ struggle: prompt, limit: 2 });
        const techHint = recs.length
            ? `Relevant techniques you can suggest if helpful: ${recs.map(t => `${t.name} (${t.summary})`).join("; ")}.`
            : "";
        const ideas = findRelevantKnowledge(state.knowledgeBank, prompt, 3);
        const knowledgeHint = ideas.length
            ? `Relevant ideas from the user's Knowledge Bank (cite only if helpful; never create tasks, plans, or learning records without explicit user approval): ${ideas.map(m => `${m.item.title} [${m.reason}]${m.item.summary ? ` — ${m.item.summary}` : ""}`).join("; ")}.`
            : "";
        const historyHint = historyEvidence.items.length
            ? `Relevant user-approved history (cite only if helpful; locked vault notes are excluded): ${historyEvidence.items.map(it => `${it.slice}: ${it.label} — ${it.excerpt}`).join("; ")}.`
            : "";
        const support = summarizeSupportHypotheses(state.settings?.supportPreferences);
        const systemPrompt = [
            `You are a concise personal habit coach inside a Life OS app. ${toneGuide}`,
            narrativeHint,
            moment.promptHint,
            support.promptHint,
            `Honesty calibration: ${Math.round(ms.honesty * 100)}% (higher = more candid, lower = gentler framing).`,
            coachContextSnapshot(),
            historyHint,
            techHint,
            knowledgeHint,
            "Keep replies practical, specific to the user's habits above, and under 120 words unless asked for detail."
        ].filter(Boolean).join(" ");

        const windowHistory = ctx.history.slice(-7, -1).map(m => ({ role: m.role, content: m.content }));
        const messages = [{ role: "system", content: systemPrompt }, ...windowHistory];

        try {
            const started = Date.now();
            let gotToken = false;
            const thinkTimer = setInterval(() => {
                if (gotToken || !ctx.streaming) { return; }
                const sec = Math.floor((Date.now() - started) / 1000);
                if (sec >= 2) {
                    const last = ctx.getDialog()?.querySelector(".cchat-msg.ai.streaming .cchat-bubble");
                    // html-safe: sec is a computed integer from Date.now()
                    if (last) { last.innerHTML = `<span class="cchat-dots" aria-label="Thinking"><i></i><i></i><i></i></span> <span class="note">Thinking (${sec}s)…</span>`; }
                }
            }, 1000);

            const reply = await getAI().streamCoachChat(messages, {
                signal: ctx.abort.signal,
                onToken: (_delta, full) => {
                    gotToken = true;
                    clearInterval(thinkTimer);
                    ctx.history[ctx.history.length - 1].content = full;
                    ctx.updateStreamingBubble(full);
                }
            });
            clearInterval(thinkTimer);
            ctx.online = true;
            ctx.history[ctx.history.length - 1].content = reply || "I didn't get a response. Try asking again.";
            if (reply) {
                recordCompanionInteraction(narrative.selectedPersona || "companion", 0.25);
            }
        } catch (err) {
            if (err?.name === "AbortError") {
                const cur = ctx.history[ctx.history.length - 1].content;
                if (!cur) { ctx.history.pop(); }
            } else {
                ctx.online = false;
                ctx.models = [];
                ctx.history[ctx.history.length - 1].content = offlineCoachReply(prompt, {
                    tone: ms.tone,
                    habits: state.habits,
                    tasks: state.tasks,
                    knowledgeBank: state.knowledgeBank,
                    garden: state.garden,
                });
            }
        } finally {
            ctx.streaming = false;
            ctx.abort = null;
            ctx.renderDialog();
        }
    }
});
