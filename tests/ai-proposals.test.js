import { test } from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import { createAIProposal, resolveAIProposal, SUPPORTED_AI_COMMANDS } from "#domain/ai-proposals.js";
import { clearAIProposals, getAIProposals } from "#application/ai-proposal-commands.js";
import { dispatch, resetDispatcher } from "#application/dispatcher.js";
import { registerAllCommands } from "#application/register-commands.js";
import { reset } from "./helpers.js";

test("ai-proposals validates supported commands and blocks silent mutation", () => {
    assert.ok(SUPPORTED_AI_COMMANDS.includes("tasks/create"));
    assert.ok(SUPPORTED_AI_COMMANDS.includes("habits/add"));
    assert.ok(SUPPORTED_AI_COMMANDS.includes("knowledge/create"));

    const bad = createAIProposal({ command: "data/clearAll", payload: {}, summary: "Wipe data" });
    assert.equal(bad.ok, false);

    const noSummary = createAIProposal({ command: "tasks/create", payload: {} });
    assert.equal(noSummary.ok, false);

    const good = createAIProposal({
        command: "tasks/create",
        payload: { title: "Review notes" },
        summary: "Add task: Review notes",
        reason: "Suggested during Coach chat",
    }, "2026-12-25T00:00:00.000Z");
    assert.equal(good.ok, true);
    assert.equal(good.proposal.status, "pending");

    const approved = resolveAIProposal(good.proposal, "approved", { ok: true }, "2026-12-25T00:01:00.000Z");
    assert.equal(approved.ok, true);
    assert.equal(approved.proposal.status, "approved");

    const doubleResolve = resolveAIProposal(approved.proposal, "rejected");
    assert.equal(doubleResolve.ok, false);
});

test("ai/propose queues changes without mutating state until ai/approveProposal", () => {
    reset({});
    state.tasks = [];
    clearAIProposals();
    resetDispatcher();
    registerAllCommands();
    try {
        const prop = dispatch("ai/propose", {
            command: "tasks/create",
            payload: { title: "Walk for 10 minutes" },
            summary: "Create task: Walk for 10 minutes",
            reason: "Low-energy recovery step",
        });
        assert.equal(prop.ok, true);
        assert.equal(prop.skipCommit, true);
        assert.equal(state.tasks.length, 0);
        assert.equal(getAIProposals().length, 1);

        // Rejection leaves state untouched
        const prop2 = dispatch("ai/propose", {
            command: "tasks/create",
            payload: { title: "Skipped idea" },
            summary: "Create task: Skipped idea",
        });
        const rej = dispatch("ai/rejectProposal", { id: prop2.proposal.id });
        assert.equal(rej.ok, true);
        assert.equal(rej.proposal.status, "rejected");
        assert.equal(state.tasks.length, 0);

        // Explicit approval executes the underlying write and reports result
        const app = dispatch("ai/approveProposal", { id: prop.proposal.id });
        assert.equal(app.ok, true);
        assert.equal(app.proposal.status, "approved");
        assert.equal(app.result.ok, true);
        assert.equal(state.tasks.length, 1);
        assert.equal(state.tasks[0].title, "Walk for 10 minutes");
        assert.equal(getAIProposals().length, 0);
    } finally {
        clearAIProposals();
        resetDispatcher();
    }
});
