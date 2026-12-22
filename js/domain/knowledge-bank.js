/* User-controlled learning notes. Generated suggestions are never saved implicitly. */
const id = () => `knowledge-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function createKnowledgeItem(input = {}, now = new Date().toISOString()) {
    const title = String(input.title || "").trim();
    if (!title) { return { ok: false, error: "Knowledge item title is required." } };
    return { ok: true, item: { id: input.id || id(), title, summary: String(input.summary || "").trim(), notes: String(input.notes || "").trim(), source: String(input.source || "").trim(), tags: Array.isArray(input.tags) ? input.tags.map(String).filter(Boolean) : [], origin: input.origin === "coach" ? "coach" : "user", goalId: input.goalId || null, taskId: input.taskId || null, createdAt: now, updatedAt: now, recallCount: 0, appliedAt: null } };
}

export function recordApplication(item, note = "", now = new Date().toISOString()) {
    if (!item) { return { ok: false, error: "Knowledge item not found." } };
    return { ok: true, item: { ...item, appliedAt: now, applicationNote: String(note || "").trim(), updatedAt: now } };
}
