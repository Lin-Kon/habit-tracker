/* cosmetics.js: Purely cosmetic home inventory, ownership rules, and offline checkout groundwork (ADR 0007).
   No paid productivity, emotional access, essential records, faster trust, or punishment relief.
   Pure, browser-free domain module. */

export const COSMETIC_CATEGORIES = ["lighting", "decor", "pet_outfit"];

export const COSMETIC_CATALOG = [
    { id: "light_default", category: "lighting", label: "Morning Light", emoji: "🌤️", starter: true, cosmeticOnly: true, priceLabel: "Free starter" },
    { id: "light_lantern", category: "lighting", label: "Warm Lanterns", emoji: "🏮", starter: false, cosmeticOnly: true, priceLabel: "Cosmetic pack" },
    { id: "decor_none", category: "decor", label: "Open Clearing", emoji: "🍃", starter: true, cosmeticOnly: true, priceLabel: "Free starter" },
    { id: "decor_bench", category: "decor", label: "Cedar Bench", emoji: "🪑", starter: false, cosmeticOnly: true, priceLabel: "Cosmetic pack" },
    { id: "decor_windchime", category: "decor", label: "Wind Chime", emoji: "🎐", starter: false, cosmeticOnly: true, priceLabel: "Cosmetic pack" },
    { id: "outfit_none", category: "pet_outfit", label: "Natural Coat", emoji: "🐾", starter: true, cosmeticOnly: true, priceLabel: "Free starter" },
    { id: "outfit_scarf", category: "pet_outfit", label: "Knitted Scarf", emoji: "🧣", starter: false, cosmeticOnly: true, priceLabel: "Cosmetic pack" },
];

export const DEFAULT_COSMETIC_INVENTORY = {
    ownedIds: COSMETIC_CATALOG.filter(item => item.starter).map(item => item.id),
    equipped: {
        lighting: "light_default",
        decor: "decor_none",
        pet_outfit: "outfit_none",
    },
};

export function normalizeInventory(inventory) {
    const starterIds = COSMETIC_CATALOG.filter(item => item.starter).map(item => item.id);
    const rawOwned = Array.isArray(inventory?.ownedIds) ? inventory.ownedIds : [];
    const ownedIds = [...new Set([...starterIds, ...rawOwned.filter(id => COSMETIC_CATALOG.some(c => c.id === id))])];
    const rawEquipped = inventory?.equipped && typeof inventory.equipped === "object" ? inventory.equipped : {};
    const equipped = { ...DEFAULT_COSMETIC_INVENTORY.equipped };
    for (const cat of COSMETIC_CATEGORIES) {
        const candidate = rawEquipped[cat];
        if (candidate && ownedIds.includes(candidate) && COSMETIC_CATALOG.some(c => c.id === candidate && c.category === cat)) {
            equipped[cat] = candidate;
        }
    }
    return { ownedIds, equipped };
}

export function grantCosmetic(inventory, itemId) {
    const item = COSMETIC_CATALOG.find(c => c.id === itemId);
    if (!item) { return { ok: false, error: `Unknown cosmetic item: ${itemId}` }; }
    if (item.cosmeticOnly !== true) { return { ok: false, error: "Only cosmetic items are allowed." }; }
    const next = normalizeInventory(inventory);
    if (!next.ownedIds.includes(item.id)) {
        next.ownedIds.push(item.id);
    }
    return { ok: true, item, inventory: next };
}

export function equipCosmetic(inventory, itemId) {
    const item = COSMETIC_CATALOG.find(c => c.id === itemId);
    if (!item) { return { ok: false, error: `Unknown cosmetic item: ${itemId}` }; }
    const next = normalizeInventory(inventory);
    if (!next.ownedIds.includes(item.id)) {
        return { ok: false, error: "Item is not owned yet." };
    }
    next.equipped[item.category] = item.id;
    return { ok: true, item, inventory: next };
}

/**
 * Return the full cosmetic storefront view model annotated with ownership and equip status.
 */
export function listCosmeticStore(inventory) {
    const norm = normalizeInventory(inventory);
    return COSMETIC_CATALOG.map(item => ({
        ...item,
        owned: norm.ownedIds.includes(item.id),
        equipped: norm.equipped[item.category] === item.id,
        purchasable: item.cosmeticOnly === true && !norm.ownedIds.includes(item.id),
    }));
}

/**
 * Pure, provider-agnostic checkout intent builder for cosmetic-only items.
 * Enforces `cosmeticOnly: true` and blocks unknown or already-owned items without making network calls.
 */
export function createCosmeticCheckoutIntent(inventory, itemId) {
    const item = COSMETIC_CATALOG.find(c => c.id === itemId);
    if (!item) { return { ok: false, error: `Unknown cosmetic item: ${itemId}` }; }
    if (item.cosmeticOnly !== true) { return { ok: false, error: "Only cosmetic items may enter checkout." }; }
    const norm = normalizeInventory(inventory);
    if (norm.ownedIds.includes(item.id)) {
        return { ok: false, error: "Item is already owned." };
    }
    return {
        ok: true,
        intent: {
            itemId: item.id,
            category: item.category,
            label: item.label,
            priceLabel: item.priceLabel || "Cosmetic pack",
            cosmeticOnly: true,
            status: "pending_provider",
        },
    };
}
