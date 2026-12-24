import { state } from "#domain/state.js";
import { decideProposal, generateWrappedReview } from "#domain/reviews.js";
import { recordGardenCare } from "#domain/garden.js";
import { createPeriodReflection } from "#domain/period-reflections.js";
import { createPeriodPlan } from "#domain/period-plans.js";
import { registerCommand } from "./dispatcher.js";

/* review-commands.js: application-layer commands for period reflections, period plans, and Wrapped reviews.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

export function registerReviewCommands() {
    registerCommand("reflections/createPeriod", (payload, ctx) => {
        const res = createPeriodReflection(payload);
        if (!res.ok) { return res; }
        state.periodReflections.push(res.reflection);
        state.garden = recordGardenCare(state.garden, "roots", 1, `Recorded a ${res.reflection.period} reflection`);
        ctx.emit("reflection/created", res.reflection);
        return { ok: true, reflection: res.reflection };
    });
    registerCommand("reflections/updatePeriod", (payload, ctx) => {
        const idx = state.periodReflections.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Reflection not found." }; }
        const text = String(payload?.text ?? state.periodReflections[idx].text).trim();
        if (!text) { return { ok: false, error: "Reflection text is required." }; }
        state.periodReflections[idx] = { ...state.periodReflections[idx], text, whatMattered: String(payload?.whatMattered ?? state.periodReflections[idx].whatMattered).trim(), learned: String(payload?.learned ?? state.periodReflections[idx].learned).trim(), updatedAt: new Date().toISOString() };
        ctx.emit("reflection/updated", state.periodReflections[idx]);
        return { ok: true, reflection: state.periodReflections[idx] };
    });
    registerCommand("reflections/deletePeriod", (payload, ctx) => {
        const idx = state.periodReflections.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Reflection not found." }; }
        const [reflection] = state.periodReflections.splice(idx, 1);
        ctx.emit("reflection/deleted", reflection);
        return { ok: true, reflection };
    });
    registerCommand("plans/createPeriod", (payload, ctx) => {
        const res = createPeriodPlan(payload);
        state.periodPlans.push(res.plan);
        ctx.emit("plan/periodCreated", res.plan);
        return { ok: true, plan: res.plan };
    });
    registerCommand("plans/createFromReflection", (payload, ctx) => {
        const reflection = state.periodReflections.find(item => item && item.id === payload?.reflectionId);
        if (!reflection) { return { ok: false, error: "Reflection not found." }; }
        const res = createPeriodPlan({ period: reflection.period, periodKey: reflection.periodKey, title: `Next ${reflection.period} direction`, notes: reflection.next || reflection.learned || reflection.whatMattered || "Review this reflection and choose a next direction." });
        state.periodPlans.push(res.plan);
        ctx.emit("plan/periodCreatedFromReflection", { plan: res.plan, reflection });
        return { ok: true, plan: res.plan, reflection };
    });
    registerCommand("plans/suggestRevision", payload => {
        const reflection = state.periodReflections.find(item => item && item.id === payload?.reflectionId);
        if (!reflection) { return { ok: false, error: "Reflection not found." }; }
        const suggestions = [];
        if (reflection.learned) { suggestions.push({ kind: "learning", text: `Carry this learning into your next ${reflection.period} plan: ${reflection.learned}` }); }
        if (reflection.next) { suggestions.push({ kind: "direction", text: `Consider making this the next ${reflection.period} direction: ${reflection.next}` }); }
        if (reflection.whatMattered) { suggestions.push({ kind: "continuity", text: `Keep space for what mattered: ${reflection.whatMattered}` }); }
        if (!suggestions.length) { suggestions.push({ kind: "review", text: "Review the reflection and choose one small direction to carry forward." }); }
        return { ok: true, skipCommit: true, reflection, suggestions };
    });
    registerCommand("plans/createFromSuggestion", (payload, ctx) => {
        const period = ["daily", "weekly", "monthly", "yearly"].includes(payload?.period) ? payload.period : "daily";
        const text = String(payload?.text || "").trim();
        if (!text) { return { ok: false, error: "Suggestion text is required." }; }
        const res = createPeriodPlan({ period, title: `Next ${period} direction`, notes: text });
        state.periodPlans.push(res.plan);
        ctx.emit("plan/periodCreatedFromSuggestion", res.plan);
        return { ok: true, plan: res.plan };
    });
    registerCommand("plans/setStatus", (payload, ctx) => {
        const idx = state.periodPlans.findIndex(plan => plan && plan.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Plan not found." }; }
        const status = ["draft", "approved", "archived"].includes(payload?.status) ? payload.status : "draft";
        state.periodPlans[idx] = { ...state.periodPlans[idx], status, updatedAt: new Date().toISOString() };
        ctx.emit("plan/statusChanged", state.periodPlans[idx]);
        return { ok: true, plan: state.periodPlans[idx] };
    });
    registerCommand("plans/updatePeriod", (payload, ctx) => {
        const idx = state.periodPlans.findIndex(plan => plan && plan.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Plan not found." }; }
        state.periodPlans[idx] = {
            ...state.periodPlans[idx],
            title: String(payload?.title ?? state.periodPlans[idx].title).trim(),
            notes: String(payload?.notes ?? state.periodPlans[idx].notes).trim(),
            goalIds: payload?.goalIds ?? state.periodPlans[idx].goalIds,
            taskIds: payload?.taskIds ?? state.periodPlans[idx].taskIds,
            habitIds: payload?.habitIds ?? state.periodPlans[idx].habitIds,
            knowledgeIds: payload?.knowledgeIds ?? state.periodPlans[idx].knowledgeIds, updatedAt: new Date().toISOString()
        };
        ctx.emit("plan/periodUpdated", state.periodPlans[idx]);
        return { ok: true, plan: state.periodPlans[idx] };
    });
    registerCommand("reviews/generate", (payload, ctx) => {
        const review = generateWrappedReview({
            period: payload?.period ?? "weekly",
            habits: state.habits,
            moodEntries: state.moodLogs,
            roughDays: Object.keys(state.rough || {}).length,
            label: payload?.label ?? "",
        });
        state.reviews.push(review);
        ctx.emit("review/generated", review);
        return { ok: true, review };
    });
    registerCommand("reviews/decideProposal", (payload, ctx) => {
        const idx = state.reviews.findIndex(r => r && r.id === payload?.reviewId);
        if (idx < 0) { return { ok: false, error: "Review not found." }; }
        const res = decideProposal(state.reviews[idx], payload.proposalId, payload.decision);
        if (!res.ok) { return res; }
        state.reviews[idx] = res.review;
        ctx.emit("review/proposalDecided", { reviewId: payload.reviewId, proposal: res.proposal });
        return { ok: true, proposal: res.proposal };
    });
    registerCommand("GENERATE_REVIEW", (payload, ctx) => {
        const review = generateWrappedReview({
            period: payload?.period ?? "weekly",
            habits: state.habits,
            moodEntries: state.moodLogs,
            roughDays: Object.keys(state.rough || {}).length,
            label: payload?.label ?? "",
        });
        state.reviews.push(review);
        ctx.emit("review/generated", review);
        return { ok: true, review };
    });
    registerCommand("DISMISS_REVIEW", (payload, ctx) => {
        const idx = state.reviews.findIndex(r => r && r.id === payload?.reviewId);
        if (idx < 0) { return { ok: false, error: "Review not found." }; }
        state.reviews[idx] = { ...state.reviews[idx], dismissed: true };
        ctx.emit("review/dismissed", { reviewId: payload.reviewId });
        return { ok: true, review: state.reviews[idx] };
    });
    registerCommand("APPLY_REVIEW_PLAN_REVISION", (payload, ctx) => {
        const idx = state.reviews.findIndex(r => r && r.id === payload?.reviewId);
        if (idx < 0) { return { ok: false, error: "Review not found." }; }
        const res = decideProposal(state.reviews[idx], payload?.proposalId, "approved");
        if (!res.ok) { return res; }
        state.reviews[idx] = res.review;
        const prop = res.proposal;
        if (prop && prop.habitId && Number.isFinite(prop.suggestedTarget)) {
            const habit = (state.habits || []).find(h => h && h.id === prop.habitId);
            if (habit) {
                habit.target = prop.suggestedTarget;
            }
        }
        ctx.emit("review/planRevisionApplied", { reviewId: payload.reviewId, proposal: prop });
        return { ok: true, proposal: prop };
    });
}
