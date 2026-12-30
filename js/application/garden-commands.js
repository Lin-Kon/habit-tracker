import { state } from "#domain/state.js";
import { applyGardenEvidence } from "./evidence-seam.js";
import { computeEcologySnapshot } from "#domain/garden-ecology.js";
import { estimatePersonalState } from "#domain/intelligence/state-estimator.js";
import { TODAY } from "#domain/time-math.js";
import { careForPet, selectPet, proactivePetMessage, unlockPet } from "#domain/pets.js";
import { greetAsFriend, recommendAsFriend, replyAsFriend } from "#domain/friends.js";
import { COSMETIC_CATALOG, equipCosmetic, grantCosmetic, normalizeInventory } from "#domain/cosmetics.js";
import { registerCommand } from "./dispatcher.js";
import { getVault } from "./ports.js";

/* garden-commands.js: application-layer commands for the garden, pets, friends, and cosmetics.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

function appendFriendHistory(friend, entry) {
    const prev = Array.isArray(friend?.history) ? friend.history : [];
    return [entry, ...prev].slice(0, 5);
}

export function registerGardenCommands() {
    registerCommand("garden/recordCare", (payload, ctx) => {
        const res = applyGardenEvidence(ctx, {
            kind: payload?.kind,
            amount: payload?.amount,
            reason: payload?.reason,
            sourceKind: payload?.sourceKind || "manual",
            sourceId: payload?.sourceId,
            dateKey: payload?.dateKey,
            actionKind: payload?.actionKind,
        });
        return { ok: true, garden: state.garden, applied: res.applied, duplicate: res.duplicate };
    });
    registerCommand("garden/setSpecies", (payload, ctx) => {
        const allowed = ["oak", "cherry", "willow", "pine", "mango", "banana", "banyan"];
        if (!allowed.includes(payload?.species)) { return { ok: false, error: "Unknown tree species." }; }
        state.garden = { ...state.garden, species: payload.species };
        ctx.emit("garden/speciesChanged", state.garden);
        return { ok: true, garden: state.garden };
    });
    registerCommand("garden/petProactive", (_payload, ctx) => {
        const res = proactivePetMessage(state.garden);
        if (!res.ok) { return res; }
        state.garden = res.garden;
        ctx.emit("garden/petProactive", res.pet);
        return { ok: true, pet: res.pet, entry: res.entry };
    });
    registerCommand("garden/petCare", (payload, ctx) => {
        const res = careForPet(state.garden, payload?.action, undefined, payload?.userLine);
        if (!res.ok) { return res; }
        state.garden = res.garden;
        ctx.emit("garden/petCared", res.pet);
        return { ok: true, pet: res.pet, petBondPoints: res.garden.petBondPoints };
    });
    registerCommand("garden/setPet", (payload, ctx) => {
        const res = selectPet(state.garden, payload?.type);
        if (!res.ok) { return res; }
        state.garden = res.garden;
        ctx.emit("garden/petChanged", res.pet);
        return { ok: true, pet: res.pet, petBondPoints: res.garden.petBondPoints };
    });
    registerCommand("garden/unlockPet", (payload, ctx) => {
        const res = unlockPet(state.garden, payload?.type);
        if (!res.ok) { return res; }
        state.garden = res.garden;
        ctx.emit("garden/petUnlocked", res.pet);
        return { ok: true, pet: res.pet, alreadyUnlocked: res.alreadyUnlocked, petBondPoints: res.garden.petBondPoints };
    });
    registerCommand("friends/greet", (payload, ctx) => {
        const friend = state.friends.find(entry => entry && entry.id === payload?.id) || state.friends[0];
        if (!friend) { return { ok: false, error: "Friend not found." }; }
        const visits = Number(friend.visits || 0) + 1;
        const line = greetAsFriend(friend, visits);
        const at = new Date().toISOString();
        const history = appendFriendHistory(friend, { action: "greet", line, at });
        const next = { ...friend, line, lastSeenAt: at, visits, history };
        state.friends = state.friends.map(entry => entry.id === next.id ? next : entry);
        ctx.emit("friend/greeted", next);
        return { ok: true, friend: next };
    });
    registerCommand("friends/select", (payload, ctx) => {
        const friend = state.friends.find(entry => entry && entry.id === payload?.id);
        if (!friend) { return { ok: false, error: "Friend not found." }; }
        state.settings.selectedFriendId = friend.id;
        ctx.emit("friend/selected", friend);
        return { ok: true, friend };
    });
    registerCommand("friends/chat", (payload, ctx) => {
        const vault = getVault();
        if (vault.vaultLocked()) {
            return { ok: false, error: "Unlock the Vault to send private companion messages." };
        }
        const friend = state.friends.find(entry => entry && entry.id === payload?.id);
        const text = String(payload?.text || "").trim();
        if (!friend || !text) { return { ok: false, error: "A friend and message are required." }; }

        const friendHistory = (state.friendMessages || []).filter(m => m.friendId === friend.id);
        const recentReplies = friendHistory
            .filter(m => m.from === "friend")
            .slice(-2)
            .map(m => vault.fieldGet(m, "text", vault.friendMsgKey(m)));
        const todayKey = TODAY();
        const est = estimatePersonalState(state, { today: todayKey });
        const eco = computeEcologySnapshot(state.garden, {
            country: state.settings?.place?.country || "BD",
            isRestDay: state.rough?.[todayKey] === 2,
            regime: est.regime,
        });
        const { intent, text: replyText } = replyAsFriend(friend, text, friendHistory.length, recentReplies, {
            garden: state.garden,
            seasonKey: eco.season.key,
            regime: est.regime,
        });

        const now = new Date().toISOString();
        const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const message = { id: msgId, friendId: friend.id, from: "user", text: vault.vaultOn() ? "" : text, at: now, createdAt: now };
        const replyAt = new Date().toISOString();
        const reply = { id: `${msgId}-reply`, friendId: friend.id, from: "friend", text: vault.vaultOn() ? "" : replyText, intent, at: replyAt, createdAt: replyAt };
        state.friendMessages.push(message, reply);
        if (vault.vaultOn()) {
            vault.fieldSet(message, "text", vault.friendMsgKey(message), text);
            vault.fieldSet(reply, "text", vault.friendMsgKey(reply), replyText);
            const history = appendFriendHistory(friend, { action: "chat", line: "Private message exchanged", at: replyAt });
            state.friends = state.friends.map(entry => entry.id === friend.id ? { ...entry, history } : entry);
        } else {
            const history = appendFriendHistory(friend, { action: "chat", line: replyText, at: replyAt });
            state.friends = state.friends.map(entry => entry.id === friend.id ? { ...entry, line: replyText, history } : entry);
        }
        ctx.emit("friend/messageSent", message);
        ctx.emit("friend/messageReceived", reply);
        return { ok: true, message, reply };
    });
    registerCommand("friends/recommend", (payload) => {
        const friend = state.friends.find(entry => entry && entry.id === payload?.id);
        if (!friend) { return { ok: false, error: "Friend not found." }; }
        const { style, ideas, note } = recommendAsFriend(friend);
        const at = new Date().toISOString();
        const history = appendFriendHistory(friend, { action: "suggest", line: ideas[0] || note || "Shared an idea", at });
        const next = { ...friend, history };
        state.friends = state.friends.map(entry => entry.id === next.id ? next : entry);
        return { ok: true, friend: next, style, ideas, note };
    });
    registerCommand("cosmetics/list", () => {
        const inventory = normalizeInventory(state.cosmetics);
        return { ok: true, catalog: COSMETIC_CATALOG, inventory };
    });
    registerCommand("cosmetics/grant", (payload, ctx) => {
        const res = grantCosmetic(state.cosmetics, payload?.id);
        if (!res.ok) { return res; }
        state.cosmetics = res.inventory;
        ctx.emit("cosmetics/granted", res.item);
        return { ok: true, item: res.item, inventory: res.inventory };
    });
    registerCommand("cosmetics/equip", (payload, ctx) => {
        const res = equipCosmetic(state.cosmetics, payload?.id);
        if (!res.ok) { return res; }
        state.cosmetics = res.inventory;
        ctx.emit("cosmetics/equipped", res.item);
        return { ok: true, item: res.item, inventory: res.inventory };
    });
}
