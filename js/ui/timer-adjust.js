import { state, ui } from "#domain/state.js";
import { bgList, getNextAdjUnlockMin, getRemainingAdjBudget } from "#domain/timer-logic.js";
import * as T from "#application/timer-commands.js";
import { html } from "#ui/kit/template.js";
import { showAdjToast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";

/* timer-adjust.js: quick ± minute adjustment drawer, budget UI, and handlers for active timers.
   Keyed by (which, key) so adjusting one concurrent background timer never toggles others. */
export let adjustT;

export function armTimerAdjust(which, key, dir = 1) {
    ui.timerAdjust = { which, id: key, dir, until: Date.now() + 10000 };
    clearTimeout(adjustT);
    adjustT = setTimeout(() => {
        ui.timerAdjust = null;
        render();
    }, 10000);
}

function findTimerEntry(which, key) {
    if (which === "bg") {
        const list = bgList();
        if (key) {
            return list.find(b => b.key === key || b.id === key) || null;
        }
        return list[0] || null;
    }
    return state.settings.run || null;
}

function sameAdjustKey(a, b) {
    if (a === b) { return true; }
    if (!a || !b) { return false; }
    return `habit:${a}` === b || a === `habit:${b}`;
}

export function adjustChips(which, key, startedAt) {
    const a = ui.timerAdjust;
    const now = Date.now();
    if (!a || a.which !== which || !sameAdjustKey(a.id, key) || now >= a.until) { return ""; }

    const rem = getRemainingAdjBudget(now);
    if (rem <= 0) {
        const wait = getNextAdjUnlockMin(now);
        return html`<div class="tadj" role="group" aria-label="Adjustment limit reached">
            <span class="meta">30m quick limit used (next in ${wait}m). Edit larger changes in the Log.</span>
        </div>`;
    }

    const dir = a.dir || 1;
    const elapsedMin = Math.floor((now - startedAt) / 60000);
    const steps = [1, 5, 10, 15, 30];

    return html`<div class="tadj" role="group" aria-label="Adjust timer minutes">
        <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px">
            <div class="row" role="group" aria-label="Adjustment direction">
                <button class="nb tadj-dir ${dir === 1 ? "on" : ""}" data-xadjdir="1">+ Add</button>
                <button class="nb tadj-dir ${dir === -1 ? "on" : ""}" data-xadjdir="-1">- Subtract</button>
            </div>
            <span class="meta">${rem}m / 30m left</span>
        </div>
        <div class="row wrap">
            ${steps.map(m => {
                const locked = m > rem || (dir === -1 && m > elapsedMin);
                return html`<button
                    class="nb tadj-btn"
                    data-xadj="${which}"
                    data-xadjkey="${key || ""}"
                    data-delta="${dir * m}"
                    data-locked="${locked ? "1" : ""}"
                    aria-disabled="${locked}">${m}m</button>`;
            })}
        </div>
    </div>`;
}

onAction("data-xadj", el => {
    const which = el.dataset.xadj;
    const delta = +el.dataset.delta;
    const key = el.dataset.xadjkey || (ui.timerAdjust ? ui.timerAdjust.id : undefined);
    const r = findTimerEntry(which, key);
    const dir = ui.timerAdjust ? ui.timerAdjust.dir : 1;
    if (!r) { return; }

    const resolvedKey = r.key || r.id || key;

    if (el.dataset.locked) {
        el.classList.remove("shake");
        void el.offsetWidth;
        el.classList.add("shake");
        armTimerAdjust(which, resolvedKey, dir);

        const rem = getRemainingAdjBudget();
        const msg = rem === 0
            ? `30m quick limit reached · Next unlocks in ${getNextAdjUnlockMin()}m`
            : dir === -1
                ? `Can't subtract more than elapsed time`
                : `Only ${rem}m left in your 2-hour quick budget`;
        showAdjToast(msg, { isWarn: true });
        return;
    }

    armTimerAdjust(which, resolvedKey, dir);
    const res = T.adjust(which, delta, which === "bg" ? resolvedKey : undefined);
    if (res.ok) {
        const entryId = res.entryId;
        const abs = Math.abs(delta);
        const msg = delta > 0 ? `Added ${abs} min` : `Removed ${abs} min`;

        showAdjToast(msg, {
            onUndo: () => {
                if (T.undoAdjust(which, entryId, delta, which === "bg" ? resolvedKey : undefined).ok) {
                    const sign = delta > 0 ? `+${abs}` : `-${abs}`;
                    showAdjToast(`Undid ${sign} min`, { duration: 2000 });
                }
            }
        });
    }
});

onAction("data-xadjdir", el => {
    if (!ui.timerAdjust) { return; }
    const { which, id } = ui.timerAdjust;
    armTimerAdjust(which, id, +el.dataset.xadjdir);
    render();
});

onAction("data-xadjopen", el => {
    const which = el.dataset.xadjopen;
    const id = el.dataset.xadjid;
    if (ui.timerAdjust && ui.timerAdjust.which === which && ui.timerAdjust.id === id) {
        ui.timerAdjust = null;
    } else {
        armTimerAdjust(which, id, 1);
    }
    render();
});
