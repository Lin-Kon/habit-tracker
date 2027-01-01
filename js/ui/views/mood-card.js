import { ui } from "#domain/state.js";
import { TODAY } from "#domain/time-math.js";
import { openFormDialog } from "#ui/kit/dialog.js";
import { html } from "#ui/kit/template.js";
import { render } from "#ui/kit/ui-kit.js";
import {
    entryForDate,
    feelingCheckInForm,
    initFeelingDraft,
    suggestedComfortCard,
} from "./feeling-detail-sections.js";

/* mood-card.js: Modal dialog controller for the homepage Feeling check-in.
   Reuses the shared feelingCheckInForm and suggestedComfortCard from feeling-detail-sections.js. */

const dialogState = {
    open: false,
    session: 0,
    date: "",
    draft: null,
    suggestionIdx: 0,
    suggestionDismissed: false,
    closeHandle: null,
};

export function isFeelingCheckInDialogOpen() {
    return dialogState.open;
}

export function getFeelingDialogDraft(date, entry) {
    if (!dialogState.draft || dialogState.draft.date !== date) {
        dialogState.draft = initFeelingDraft(date, entry);
    }
    return dialogState.draft;
}

export function resetFeelingDialogDraft() {
    dialogState.draft = null;
    dialogState.suggestionIdx = 0;
    dialogState.suggestionDismissed = false;
}

export function nextFeelingDialogSuggestion() {
    dialogState.suggestionIdx += 1;
}

export function dismissFeelingDialogSuggestion() {
    dialogState.suggestionDismissed = true;
}

function dialogBodyHtml(date) {
    const entry = entryForDate(date);
    const draft = getFeelingDialogDraft(date, entry);
    return html`
      ${feelingCheckInForm(date, entry, draft, { compact: true, showCancel: true })}
      ${suggestedComfortCard(draft.mood, draft.tags, {
          index: dialogState.suggestionIdx,
          dismissed: dialogState.suggestionDismissed,
      })}`;
}

export function refreshFeelingCheckInDialog() {
    if (!dialogState.open || typeof document === "undefined") { return; }
    const body = document.querySelector("dialog.los-form-dialog .los-form-dialog-body");
    if (body) {
        // html-safe: dialogBodyHtml builds output via tagged html`...` escaping
        body.innerHTML = dialogBodyHtml(dialogState.date || TODAY());
    }
}

export function closeFeelingCheckInDialog({ renderAfter = true } = {}) {
    if (!dialogState.open && !ui.moodOpen) { return; }
    dialogState.session += 1;
    const close = dialogState.closeHandle;
    dialogState.open = false;
    dialogState.draft = null;
    dialogState.suggestionIdx = 0;
    dialogState.suggestionDismissed = false;
    dialogState.closeHandle = null;
    ui.moodOpen = false;
    if (close) { close(); }
    if (renderAfter) { render(); }
}

export function openFeelingCheckInDialog(date = TODAY()) {
    const target = date || TODAY();
    const entry = entryForDate(target);
    const session = ++dialogState.session;
    dialogState.open = true;
    dialogState.date = target;
    dialogState.draft = initFeelingDraft(target, entry);
    dialogState.suggestionIdx = 0;
    dialogState.suggestionDismissed = false;
    ui.moodOpen = true;
    render();
    dialogState.closeHandle = openFormDialog({
        title: "How are you feeling?",
        bodyHtml: dialogBodyHtml(target),
        focusSelector: ".los-mood-btn.primary, [data-fd-mood]",
        onClose: () => {
            if (dialogState.session !== session) { return; }
            dialogState.open = false;
            dialogState.draft = null;
            dialogState.suggestionIdx = 0;
            dialogState.suggestionDismissed = false;
            dialogState.closeHandle = null;
            ui.moodOpen = false;
            render();
        },
    });
}

export function toggleFeelingCheckInDialog(date = TODAY()) {
    if (dialogState.open) {
        closeFeelingCheckInDialog();
    } else {
        openFeelingCheckInDialog(date);
    }
}
