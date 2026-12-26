import {
    formatStorageBytes,
    getMediaStorageReport,
    runMediaGc,
} from "#application/media-commands.js";
import { getMedia } from "#application/ports.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render, runBusy } from "#ui/kit/ui-kit.js";

/* settings-storage.js: Storage quota meter (Palace, Voice, Garden, Other) and
 * manual unused-media cleanup UI for Settings → Privacy & Data. */

const storageState = {
    loaded: false,
    loading: false,
    error: "",
    report: null,
};

export function storageBadge() {
    if (storageState.loading) { return "Checking…"; }
    const rep = storageState.report;
    if (!rep) { return "Not checked"; }
    const used = formatStorageBytes(rep.breakdown.totalBytes);
    const unused = rep.gcPlan.deleteIds.length;
    if (unused > 0) {
        return `${used} · ${unused} unused`;
    }
    return rep.breakdown.count > 0 ? used : "0 KB media";
}

function renderBucketRow(b) {
    const pct = b.bytes > 0 ? Math.max(2, b.pct) : 0;
    return html`
        <div class="los-storage-row">
            <div class="row" style="justify-content:space-between;gap:8px;align-items:baseline">
                <span class="note" style="margin:0"><b>${b.label}</b></span>
                <span class="note" style="margin:0">${formatStorageBytes(b.bytes)}${b.bytes > 0 ? ` (${b.pct}%)` : ""}</span>
            </div>
            <div class="los-bar" role="progressbar" aria-label="${b.label} media usage" aria-valuenow="${Math.round(b.pct)}" aria-valuemin="0" aria-valuemax="100">
                <div class="los-bar-fill" style="width:${pct}%"></div>
            </div>
        </div>
    `;
}

function renderStorageSummary(breakdown, gcPlan) {
    const unusedCount = gcPlan.deleteIds.length;
    const keptCount = gcPlan.keptOrphanIds.length;
    const reclaimLabel = formatStorageBytes(gcPlan.reclaimBytes);
    const encText = breakdown.encryptedBytes > 0 ? ` · ${formatStorageBytes(breakdown.encryptedBytes)} encrypted` : "";
    const statusText = unusedCount > 0
        ? `${unusedCount} unused file${unusedCount === 1 ? "" : "s"} ready to clean (${reclaimLabel}).`
        : "No unused media ready to clean.";
    const keptText = keptCount > 0
        ? ` ${keptCount} recent unused file${keptCount === 1 ? "" : "s"} kept for 24 h Undo safety.`
        : "";
    return html`
        <p class="note" style="margin-bottom:4px">${breakdown.count} media file${breakdown.count === 1 ? "" : "s"} (${formatStorageBytes(breakdown.totalBytes)})${encText}.</p>
        <p class="hint" style="margin-top:0">${statusText}${keptText} Automatic cleanup runs gently when the app is idle.</p>
    `;
}

function renderCachedPacks(urls = []) {
    const list = Array.isArray(urls) ? urls : [];
    if (!list.length) {
        return html`<p class="hint" style="margin-top:0">No optional content packs cached.</p>`;
    }
    const items = list.map(url => {
        const label = String(url).split("/").pop() || url;
        return html`
            <div class="row" style="justify-content:space-between;gap:8px;align-items:center">
                <span class="note" style="margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${label}</span>
                <button type="button" class="nb" data-pack-delete="${url}">Delete</button>
            </div>
        `;
    });
    return html`
        <div class="los-storage-packs" style="display:grid;gap:6px;margin:8px 0 10px">
            <div class="row" style="justify-content:space-between;gap:8px;align-items:center">
                <span class="note" style="margin:0"><b>Cached packs (${list.length})</b></span>
                <button type="button" class="nb" data-packs-clear="1">Clear all</button>
            </div>
            ${items}
        </div>
    `;
}

function renderStorageActions(unusedCount, reclaimLabel) {
    const refreshAttrs = storageState.loading ? ' disabled aria-busy="true"' : "";
    const gcAttrs = unusedCount === 0 ? ' disabled aria-disabled="true"' : "";
    const gcLabel = unusedCount > 0 ? `Clean unused media (${reclaimLabel})` : "Clean unused media";
    return html`
        <div class="row wrap">
            <button type="button" class="btn" data-storage-refresh="1"${refreshAttrs}>${storageState.loading ? "Refreshing…" : "Refresh"}</button>
            <button type="button" class="btn" data-storage-gc="1"${gcAttrs}>${gcLabel}</button>
        </div>
    `;
}

export function storageSection() {
    const rep = storageState.report;
    if (!rep) {
        return html`
            <p class="note">See how much browser storage your Palace photos, Voice notes, Garden assets, and other media use, and clean up unused files older than 24 hours.</p>
            ${storageState.error ? html`<p class="err">${storageState.error}</p>` : ""}
            <div class="row wrap">
                <button type="button" class="btn" data-storage-refresh="1"${storageState.loading ? ' disabled aria-busy="true"' : ""}>${storageState.loading ? "Checking…" : "Check storage"}</button>
            </div>
        `;
    }

    const { breakdown, browserEstimate, buckets, gcPlan } = rep;
    const browserPct = browserEstimate.supported
        ? Math.min(100, Math.round((browserEstimate.usage / browserEstimate.quota) * 1000) / 10)
        : breakdown.pctUsed;
    const usedLabel = browserEstimate.supported
        ? `${formatStorageBytes(browserEstimate.usage)} of ${formatStorageBytes(browserEstimate.quota)} browser quota (${browserPct}%)`
        : `${formatStorageBytes(breakdown.totalBytes)} of ${formatStorageBytes(breakdown.quotaBytes)} soft limit (${breakdown.pctUsed}%)`;
    const barWidth = browserPct > 0 ? Math.max(2, browserPct) : 0;

    return html`
        <p class="note" style="margin-bottom:6px"><b>Total storage:</b> ${usedLabel}</p>
        <div class="los-bar" role="progressbar" aria-label="Total browser storage usage" aria-valuenow="${Math.round(browserPct)}" aria-valuemin="0" aria-valuemax="100" style="margin-bottom:10px">
            <div class="los-bar-fill" style="width:${barWidth}%"></div>
        </div>
        ${!browserEstimate.supported ? html`<p class="hint" style="margin-top:0">Your browser did not report an exact storage quota here, so the meter uses a 250 MB soft limit.</p>` : ""}
        <div class="los-storage-list" style="display:grid;gap:8px;margin:10px 0 12px">${buckets.map(renderBucketRow)}</div>
        ${renderStorageSummary(breakdown, gcPlan)}
        ${renderCachedPacks(rep.cachedPacks)}
        ${storageState.error ? html`<p class="err">${storageState.error}</p>` : ""}
        ${renderStorageActions(gcPlan.deleteIds.length, formatStorageBytes(gcPlan.reclaimBytes))}
    `;
}

export async function refreshStorageReport({ silent = false } = {}) {
    if (storageState.loading) { return storageState.report; }
    storageState.loading = true;
    storageState.error = "";
    try {
        storageState.report = await getMediaStorageReport();
        storageState.loaded = true;
    } catch {
        storageState.error = "Could not read local media storage right now.";
        if (!silent) {
            toast("Could not read local media storage.", false, { tone: "warn" });
        }
    } finally {
        storageState.loading = false;
        render();
    }
    return storageState.report;
}

onAction("data-storage-refresh", async el => {
    await runBusy(el, async () => {
        await refreshStorageReport();
    });
});

onAction("data-storage-gc", async el => {
    const rep = storageState.report;
    const count = rep?.gcPlan?.deleteIds?.length || 0;
    if (count === 0) {
        toast("No unused media files are ready to clean.", false, { tone: "ok", duration: 1800 });
        return;
    }
    const ok = await confirmDialog(
        `Remove ${count} unreferenced media file${count === 1 ? "" : "s"} older than 24 hours (${formatStorageBytes(rep.gcPlan.reclaimBytes)})? Active Palace, Voice, and Garden files are kept.`,
        {
            title: "Clean unused media?",
            confirmLabel: "Clean unused",
            cancelLabel: "Keep",
        }
    );
    if (!ok) { return; }
    await runBusy(el, async () => {
        const res = await runMediaGc();
        storageState.report = await getMediaStorageReport();
        storageState.loaded = true;
        render();
        if (res.deletedCount > 0) {
            toast(`Cleaned ${res.deletedCount} unused file${res.deletedCount === 1 ? "" : "s"} (${formatStorageBytes(res.reclaimBytes)} reclaimed).`, false, { tone: "ok" });
        } else {
            toast("No unused media files were removed.", false, { duration: 1800 });
        }
    });
});

onAction("data-pack-delete", async el => {
    const url = el.dataset.packDelete;
    if (!url) { return; }
    await runBusy(el, async () => {
        const removed = await getMedia().deletePack(url);
        storageState.report = await getMediaStorageReport();
        storageState.loaded = true;
        render();
        toast(removed ? "Cached pack deleted." : "Pack was already removed.", false, { tone: removed ? "ok" : "warn", duration: 1800 });
    });
});

onAction("data-packs-clear", async el => {
    await runBusy(el, async () => {
        const ok = await getMedia().clearAllPacks();
        storageState.report = await getMediaStorageReport();
        storageState.loaded = true;
        render();
        toast(ok ? "All cached packs cleared." : "No cached packs to clear.", false, { tone: ok ? "ok" : "warn", duration: 1800 });
    });
});

if (typeof document !== "undefined") {
    document.addEventListener("toggle", e => {
        const details = e.target;
        if (!details || !details.matches?.('details[data-sec="storage"]') || !details.open) {
            return;
        }
        if (!storageState.loaded && !storageState.loading) {
            refreshStorageReport({ silent: true });
        }
    }, true);
}
