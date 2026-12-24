import { getAI } from "#application/ports.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onInput, render, runBusy } from "#ui/kit/ui-kit.js";

/* settings-ai.js: AI provider configuration, connection check, and subtask test controls for Settings. */
const opts = (list, cur) => list.map(([v, l]) => html`<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${l}</option>`);

const aiState = { status: "Not checked", busy: false, result: [], error: "" };

export const aiStatus = () => aiState.status;

export const aiSection = () => {
    const { getAIApiKey, getAIBaseUrl, getAIMode, getAISettings, getShowModelInChat, hasProxyUrl } = getAI();
    const mode = getAIMode();
    const s = getAISettings();
    const proxyReady = hasProxyUrl();
    const proxyOptionLabel = proxyReady ? "Free Cloud (Ready)" : "Cloud Proxy (Needs URL)";
    const proxyStatusNote = proxyReady
        ? "Free Cloud (Ready) — requests go through your configured proxy."
        : "No default cloud proxy URL is configured. Enter a proxy URL below, or switch to Google BYOK or Local server.";
    return html`
    <label class="note" for="aiMode">AI Provider</label>
    <select id="aiMode" aria-label="AI Provider">
        ${opts([
        ["proxy", proxyOptionLabel],
        ["byok", "Google API Key (BYOK)"],
        ["local", "Local AI Server"]
    ], mode)}
    </select>
    <div class="set-row" style="margin-top:8px;">
        <button type="button" class="btn" data-ai-check="1">Check connection</button>
        <span class="set-note" id="aiStatusText">${aiState.status}</span>
    </div>
    <label class="set-row" style="margin-top:8px;display:flex;align-items:center;gap:8px;cursor:pointer;">
        <input type="checkbox" data-ai-show-model="1"${getShowModelInChat() ? " checked" : ""} />
        <span class="set-note">Show model in coach chat</span>
    </label>
    ${mode === "byok" ? html`
        <div class="set-row" style="margin-top:8px;display:grid;gap:6px;">
            <input type="password" id="aiByokKey" class="inp" value="${s.byokApiKey}" placeholder="Google AI Studio API key" aria-label="Google API Key" />
            <input type="text" id="aiByokModel" class="inp" value="${s.byokModel}" placeholder="gemma-4-31b-it" aria-label="Google Model" />
            <button type="button" class="btn" data-ai-save="1">Save &amp; Check</button>
        </div>
    ` : mode === "local" ? html`
        <div class="set-row" style="margin-top:8px;display:grid;gap:6px;">
            <input type="url" id="aiUrl" class="inp" value="${getAIBaseUrl()}" placeholder="http://127.0.0.1:8080" aria-label="AI Endpoint URL" />
            <input type="password" id="aiKey" class="inp" value="${getAIApiKey()}" placeholder="API key (optional, stored locally)" aria-label="API Key" />
            <button type="button" class="btn" data-ai-save="1">Save &amp; Check</button>
        </div>
    ` : html`<p class="set-note" style="margin-top:6px;">${proxyStatusNote}</p>`}
    <div class="set-row" style="margin-top:8px;display:flex;gap:8px;align-items:center;">
        <input type="text" id="aiTestInput" class="inp" placeholder="e.g. Morning workout" value="Morning workout" style="flex:1;min-width:0;" />
        <button type="button" class="btn" data-ai-test="1"${aiState.busy ? " disabled aria-busy=\"true\"" : ""}>${aiState.busy ? "Generating..." : "Test AI"}</button>
    </div>
    ${aiState.error ? html`<p class="err">${aiState.error}</p>` : ""}
    ${aiState.result.length ? html`<ul class="nl" style="margin-top:8px;">${aiState.result.map(item => html`<li>${item}</li>`)}</ul>` : ""}
`;
};

/* ---- Local AI: connection check and subtask test */
onAction("data-ai-check", async el => {
    await runBusy(el, async () => {
        aiState.status = "Checking...";
        aiState.error = "";
        const ok = await getAI().checkLocalAI();
        aiState.status = ok ? "Online" : "Offline";
        toast(ok ? "Local AI is online." : "Local AI is offline. Start your local AI server on port 8080.", false, { tone: ok ? "ok" : "warn" });
        document.getElementById("aiStatusText")?.replaceWith(Object.assign(document.createElement("span"), { id: "aiStatusText", className: "set-note", textContent: aiState.status }));
    });
});

onInput("aiMode", el => {
    getAI().setAIMode(el.value);
    aiState.status = "Not checked";
    render();
});

onChange("data-ai-show-model", el => getAI().setShowModelInChat(el.checked));

onAction("data-ai-save", async el => {
    await runBusy(el, async () => {
        const { getAIMode, setAIApiKey, setAIBaseUrl, updateAISettings } = getAI();
        const mode = getAIMode();
        if (mode === "byok") {
            updateAISettings({
                byokApiKey: document.getElementById("aiByokKey")?.value ?? "",
                byokModel: document.getElementById("aiByokModel")?.value ?? "gemma-4-31b-it"
            });
        } else if (mode === "local") {
            setAIBaseUrl(document.getElementById("aiUrl")?.value);
            setAIApiKey(document.getElementById("aiKey")?.value);
        }
        const ok = await getAI().checkLocalAI();
        aiState.status = ok ? "Online" : "Offline";
        toast(ok ? "Saved! AI is online." : "Saved, but AI is offline.", false, { tone: ok ? "ok" : "warn" });
        render();
    });
});

onAction("data-ai-test", async () => {
    if (aiState.busy) { return; }
    const input = document.getElementById("aiTestInput");
    const prompt = input?.value?.trim() || "Morning workout";
    aiState.busy = true;
    aiState.error = "";
    aiState.result = [];
    const btn = document.querySelector("[data-ai-test]");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Generating...";
    }
    try {
        aiState.result = await getAI().generateSubtasks(prompt);
        aiState.status = "Online";
    } catch (err) {
        aiState.status = "Offline";
        aiState.error = err?.message || "Failed to reach local AI.";
    } finally {
        aiState.busy = false;
    }
    render();
});
