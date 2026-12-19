/* peer-discovery.js: Opt-in peer matching adapter (ENGAGE-011).
   Local-first placeholder adapter: never broadcasts or sends data unless the user
   explicitly opts in. Actual transport can be plugged in via setTransport(). */

let optedIn = false;
let transport = null;

/**
 * Enable or disable opt-in peer discovery.
 */
export function setPeerOptIn(enabled) {
    optedIn = Boolean(enabled);
    return { optedIn };
}

/** Check whether peer discovery is currently enabled. */
export const isPeerOptedIn = () => optedIn;

/** Plug in an optional network/relay transport adapter. */
export function setPeerTransport(fn) {
    transport = typeof fn === "function" ? fn : null;
}

/**
 * Build a minimal anonymous matching profile containing only non-identifying tags.
 */
export function buildAnonymousToken({ goals = [], focusAreas = [] } = {}) {
    return {
        goalsCount: Array.isArray(goals) ? goals.length : 0,
        focusAreas: Array.isArray(focusAreas) ? [...new Set(focusAreas.map(String))].slice(0, 5) : [],
    };
}

/**
 * Discover similar peers when opted in and a transport is configured.
 */
export async function discoverPeers(profileInput = {}) {
    if (!optedIn) {
        return { ok: false, error: "Peer discovery requires explicit opt-in.", peers: [] };
    }
    const token = buildAnonymousToken(profileInput);
    if (!transport) {
        return { ok: true, peers: [], token, offline: true };
    }
    const peers = await transport(token);
    return { ok: true, peers: Array.isArray(peers) ? peers : [], token, offline: false };
}
