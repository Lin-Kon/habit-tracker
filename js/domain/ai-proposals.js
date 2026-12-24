/* ai-proposals.js: Pure domain model for explicit-permission AI action proposals.
   AI may propose supported writes, but no state mutation occurs until the user approves. */

export const SUPPORTED_AI_COMMANDS = Object.freeze([
    "tasks/create",
    "habits/add",
    "knowledge/create",
]);

const makeId = () => `aip_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function isSupportedAICommand(command) {
    return SUPPORTED_AI_COMMANDS.includes(String(command || ""));
}

export function createAIProposal(input = {}, now = new Date().toISOString()) {
    const command = String(input.command || "").trim();
    if (!isSupportedAICommand(command)) {
        return {
            ok: false,
            error: `Unsupported AI action "${command || "(empty)"}". Allowed: ${SUPPORTED_AI_COMMANDS.join(", ")}.`,
        };
    }
    const payload = input.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return { ok: false, error: "AI proposal payload must be an object." };
    }
    const summary = String(input.summary || payload.title || payload.name || "").trim();
    if (!summary) {
        return { ok: false, error: "AI proposal summary is required." };
    }
    return {
        ok: true,
        proposal: {
            id: input.id || makeId(),
            command,
            payload: { ...payload },
            summary,
            reason: String(input.reason || "").trim(),
            status: "pending",
            createdAt: now,
            resolvedAt: null,
            result: null,
        },
    };
}

export function resolveAIProposal(proposal, decision, result = null, now = new Date().toISOString()) {
    if (!proposal) {
        return { ok: false, error: "AI proposal not found." };
    }
    if (proposal.status !== "pending") {
        return { ok: false, error: `AI proposal is already ${proposal.status}.` };
    }
    if (decision !== "approved" && decision !== "rejected") {
        return { ok: false, error: `Invalid proposal decision: ${decision}.` };
    }
    return {
        ok: true,
        proposal: {
            ...proposal,
            status: decision,
            resolvedAt: now,
            result: result ?? null,
        },
    };
}
