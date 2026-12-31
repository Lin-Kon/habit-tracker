/* load-styles.js: Load split stylesheets in dev/localhost and bundled app.css in production.
   Externalized from index.html so CSP can enforce `script-src 'self'` without 'unsafe-inline'. */
(() => {
    const isLocal = ["localhost", "127.0.0.1", "::1"].includes(location.hostname);
    const styles = isLocal
        ? ["tokens", "base", "layout", "components", "components-widgets", "components-toolbar", "components-plan", "components-garden", "habits", "management", "overlays", "chat", "chat-thread", "chat-composer", "coach", "brain", "timer", "screens", "accessibility"]
        : ["app"];
    styles.forEach(name => {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = `styles/${name}.css`;
        document.head.appendChild(link);
    });
})();
