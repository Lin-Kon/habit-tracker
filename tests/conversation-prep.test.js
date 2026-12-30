import assert from "node:assert/strict";
import { test } from "node:test";
import {
    KNOWLEDGE_KINDS,
    KNOWLEDGE_KIND_LABELS,
    createKnowledgeItem,
} from "../js/domain/knowledge-bank.js";
import {
    CONVERSATION_PREP_PACKS,
    buildConversationPrepEntries,
} from "../js/domain/sample/conversation-prep-sample.js";

test("knowledge bank exposes all conversation prep subtypes with labels", () => {
    const required = ["belief", "question", "allegory", "advice", "theory", "quote", "argument"];
    for (const kind of required) {
        assert.ok(KNOWLEDGE_KINDS.includes(kind), `missing kind: ${kind}`);
        assert.ok(KNOWLEDGE_KIND_LABELS[kind], `missing label for kind: ${kind}`);
        const res = createKnowledgeItem({ kind, title: `Sample ${kind}`, summary: "Test note." });
        assert.equal(res.ok, true);
        assert.equal(res.item.kind, kind);
    }
});

test("starter conversation prep packs produce valid knowledge items", () => {
    assert.ok(CONVERSATION_PREP_PACKS.length >= 2);
    for (const pack of CONVERSATION_PREP_PACKS) {
        const entries = buildConversationPrepEntries(pack.id);
        assert.ok(entries.length >= 5);
        for (const entry of entries) {
            assert.ok(KNOWLEDGE_KINDS.includes(entry.kind), `invalid pack kind: ${entry.kind}`);
            const res = createKnowledgeItem(entry);
            assert.equal(res.ok, true);
            assert.equal(res.item.kind, entry.kind);
            assert.ok(res.item.title.length > 0);
        }
    }
    assert.deepEqual(buildConversationPrepEntries("nonexistent-pack"), []);
});
