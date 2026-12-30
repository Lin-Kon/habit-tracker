/* feature-slots.js: Minimal composition-slot & action registry for cross-feature UI panels.
   Allows the app composition root (js/ui/main.js) to mount one feature's card or trigger
   another feature's tab navigation without peer views importing each other directly. */

/** @type {Map<string, Function>} */
const slots = new Map();
/** @type {Map<string, Function>} */
const actions = new Map();

/** Register a renderer for a named UI composition slot. */
export function registerFeatureSlot(name, renderer) {
    if (!name || typeof renderer !== "function") { return; }
    slots.set(String(name), renderer);
}

/** Return true if a renderer is registered for the named slot. */
export function hasFeatureSlot(name) {
    return slots.has(String(name));
}

/** Render a registered composition slot, returning `fallback` if unregistered. */
export function renderFeatureSlot(name, props, fallback = "") {
    const fn = slots.get(String(name));
    if (!fn) { return fallback; }
    return props === undefined ? fn() : fn(props);
}

/** Register a named cross-feature UI action (e.g. "discover:openTab"). */
export function registerFeatureAction(name, handler) {
    if (!name || typeof handler !== "function") { return; }
    actions.set(String(name), handler);
}

/** Invoke a registered cross-feature UI action if present. */
export function runFeatureAction(name, ...args) {
    const fn = actions.get(String(name));
    if (!fn) { return undefined; }
    return fn(...args);
}
