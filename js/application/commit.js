import { save } from "#domain/core.js";

/* commit.js: the one way to finish a change to the app's data: save it, then tell whoever is listening.
   The screen is one listener (ui.js subscribes it); a different front end subscribes here too, and reads the data again. This file knows nothing about any screen.
   Use commit() instead of calling save() and render() separately. onCommit(fn) returns a function that stops listening. */
const listeners = new Set();
export const onCommit = fn => { listeners.add(fn); return () => { listeners.delete(fn); }; };
/** @param {Iterable<string> | null} [dirtyKeys] */
export function commit(dirtyKeys = null) {
    save(dirtyKeys);
    for (const fn of [...listeners]) {
        try { fn(); }
        catch (err) { console.error("commit listener failed:", err); }
    }
}
