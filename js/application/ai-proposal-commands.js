/* ai-proposal-commands.js: Application-layer approval gate for reversible AI-proposed writes.
   Proposals live in an ephemeral queue with dry-run diffPreview, riskTier, and inverse undoCommand
   until the user explicitly approves, rejects, or undoes them. */

import { state } from "#domain/state.js";
import { buildProposalDiffPreview, buildUndoCommand, createAIProposal, resolveAIProposal } from "#domain/ai-proposals.js";
import { simulateScenario } from "#domain/intelligence/counterfactual.js";
import { dispatch, registerCommand } from "./dispatcher.js";

const proposals = [];
const MAX_RESOLVED_PROPOSALS = 50;

function trimResolvedProposals() {
    let resolvedCount = 0;
    for (let i = proposals.length - 1; i >= 0; i--) {
        if (proposals[i].status !== "pending") {
            resolvedCount++;
            if (resolvedCount > MAX_RESOLVED_PROPOSALS) {
                proposals.splice(i, 1);
            }
        }
    }
}

function capturePreSnapshot() {
    return {
        garden: state.garden ? { species: state.garden.species } : null,
        focusMode: state.focusMode ? { active: Boolean(state.focusMode.active), label: state.focusMode.label || "" } : null,
    };
}

function optionalCounterfactual(command, payload) {
    if (command === "tasks/create") {
        const est = Math.max(5, Number(payload?.estMinutes) || 20);
        return simulateScenario(state, { kind: "add_task_minutes", minutes: est }).summary;
    }
    return "";
}

export function getAIProposals({ includeResolved = false } = {}) {
    return includeResolved
        ? proposals.slice()
        : proposals.filter(p => p.status === "pending");
}

export function clearAIProposals() {
    proposals.length = 0;
}

export function registerAIProposalCommands() {
    registerCommand("ai/propose", (payload, ctx) => {
        const snapshot = capturePreSnapshot();
        const res = createAIProposal({
            ...payload,
            snapshot,
            diffPreview: payload?.diffPreview || buildProposalDiffPreview(payload?.command, payload?.payload, snapshot),
            counterfactualNote: payload?.counterfactualNote || optionalCounterfactual(payload?.command, payload?.payload),
        });
        if (!res.ok) { return { ...res, skipCommit: true }; }
        proposals.push(res.proposal);
        ctx.emit("ai/proposed", res.proposal);
        return { ok: true, skipCommit: true, proposal: res.proposal };
    });

    registerCommand("ai/listProposals", payload => ({
        ok: true,
        skipCommit: true,
        proposals: getAIProposals({ includeResolved: Boolean(payload?.includeResolved) }),
    }));

    registerCommand("ai/approveProposal", (payload, ctx) => {
        const idx = proposals.findIndex(p => p.id === payload?.id);
        if (idx < 0) { return { ok: false, skipCommit: true, error: "AI proposal not found." }; }
        const current = proposals[idx];
        if (current.status !== "pending") {
            return { ok: false, skipCommit: true, error: `AI proposal is already ${current.status}.` };
        }
        const prevSnapshot = capturePreSnapshot();
        const execResult = dispatch(current.command, current.payload);
        const undoCommand = buildUndoCommand(current.command, prevSnapshot, execResult);
        const resolved = resolveAIProposal(current, "approved", execResult, undefined, undoCommand);
        if (!resolved.ok) { return { ...resolved, skipCommit: true }; }
        proposals[idx] = resolved.proposal;
        trimResolvedProposals();
        ctx.emit("ai/proposalApproved", { proposal: resolved.proposal, result: execResult });
        return {
            ok: Boolean(execResult?.ok !== false),
            skipCommit: true,
            proposal: resolved.proposal,
            result: execResult,
            undoCommand: resolved.proposal.undoCommand,
            error: execResult?.ok === false ? execResult.error : undefined,
        };
    });

    registerCommand("ai/undoProposal", (payload, ctx) => {
        const idx = proposals.findIndex(p => p.id === payload?.id);
        if (idx < 0) { return { ok: false, skipCommit: true, error: "AI proposal not found." }; }
        const current = proposals[idx];
        if (current.status !== "approved" || !current.undoCommand) {
            return { ok: false, skipCommit: true, error: "This proposal cannot be undone." };
        }
        if (current.undoneAt) {
            return { ok: false, skipCommit: true, error: "AI proposal was already undone." };
        }
        const undoRes = dispatch(current.undoCommand.command, current.undoCommand.payload);
        if (undoRes?.ok === false) {
            return { ok: false, skipCommit: true, error: undoRes.error || "Undo failed." };
        }
        const updated = { ...current, status: "undone", undoneAt: new Date().toISOString(), undoCommand: null };
        proposals[idx] = updated;
        ctx.emit("ai/proposalUndone", { proposal: updated, result: undoRes });
        return { ok: true, skipCommit: true, proposal: updated, result: undoRes };
    });

    registerCommand("ai/rejectProposal", (payload, ctx) => {
        const idx = proposals.findIndex(p => p.id === payload?.id);
        if (idx < 0) { return { ok: false, skipCommit: true, error: "AI proposal not found." }; }
        const resolved = resolveAIProposal(proposals[idx], "rejected", { rejected: true });
        if (!resolved.ok) { return { ...resolved, skipCommit: true }; }
        proposals[idx] = resolved.proposal;
        trimResolvedProposals();
        ctx.emit("ai/proposalRejected", resolved.proposal);
        return { ok: true, skipCommit: true, proposal: resolved.proposal };
    });
}
