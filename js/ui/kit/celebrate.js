/* celebrate.js: Grounded, physically-plausible completion bursts and celebratory banners.
   Uses CSS classes and design tokens from styles/overlays.css (no color literals or inline shadows).
   Respects prefers-reduced-motion and falls back gracefully in headless/non-DOM envs. */

const PARTICLE_CLASSES = [
    "los-confetti-p--0",
    "los-confetti-p--1",
    "los-confetti-p--2",
    "los-confetti-p--3",
    "los-confetti-p--4",
];

const SHAPE_CLASSES = [
    "los-confetti-dot",
    "los-confetti-ribbon",
    "los-confetti-slip",
    "los-confetti-diamond",
];

const INTENSITY = {
    micro: { count: 10, spread: 64, liftMin: 40, liftMax: 78, drop: 76, durMin: 680, durMax: 920 },
    normal: { count: 22, spread: 118, liftMin: 72, liftMax: 136, drop: 138, durMin: 920, durMax: 1340 },
    milestone: { count: 38, spread: 165, liftMin: 96, liftMax: 168, drop: 195, durMin: 1180, durMax: 1620 },
};

function prefersReducedMotion() {
    return typeof window !== "undefined"
        && typeof window.matchMedia === "function"
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getOrigin(anchor) {
    if (anchor && typeof anchor.getBoundingClientRect === "function") {
        const rect = anchor.getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
            return {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
            };
        }
    }
    return {
        x: typeof window !== "undefined" ? window.innerWidth / 2 : 200,
        y: typeof window !== "undefined" ? Math.min(180, window.innerHeight * 0.24) : 120,
    };
}

function getLayer() {
    let layer = document.getElementById("los-confetti-layer");
    if (!layer) {
        layer = document.createElement("div");
        layer.id = "los-confetti-layer";
        layer.className = "los-confetti-layer";
        layer.setAttribute("aria-hidden", "true");
        document.body.appendChild(layer);
    }
    return layer;
}

function spawnRing(layer, x, y, intensity) {
    const ring = document.createElement("span");
    ring.className = `los-confetti-ring${intensity === "milestone" ? " los-confetti-ring--lg" : ""}`;
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    layer.appendChild(ring);

    const endScale = intensity === "micro" ? 1.8 : intensity === "milestone" ? 3.1 : 2.5;
    const duration = intensity === "micro" ? 420 : intensity === "milestone" ? 660 : 540;
    if (typeof ring.animate === "function") {
        const anim = ring.animate(
            [
                { transform: "translate(-50%, -50%) scale(0.5)", opacity: 0.9 },
                { transform: `translate(-50%, -50%) scale(${endScale})`, opacity: 0 },
            ],
            { duration, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" }
        );
        anim.onfinish = () => ring.remove();
        setTimeout(() => { if (ring.isConnected) { ring.remove(); } }, duration + 80);
    } else {
        setTimeout(() => ring.remove(), duration);
    }
}

function spawnPiece(layer, x, y, cfg, i, count, dirBias = 0) {
    const piece = document.createElement("span");
    const shapeCls = SHAPE_CLASSES[i % SHAPE_CLASSES.length];
    const colorCls = PARTICLE_CLASSES[i % PARTICLE_CLASSES.length];
    piece.className = `los-confetti-p ${shapeCls} ${colorCls}`;
    piece.style.left = `${x}px`;
    piece.style.top = `${y}px`;
    layer.appendChild(piece);

    // Balanced fan distribution with air drag and tumbling flutter so pieces settle naturally.
    const norm = count > 1 ? i / (count - 1) - 0.5 : 0;
    const vx = (norm * cfg.spread * 2) + dirBias + (Math.random() - 0.5) * 42;
    const lift = cfg.liftMin + Math.random() * (cfg.liftMax - cfg.liftMin);
    const drop = cfg.drop + Math.random() * 68;
    const drift = vx * (0.18 + Math.random() * 0.2);
    const sway = (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 18);
    const spin = (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 280);
    const tiltX = (Math.random() > 0.5 ? 1 : -1) * (70 + Math.random() * 110);
    const tiltY = (Math.random() > 0.5 ? 1 : -1) * (40 + Math.random() * 90);
    const duration = Math.round(cfg.durMin + Math.random() * (cfg.durMax - cfg.durMin));
    const delay = Math.round(Math.random() * 70);

    if (typeof piece.animate === "function") {
        const anim = piece.animate(
            [
                {
                    transform: "translate(-50%, -50%) scale(0.55) rotate(0deg)",
                    opacity: 1,
                    offset: 0,
                },
                {
                    transform: `translate(calc(-50% + ${vx * 0.62}px), calc(-50% - ${lift}px)) scale(1.08) rotate(${spin * 0.42}deg) rotateX(${tiltX * 0.6}deg) rotateY(${tiltY * 0.5}deg)`,
                    opacity: 1,
                    offset: 0.34,
                },
                {
                    transform: `translate(calc(-50% + ${vx + sway}px), calc(-50% - ${lift * 0.18}px)) scale(1) rotate(${spin * 0.72}deg) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`,
                    opacity: 0.94,
                    offset: 0.66,
                },
                {
                    transform: `translate(calc(-50% + ${vx + drift - sway * 0.4}px), calc(-50% + ${drop}px)) scale(0.84) rotate(${spin}deg) rotateX(${tiltX * 1.6}deg) rotateY(${tiltY * 1.4}deg)`,
                    opacity: 0,
                    offset: 1,
                },
            ],
            {
                duration,
                delay,
                easing: "cubic-bezier(0.2, 0.65, 0.35, 1)",
                fill: "forwards",
            }
        );
        anim.onfinish = () => piece.remove();
        setTimeout(() => { if (piece.isConnected) { piece.remove(); } }, duration + delay + 100);
    } else {
        // Headless / legacy fallback without Web Animations API
        piece.style.transform = `translate(calc(-50% + ${vx}px), calc(-50% - ${lift * 0.5}px)) rotate(${spin}deg)`;
        setTimeout(() => piece.remove(), duration);
    }
}

/**
 * Briefly pulse an element so a completed control or card visibly settles.
 * @param {Element | null | undefined} el
 */
export function pulseConfirm(el) {
    if (!el || !el.classList || prefersReducedMotion()) {
        return;
    }
    el.classList.remove("is-confirmed");
    void el.offsetWidth;
    el.classList.add("is-confirmed");
    setTimeout(() => {
        if (el.classList) {
            el.classList.remove("is-confirmed");
        }
    }, 440);
}

/**
 * Emit a crisp, gravity-grounded confetti burst + confirmation ring anchored to the completed control.
 * For milestones, fires a balanced dual-fountain arc so big wins feel unmistakably rewarding.
 * @param {Element | null} [anchor]
 * @param {{ intensity?: "micro" | "normal" | "milestone" }} [opts]
 * @returns {boolean}
 */
export function burstConfetti(anchor = null, opts = {}) {
    if (typeof document === "undefined" || !document.body) {
        return false;
    }
    if (prefersReducedMotion()) {
        return false;
    }
    const intensity = opts.intensity && INTENSITY[opts.intensity] ? opts.intensity : "normal";
    const cfg = INTENSITY[intensity];
    const origin = getOrigin(anchor);
    const layer = getLayer();

    spawnRing(layer, origin.x, origin.y, intensity);

    if (intensity === "milestone") {
        const half = Math.floor(cfg.count / 2);
        const offset = Math.min(120, (typeof window !== "undefined" ? window.innerWidth : 400) * 0.18);
        for (let i = 0; i < half; i++) {
            spawnPiece(layer, origin.x - offset, origin.y, cfg, i, half, 42);
        }
        for (let i = 0; i < cfg.count - half; i++) {
            spawnPiece(layer, origin.x + offset, origin.y, cfg, i, cfg.count - half, -42);
        }
        return true;
    }

    for (let i = 0; i < cfg.count; i++) {
        spawnPiece(layer, origin.x, origin.y, cfg, i, cfg.count, 0);
    }
    return true;
}

/**
 * Trigger a subtle celebratory banner and grounded confetti burst.
 * @param {{ kind?: string, fx?: "confetti" | "party_flush", title?: string, anchor?: Element | null }} event
 */
export function triggerCelebration(event = {}) {
    if (typeof document === "undefined" || !document.body) {
        return false;
    }
    const existing = document.querySelector(".los-celebration-banner");
    if (existing) {
        existing.remove();
    }

    const banner = document.createElement("div");
    banner.className = "los-celebration-banner";
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    banner.textContent = event.title || "Milestone reached!";
    document.body.appendChild(banner);
    if (banner.classList && typeof banner.classList.add === "function") {
        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => banner.classList.add("show"));
        } else {
            banner.classList.add("show");
        }
    }

    const intensity = event.fx === "party_flush" ? "milestone" : "normal";
    burstConfetti(event.anchor || banner, { intensity });

    setTimeout(() => {
        if (banner.classList && typeof banner.classList.remove === "function") {
            banner.classList.remove("show");
        }
        setTimeout(() => banner.remove(), 220);
    }, 2400);
    return true;
}
