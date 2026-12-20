import test from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import {
    buildVoluntaryCheckIn,
    createCircleInviteEntry,
    normalizeCirclesState,
    normalizeIncomingSuggestion
} from "#domain/account-rules.js";
import { registerCloudAdapter, resetCloudAdapter } from "#infrastructure/cloud-adapter.js";
import { registerAllCommands } from "#application/register-commands.js";
import { dispatch, resetDispatcher } from "#application/dispatcher.js";
import { H, reset } from "./helpers.js";

test("createCircleInviteEntry creates editable starter entries and rejects empty names", () => {
    assert.equal(createCircleInviteEntry({ name: "   " }).ok, false);

    const res = createCircleInviteEntry({
        name: "Cousin Tariq",
        relationship: "cousin",
        notes: "Starter routine ideas you can freely customize"
    });
    assert.equal(res.ok, true);
    assert.equal(res.member.name, "Cousin Tariq");
    assert.equal(res.member.relationship, "cousin");
    assert.equal(res.member.editableByRecipient, true);
    assert.equal(res.member.status, "invited");
});

test("buildVoluntaryCheckIn blocks private habits and allows partners/public habits", () => {
    const priv = H({ id: "h_priv", name: "Private Journal", visibility: "private" });
    assert.equal(buildVoluntaryCheckIn({ habit: priv, handle: "monirul" }).ok, false);

    const partners = H({ id: "h_part", name: "Evening Walk", visibility: "partners" });
    const okRes = buildVoluntaryCheckIn({ habit: partners, handle: "monirul", note: "Done for today!" });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.checkIn.habitName, "Evening Walk");
    assert.equal(okRes.checkIn.note, "Done for today!");
});

test("normalizeCirclesState filters invalid suggestions through normalizeIncomingSuggestion", () => {
    assert.equal(normalizeIncomingSuggestion(null), null);
    assert.equal(normalizeIncomingSuggestion({ name: "" }), null);

    const normState = normalizeCirclesState({
        members: [{ id: "m1", name: "Amina", relationship: "friend" }],
        incomingSuggestions: [
            null,
            { name: "" },
            { id: "s1", fromName: "Amina", name: "Read 15m", cat: "study", type: "yes" }
        ]
    });
    assert.equal(normState.members.length, 1);
    assert.equal(normState.members[0].editableByRecipient, true);
    assert.equal(normState.incomingSuggestions.length, 1);
    assert.equal(normState.incomingSuggestions[0].status, "pending");
});

test("guidance circles support editable invites, voluntary check-ins, and non-coercive suggestion approval/decline", async () => {
    reset({
        habits: [
            H({ id: "h_private", name: "Private Habit", visibility: "private" }),
            H({ id: "h_partner", name: "Shared Stretch", cat: "health", visibility: "partners" })
        ]
    });
    resetDispatcher();
    registerAllCommands();

    const sentPayloads = [];
    const remoteSuggestions = [
        { id: "sug_1", fromName: "Amina", fromHandle: "amina", name: "Drink Water", cat: "health", type: "yes", note: "Try this!" },
        { id: "sug_2", fromName: "Tariq", fromHandle: "tariq", name: "Cold Shower", cat: "health", type: "yes" }
    ];

    registerCloudAdapter({
        id: "circles-test",
        isConfigured: () => true,
        auth: {
            signUp: async ({ handle }) => ({ ok: true, userId: "u_1", handle }),
            signIn: async ({ handle }) => ({ ok: true, userId: "u_1", handle }),
            signOut: async () => ({ ok: true }),
            getSession: () => null,
            setSession: () => { }
        },
        encryptedBackup: { uploadSnapshot: async () => ({ ok: true }), downloadLatestSnapshot: async () => ({ ok: false }) },
        publicFeed: { publishHabit: async () => ({ ok: true }), unpublishHabit: async () => ({ ok: true }), fetchFeed: async () => ({ ok: true, items: [] }), reportItem: async () => ({ ok: true }) },
        circles: {
            async createInvite({ member }) {
                return { ok: true, inviteCode: `INV_${member.id}` };
            },
            acceptInvite: async () => ({ ok: true }),
            async sendSuggestion(msg) {
                sentPayloads.push(msg);
                return { ok: true };
            },
            async fetchCircleUpdates() {
                return { ok: true, suggestions: remoteSuggestions, checkIns: [] };
            }
        }
    });

    await dispatch("account/signUp", { handle: "monirul", password: "password123" });

    // 1. Invite/starter entry can be created and freely edited
    const inv = await dispatch("account/inviteCircleMember", {
        name: "Amina",
        relationship: "friend",
        notes: "Initial starter note"
    }).result;
    assert.equal(inv.ok, true);
    assert.equal(state.circles.members.length, 1);

    const upd = dispatch("account/updateCircleMember", {
        memberId: inv.member.id,
        patch: { notes: "Recipient updated note" }
    }).result;
    assert.equal(upd.ok, true);
    assert.equal(state.circles.members[0].notes, "Recipient updated note");

    // 2. Voluntary check-in blocked for private habits, allowed for partners habits
    const blockedCheckIn = await dispatch("account/shareCircleCheckIn", { habitId: "h_private" }).result;
    assert.equal(blockedCheckIn.ok, false);

    const okCheckIn = await dispatch("account/shareCircleCheckIn", { habitId: "h_partner", note: "10 mins done" }).result;
    assert.equal(okCheckIn.ok, true);
    assert.equal(sentPayloads.length, 1);

    // 3. Syncing incoming suggestions stages them as pending without auto-adding to state.habits
    const habitCountBeforeSync = state.habits.length;
    const syncRes = await dispatch("account/syncCircleUpdates").result;
    assert.equal(syncRes.ok, true);
    assert.equal(state.circles.incomingSuggestions.length, 2);
    assert.equal(state.habits.length, habitCountBeforeSync);

    // 4. Accepting sug_1 adds it as a local private habit; declining sug_2 leaves habits untouched
    const acc = dispatch("account/respondCircleSuggestion", { suggestionId: "sug_1", decision: "accept" }).result;    
    assert.equal(acc.ok, true);
    assert.equal(acc.habit.visibility, "private");
    assert.equal(state.habits.length, habitCountBeforeSync + 1);

    const dec = dispatch("account/respondCircleSuggestion", { suggestionId: "sug_2", decision: "decline" }).result;
    assert.equal(dec.ok, true);
    assert.equal(state.habits.length, habitCountBeforeSync + 1);

    // 5. Removing member cleanly removes them from circle
    dispatch("account/removeCircleMember", { memberId: inv.member.id });
    assert.equal(state.circles.members.length, 0);

    resetCloudAdapter();
    resetDispatcher();
});
