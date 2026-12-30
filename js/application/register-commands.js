import { registerCommand } from "./dispatcher.js";
import { registerGardenCommands } from "./garden-commands.js";
import { registerPromisesCommands } from "./promises-commands.js";
import { registerReviewCommands } from "./review-commands.js";
import { registerKnowledgeCommands } from "./knowledge-commands.js";
import { registerFocusCommands } from "./focus-commands.js";
import { registerAIProposalCommands } from "./ai-proposal-commands.js";
import { registerIntelligenceCommands } from "./intelligence-commands.js";
import * as dataCmd from "./data-commands.js";
import * as goalsCmd from "./goals-commands.js";
import * as guideCmd from "./guide-commands.js";
import * as habitCmd from "./habit-commands.js";
import * as homeCmd from "./home-commands.js";
import * as logCmd from "./log-commands.js";
import * as mentorCmd from "./mentor-commands.js";
import * as settingsCmd from "./settings-commands.js";
import * as timerCmd from "./timer-commands.js";
import * as accountCmd from "./account-commands.js";

/* register-commands.js: registers both Life OS and existing *-commands.js modules
   with dispatcher.js so every mutation shares one unified command entry point.
   Existing commands already call commit() internally, so wrappers return skipCommit: true.
   Direct imports continue to work unchanged. */

function wrapLegacy(type, fn, callArgs = payload => [payload]) {
    registerCommand(type, (payload, ctx) => {
        const result = fn(...callArgs(payload));
        ctx.emit(`${type}:done`, { payload });
        return { ok: true, skipCommit: true, result };
    });
}

export function registerAllCommands() {
    registerReviewCommands();
    registerGardenCommands();
    registerKnowledgeCommands();
    registerPromisesCommands();
    registerFocusCommands();
    registerAIProposalCommands();
    registerIntelligenceCommands();

    wrapLegacy("account/inviteCircleMember", accountCmd.inviteCircleMember, p => [p]);
    wrapLegacy("account/updateCircleMember", accountCmd.updateCircleMember, p => [p?.memberId, p?.patch ?? p]);
    wrapLegacy("account/removeCircleMember", accountCmd.removeCircleMember, p => [p?.memberId]);
    wrapLegacy("account/shareCircleCheckIn", accountCmd.shareCircleCheckIn, p => [p]);
    wrapLegacy("account/syncCircleUpdates", accountCmd.syncCircleUpdates, () => []);
    wrapLegacy("account/respondCircleSuggestion", accountCmd.respondToCircleSuggestion, p => [p?.suggestionId, p?.decision]);

    wrapLegacy("account/setHabitVisibility", accountCmd.setHabitVisibility, p => [p?.habitId, p?.visibility]);
    wrapLegacy("account/publishHabit", accountCmd.publishHabitToFeed, p => [p?.habitId]);
    wrapLegacy("account/fetchCommunityFeed", accountCmd.fetchCommunityFeed, p => [p]);
    wrapLegacy("account/cloneCommunityHabit", accountCmd.cloneCommunityHabit, p => [p?.item ?? p]);
    wrapLegacy("account/reportItem", accountCmd.reportCommunityItem, p => [p]);

    wrapLegacy("account/setBackupEnabled", accountCmd.setCloudBackupEnabled, p => [p?.enabled]);
    wrapLegacy("account/restoreSession", accountCmd.restoreCloudSession, () => []);
    wrapLegacy("account/uploadBackup", accountCmd.uploadEncryptedBackup, p => [p]);
    wrapLegacy("account/restoreBackup", accountCmd.restoreEncryptedBackup, p => [p]);

    // Account commands
    wrapLegacy("account/setOptIn", accountCmd.setAccountOptIn, p => [p?.enabled]);
    wrapLegacy("account/setShareSlice", accountCmd.setShareSlice, p => [p?.slice, p?.allowed]);
    wrapLegacy("account/signUp", accountCmd.signUpCloudAccount, p => [p]);
    wrapLegacy("account/signIn", accountCmd.signInCloudAccount, p => [p]);
    wrapLegacy("account/signOut", accountCmd.signOutCloudAccount, () => []);

    // Data commands
    wrapLegacy("data/applyTemplate", dataCmd.applyTemplate, p => [p?.id]);
    wrapLegacy("data/importHabits", dataCmd.importHabits, p => [p?.parsed]);
    wrapLegacy("data/loadSample", dataCmd.loadSampleData, () => []);
    wrapLegacy("data/clearAll", dataCmd.clearAllData, () => []);

    // Habit commands
    wrapLegacy("habits/add", habitCmd.addHabit, p => [p?.habit ?? p]);
    wrapLegacy("habits/delete", habitCmd.deleteHabit, p => [p?.id]);
    wrapLegacy("habits/toggleArchived", habitCmd.toggleArchived, p => [p?.id]);
    wrapLegacy("habits/setFlag", habitCmd.setHabitFlag, p => [p?.id, p?.flag, p?.on]);
    wrapLegacy("habits/setField", habitCmd.setHabitField, p => [p?.id, p?.field, p?.text]);
    wrapLegacy("habits/setColor", habitCmd.setHabitColor, p => [p?.id, p?.color]);
    wrapLegacy("habits/setIcon", habitCmd.setHabitIcon, p => [p?.id, p?.icon]);
    wrapLegacy("habits/reorder", habitCmd.reorder, p => [p?.kind, p?.ids]);
    wrapLegacy("habits/setViewMode", habitCmd.setHabitsViewMode, p => [p?.mode]);
    wrapLegacy("habits/setSort", habitCmd.setHabitsSort, p => [p?.sort]);

    // Log commands
    wrapLegacy("log/toggleDone", logCmd.toggleDone, p => [p?.id, p?.date, p?.slot]);
    wrapLegacy("log/setAmount", logCmd.setAmount, p => [p?.id, p?.date, p?.text, p?.slot]);
    wrapLegacy("log/setTimeOfDay", logCmd.setTimeOfDay, p => [p?.id, p?.date, p?.text]);
    wrapLegacy("log/takeSmallStep", logCmd.takeSmallStep, p => [p?.id, p?.date, p?.amount]);
    wrapLegacy("log/toggleSkip", logCmd.toggleSkip, p => [p?.id, p?.date]);
    wrapLegacy("log/useGraceDay", logCmd.useGraceDay, p => [p?.date, p?.reason]);
    wrapLegacy("log/undoGraceDay", logCmd.undoGraceDay, p => [p?.date]);
    wrapLegacy("log/toggleHideDone", logCmd.toggleHideDone, () => []);
    wrapLegacy("log/dismissPrompt", logCmd.dismissPrompt, p => [p?.key]);

    // Goals commands
    wrapLegacy("goals/add", goalsCmd.addGoal, p => [p]);
    wrapLegacy("goals/edit", goalsCmd.editGoal, p => [p?.id, p?.patch ?? p]);
    wrapLegacy("goals/setStatus", goalsCmd.setGoalStatus, p => [p?.id, p?.status]);
    wrapLegacy("goals/delete", goalsCmd.deleteGoal, p => [p?.id]);
    wrapLegacy("goals/addObjective", goalsCmd.addObjective, p => [p?.goalId, p]);
    wrapLegacy("goals/editObjective", goalsCmd.editObjective, p => [p?.id, p?.patch ?? p]);
    wrapLegacy("goals/toggleObjectiveDone", goalsCmd.toggleObjectiveDone, p => [p?.id]);
    wrapLegacy("goals/setObjectiveProgress", goalsCmd.setObjectiveProgress, p => [p?.id, p?.value]);
    wrapLegacy("goals/deleteObjective", goalsCmd.deleteObjective, p => [p?.id]);

    // Guide commands
    wrapLegacy("guide/saveProfile", guideCmd.saveProfile, p => [p?.profile ?? p]);
    wrapLegacy("guide/addPlanStep", guideCmd.addPlanStep, p => [p?.stepId]);
    wrapLegacy("guide/addAllPlanSteps", guideCmd.addAllPlanSteps, () => []);
    wrapLegacy("guide/skipPlanStep", guideCmd.skipPlanStep, p => [p?.stepId]);
    wrapLegacy("guide/unskipPlanStep", guideCmd.unskipPlanStep, p => [p?.stepId]);
    wrapLegacy("guide/removeProfile", guideCmd.removeProfile, () => []);

    // Home commands
    wrapLegacy("home/setRoughDay", homeCmd.setRoughDay, () => []);
    wrapLegacy("home/clearRoughDay", homeCmd.clearRoughDay, () => []);
    wrapLegacy("home/takeRestDay", homeCmd.takeRestDay, () => []);
    wrapLegacy("home/undoRestDay", homeCmd.undoRestDay, () => []);
    wrapLegacy("home/toggleSleep", homeCmd.toggleSleep, () => []);

    // Legacy mentor command
    wrapLegacy("mentor/saveProfile", mentorCmd.saveMentor, p => [p?.patch ?? p]);

    // Settings commands
    wrapLegacy("settings/setWeekStart", settingsCmd.setWeekStart, p => [p?.n]);
    wrapLegacy("settings/setWeekend", settingsCmd.setWeekend, p => [p?.csv]);
    wrapLegacy("settings/setRollover", settingsCmd.setRollover, p => [p?.hour]);
    wrapLegacy("settings/setGraceMax", settingsCmd.setGraceMax, p => [p?.n]);
    wrapLegacy("settings/setCoachTone", settingsCmd.setCoachTone, p => [p?.tone]);
    wrapLegacy("settings/toggleCoach", settingsCmd.toggleCoach, () => []);
    wrapLegacy("settings/setNotifications", settingsCmd.setNotifications, p => [p?.on]);
    wrapLegacy("settings/setAccessibility", settingsCmd.setAccessibility, p => [p?.field, p?.value]);
    wrapLegacy("settings/setTodaySort", settingsCmd.setTodaySort, p => [p?.sort]);
    wrapLegacy("settings/setTodayCategory", settingsCmd.setTodayCategory, p => [p?.cat]);
    wrapLegacy("settings/addCustomSvgTemplate", settingsCmd.addCustomSvgTemplate, p => [p?.template]);
    wrapLegacy("settings/removeCustomSvgTemplate", settingsCmd.removeCustomSvgTemplate, p => [p?.id]);

    // Timer commands
    wrapLegacy("timer/startMain", timerCmd.startMain, p => [p?.habitId, p?.opts]);
    wrapLegacy("timer/stopMain", timerCmd.stopMain, p => [p?.opts]);
    wrapLegacy("timer/startBackground", timerCmd.startBackground, p => [p?.habitId, p?.opts]);
    wrapLegacy("timer/stopBackground", timerCmd.stopBackground, () => []);
    wrapLegacy("timer/swapBackground", timerCmd.swapBackground, () => []);
    wrapLegacy("timer/adjust", timerCmd.adjust, p => [p?.which, p?.delta]);
    wrapLegacy("timer/togglePomodoro", timerCmd.togglePomodoro, () => []);
    wrapLegacy("timer/nextRound", timerCmd.nextRound, () => []);
    wrapLegacy("timer/setAutoPause", timerCmd.setAutoPause, p => [p?.minutes]);
    wrapLegacy("timer/addTimeEntry", timerCmd.addTimeEntry, p => [p?.habitId, p?.date, p?.start, p?.minutes]);
    wrapLegacy("timer/deleteTimeEntry", timerCmd.deleteTimeEntry, p => [p?.habitId, p?.date, p?.index]);
}
