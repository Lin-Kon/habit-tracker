import { state } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { createCosmeticCheckoutIntent, listCosmeticStore } from "#domain/cosmetics.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";

/* cosmetics-card.js: Cosmetic-only home style selector and offline checkout preview (ADR 0007).
   Mounted in Explore Home. Preserves cosmeticOnly: true with zero network or payment calls. */

let previewIntent = null;

export function cosmeticsCard(equippedLabels = "") {
    const items = listCosmeticStore(state.cosmetics);
    const isOpen = Boolean(openSec.cosmetics || previewIntent);
    return html`<details class="los-disclosure" data-cosmetics-panel data-sec="cosmetics"${isOpen ? " open" : ""}>
        <summary class="meta">Home style (cosmetic only): ${equippedLabels}</summary>
        <p class="meta">Free starter styles are active right away. Optional future cosmetics only change how your home looks (Lighting, Decor, Pet outfit)—never habits, progress, or features.</p>
        <div class="row wrap" aria-label="Cosmetic decor">
            ${items.map(item => item.owned
                ? html`<button type="button" class="nb${item.equipped ? " on" : ""}" data-cosmetic-equip="${item.id}" aria-pressed="${String(item.equipped)}">${item.emoji} ${item.label}</button>`
                : html`<button type="button" class="nb" data-cosmetic-preview="${item.id}">🔒 ${item.emoji} ${item.label} <span class="meta">(${item.priceLabel})</span></button>`)}
        </div>
        ${previewIntent ? html`<div class="gcard" aria-label="Cosmetic checkout preview">
            <div class="mh">
                <div>
                    <b>${previewIntent.label}</b> <span class="los-badge">Cosmetic only</span>
                    <div class="meta">${previewIntent.priceLabel} · Offline preview (no payment provider connected)</div>
                </div>
                <button type="button" class="link" data-cosmetic-preview-close>Close</button>
            </div>
        </div>` : ""}
    </details>`;
}

onAction("data-cosmetic-equip", async el => {
    openSec.cosmetics = true;
    const res = await dispatch("cosmetics/equip", { id: el.dataset.cosmeticEquip });
    if (res?.ok) {
        toast(`Equipped ${res.item.label}.`);
        render();
    }
});

onAction("data-cosmetic-preview", el => {
    openSec.cosmetics = true;
    const res = createCosmeticCheckoutIntent(state.cosmetics, el.dataset.cosmeticPreview);
    if (res.ok) {
        previewIntent = res.intent;
        render();
    } else if (res.error) {
        toast(res.error);
    }
});

onAction("data-cosmetic-preview-close", () => {
    previewIntent = null;
    render();
});
