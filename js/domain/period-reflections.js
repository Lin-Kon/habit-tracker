const id = () => `reflection-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const REFLECTION_PERIODS = ["daily", "weekly", "monthly", "yearly"];

export function createPeriodReflection(input = {}, now = new Date().toISOString()) {
    const period = REFLECTION_PERIODS.includes(input.period) ? input.period : "daily";
    const text = String(input.text || "").trim();
    if (!text) { return { ok: false, error: "Reflection text is required." } };
    return { ok: true, reflection: { id: input.id || id(), period, periodKey: String(input.periodKey || now.slice(0, 10)), text, whatMattered: String(input.whatMattered || "").trim(), learned: String(input.learned || "").trim(), next: String(input.next || "").trim(), goalId: input.goalId || null, taskId: input.taskId || null, habitId: input.habitId || null, createdAt: now, updatedAt: now } };
}
