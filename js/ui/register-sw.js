/* register-sw.js: Register or reset the service worker cleanly (`?nosw=1` clears caches).
   Called from main.js after registerInfra({ platform }) so native shells never register sw.js.
   Skips SW registration on localhost / 127.0.0.1 so local edits appear immediately. */
export function registerServiceWorker({ isNative = false } = {}) {
    if (isNative) {
        if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
            navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister())).catch(() => { });
        }
        return false;
    }
    if (!("serviceWorker" in navigator) || !location.protocol.startsWith("http")) {
        return false;
    }
    const params = new URLSearchParams(location.search);
    const noSw = params.get("nosw") === "1";
    const forceSw = params.get("sw") === "1";
    const isLocalDev = location.hostname === "localhost" || location.hostname === "127.0.0.1" || location.hostname === "[::1]";
    if (noSw || (isLocalDev && !forceSw)) {
        navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister()));
        if (typeof caches !== "undefined") {
            caches.keys().then(keys => keys.forEach(k => caches.delete(k)));
        }
        return false;
    }
    navigator.serviceWorker.register("sw.js");
    return true;
}
