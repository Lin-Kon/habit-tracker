/* store-dirty.js: Tracks dirty top-level state slices so commits can skip
   JSON.stringify on untouched slices while remaining backward compatible with un-scoped writes. */

const pendingDirtySlices = new Set();

/** Normalize a string or iterable of slice keys into a Set (excluding version key "v"). */
export function toDirtySet(dirtyKeys) {
    if (dirtyKeys === null || dirtyKeys === undefined) { return null; }
    const out = new Set();
    if (typeof dirtyKeys === "string") {
        if (dirtyKeys && dirtyKeys !== "v") { out.add(dirtyKeys); }
        return out;
    }
    if (typeof dirtyKeys[Symbol.iterator] === "function") {
        for (const k of dirtyKeys) {
            if (typeof k === "string" && k && k !== "v") { out.add(k); }
        }
    }
    return out;
}

/** Mark one or more top-level state slices as dirty for the next write. */
export function markSlicesDirty(keys) {
    const set = toDirtySet(keys);
    if (!set) { return; }
    for (const k of set) { pendingDirtySlices.add(k); }
}

/** Return the list of slice keys currently queued for serialization. */
export function getPendingDirtySlices() {
    return [...pendingDirtySlices];
}

/** Clear all queued dirty-slice hints (forces the next un-scoped write to diff all slices). */
export function clearDirtySlices() {
    pendingDirtySlices.clear();
}

/** Consume queued dirty slices for an un-scoped write when existing JSON snapshots are available. */
export function resolveDirtySet(dirtyKeys, hasExistingJson) {
    if (dirtyKeys !== null && dirtyKeys !== undefined) { return toDirtySet(dirtyKeys); }
    return pendingDirtySlices.size > 0 && hasExistingJson ? new Set(pendingDirtySlices) : null;
}

/** Remove processed dirty keys without dropping keys dirtied during an async write. */
export function consumeDirtySet(dirtySet) {
    if (!dirtySet) { return; }
    for (const k of dirtySet) { pendingDirtySlices.delete(k); }
}

/** Serialize state slices, skipping untouched existing slices when dirtyKeys is provided. */
export function snapshotSlices(state, dirtyKeys = null, existingJson = null) {
    const out = new Map();
    if (!state || typeof state !== "object") { return out; }
    const useDirty = dirtyKeys !== null && existingJson && existingJson.size > 0;
    const dirtySet = useDirty ? (dirtyKeys instanceof Set ? dirtyKeys : toDirtySet(dirtyKeys)) : null;
    for (const k of Object.keys(state)) {
        if (k === "v") { continue; }
        if (dirtySet && !dirtySet.has(k) && existingJson.has(k)) { continue; }
        out.set(k, JSON.stringify(state[k]));
    }
    return out;
}
