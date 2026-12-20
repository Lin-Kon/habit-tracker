import test from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import { buildPublicHabitSnapshot, cloneCommunityHabitTemplate } from "#domain/account-rules.js";
import { registerCloudAdapter, resetCloudAdapter } from "#infrastructure/cloud-adapter.js";
import { registerAllCommands } from "#application/register-commands.js";
import { dispatch, resetDispatcher } from "#application/dispatcher.js";
import { H, reset } from "./helpers.js";

test("buildPublicHabitSnapshot enforces Public visibility and strips private notes", () => {
    const priv = H({ id: "h1", name: "Secret Journal", visibility: "private", notes: { "2026-12-20": "private text" } });
    assert.equal(buildPublicHabitSnapshot(priv, { handle: "monirul" }).ok, false);

    const pub = H({ id: "h2", name: "Morning Walk", visibility: "public", notes: { "2026-12-20": "vault note" } });
    const res = buildPublicHabitSnapshot(pub, { handle: "monirul", streak: 12 });
    assert.equal(res.ok, true);
    assert.equal(res.item.name, "Morning Walk");
    assert.equal(res.item.streak, 12);
    assert.equal(res.item.notes, undefined);
});

test("publish, unpublish, category feed fetch, and one-action habit cloning", async () => {
    reset({ habits: [H({ id: "h_pub_1", name: "Read 20 Pages", cat: "study", visibility: "private", notes: { "2026-12-20": "secret" } })] });
    resetDispatcher();
    registerAllCommands();

    const published = [];
    registerCloudAdapter({
        id: "feed-test",
        isConfigured: () => true,
        auth: {
            signUp: async ({ handle }) => ({ ok: true, userId: "u_1", handle }),
            signIn: async ({ handle }) => ({ ok: true, userId: "u_1", handle }),
            signOut: async () => ({ ok: true }),
            getSession: () => null,
            setSession: () => { }
        },
        encryptedBackup: { uploadSnapshot: async () => ({ ok: true }), downloadLatestSnapshot: async () => ({ ok: false }) },
        publicFeed: {
            async publishHabit({ item }) {
                published.push(item);
                return { ok: true };
            },
            async unpublishHabit({ habitId }) {
                const idx = published.findIndex(x => x.habitId === habitId);
                if (idx >= 0) { published.splice(idx, 1); }
                return { ok: true };
            },
            async fetchFeed({ cat }) {
                return { ok: true, items: cat ? published.filter(x => x.cat === cat) : [...published], cursor: null };
            },
            reportItem: async () => ({ ok: true })
        },
        circles: { createInvite: async () => ({ ok: true }), acceptInvite: async () => ({ ok: true }), sendSuggestion: async () => ({ ok: true }), fetchCircleUpdates: async () => ({ ok: true }) }
    });

    await dispatch("account/signUp", { handle: "monirul", password: "password123" });

    // Publishing fails while visibility is private
    const blocked = await dispatch("account/publishHabit", { habitId: "h_pub_1" }).result;
    assert.equal(blocked.ok, false);

    // Set visibility to public and publish
    await dispatch("account/setHabitVisibility", { habitId: "h_pub_1", visibility: "public" }).result;
    const pubRes = await dispatch("account/publishHabit", { habitId: "h_pub_1" }).result;
    assert.equal(pubRes.ok, true);
    assert.equal(published.length, 1);
    assert.equal(published[0].notes, undefined);

    // Fetch filtered feed and clone template as private habit
    const feedRes = await dispatch("account/fetchCommunityFeed", { cat: "study" }).result;
    assert.equal(feedRes.items.length, 1);

    const cloneRes = dispatch("account/cloneCommunityHabit", { item: feedRes.items[0] }).result;
    assert.equal(cloneRes.ok, true);
    assert.equal(cloneRes.habit.visibility, "private");
    assert.equal(state.habits.length, 2);

    // Switching visibility back to private unpublishes from feed
    await dispatch("account/setHabitVisibility", { habitId: "h_pub_1", visibility: "private" }).result;
    assert.equal(published.length, 0);

    resetCloudAdapter();
    resetDispatcher();
});
