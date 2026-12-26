import { buildPalacePack, buildShareCardText } from "#domain/palace-share.js";
import { dispatch } from "#application/dispatcher.js";
import { getViewState } from "#domain/state.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* palace-share-card.js: Nostalgia story editor, immutable creator attribution banner,
   offline-ready .json Palace Pack export/import, and family invite sharing. */

const shareUi = () => getViewState("palaceShare", { showEdit: false, showImport: false });

function downloadJsonFile(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function attributionBanner(palace) {
    const attr = palace.attribution;
    if (!attr) { return ""; }
    const handle = attr.creatorHandle ? ` (${attr.creatorHandle})` : "";
    const meta = [palace.era, palace.location].filter(Boolean).join(" · ");
    return html`
      <div class="mp-attribution-banner">
        <div>
          <b>${attr.isSharedCopy ? "Shared Family Copy · " : "Creator Credit · "}Designed by ${attr.creatorName}${handle}</b>
          ${meta ? html`<div class="meta">${meta}</div>` : ""}
          ${attr.note ? html`<div class="muted"><i>"${attr.note}"</i></div>` : ""}
        </div>
        <span class="los-badge los-badge-active">${attr.isSharedCopy ? "Offline copy" : (palace.visibility === "family" ? "Ready to share" : "Private")}</span>
      </div>`;
}

function storyEditForm(palace) {
    const attr = palace.attribution || {};
    const lockedCreator = Boolean(attr.isSharedCopy);
    return html`
      <form id="mp-story-form" class="mp-story-form" data-mp-meta-id="${palace.id}">
        <div class="mp-locus-row">
          <input name="era" type="text" placeholder="Era (e.g. 1990s)" value="${palace.era || ""}">
          <input name="location" type="text" placeholder="Place / City" value="${palace.location || ""}">
        </div>
        <input name="subtitle" type="text" placeholder="Short subtitle (e.g. Grandparents' courtyard house)" value="${palace.subtitle || ""}">
        <textarea name="story" rows="2" placeholder="Why does this place matter to your family?">${palace.story || ""}</textarea>
        ${!lockedCreator ? html`
        <div class="mp-locus-row">
          <input name="creatorName" type="text" placeholder="Your creator name" value="${attr.creatorName || ""}">
          <input name="creatorHandle" type="text" placeholder="Handle (optional)" value="${attr.creatorHandle || ""}">
        </div>` : html`<small class="meta">Original creator credit is preserved: <b>${attr.creatorName}</b></small>`}
        <div class="mp-head">
          <select name="visibility" aria-label="Palace visibility">
            <option value="private"${palace.visibility !== "family" ? " selected" : ""}>Private</option>
            <option value="family"${palace.visibility === "family" ? " selected" : ""}>Family Shareable</option>
          </select>
          <button type="submit" class="btn primary">Save Story</button>
        </div>
      </form>`;
}

function importPanel() {
    return html`
      <form id="mp-import-form" class="mp-story-form">
        <small class="meta">Import a family member's <code>.json</code> Palace Pack. It loads completely offline and keeps the original creator's credit.</small>
        <input id="mp-import-file" type="file" accept=".json,application/json" aria-label="Choose palace pack JSON file">
        <textarea name="rawJson" rows="3" placeholder="Or paste Palace Pack JSON here..."></textarea>
        <button type="submit" class="btn primary">Import Offline Palace</button>
      </form>`;
}

export function palaceShareCard(activePalace, onImported) {
    const vs = shareUi();
    if (!activePalace) {
        return html`
      <div class="los-card mp-share-grid">
        <div class="mp-head">
          <div>
            <h3>Import a Shared Family Palace</h3>
            <p class="muted">Have a childhood home pack from family? Load it offline with creator credit intact.</p>
          </div>
          <button type="button" class="btn" data-mp-share-toggle="import">${vs.showImport ? "Close" : "Import Pack"}</button>
        </div>
        ${vs.showImport ? importPanel() : ""}
      </div>`;
    }

    shareCardOnImported = typeof onImported === "function" ? onImported : null;

    return html`
      <div class="los-card mp-share-grid" aria-label="Nostalgia Story and Family Sharing">
        <div class="mp-head">
          <div>
            <h3>Nostalgia Story &amp; Family Share</h3>
            <p class="muted">${activePalace.subtitle || "Preserve memories of this place and share an offline pack with family."}</p>
          </div>
          <div class="mp-controls">
            <button type="button" class="btn" data-mp-share-toggle="edit">${vs.showEdit ? "Close Story" : "Edit Story"}</button>
            <button type="button" class="btn" data-mp-share-toggle="import">${vs.showImport ? "Close Import" : "Import Pack"}</button>
          </div>
        </div>
        ${attributionBanner(activePalace)}
        ${activePalace.story && !vs.showEdit ? html`<p class="muted">${activePalace.story}</p>` : ""}
        ${vs.showEdit ? storyEditForm(activePalace) : ""}
        <div class="mp-controls">
          <button type="button" class="btn primary" data-mp-export-pack="${activePalace.id}">Download Offline Pack (.json)</button>
          <button type="button" class="btn" data-mp-copy-invite="${activePalace.id}">Copy Family Invite</button>
        </div>
        ${vs.showImport ? importPanel() : ""}
      </div>`;
}

let shareCardOnImported = null;
let currentActivePalaceGetter = null;

export function bindPalaceShareState(getActivePalace) {
    currentActivePalaceGetter = getActivePalace;
}

onAction("data-mp-share-toggle", el => {
    const vs = shareUi();
    const key = el.dataset.mpShareToggle;
    if (key === "edit") { vs.showEdit = !vs.showEdit; }
    if (key === "import") { vs.showImport = !vs.showImport; }
    render();
});

onAction("data-mp-export-pack", () => {
    const palace = currentActivePalaceGetter ? currentActivePalaceGetter() : null;
    if (!palace) { return; }
    const res = buildPalacePack(palace, { includeFacts: true });
    if (!res.ok) {
        toast(res.error || "Could not export palace.", false, { tone: "err" });
        return;
    }
    const slug = palace.name.replace(/[^a-z0-9-]+/gi, "-").toLowerCase() || "palace";
    downloadJsonFile(`life-os-palace-${slug}.json`, res.pack);
    toast(`Exported "${palace.name}" offline pack with creator credit.`, false, { tone: "ok" });
});

onAction("data-mp-copy-invite", async () => {
    const palace = currentActivePalaceGetter ? currentActivePalaceGetter() : null;
    if (!palace) { return; }
    const text = buildShareCardText(palace);
    try {
        await navigator.clipboard.writeText(text);
        toast("Family invite copied! Share it along with the .json pack.", false, { tone: "ok" });
    } catch {
        toast("Invite ready — copy manually after downloading the pack.", false, { tone: "info" });
    }
});

onSubmit("mp-story-form", async form => {
    const fd = new FormData(form);
    const res = await dispatch("palace/updateMeta", {
        palaceId: form.dataset.mpMetaId,
        era: String(fd.get("era") || "").trim(),
        location: String(fd.get("location") || "").trim(),
        subtitle: String(fd.get("subtitle") || "").trim(),
        story: String(fd.get("story") || "").trim(),
        creatorName: fd.has("creatorName") ? String(fd.get("creatorName") || "").trim() : undefined,
        creatorHandle: fd.has("creatorHandle") ? String(fd.get("creatorHandle") || "").trim() : undefined,
        visibility: String(fd.get("visibility") || "private"),
    });
    if (res?.ok) {
        shareUi().showEdit = false;
        toast("Nostalgia story saved.", false, { tone: "ok" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onSubmit("mp-import-form", async form => {
    const fd = new FormData(form);
    const fileInput = form.querySelector("#mp-import-file");
    let rawPack = String(fd.get("rawJson") || "").trim();
    if (!rawPack && fileInput?.files?.[0]) {
        rawPack = await fileInput.files[0].text();
    }
    const res = await dispatch("palace/importPack", { rawPack });
    if (res?.ok && res.palace) {
        shareUi().showImport = false;
        if (shareCardOnImported) { shareCardOnImported(res.palace); }
        toast(`Imported "${res.palace.name}" offline with creator credit preserved.`, false, { tone: "ok" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});
