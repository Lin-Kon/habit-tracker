/* mind-action-alignment.js: Holistic Coach overview comparing the user's Brain
   (Knowledge Bank + Memory Palace: thinking, learning, collecting) with their Limbs
   (Habits + Tasks + Promises: actual execution). Pure, browser-free domain module. */

import { buildKnowledgeFocusProfile } from "./knowledge-focus.js";
import {
    isHabitCompletedOn,
    selectActiveHabits,
    selectActivePromises,
    selectCompletedTasks,
    selectKeptPromises,
    selectOpenTasks,
} from "./selectors.js";

function classifyBalance(brainActive, limbsActive) {
    if (brainActive && limbsActive) { return "aligned"; }
    if (brainActive && !limbsActive) { return "thinking_heavy"; }
    if (!brainActive && limbsActive) { return "acting_heavy"; }
    return "resting";
}

function balanceSummary(state, goalGaps) {
    if (state === "thinking_heavy") {
        const gap = goalGaps.find(g => g.kind === "idea_without_action");
        return gap
            ? `Thinking is ahead of action on "${gap.goalTitle}" — try turning one saved idea into a small task.`
            : "You have active learning signals with few recent completed actions. Pick one tiny step to test an idea today.";
    }
    if (state === "acting_heavy") {
        return "You are executing consistently. Consider capturing one short takeaway of what is working in your Knowledge Bank.";
    }
    if (state === "aligned") {
        return "Your learning and execution are moving together.";
    }
    return "Light activity on both learning and execution — a gentle single step or deliberate rest both count.";
}

/**
 * Derive a unified, inspectable Brain ↔ Limbs overview for the Coach.
 */
export function buildMindActionOverview({
    knowledgeBank = [],
    memoryPalaces = [],
    goals = [],
    habits = [],
    tasks = [],
    promises = [],
    dateKey = "",
} = {}) {
    const brain = buildKnowledgeFocusProfile({ knowledgeBank, goals, memoryPalaces });

    const activeHabits = selectActiveHabits(habits);
    const habitsDone = activeHabits.filter(h => isHabitCompletedOn(h, dateKey)).length;

    const allTasks = (Array.isArray(tasks) ? tasks : []).filter(Boolean);
    const tasksDone = selectCompletedTasks(allTasks).length;
    const tasksOpen = selectOpenTasks(allTasks).length;

    const allPromises = (Array.isArray(promises) ? promises : []).filter(Boolean);
    const promisesKept = selectKeptPromises(allPromises).length;
    const promisesActive = selectActivePromises(allPromises).length;

    const limbsTotalSignals = activeHabits.length + allTasks.length + allPromises.length;
    const limbsCompletedSignals = habitsDone + tasksDone + promisesKept;
    const actionRate = limbsTotalSignals > 0
        ? Number((limbsCompletedSignals / limbsTotalSignals).toFixed(2))
        : 0;

    const brainActive = brain.activeCount > 0;
    const limbsActive = limbsCompletedSignals > 0;
    const balance = classifyBalance(brainActive, limbsActive);

    const activeGoals = (Array.isArray(goals) ? goals : []).filter(g => g && !g.archived && g.status !== "done");
    const items = (Array.isArray(knowledgeBank) ? knowledgeBank : []).filter(Boolean);
    const goalGaps = [];

    for (const goal of activeGoals) {
        const goalIdeas = items.filter(i => i.goalId === goal.id);
        const goalTasks = allTasks.filter(t => t.goalId === goal.id);
        if (goalIdeas.length > 0 && goalTasks.length === 0) {
            goalGaps.push({
                goalId: goal.id,
                goalTitle: goal.title || goal.name || goal.id,
                kind: "idea_without_action",
                ideaCount: goalIdeas.length,
                taskCount: 0,
            });
        } else if (goalTasks.length > 0 && goalIdeas.length === 0) {
            goalGaps.push({
                goalId: goal.id,
                goalTitle: goal.title || goal.name || goal.id,
                kind: "action_without_reflection",
                ideaCount: 0,
                taskCount: goalTasks.length,
            });
        }
    }

    return {
        brain: {
            totalItems: brain.totalItems,
            activeCount: brain.activeCount,
            passiveCount: brain.passiveCount,
            buildVsCollectRatio: brain.buildVsCollectRatio,
            topThemes: brain.topThemes,
            preferredPlatforms: brain.preferredPlatforms,
            unanchoredGoalIdeas: brain.unanchoredGoalIdeas,
            masteredUnusedIdeas: brain.masteredUnusedIdeas,
        },
        limbs: {
            habitsDone,
            habitsTotal: activeHabits.length,
            tasksDone,
            tasksOpen,
            promisesKept,
            promisesActive,
            completedSignals: limbsCompletedSignals,
            actionRate,
        },
        balance,
        summary: balanceSummary(balance, goalGaps),
        goalGaps,
        inspectableNote: "Compares recorded learning (brain) with recorded execution (limbs) locally — never a fixed judgment or personality label.",
    };
}
