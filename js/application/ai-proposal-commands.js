/* ai-proposal-commands.js: Application-layer approval gate for AI-proposed writes.
   Proposals live in an ephemeral queue until the user explicitly approves or rejects them. */

import { createAIProposal, resolveAIProposal } from "#domain/ai-proposals.js";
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
        const res = createAIProposal(payload);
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
        const execResult = dispatch(current.command, current.payload);
        const resolved = resolveAIProposal(current, "approved", execResult);
        if (!resolved.ok) { return { ...resolved, skipCommit: true }; }
        proposals[idx] = resolved.proposal;
        trimResolvedProposals();
        ctx.emit("ai/proposalApproved", { proposal: resolved.proposal, result: execResult });
        return {
            ok: Boolean(execResult?.ok !== false),
            skipCommit: true,
            proposal: resolved.proposal,
            result: execResult,
            error: execResult?.ok === false ? execResult.error : undefined,
        };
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
