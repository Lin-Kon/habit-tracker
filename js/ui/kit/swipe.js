/* swipe.js: Universal delegated touch-swipe gesture helper for mobile & touch-enabled screens.
   Vertical page scroll stays untouched (passive listeners + horizontal-dominance guard).
   Usage:
     onSwipe("[data-my-carousel]", {
       onLeft: (el, e) => next(),
       onRight: (el, e) => prev(),
       threshold: 48,
     });
*/

const IGNORE_SELECTOR = "input, textarea, select, option, button, a, label";
const registry = [];
let bound = false;
let activeTouch = null;

function ensureBound() {
    if (bound || typeof document === "undefined") { return; }
    bound = true;

    document.addEventListener("touchstart", e => {
        if (!e.touches || e.touches.length !== 1) {
            activeTouch = null;
            return;
        }
        const rawTarget = e.target;
        if (rawTarget?.closest?.(IGNORE_SELECTOR)) {
            activeTouch = null;
            return;
        }
        let match = null;
        for (const entry of registry) {
            const el = rawTarget?.closest?.(entry.selector);
            if (el) {
                match = { el, entry };
                break;
            }
        }
        if (!match) {
            activeTouch = null;
            return;
        }
        const t = e.touches[0];
        activeTouch = {
            ...match,
            startX: t.clientX,
            startY: t.clientY,
            startTime: Date.now(),
        };
    }, { passive: true });

    document.addEventListener("touchend", e => {
        if (!activeTouch || !e.changedTouches || !e.changedTouches.length) {
            activeTouch = null;
            return;
        }
        const gesture = activeTouch;
        activeTouch = null;
        const t = e.changedTouches[0];
        const dx = t.clientX - gesture.startX;
        const dy = t.clientY - gesture.startY;
        const elapsed = Date.now() - gesture.startTime;
        const threshold = gesture.entry.threshold;

        if (elapsed > 800) { return; }
        if (Math.abs(dx) < threshold) { return; }
        if (Math.abs(dx) <= Math.abs(dy) * 1.25) { return; }

        if (dx < 0 && typeof gesture.entry.onLeft === "function") {
            gesture.entry.onLeft(gesture.el, e);
        } else if (dx > 0 && typeof gesture.entry.onRight === "function") {
            gesture.entry.onRight(gesture.el, e);
        }
    }, { passive: true });

    document.addEventListener("touchcancel", () => {
        activeTouch = null;
    }, { passive: true });
}

/**
 * Register a delegated horizontal swipe handler for elements matching `selector`.
 * Returns an unsubscribe function.
 */
export function onSwipe(selector, { onLeft = null, onRight = null, threshold = 48 } = {}) {
    if (!selector) { return () => {}; }
    ensureBound();
    const entry = { selector, onLeft, onRight, threshold };
    registry.push(entry);
    return () => {
        const idx = registry.indexOf(entry);
        if (idx >= 0) { registry.splice(idx, 1); }
    };
}
