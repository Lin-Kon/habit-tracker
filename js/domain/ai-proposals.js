/* ai-proposals.js: Pure domain model for explicit-permission, reversible AI action proposals.
   AI may propose allowlisted writes with riskTier, dry-run diffPreview, optional counterfactualNote,
   and inverse undoCommand descriptors — no state mutation occurs until the user explicitly approves. */

export const SUPPORTED_AI_COMMANDS = Object.freeze([
    "tasks/create",
    "habits/add",
    "knowledge/create",
    "garden/setSpecies",
    "reflections/createPeriod",
    "focus/set",
    "mood/log",
    "plans/createPeriod",
]);

const COMMAND_RISK = Object.freeze({
    "tasks/create": "low",
    "habits/add": "medium",
    "knowledge/create": "low",
    "garden/setSpecies": "low",
    "reflections/createPeriod": "low",
    "focus/set": "medium",
    "mood/log": "low",
    "plans/createPeriod": "low",
});

const makeId = () => `aip_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function isSupportedAICommand(command) {
    return SUPPORTED_AI_COMMANDS.includes(String(command || ""));
}

export function commandRiskTier(command) {
    return COMMAND_RISK[String(command || "")] || "medium";
}

/** Build a concise before -> after preview string for an AI proposal before execution.
 * @param {string} command
 * @param {any} [payload]
 * @param {any} [snapshot]
 */
export function buildProposalDiffPreview(command, payload = {}, snapshot = {}) {
    /** @type {any} */
    const p = payload && typeof payload === "object" ? payload : {};
    /** @type {any} */
    const s = snapshot && typeof snapshot === "object" ? snapshot : {};
    if (command === "garden/setSpecies") {
        const before = s.garden?.species || "oak";
        return `Tree species: ${before} → ${String(p.species || "?")}`;
    }
    if (command === "focus/set") {
        const before = s.focusMode?.active ? "on" : "off";
        return `Focus Mode: ${before} → ${p.active ? "on" : "off"}${p.label ? ` (${String(p.label).slice(0, 40)})` : ""}`;
    }
    if (command === "tasks/create") {
        return `Tasks: +1 open task “${String(p.title || "Untitled").slice(0, 60)}”`;
    }
    if (command === "habits/add") {
        return `Habits: +1 habit “${String(p.name || p.title || "Untitled").slice(0, 60)}”`;
    }
    if (command === "knowledge/create") {
        return `Knowledge Bank: +1 saved idea “${String(p.title || "Untitled").slice(0, 60)}”`;
    }
    if (command === "reflections/createPeriod") {
        return `Reflections: +1 ${String(p.period || "weekly")} entry`;
    }
    if (command === "mood/log") {
        return `Mood log: mood ${p.mood ?? "?"}/5, energy ${p.energy ?? "?"}/5`;
    }
    if (command === "plans/createPeriod") {
        return `Plans: +1 draft ${String(p.period || "weekly")} plan`;
    }
    return `Action: ${command}`;
}

/** Construct a reversible inverse command descriptor from pre-execution snapshot and result. */
export function buildUndoCommand(command, prevSnapshot = {}, execResult = {}) {
    if (!execResult || execResult.ok === false) { return null; }
    if (command === "tasks/create" && execResult.task?.id) {
        return { command: "tasks/delete", payload: { id: execResult.task.id }, label: "Remove added task" };
    }
    if (command === "knowledge/create" && execResult.item?.id) {
        return { command: "knowledge/delete", payload: { id: execResult.item.id }, label: "Remove saved idea" };
    }
    if (command === "garden/setSpecies" && prevSnapshot?.garden?.species) {
        return { command: "garden/setSpecies", payload: { species: prevSnapshot.garden.species }, label: `Restore ${prevSnapshot.garden.species} tree` };
    }
    if (command === "reflections/createPeriod" && execResult.reflection?.id) {
        return { command: "reflections/deletePeriod", payload: { id: execResult.reflection.id }, label: "Remove reflection" };
    }
    if (command === "focus/set" && prevSnapshot?.focusMode) {
        return {
            command: "focus/set",
            payload: { active: Boolean(prevSnapshot.focusMode.active), label: String(prevSnapshot.focusMode.label || "") },
            label: `Restore Focus Mode (${prevSnapshot.focusMode.active ? "on" : "off"})`,
        };
    }
    return null;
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
    const summary = String(input.summary || payload.title || payload.name || payload.species || "").trim();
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
            riskTier: commandRiskTier(command),
            diffPreview: String(input.diffPreview || buildProposalDiffPreview(command, payload, input.snapshot)).trim(),
            counterfactualNote: String(input.counterfactualNote || "").trim(),
            undoCommand: null,
            undoneAt: null,
            status: "pending",
            createdAt: now,
            resolvedAt: null,
            result: null,
        },
    };
}

export function resolveAIProposal(proposal, decision, result = null, now = new Date().toISOString(), undoCommand = null) {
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
            undoCommand: decision === "approved" && undoCommand ? undoCommand : null,
        },
    };
}
