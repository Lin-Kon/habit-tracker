/* register-sw.js: Register or reset the service worker cleanly (`?nosw=1` clears caches).
   Externalized from index.html so CSP can enforce `script-src 'self'` without 'unsafe-inline'.
   Skips SW registration on localhost / 127.0.0.1 so local edits appear immediately. */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    const params = new URLSearchParams(location.search);
    const noSw = params.get("nosw") === "1";
    const forceSw = params.get("sw") === "1";
    const isLocalDev = location.hostname === "localhost" || location.hostname === "127.0.0.1" || location.hostname === "[::1]";
    if (noSw || (isLocalDev && !forceSw)) {
        navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister()));
        if (typeof caches !== "undefined") {
            caches.keys().then(keys => keys.forEach(k => caches.delete(k)));
        }
    } else {
        navigator.serviceWorker.register("sw.js");
    }
}
