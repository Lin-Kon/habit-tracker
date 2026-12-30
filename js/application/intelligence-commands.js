/* intelligence-commands.js: application-layer commands for adaptive lever bandit state,
   sleep-routine analysis consent/pause controls, and bottom-pager preference writes.
   Keeps UI modules free of direct state.settings mutations. */

import { state } from "#domain/state.js";
import { normalizeBanditState, recordBanditOutcome, resetBanditState } from "#domain/intelligence/lever-bandit.js";
import { normalizeSleepAnalysisPrefs } from "#domain/intelligence/sleep-routine-analysis.js";
import { registerCommand } from "./dispatcher.js";

function ensureIntelligenceSettings() {
    state.settings = state.settings && typeof state.settings === "object" ? state.settings : {};
    if (!state.settings.intelligence || typeof state.settings.intelligence !== "object") {
        state.settings.intelligence = {};
    }
    return state.settings.intelligence;
}

export function registerIntelligenceCommands() {
    registerCommand("intelligence/recordLeverOutcome", (payload, ctx) => {
        const intel = ensureIntelligenceSettings();
        intel.leverBandit = recordBanditOutcome(intel.leverBandit, {
            lever: payload?.lever,
            converted: payload?.converted,
            context: payload?.context,
            dateKey: payload?.dateKey,
        });
        ctx.emit("intelligence/leverRecorded", { lever: payload?.lever, converted: Boolean(payload?.converted) });
        return { ok: true, leverBandit: intel.leverBandit };
    });

    registerCommand("intelligence/resetLeverBandit", (_payload, ctx) => {
        const intel = ensureIntelligenceSettings();
        intel.leverBandit = resetBanditState();
        ctx.emit("intelligence/leverReset", {});
        return { ok: true, leverBandit: intel.leverBandit };
    });

    registerCommand("intelligence/toggleLeverPin", (payload, ctx) => {
        const lever = String(payload?.lever || "").trim();
        const intel = ensureIntelligenceSettings();
        const cur = normalizeBanditState(intel.leverBandit);
        cur.pinnedLever = cur.pinnedLever === lever ? null : lever;
        if (cur.pinnedLever) {
            cur.mutedLevers = cur.mutedLevers.filter(l => l !== lever);
        }
        intel.leverBandit = cur;
        ctx.emit("intelligence/leverPinned", { pinnedLever: cur.pinnedLever });
        return { ok: true, leverBandit: cur };
    });

    registerCommand("intelligence/toggleLeverMute", (payload, ctx) => {
        const lever = String(payload?.lever || "").trim();
        const intel = ensureIntelligenceSettings();
        const cur = normalizeBanditState(intel.leverBandit);
        if (cur.mutedLevers.includes(lever)) {
            cur.mutedLevers = cur.mutedLevers.filter(l => l !== lever);
        } else {
            cur.mutedLevers = [...cur.mutedLevers, lever];
            if (cur.pinnedLever === lever) { cur.pinnedLever = null; }
        }
        intel.leverBandit = cur;
        ctx.emit("intelligence/leverMuted", { mutedLevers: cur.mutedLevers });
        return { ok: true, leverBandit: cur };
    });

    registerCommand("intelligence/setSleepAnalysisConsent", (payload, ctx) => {
        const intel = ensureIntelligenceSettings();
        const prev = normalizeSleepAnalysisPrefs(intel.sleepAnalysis);
        const next = normalizeSleepAnalysisPrefs({
            consentGranted: payload?.consentGranted !== undefined ? Boolean(payload.consentGranted) : prev.consentGranted,
            pausedUntil: payload?.pausedUntil !== undefined ? payload.pausedUntil : prev.pausedUntil,
        });
        intel.sleepAnalysis = next;
        ctx.emit("intelligence/sleepAnalysisPrefsUpdated", next);
        return { ok: true, sleepAnalysis: next };
    });

    registerCommand("settings/setBottomPager", (payload, ctx) => {
        state.settings = state.settings && typeof state.settings === "object" ? state.settings : {};
        state.settings.showBottomPager = Boolean(payload?.enabled);
        ctx.emit("settings/bottomPagerUpdated", { enabled: state.settings.showBottomPager });
        return { ok: true, enabled: state.settings.showBottomPager };
    });
}
