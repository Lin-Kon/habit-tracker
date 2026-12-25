/* knowledge-focus.js: Derive an inspectable, revisable local Focus & Curiosity Profile
   from Knowledge Bank items, active Goals, and Memory Palace mastery.
   Pure, browser-free domain module — never creates fixed personality labels. */

import { getKnowledgeStage } from "./knowledge-graph.js";

/**
 * Compute a lightweight, explainable focus profile for the Coach and overview UI.
 * Weights active touches (recalls and applications) higher than passive saves.
 */
export function buildKnowledgeFocusProfile({
    knowledgeBank = [],
    goals = [],
    memoryPalaces = [],
} = {}) {
    const items = Array.isArray(knowledgeBank) ? knowledgeBank.filter(Boolean) : [];
    const activeGoals = (Array.isArray(goals) ? goals : []).filter(g => g && !g.archived && g.status !== "done");
    const activeGoalIds = new Set(activeGoals.map(g => g.id));

    const locusById = new Map();
    for (const palace of Array.isArray(memoryPalaces) ? memoryPalaces : []) {
        for (const room of palace?.rooms || []) {
            for (const locus of room?.loci || []) {
                if (locus?.id) { locusById.set(locus.id, locus); }
            }
        }
    }

    const themeStats = new Map();
    const platformStats = new Map();
    let activeCount = 0;
    const unanchoredGoalIdeas = [];
    const masteredUnusedIdeas = [];

    for (const item of items) {
        const recallCount = Math.max(0, Number(item.recallCount) || 0);
        const appCount = Array.isArray(item.applications) ? item.applications.length : (item.appliedAt ? 1 : 0);
        const isActive = recallCount > 0 || appCount > 0;
        if (isActive) { activeCount += 1; }

        const engagementWeight = 1 + recallCount + appCount * 2;
        const stage = getKnowledgeStage(item, locusById);

        for (const rawTag of Array.isArray(item.tags) ? item.tags : []) {
            const tag = String(rawTag || "").trim().toLowerCase();
            if (!tag) { continue; }
            const current = themeStats.get(tag) || { tag, count: 0, weight: 0, applied: 0 };
            current.count += 1;
            current.weight += engagementWeight;
            if (appCount > 0) { current.applied += 1; }
            themeStats.set(tag, current);
        }

        if (item.platform) {
            const key = String(item.platform).toLowerCase();
            const curr = platformStats.get(key) || { platform: key, saved: 0, applied: 0 };
            curr.saved += 1;
            if (appCount > 0) { curr.applied += 1; }
            platformStats.set(key, curr);
        }

        if (item.goalId && activeGoalIds.has(item.goalId) && !item.palaceLink) {
            unanchoredGoalIdeas.push({ id: item.id, title: item.title, goalId: item.goalId });
        }

        if (stage === "mastered" && appCount === 0) {
            masteredUnusedIdeas.push({ id: item.id, title: item.title, goalId: item.goalId || null });
        }
    }

    const topThemes = [...themeStats.values()]
        .sort((a, b) => b.weight - a.weight || b.count - a.count || a.tag.localeCompare(b.tag))
        .slice(0, 6);

    const preferredPlatforms = [...platformStats.values()]
        .sort((a, b) => b.applied - a.applied || b.saved - a.saved || a.platform.localeCompare(b.platform));

    const totalItems = items.length;
    const passiveCount = Math.max(0, totalItems - activeCount);
    const buildVsCollectRatio = totalItems > 0 ? Number((activeCount / totalItems).toFixed(2)) : 0;

    return {
        totalItems,
        activeCount,
        passiveCount,
        buildVsCollectRatio,
        topThemes,
        preferredPlatforms,
        unanchoredGoalIdeas,
        masteredUnusedIdeas,
        inspectableNote: "Derived locally from your tags, recalls, and applications — not a fixed personality label.",
    };
}
