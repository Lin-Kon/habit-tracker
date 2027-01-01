import { state } from "#domain/state.js";
import {
    VOICE_LANGUAGE_CATALOG,
    getVoiceLangMeta,
    normalizeVoiceSettings,
} from "#domain/voice-prefs.js";
import { formatStorageBytes } from "#application/media-commands.js";
import { setVoicePref } from "#application/settings-commands.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, render, runBusy } from "#ui/kit/ui-kit.js";

/* settings-voice.js: Voice Dictation preferences & lazy TinyASR language pack manager
   for Settings -> Schedule & Display. Dynamically imports TinyASR infrastructure so
   offline WASM/store code never lands in the startup precache budget. */

const voiceUi = {
    loaded: false,
    loading: false,
    installed: new Set(),
    sizes: new Map(),
    lidInstalled: false,
    lidBytes: 0,
    downloadingLang: "",
    progressRatio: 0,
    progressText: "",
    abortController: null,
};

let storePromise = null;
let manifestPromise = null;

function loadStore() {
    if (!storePromise) { storePromise = import("#infrastructure/tinyasr-store.js"); }
    return storePromise;
}

function loadManifest() {
    if (!manifestPromise) { manifestPromise = import("#infrastructure/tinyasr-manifest.js"); }
    return manifestPromise;
}

function currentPrefs() {
    const browserLang = typeof navigator !== "undefined" ? navigator.language : "";
    return normalizeVoiceSettings(state.settings?.voice, { settings: state.settings, browserLang });
}

export function voiceBadge() {
    const prefs = currentPrefs();
    const meta = getVoiceLangMeta(prefs.lang);
    const engineLabel = prefs.engine === "webspeech"
        ? "Built-in"
        : (prefs.engine === "tinyasr" ? "TinyASR" : "Auto");
    return `${engineLabel} · ${meta.label}`;
}

async function refreshInstalledPacks() {
    voiceUi.loading = true;
    try {
        const store = await loadStore();
        const packs = await store.listInstalledPacks();
        voiceUi.installed = new Set(Array.isArray(packs) ? packs : []);
        const nextSizes = new Map();
        for (const code of voiceUi.installed) {
            nextSizes.set(code, await store.getPackBytes(code));
        }
        voiceUi.sizes = nextSizes;
        voiceUi.lidInstalled = await store.isLidInstalled();
        voiceUi.lidBytes = voiceUi.lidInstalled ? await store.getLidBytes() : 0;
        setVoicePref("autoDetectInstalled", voiceUi.lidInstalled);
        voiceUi.loaded = true;
    } catch {
        // Keep calm when storage APIs are unavailable.
    } finally {
        voiceUi.loading = false;
        render();
    }
}

function renderPackRow(code) {
    const meta = getVoiceLangMeta(code);
    const isInstalled = voiceUi.installed.has(code);
    const isBusy = voiceUi.downloadingLang === code;
    const sizeBytes = voiceUi.sizes.get(code) || 0;
    const approxLabel = code === "bn" ? "~36 MB" : (code === "en" ? "~32 MB" : "~32 MB");
    const statusText = isBusy
        ? (voiceUi.progressText || "Downloading…")
        : (isInstalled ? `Installed${sizeBytes ? ` (${formatStorageBytes(sizeBytes)})` : ""}` : `Not downloaded (${approxLabel})`);

    return html`
        <div class="los-storage-row" style="padding:6px 0">
            <div class="row" style="justify-content:space-between;gap:8px;align-items:center">
                <div>
                    <div class="note" style="margin:0"><b>${meta.name}</b> (${meta.nativeName})</div>
                    <div class="hint" style="margin:0">${statusText}</div>
                </div>
                <div class="row" style="gap:6px">
                    ${isBusy
                        ? html`<button type="button" class="btn-ghost" data-voice-pack-cancel="${code}">Cancel</button>`
                        : (isInstalled
                            ? html`<button type="button" class="nb" data-voice-pack-delete="${code}">Delete</button>`
                            : html`<button type="button" class="btn" data-voice-pack-download="${code}"${voiceUi.downloadingLang ? ' disabled' : ""}>Download</button>`)}
                </div>
            </div>
            ${isBusy ? html`<div class="los-bar" role="progressbar" aria-label="Downloading ${meta.name} pack" aria-valuenow="${Math.round(voiceUi.progressRatio * 100)}" aria-valuemin="0" aria-valuemax="100" style="margin-top:6px"><div class="los-bar-fill" style="width:${Math.max(4, Math.round(voiceUi.progressRatio * 100))}%"></div></div>` : ""}
        </div>
    `;
}

function renderLidRow() {
    const isBusy = voiceUi.downloadingLang === "lid";
    const statusText = isBusy
        ? (voiceUi.progressText || "Downloading…")
        : (voiceUi.lidInstalled ? `Installed${voiceUi.lidBytes ? ` (${formatStorageBytes(voiceUi.lidBytes)})` : ""}` : "Not downloaded (~4 MB)");

    return html`
        <div class="los-storage-row" style="padding:6px 0">
            <div class="row" style="justify-content:space-between;gap:8px;align-items:center">
                <div>
                    <div class="note" style="margin:0"><b>Auto-detect language</b> (tinylid, optional)</div>
                    <div class="hint" style="margin:0">${statusText}</div>
                </div>
                <div class="row" style="gap:6px">
                    ${isBusy
                        ? html`<button type="button" class="btn-ghost" data-voice-pack-cancel="lid">Cancel</button>`
                        : (voiceUi.lidInstalled
                            ? html`<button type="button" class="nb" data-voice-lid-delete="1">Delete</button>`
                            : html`<button type="button" class="btn-ghost" data-voice-lid-download="1"${voiceUi.downloadingLang ? ' disabled' : ""}>Download</button>`)}
                </div>
            </div>
            ${isBusy ? html`<div class="los-bar" role="progressbar" aria-label="Downloading tinylid pack" aria-valuenow="${Math.round(voiceUi.progressRatio * 100)}" aria-valuemin="0" aria-valuemax="100" style="margin-top:6px"><div class="los-bar-fill" style="width:${Math.max(4, Math.round(voiceUi.progressRatio * 100))}%"></div></div>` : ""}
        </div>
    `;
}

export function voiceSection() {
    const prefs = currentPrefs();
    const engineOpts = [
        ["auto", "Auto (offline pack if installed, else built-in)"],
        ["webspeech", "Built-in Web Speech API (online)"],
        ["tinyasr", "Offline TinyASR (requires downloaded pack)"],
    ];
    const langEntries = Object.values(VOICE_LANGUAGE_CATALOG).filter(
        entry => prefs.enabledLangs.includes(entry.code) || entry.defaultEnabled,
    );
    const packCodes = langEntries.map(e => e.code);

    return html`
        <p class="note">Use the built-in browser dictation with zero download, or install an optional on-device TinyASR pack (~120 MB peak RAM) for 100% offline dictation.</p>
        <label class="note" for="voiceEngine">Dictation engine</label>
        <select id="voiceEngine">
            ${engineOpts.map(([v, l]) => html`<option value="${v}"${prefs.engine === v ? " selected" : ""}>${l}</option>`)}
        </select>
        <label class="note" for="voiceLang">Default language</label>
        <select id="voiceLang">
            ${prefs.autoDetectInstalled ? html`<option value="auto"${prefs.lang === "auto" ? " selected" : ""}>Auto-detect (uses tinylid pack)</option>` : ""}
            ${langEntries.map(e => html`<option value="${e.code}"${prefs.lang === e.code ? " selected" : ""}>${e.name} (${e.nativeName})</option>`)}
        </select>
        <p class="hint" style="margin-top:6px">Each session runs one language at a time—use the compact language pill beside the mic button to switch before speaking. Mixed Bangla–English sentences may transcribe less accurately offline.</p>
        <div class="row" style="justify-content:space-between;align-items:center;margin-top:8px">
            <span class="note" style="margin:0"><b>Offline language packs</b></span>
            <button type="button" class="btn-ghost" data-voice-packs-refresh="1"${voiceUi.loading ? ' disabled aria-busy="true"' : ""}>${voiceUi.loading ? "Checking…" : "Check installed"}</button>
        </div>
        ${packCodes.map(renderPackRow)}
        ${renderLidRow()}
    `;
}

onChange("voiceEngine", el => {
    setVoicePref("engine", el.value);
    render();
});

onChange("voiceLang", el => {
    setVoicePref("lang", el.value);
    render();
});

onAction("data-voice-packs-refresh", el => {
    runBusy(el, refreshInstalledPacks);
});

onAction("data-voice-pack-cancel", () => {
    voiceUi.abortController?.abort();
});

async function runPackDownload(key, label, fn) {
    if (voiceUi.downloadingLang) { return; }
    const controller = new AbortController();
    voiceUi.downloadingLang = key;
    voiceUi.progressRatio = 0;
    voiceUi.progressText = "Preparing download…";
    voiceUi.abortController = controller;
    render();

    try {
        await loadManifest();
        const store = await loadStore();
        await fn(store, {
            signal: controller.signal,
            onProgress: ({ loaded, total, ratio }) => {
                voiceUi.progressRatio = Math.max(0, Math.min(1, ratio || 0));
                voiceUi.progressText = total
                    ? `Downloading ${formatStorageBytes(loaded)} / ${formatStorageBytes(total)}`
                    : `Downloading ${formatStorageBytes(loaded)}`;
                render();
            },
        });
        toast(`${label} installed.`, false, { tone: "ok" });
        await refreshInstalledPacks();
    } catch (err) {
        if (err?.name === "AbortError") {
            toast(`${label} download cancelled.`, false, { tone: "info" });
        } else {
            toast(`Couldn't download ${label}: ${err?.message || "network error"}`, false, { tone: "warn" });
        }
    } finally {
        voiceUi.downloadingLang = "";
        voiceUi.progressRatio = 0;
        voiceUi.progressText = "";
        voiceUi.abortController = null;
        render();
    }
}

onAction("data-voice-pack-download", el => {
    const code = el.dataset.voicePackDownload;
    if (!code) { return; }
    const meta = getVoiceLangMeta(code);
    void runPackDownload(code, `${meta.name} offline dictation pack`, (store, opts) => store.downloadPack(code, opts));
});

onAction("data-voice-lid-download", () => {
    void runPackDownload("lid", "Auto-detect (tinylid) pack", (store, opts) => store.downloadLidPack(opts));
});

onAction("data-voice-pack-delete", async el => {
    const code = el.dataset.voicePackDelete;
    if (!code) { return; }
    const meta = getVoiceLangMeta(code);
    const ok = await confirmDialog(
        `Delete the offline ${meta.name} dictation pack from this device?`,
        { title: "Delete voice pack", confirmLabel: "Delete", cancelLabel: "Keep", tone: "danger" },
    );
    if (!ok) { return; }
    await runBusy(el, async () => {
        const store = await loadStore();
        await store.deletePack(code);
        toast(`${meta.name} offline pack deleted.`, false, { tone: "ok" });
        await refreshInstalledPacks();
    });
});

onAction("data-voice-lid-delete", async el => {
    const ok = await confirmDialog(
        "Delete the optional auto-detect (tinylid) pack from this device?",
        { title: "Delete auto-detect pack", confirmLabel: "Delete", cancelLabel: "Keep", tone: "danger" },
    );
    if (!ok) { return; }
    await runBusy(el, async () => {
        const store = await loadStore();
        await store.deleteLidPack();
        toast("Auto-detect pack deleted.", false, { tone: "ok" });
        await refreshInstalledPacks();
    });
});
