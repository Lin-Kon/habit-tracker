import { state } from "#domain/state.js";
import { norm } from "#domain/core.js";
import { TODAY } from "#domain/time-math.js";
import {
    buildVoluntaryCheckIn,
    cloneCommunityHabitTemplate,
    createCircleInviteEntry,
    normalizeAccountState,
    normalizeCirclesState,
    normalizeIncomingSuggestion
} from "#domain/account-rules.js";
import { commit } from "./commit.js";
import { getCloud } from "./ports.js";

/** @param {any} [opts] */
export async function inviteCircleMember({ name, relationship, handle, notes } = {}) {
    state.circles = normalizeCirclesState(state.circles);
    const built = createCircleInviteEntry({ name, relationship, handle, notes });
    if (!built.ok) { return built; }

    const adapter = getCloud();
    if (state.account?.enabled && state.account?.userId && adapter?.circles?.createInvite) {
        const res = await adapter.circles.createInvite({
            userId: state.account.userId,
            member: built.member
        });
        if (res?.ok && res.inviteCode) {
            built.member.inviteCode = String(res.inviteCode).slice(0, 64);
        }
    }

    state.circles.members.push(built.member);
    commit();
    return { ok: true, member: built.member };
}

export function updateCircleMember(memberId, patch = {}) {
    state.circles = normalizeCirclesState(state.circles);
    const member = state.circles.members.find(m => m.id === memberId);
    if (!member) { return { ok: false, error: "Circle member not found." }; }
    if (typeof patch.name === "string" && patch.name.trim()) {
        member.name = patch.name.trim().slice(0, 40);
    }
    if (typeof patch.relationship === "string" && patch.relationship.trim()) {
        member.relationship = patch.relationship.trim().slice(0, 24);
    }
    if (typeof patch.notes === "string") {
        member.notes = patch.notes.trim().slice(0, 240);
    }
    commit();
    return { ok: true, member };
}

export function removeCircleMember(memberId) {
    state.circles = normalizeCirclesState(state.circles);
    state.circles.members = state.circles.members.filter(m => m.id !== memberId);
    commit();
    return { ok: true };
}

/** @param {any} [opts] */
export async function shareCircleCheckIn({ habitId, note = "" } = {}) {
    state.account = normalizeAccountState(state.account);
    if (!state.account.enabled || !state.account.userId) {
        return { ok: false, error: "Sign in to an optional cloud account first." };
    }
    const habit = (state.habits || []).find(h => h && h.id === habitId);
    const built = buildVoluntaryCheckIn({ habit, handle: state.account.handle, note });
    if (!built.ok) { return built; }

    const adapter = getCloud();
    if (!adapter?.circles?.sendSuggestion) {
        return { ok: false, offline: true, error: "Circle relay endpoint not configured." };
    }
    const res = await adapter.circles.sendSuggestion({
        userId: state.account.userId,
        kind: "checkin",
        payload: built.checkIn
    });
    if (!res?.ok) {
        return res || { ok: false, error: "Could not share check-in." };
    }
    commit();
    return { ok: true, checkIn: built.checkIn };
}

export async function syncCircleUpdates() {
    state.account = normalizeAccountState(state.account);
    state.circles = normalizeCirclesState(state.circles);
    if (!state.account.enabled || !state.account.userId) {
        return { ok: false, error: "Sign in to an optional cloud account first." };
    }
    const adapter = getCloud();
    if (!adapter?.circles?.fetchCircleUpdates) {
        return { ok: true, suggestions: [], checkIns: [] };
    }
    const res = await adapter.circles.fetchCircleUpdates({ userId: state.account.userId });
    if (!res?.ok) {
        return { ok: false, error: res?.error || "Could not fetch circle updates." };
    }

    const existingIds = new Set(state.circles.incomingSuggestions.map(s => s.id));
    for (const raw of (res.suggestions || [])) {
        const clean = normalizeIncomingSuggestion(raw);
        if (clean && !existingIds.has(clean.id)) {
            state.circles.incomingSuggestions.push(clean);
            existingIds.add(clean.id);
        }
    }
    commit();
    return {
        ok: true,
        suggestions: state.circles.incomingSuggestions,
        checkIns: Array.isArray(res.checkIns) ? res.checkIns : []
    };
}

export function respondToCircleSuggestion(suggestionId, decision) {
    state.circles = normalizeCirclesState(state.circles);
    const sug = state.circles.incomingSuggestions.find(s => s.id === suggestionId);
    if (!sug) { return { ok: false, error: "Suggestion not found." }; }
    if (sug.status !== "pending") { return { ok: false, error: "Suggestion already handled." }; }

    if (decision === "accept") {
        const cloned = cloneCommunityHabitTemplate(
            { ...sug, authorHandle: sug.fromHandle || sug.fromName },
            { created: TODAY() }
        );
        if (!cloned.ok) { return cloned; }
        state.habits.push(cloned.habit);
        norm();
        sug.status = "accepted";
        commit();
        return { ok: true, decision: "accepted", habit: cloned.habit };
    }

    sug.status = "declined";
    commit();
    return { ok: true, decision: "declined" };
}
