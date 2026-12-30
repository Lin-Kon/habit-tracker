import { state } from "#domain/state.js";
import { decideProposal, generateWrappedReview } from "#domain/reviews.js";
import { applyGardenEvidence } from "./evidence-seam.js";
import { createPeriodReflection } from "#domain/period-reflections.js";
import { createPeriodPlan } from "#domain/period-plans.js";
import { registerCommand } from "./dispatcher.js";
import { getVault } from "./ports.js";

/* review-commands.js: application-layer commands for period reflections, period plans, and Wrapped reviews.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

export function registerReviewCommands() {
    registerCommand("reflections/createPeriod", (payload, ctx) => {
        const vault = getVault();
        if (vault.vaultLocked()) {
            return { ok: false, error: "Unlock the Vault to save a private reflection." };
        }
        const res = createPeriodReflection(payload);
        if (!res.ok) { return res; }
        const reflection = res.reflection;
        if (vault.vaultOn()) {
            const plain = { text: reflection.text, whatMattered: reflection.whatMattered, learned: reflection.learned };
            reflection.text = "";
            reflection.whatMattered = "";
            reflection.learned = "";
            state.periodReflections.push(reflection);
            for (const f of ["text", "whatMattered", "learned"]) {
                if (plain[f]) { vault.fieldSet(reflection, f, vault.periodReflFieldKey(reflection, f), plain[f]); }
            }
        } else {
            state.periodReflections.push(reflection);
        }
        applyGardenEvidence(ctx, { kind: "roots", amount: 1, reason: `Recorded a ${reflection.period} reflection`, sourceKind: "reflection", sourceId: reflection.id, actionKind: "create" });
        ctx.emit("reflection/created", reflection);
        return { ok: true, reflection };
    });
    registerCommand("reflections/updatePeriod", (payload, ctx) => {
        const vault = getVault();
        if (vault.vaultLocked()) {
            return { ok: false, error: "Unlock the Vault to edit encrypted reflections." };
        }
        const idx = state.periodReflections.findIndex(item => item && item.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Reflection not found." }; }
        const cur = state.periodReflections[idx];
        const curText = vault.fieldGet(cur, "text", vault.periodReflFieldKey(cur, "text"));
        const curMattered = vault.fieldGet(cur, "whatMattered", vault.periodReflFieldKey(cur, "whatMattered"));
        const curLearned = vault.fieldGet(cur, "learned", vault.periodReflFieldKey(cur, "learned"));
        const text = String(payload?.text ?? curText).trim();
        if (!text) { return { ok: false, error: "Reflection text is required." }; }
        const whatMattered = String(payload?.whatMattered ?? curMattered).trim();
        const learned = String(payload?.learned ?? curLearned).trim();
        if (vault.vaultOn()) {
            const next = { ...cur, updatedAt: new Date().toISOString() };
            state.periodReflections[idx] = next;
            vault.fieldSet(next, "text", vault.periodReflFieldKey(next, "text"), text);
            vault.fieldSet(next, "whatMattered", vault.periodReflFieldKey(next, "whatMattered"), whatMattered);
            vault.fieldSet(next, "learned", vault.periodReflFieldKey(next, "learned"), learned);
        } else {
            state.periodReflections[idx] = { ...cur, text, whatMattered, learned, updatedAt: new Date().toISOString() };
        }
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
        const vault = getVault();
        const reflection = state.periodReflections.find(item => item && item.id === payload?.reflectionId);
        if (!reflection) { return { ok: false, error: "Reflection not found." }; }
        const learned = vault.fieldGet(reflection, "learned", vault.periodReflFieldKey(reflection, "learned"));
        const whatMattered = vault.fieldGet(reflection, "whatMattered", vault.periodReflFieldKey(reflection, "whatMattered"));
        const res = createPeriodPlan({ period: reflection.period, periodKey: reflection.periodKey, title: `Next ${reflection.period} direction`, notes: reflection.next || learned || whatMattered || "Review this reflection and choose a next direction." });
        state.periodPlans.push(res.plan);
        ctx.emit("plan/periodCreatedFromReflection", { plan: res.plan, reflection });
        return { ok: true, plan: res.plan, reflection };
    });
    registerCommand("plans/suggestRevision", payload => {
        const vault = getVault();
        const reflection = state.periodReflections.find(item => item && item.id === payload?.reflectionId);
        if (!reflection) { return { ok: false, error: "Reflection not found." }; }
        const learned = vault.fieldGet(reflection, "learned", vault.periodReflFieldKey(reflection, "learned"));
        const whatMattered = vault.fieldGet(reflection, "whatMattered", vault.periodReflFieldKey(reflection, "whatMattered"));
        const suggestions = [];
        if (learned) { suggestions.push({ kind: "learning", text: `Carry this learning into your next ${reflection.period} plan: ${learned}` }); }
        if (reflection.next) { suggestions.push({ kind: "direction", text: `Consider making this the next ${reflection.period} direction: ${reflection.next}` }); }
        if (whatMattered) { suggestions.push({ kind: "continuity", text: `Keep space for what mattered: ${whatMattered}` }); }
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
