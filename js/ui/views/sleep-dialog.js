import { state } from "#domain/state.js";
import { homeTimers } from "#domain/home-logic.js";
import { TODAY, hmFmt } from "#domain/time-math.js";
import { planToday } from "#domain/today-logic.js";

import { dispatch } from "#application/dispatcher.js";
import { cancelSleep, isLikelyBedtime, resetSleepStart, shiftSleepStart, startSleep, wakeSleep } from "#application/home-commands.js";
import { toggleDone } from "#application/log-commands.js";

import { closeActiveFormDialog, openFormDialog } from "#ui/kit/dialog.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { toggleFeelingCheckInDialog } from "./mood-card.js";

/* sleep-dialog.js: Modal sleep flow supporting Night (end-of-day wrap-up) and Nap modes,
   plus wake-up confirmation with fell-asleep-later shifts, Reset start (still awake),
   Resume, Discard, editable start/end times, optional quality, and morning mood check-in. */

const QUALITY_LABELS = ["", "Restless", "Light", "Okay", "Good", "Great"];
const FORGOTTEN_HOURS_MS = 16 * 3600000;

const dialogState = {
    kind: "night",
    reflectionDraft: "",
    quality: 0,
    openMoodAfterWake: false,
    open: false,
};

const pad2 = n => String(n).padStart(2, "0");
const toTimeInput = ts => {
    const d = new Date(ts);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

function hasDailyReflectionToday(t) {
    return (state.periodReflections || []).some(r =>
        r && r.period === "daily" && String(r.date || r.createdAt || "").slice(0, 10) === t
    );
}

function parseTimeOnDate(baseTs, hhmm) {
    const m = String(hhmm || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) { return baseTs; }
    const d = new Date(baseTs);
    d.setHours(Number(m[1]), Number(m[2]), 0, 0);
    return d.getTime();
}

function captureWakePrefs() {
    if (typeof document === "undefined") { return; }
    const moodCb = document.getElementById("sleep-mood-after");
    if (moodCb && "checked" in moodCb) {
        dialogState.openMoodAfterWake = Boolean(moodCb.checked);
    }
}

function renderActiveSleepBody(S) {
    const kind = S.activeKind === "nap" ? "nap" : "night";
    const startTs = Number(S.active) || Date.now();
    const nowTs = Date.now();
    const elapsedMs = Math.max(0, nowTs - startTs);
    const elapsedMins = Math.round(elapsedMs / 60000);
    const isShort = elapsedMins < 5;
    const isLong = elapsedMs >= FORGOTTEN_HOURS_MS;

    return html`
      <div class="sleep-dlg">
        <p class="meta">${kind === "nap" ? "Nap in progress" : "Night sleep in progress"} · <b>${hmFmt(elapsedMins)}</b> elapsed</p>
        ${isShort ? html`<p class="hint">Very short session — discard if you tapped Sleep by mistake, or reset start when you put the phone down.</p>` : ""}
        ${isLong ? html`<p class="hint">Running for over 16 h — double-check your wake time or discard before saving.</p>` : ""}
        <div class="row wrap sleep-dlg-times">
          <label class="sleep-dlg-field">
            <span class="meta">Fell asleep at</span>
            <input id="sleep-start-input" type="time" value="${toTimeInput(startTs)}" aria-label="Fell asleep at">
          </label>
          <label class="sleep-dlg-field">
            <span class="meta">Woke up</span>
            <input id="sleep-end-input" type="time" value="${toTimeInput(nowTs)}" aria-label="Woke up">
          </label>
        </div>
        <div class="sleep-dlg-section">
          <span class="meta">Didn't fall asleep right away?</span>
          <div class="row wrap" role="group" aria-label="Adjust sleep start time">
            <button type="button" class="nb chip" data-sleep-shift="15">+15m</button>
            <button type="button" class="nb chip" data-sleep-shift="30">+30m</button>
            <button type="button" class="nb chip" data-sleep-shift="60">+1h</button>
            <button type="button" class="btn-ghost" data-sleep-reset="1">Reset start</button>
          </div>
        </div>
        ${kind === "night"
            ? html`
              <div class="sleep-dlg-section">
                <span class="meta">Sleep quality (optional)</span>
                <div class="row wrap" role="group" aria-label="Sleep quality">
                  ${[1, 2, 3, 4, 5].map(q => html`<button type="button" class="nb chip${dialogState.quality === q ? " on" : ""}" data-sleep-quality="${q}" aria-pressed="${String(dialogState.quality === q)}" title="${QUALITY_LABELS[q]}">${q}</button>`)}
                  ${dialogState.quality ? html`<span class="meta">${QUALITY_LABELS[dialogState.quality]}</span>` : ""}
                </div>
              </div>
              <label class="row sleep-dlg-check">
                <input id="sleep-mood-after" type="checkbox"${dialogState.openMoodAfterWake ? " checked" : ""}>
                <span class="meta">Check in on morning mood after waking</span>
              </label>`
            : ""}
        <div class="row wrap sleep-dlg-actions">
          <button type="button" class="add" data-sleep-wake="1">I'm awake</button>
          <button type="button" class="btn" data-sleep-resume="1">Still sleeping</button>
          <button type="button" class="btn-ghost" data-sleep-cancel="1">Discard</button>
        </div>
      </div>`;
}

function renderStartSleepBody() {
    const t = TODAY();
    const T = homeTimers();
    const timerRunning = T.mode === "running" || T.mode === "break";
    const kind = dialogState.kind;
    const plan = planToday({ t });
    const pending = plan.pending || [];
    const reflected = hasDailyReflectionToday(t);

    return html`
      <div class="sleep-dlg">
        <div class="los-segmented" role="tablist" aria-label="Sleep type">
          <button type="button" role="tab" class="los-seg-btn${kind === "night" ? " on" : ""}" aria-selected="${String(kind === "night")}" data-sleep-kind="night">🌙 End of day</button>
          <button type="button" role="tab" class="los-seg-btn${kind === "nap" ? " on" : ""}" aria-selected="${String(kind === "nap")}" data-sleep-kind="nap">😴 Nap</button>
        </div>
        ${timerRunning ? html`<p class="hint">Your running timer will pause and save when sleep starts.</p>` : ""}
        ${kind === "night"
            ? html`
              <div class="sleep-dlg-section">
                <div class="meta"><b>${pending.length ? `${pending.length} habit${pending.length === 1 ? "" : "s"} remaining today` : "All scheduled habits are done"}</b></div>
                ${pending.length
                    ? html`<ul class="los-list sleep-dlg-list">
                        ${pending.slice(0, 6).map(h => html`
                          <li class="los-list-item row">
                            <button type="button" class="chk" data-sleep-check="${h.id}" aria-pressed="false" aria-label="Mark ${h.name} done"></button>
                            <span class="grow">${h.name}</span>
                          </li>`)}
                        ${pending.length > 6 ? html`<li class="meta">…and ${pending.length - 6} more on Today</li>` : ""}
                      </ul>`
                    : ""}
              </div>
              <div class="sleep-dlg-section">
                ${reflected
                    ? html`<p class="meta">✓ Daily reflection logged today.</p>`
                    : html`
                      <label class="sleep-dlg-field" for="sleep-reflect-input">
                        <span class="meta"><b>Quick reflection (optional)</b></span>
                        <textarea id="sleep-reflect-input" rows="3" placeholder="How did today go? Anything to carry into tomorrow?">${dialogState.reflectionDraft}</textarea>
                      </label>`}
              </div>
              <div class="row wrap sleep-dlg-actions">
                <button type="button" class="add" data-sleep-start="night">Start night sleep</button>
                <button type="button" class="btn-ghost" data-sleep-close="1">Not yet</button>
              </div>`
            : html`
              <p class="meta">Daytime naps are saved separately so they don't overwrite your night sleep or bedtime average.</p>
              <div class="row wrap sleep-dlg-actions">
                <button type="button" class="add" data-sleep-start="nap">Start nap</button>
                <button type="button" class="btn-ghost" data-sleep-close="1">Cancel</button>
              </div>`}
      </div>`;
}

function mountSleepDialog() {
    const S = state.settings.sleep || {};
    const title = S.active ? (S.activeKind === "nap" ? "Wake up from nap" : "Good morning?") : "Sleep";
    const bodyHtml = S.active ? renderActiveSleepBody(S) : renderStartSleepBody();
    dialogState.open = true;
    openFormDialog({
        title,
        bodyHtml,
        focusSelector: S.active ? "[data-sleep-wake]" : "[data-sleep-start]",
        onClose: () => { dialogState.open = false; },
    });
}

export function openSleepDialog() {
    const S = state.settings.sleep || {};
    if (!S.active) {
        dialogState.kind = isLikelyBedtime(new Date(), S.start) ? "night" : "nap";
        dialogState.reflectionDraft = "";
    } else {
        dialogState.quality = 0;
        dialogState.openMoodAfterWake = false;
    }
    mountSleepDialog();
}

function captureReflectionDraft() {
    if (typeof document === "undefined") { return; }
    const el = document.getElementById("sleep-reflect-input");
    if (el && "value" in el) {
        dialogState.reflectionDraft = String(el.value || "");
    }
}

onAction("data-sleep-kind", el => {
    captureReflectionDraft();
    dialogState.kind = el.dataset.sleepKind === "nap" ? "nap" : "night";
    mountSleepDialog();
});

onAction("data-sleep-shift", el => {
    captureWakePrefs();
    const mins = Number(el.dataset.sleepShift) || 0;
    const res = shiftSleepStart(mins);
    if (res.ok) {
        toast(res.clamped ? "Start set to now." : `Fell-asleep time shifted +${mins} min.`, false, { tone: "info", duration: 1600 });
        mountSleepDialog();
    }
});

onAction("data-sleep-reset", () => {
    captureWakePrefs();
    const res = resetSleepStart();
    if (res.ok) {
        toast("Sleep timer reset to now.", false, { tone: "info", duration: 1600 });
        mountSleepDialog();
    }
});

onAction("data-sleep-quality", el => {
    captureWakePrefs();
    const q = Number(el.dataset.sleepQuality) || 0;
    dialogState.quality = dialogState.quality === q ? 0 : q;
    mountSleepDialog();
});

onAction("data-sleep-check", el => {
    const id = el.dataset.sleepCheck;
    if (!id) { return; }
    captureReflectionDraft();
    toggleDone(id, TODAY());
    render();
    mountSleepDialog();
});

onAction("data-sleep-start", el => {
    const kind = el.dataset.sleepStart === "nap" ? "nap" : "night";
    captureReflectionDraft();
    const note = dialogState.reflectionDraft.trim();
    if (kind === "night" && note && !hasDailyReflectionToday(TODAY())) {
        dispatch("reflections/createPeriod", { period: "daily", text: note });
    }
    const r = startSleep({ kind });
    dialogState.reflectionDraft = "";
    closeActiveFormDialog();
    toast(
        kind === "nap"
            ? (r.paused ? "Nap started (active timer saved)." : "Nap started.")
            : (r.paused ? "Good night! Sleep started (active timer saved)." : "Good night! Sleep started."),
        false,
        { tone: "ok" }
    );
    render();
});

onAction("data-sleep-wake", () => {
    const S = state.settings.sleep || {};
    const origStart = Number(S.active) || Date.now();
    const nowTs = Date.now();
    const startEl = typeof document !== "undefined" ? document.getElementById("sleep-start-input") : null;
    const endEl = typeof document !== "undefined" ? document.getElementById("sleep-end-input") : null;
    const moodCb = typeof document !== "undefined" ? document.getElementById("sleep-mood-after") : null;
    const openMood = Boolean(moodCb && "checked" in moodCb && moodCb.checked);
    const startTs = startEl && "value" in startEl ? parseTimeOnDate(origStart, startEl.value) : origStart;
    let endTs = endEl && "value" in endEl ? parseTimeOnDate(nowTs, endEl.value) : nowTs;
    if (endTs < startTs) {
        if (startTs - endTs > 3600000) {
            // Genuine overnight wrap when wake time is earlier than bedtime.
            endTs += 86400000;
        } else {
            // Prevent accidental 23h+ entry when user nudges start slightly past wake time.
            toast("Wake time can't be earlier than start time. Adjust times or tap Discard.", false, { tone: "warn", duration: 2800 });
            return;
        }
    }
    const r = wakeSleep({ startAt: startTs, endAt: endTs, quality: dialogState.quality || null });
    dialogState.quality = 0;
    dialogState.openMoodAfterWake = false;
    closeActiveFormDialog();
    if (r.woke) {
        const qualNote = r.quality ? ` · ${r.quality}/5` : "";
        const latNote = r.latencyMins >= 10 ? ` (${r.latencyMins} min to fall asleep)` : "";
        toast(
            r.kind === "nap"
                ? `Nap logged (${hmFmt(r.mins)}).`
                : `Good morning! Slept ${hmFmt(r.mins)}${qualNote}${latNote}${r.merged ? " (added to tonight)" : ""}.`,
            false,
            { tone: "ok" }
        );
    }
    render();
    if (openMood && r.kind === "night") {
        toggleFeelingCheckInDialog(TODAY());
    }
});

onAction("data-sleep-resume", () => {
    closeActiveFormDialog();
    toast("Sleep still running.", false, { tone: "info", duration: 1500 });
});

onAction("data-sleep-cancel", () => {
    const r = cancelSleep();
    dialogState.quality = 0;
    dialogState.openMoodAfterWake = false;
    closeActiveFormDialog();
    toast(r.kind === "nap" ? "Nap discarded." : "Sleep discarded.", false, { tone: "info", duration: 1800 });
    render();
});

onAction("data-sleep-close", () => {
    closeActiveFormDialog();
});
