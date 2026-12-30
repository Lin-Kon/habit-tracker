import { state } from "#domain/state.js";
import { norm } from "#domain/core.js";
import { streak } from "#domain/habits.js";
import { TODAY } from "#domain/time-math.js";
import {
    buildPublicHabitSnapshot,
    cloneCommunityHabitTemplate,
    normalizeAccountState,
    normalizeHabitVisibility
} from "#domain/account-rules.js";
import { commit } from "./commit.js";
import { getCloud } from "./ports.js";

export async function setHabitVisibility(habitId, visibility) {
    const habit = (state.habits || []).find(h => h && h.id === habitId);
    if (!habit) { return { ok: false, error: "Habit not found." }; }

    const next = normalizeHabitVisibility(visibility);
    const prev = normalizeHabitVisibility(habit.visibility);
    habit.visibility = next;

    if (prev === "public" && next !== "public" && state.account?.enabled && state.account?.userId) {
        const adapter = getCloud();
        await adapter?.publicFeed?.unpublishHabit?.({ userId: state.account.userId, habitId });
    }

    commit();
    return { ok: true, habitId, visibility: next };
}

export async function publishHabitToFeed(habitId) {
    state.account = normalizeAccountState(state.account);
    if (!state.account.enabled || !state.account.userId) {
        return { ok: false, error: "Sign in to an optional cloud account first." };
    }
    const habit = (state.habits || []).find(h => h && h.id === habitId);
    if (!habit) { return { ok: false, error: "Habit not found." }; }

    const currentStreak = typeof streak === "function" ? streak(habit) : 0;
    const built = buildPublicHabitSnapshot(habit, {
        handle: state.account.handle,
        streak: currentStreak
    });
    if (!built.ok) { return built; }

    const adapter = getCloud();
    if (!adapter) { return { ok: false, offline: true, error: "Cloud adapter not initialized." }; }

    const res = await adapter.publicFeed.publishHabit({
        userId: state.account.userId,
        item: built.item
    });
    if (!res?.ok) {
        return res || { ok: false, error: "Could not publish habit." };
    }

    commit();
    return { ok: true, item: built.item };
}

export async function fetchCommunityFeed({ cat = "", cursor = null } = {}) {
    const adapter = getCloud();
    if (!adapter?.publicFeed?.fetchFeed) {
        return { ok: true, items: [], cursor: null };
    }
    const res = await adapter.publicFeed.fetchFeed({ cat: cat || undefined, cursor });
    if (!res?.ok) {
        return { ok: false, items: [], cursor: null, error: res?.error || "Could not load community feed." };
    }
    return {
        ok: true,
        items: Array.isArray(res.items) ? res.items : [],
        cursor: res.cursor ?? null
    };
}

export function cloneCommunityHabit(templateItem) {
    const built = cloneCommunityHabitTemplate(templateItem, { created: TODAY() });
    if (!built.ok) { return built; }
    state.habits.push(built.habit);
    norm();
    commit();
    return { ok: true, habit: built.habit };
}

/** @param {any} [opts] */
export async function reportCommunityItem({ itemId, reason = "inappropriate" } = {}) {
    state.account = normalizeAccountState(state.account);
    if (!state.account.enabled || !state.account.userId) {
        return { ok: false, error: "Sign in to an optional cloud account first." };
    }
    if (!itemId) { return { ok: false, error: "Feed item ID is required." }; }
    const adapter = getCloud();
    if (!adapter?.publicFeed?.reportItem) {
        return { ok: false, offline: true, error: "Reporting endpoint not configured." };
    }
    const cleanReason = String(reason || "inappropriate").trim().slice(0, 120);
    const res = await adapter.publicFeed.reportItem({ userId: state.account.userId, itemId, reason: cleanReason });
    return res?.ok ? { ok: true, itemId } : (res || { ok: false, error: "Could not report item." });
}
