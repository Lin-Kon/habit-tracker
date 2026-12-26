/* register-sw.js: Register or reset the service worker cleanly (`?nosw=1` clears caches).
   Externalized from index.html so CSP can enforce `script-src 'self'` without 'unsafe-inline'. */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    const noSw = new URLSearchParams(location.search).get("nosw") === "1";
    if (noSw) {
        navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister()));
        if (typeof caches !== "undefined") {
            caches.keys().then(keys => keys.forEach(k => caches.delete(k)));
        }
    } else {
        navigator.serviceWorker.register("sw.js");
    }
}
