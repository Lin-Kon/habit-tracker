import { commit } from "./commit.js";

/* dispatcher.js: single command entry point for Life OS (application layer).
   Flow: dispatch(command) -> validate -> execute handler -> emit domain events -> commit() (unless skipCommit).
   Domain slices communicate via events emitted here rather than importing each other.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

const handlers = new Map();
const eventListeners = new Map();
const anyListeners = new Set();

/**
 * Register a command handler.
 * @param {string} type Unique command name (e.g. "habits/toggle", "promises/create").
 * @param {Function} handler (payload, ctx) => result | { ok, error?, events?, skipCommit? }
 * @param {{ validate?: (payload: any) => string | null | undefined }} [opts]
 */
export function registerCommand(type, handler, opts = {}) {
    if (typeof type !== "string" || !type.trim()) {
        throw new Error("Command type must be a non-empty string.");
    }
    if (typeof handler !== "function") {
        throw new Error(`Handler for command "${type}" must be a function.`);
    }
    handlers.set(type, { handler, validate: opts.validate || null });
    return () => { handlers.delete(type); };
}

/** Check whether a command type is registered. */
export function hasCommand(type) {
    return handlers.has(type);
}

/** List registered command types. */
export function listCommands() {
    return [...handlers.keys()].sort();
}

/**
 * Subscribe to a specific domain event type (or "*" for all events).
 * Returns an unsubscribe function.
 */
export function onEvent(eventType, listener) {
    if (eventType === "*") {
        anyListeners.add(listener);
        return () => { anyListeners.delete(listener); };
    }
    let set = eventListeners.get(eventType);
    if (!set) {
        set = new Set();
        eventListeners.set(eventType, set);
    }
    set.add(listener);
    return () => { set.delete(listener); };
}

/**
 * Emit a domain event to matching listeners and wildcard ("*") listeners.
 */
export function emitEvent(event) {
    if (!event || typeof event.type !== "string") {
        return;
    }
    const normalized = {
        ...event,
        at: event.at ?? new Date().toISOString(),
    };
    const set = eventListeners.get(normalized.type);
    if (set) {
        for (const fn of [...set]) {
            fn(normalized);
        }
    }
    for (const fn of [...anyListeners]) {
        fn(normalized);
    }
}

/**
 * Dispatch a command through validate -> handler -> emit events -> commit.
 * @param {{ type: string, payload?: any, meta?: Record<string, any> } | string} command
 * @param {any} [payloadArg] Optional shorthand when first arg is command type string.
 */
export function dispatch(command, payloadArg) {
    const cmd = typeof command === "string"
        ? { type: command, payload: payloadArg }
        : command;

    if (!cmd || typeof cmd.type !== "string" || !handlers.has(cmd.type)) {
        return {
            ok: false,
            error: `Unknown command: ${cmd && cmd.type ? cmd.type : String(command)}`,
            events: [],
        };
    }

    const { handler, validate } = handlers.get(cmd.type);
    if (validate) {
        const validationError = validate(cmd.payload, cmd.meta);
        if (validationError) {
            return { ok: false, error: validationError, events: [] };
        }
    }

    const pendingEvents = [];
    const pendingDirty = new Set();
    const recordDirty = keys => {
        if (!keys) { return; }
        if (typeof keys === "string") {
            if (keys && keys !== "v") { pendingDirty.add(keys); }
            return;
        }
        if (typeof keys[Symbol.iterator] === "function") {
            for (const k of keys) {
                if (typeof k === "string" && k && k !== "v") { pendingDirty.add(k); }
            }
        }
    };
    const ctx = {
        type: cmd.type,
        meta: cmd.meta || {},
        emit: (type, data) => {
            pendingEvents.push({ type, data, command: cmd.type });
        },
        dirty: recordDirty,
    };

    const result = handler(cmd.payload, ctx);
    // Async handlers return a Promise and own their own commit() once resolved,
    // preventing premature saves/re-renders with stale in-flight state.
    if (result && typeof result.then === "function") {
        return { ok: true, result, events: pendingEvents };
    }
    if (result && typeof result === "object" && result.ok === false) {
        return {
            ...result,
            ok: false,
            events: [],
        };
    }

    if (result && typeof result === "object") {
        recordDirty(result.dirtySlices);
        recordDirty(result.dirtyKeys);
    }

    if (result && Array.isArray(result.events)) {
        for (const ev of result.events) {
            pendingEvents.push(ev);
        }
    }

    const shouldCommit = !(result && typeof result === "object" && result.skipCommit === true);
    if (shouldCommit) {
        commit(pendingDirty.size ? [...pendingDirty] : null);
    }

    for (const ev of pendingEvents) {
        emitEvent(ev);
    }

    if (result && typeof result === "object" && "ok" in result) {
        return { ...result, events: pendingEvents };
    }
    return { ok: true, result, events: pendingEvents };
}

/** Clear all handlers and listeners (primarily for isolated tests). */
export function resetDispatcher() {
    handlers.clear();
    eventListeners.clear();
    anyListeners.clear();
}
