/* celebrate.js: Lightweight celebratory UX / party-flush animations (ENGAGE-012).
   Respects prefers-reduced-motion. Falls back gracefully in headless/non-DOM envs. */

const COLORS = ["#2f7d4c", "#e5a93c", "#d95d4e", "#4e80d9", "#9b6cd9"];

function prefersReducedMotion() {
    return typeof window !== "undefined"
        && typeof window.matchMedia === "function"
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Trigger a subtle celebratory burst or party-flush pop-up.
 * @param {{ kind?: string, fx?: "confetti" | "party_flush", title?: string }} event
 */
export function triggerCelebration(event = {}) {
    if (typeof document === "undefined" || !document.body) {
        return false;
    }
    const reduced = prefersReducedMotion();
    const banner = document.createElement("div");
    banner.className = "los-celebration-banner";
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    banner.textContent = event.title || "Milestone reached!";
    banner.style.cssText = [
        "position:fixed",
        "top:16px",
        "left:50%",
        "transform:translateX(-50%)",
        "z-index:9999",
        "padding:10px 18px",
        "border-radius:999px",
        "background:#1f2933",
        "color:#fff",
        "font-weight:600",
        "box-shadow:0 8px 24px rgba(0,0,0,.22)",
        "pointer-events:none",
    ].join(";");
    document.body.appendChild(banner);

    if (!reduced) {
        const count = event.fx === "party_flush" ? 18 : 12;
        for (let i = 0; i < count; i++) {
            const dot = document.createElement("span");
            const x = 40 + Math.random() * 20;
            const color = COLORS[i % COLORS.length];
            dot.style.cssText = [
                "position:fixed",
                `left:${x}%`,
                "top:24px",
                "width:8px",
                "height:8px",
                "border-radius:2px",
                `background:${color}`,
                "z-index:9998",
                "pointer-events:none",
                "transition:transform 700ms ease-out, opacity 700ms ease-out",
            ].join(";");
            document.body.appendChild(dot);
            requestAnimationFrame(() => {
                const dx = (Math.random() - 0.5) * 180;
                const dy = 70 + Math.random() * 140;
                dot.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.random() * 360}deg)`;
                dot.style.opacity = "0";
            });
            setTimeout(() => dot.remove(), 760);
        }
    }

    setTimeout(() => banner.remove(), 2200);
    return true;
}
