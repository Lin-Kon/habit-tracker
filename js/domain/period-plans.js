const id = () => `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const PLAN_PERIODS = ["daily", "weekly", "monthly", "yearly"];
export function createPeriodPlan(input = {}, now = new Date().toISOString()) {
    const period = PLAN_PERIODS.includes(input.period) ? input.period : "daily";
    const title = String(input.title || "").trim() || `${period[0].toUpperCase()}${period.slice(1)} plan`;
    return {
        ok: true, plan: {
            id: input.id || id(), period, periodKey: String(input.periodKey || now.slice(0, 10)),
            title, priorities: Array.isArray(input.priorities) ? input.priorities.map(String).filter(Boolean) : [],
            notes: String(input.notes || "").trim(), goalIds: Array.isArray(input.goalIds) ? input.goalIds.map(String).filter(Boolean) : [],
            taskIds: Array.isArray(input.taskIds) ? input.taskIds.map(String).filter(Boolean) : [],
            habitIds: Array.isArray(input.habitIds) ? input.habitIds.map(String).filter(Boolean) : [],
            knowledgeIds: Array.isArray(input.knowledgeIds) ? input.knowledgeIds.map(String).filter(Boolean) : [], status: "draft", createdAt: now, updatedAt: now
        }
    };
}
