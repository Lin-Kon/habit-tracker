import { getAI } from "#application/ports.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onInput, render, runBusy } from "#ui/kit/ui-kit.js";

/* settings-ai.js: Model-agnostic AI provider configuration, connection check, and subtask test controls for Settings. */
const opts = (list, cur) => list.map(([v, l]) => html`<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${l}</option>`);

const aiState = { status: "Not checked", busy: false, result: [], error: "" };

export const aiStatus = () => aiState.status;

export const aiSection = () => {
    const { getAIApiKey, getAIBaseUrl, getAIMode, getAISettings, getSelectedModel, getShowModelInChat, hasProxyUrl } = getAI();
    const mode = getAIMode();
    const s = getAISettings();
    const proxyReady = hasProxyUrl();
    const proxyOptionLabel = proxyReady ? "Cloud Proxy (Configured)" : "Cloud Proxy (Needs URL)";
    const proxyStatusNote = proxyReady
        ? "Cloud proxy is configured. Requests go through your proxy URL."
        : "No default cloud proxy URL is bundled. Enter a proxy URL below, or switch to a custom API key (BYOK) or local server.";
    const cloudPresets = Array.isArray(s.optionalCloudTestModels) ? s.optionalCloudTestModels : [];
    const localPresets = Array.isArray(s.optionalLocalTestModels) ? s.optionalLocalTestModels : [];
    const defaultLocalBaseUrl = s.defaultLocalBaseUrl || "http://127.0.0.1:8080";
    return html`
    <label class="note" for="aiMode">AI Provider</label>
    <select id="aiMode" aria-label="AI Provider">
        ${opts([
        ["proxy", proxyOptionLabel],
        ["byok", "API Key (BYOK · Advanced)"],
        ["local", "Local AI Server (OpenAI-compatible · Advanced)"]
    ], mode)}
    </select>
    <p class="set-note" style="margin-top:6px;">Model-agnostic: free/development cloud models and 7B local models are optional testing choices, not fixed defaults.</p>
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
            <span class="set-note">Advanced: supply your own API key (stored locally in this browser). Model ID is optional and editable for testing.</span>
            <input type="password" id="aiByokKey" class="inp" value="${s.byokApiKey}" placeholder="API key" aria-label="API Key" />
            <input type="text" id="aiByokModel" class="inp" list="aiCloudModelPresets" value="${s.byokModel}" placeholder="Model ID (optional, e.g. free testing model)" aria-label="Cloud Model" />
            <datalist id="aiCloudModelPresets">${cloudPresets.map(id => html`<option value="${id}"></option>`)}</datalist>
            <button type="button" class="btn" data-ai-save="1">Save &amp; Check</button>
        </div>
    ` : mode === "local" ? html`
        <div class="set-row" style="margin-top:8px;display:grid;gap:6px;">
            <span class="set-note">Advanced: connect to any OpenAI-compatible local server. Leave model blank to use the server's loaded model, or pick an optional testing preset.</span>
            <input type="url" id="aiUrl" class="inp" value="${getAIBaseUrl()}" placeholder="${defaultLocalBaseUrl}" aria-label="AI Endpoint URL" />
            <input type="text" id="aiLocalModel" class="inp" list="aiLocalModelPresets" value="${getSelectedModel()}" placeholder="Model ID (optional)" aria-label="Local AI Model" />
            <datalist id="aiLocalModelPresets">${localPresets.map(id => html`<option value="${id}"></option>`)}</datalist>
            <input type="password" id="aiKey" class="inp" value="${getAIApiKey()}" placeholder="API key (optional, stored locally)" aria-label="Local API Key" />
            <button type="button" class="btn" data-ai-save="1">Save &amp; Check</button>
        </div>
    ` : html`
        <div class="set-row" style="margin-top:8px;display:grid;gap:6px;">
            <p class="set-note" style="margin:0;">${proxyStatusNote}</p>
            <input type="url" id="aiProxyUrl" class="inp" value="${s.proxyUrl}" placeholder="https://your-proxy.example.com/v1" aria-label="Cloud Proxy URL" />
            <button type="button" class="btn" data-ai-save="1">Save &amp; Check</button>
        </div>
    `}
    <div class="set-row" style="margin-top:8px;display:flex;gap:8px;align-items:center;">
        <input type="text" id="aiTestInput" class="inp" placeholder="e.g. Morning workout" value="Morning workout" style="flex:1;min-width:0;" />
        <button type="button" class="btn" data-ai-test="1"${aiState.busy ? " disabled aria-busy=\"true\"" : ""}>${aiState.busy ? "Generating..." : "Test AI"}</button>
    </div>
    ${aiState.error ? html`<p class="err">${aiState.error}</p>` : ""}
    ${aiState.result.length ? html`<ul class="nl" style="margin-top:8px;">${aiState.result.map(item => html`<li>${item}</li>`)}</ul>` : ""}
`;
};

/* ---- AI provider: connection check and subtask test */
onAction("data-ai-check", async el => {
    await runBusy(el, async () => {
        const mode = getAI().getAIMode();
        aiState.status = "Checking...";
        aiState.error = "";
        const ok = await getAI().checkLocalAI();
        aiState.status = ok ? "Online" : "Offline";
        const offlineHint = mode === "local"
            ? "AI server is offline. Start your local server on port 8080."
            : mode === "byok"
                ? "API check failed. Verify your API key and model."
                : "Cloud proxy is unreachable. Check the configured proxy URL.";
        toast(ok ? "AI provider is online." : offlineHint, false, { tone: ok ? "ok" : "warn" });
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
        const { getAIMode, setAIApiKey, setAIBaseUrl, setSelectedModel, updateAISettings } = getAI();
        const mode = getAIMode();
        if (mode === "byok") {
            updateAISettings({
                byokApiKey: document.getElementById("aiByokKey")?.value ?? "",
                byokModel: document.getElementById("aiByokModel")?.value?.trim() ?? ""
            });
        } else if (mode === "local") {
            setAIBaseUrl(document.getElementById("aiUrl")?.value);
            setSelectedModel(document.getElementById("aiLocalModel")?.value);
            setAIApiKey(document.getElementById("aiKey")?.value);
        } else {
            updateAISettings({
                proxyUrl: document.getElementById("aiProxyUrl")?.value?.trim() ?? ""
            });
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
        aiState.error = err?.message || "Failed to reach AI provider.";
    } finally {
        aiState.busy = false;
    }
    render();
});
