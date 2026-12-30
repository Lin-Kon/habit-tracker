// Automated WCAG 2.2 AA accessibility audit across core Life OS screens via axe-core.
// Run manually: npm run e2e:a11y
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { seedState } from "./seed.js";

const VIEWS = [
    ["Today", null],
    ["Plan", "plan"],
    ["Insights", "insights"],
    ["Coach", "guide"],
    ["Memory Palace", "palace"],
    ["Settings", "set"],
];

test.beforeEach(async ({ page }) => {
    const seed = JSON.stringify(seedState());
    await page.addInitScript(s => {
        if (!sessionStorage.getItem("seeded")) {
            localStorage.setItem("habit-tracker-v1", s);
            sessionStorage.setItem("seeded", "1");
        }
    }, seed);
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

for (const [label, view] of VIEWS) {
    test(`${label} has no serious or critical WCAG 2.2 AA violations`, async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("#view")).not.toBeEmpty();
        if (view === "set") {
            await page.locator("#menu-btn").click();
            await page.locator("#settings-btn").click();
        } else if (view === "insights") {
            await page.locator("#menu-btn").click();
            await page.locator('#app-menu button[data-view="insights"]').click();
            await expect(page.locator('button[data-rng="30"]')).toBeVisible();
        } else if (view) {
            await page.locator(`.bnav button[data-view="${view}"]`).click();
        }
        await page.waitForTimeout(150);

        const results = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .analyze();

        const severe = results.violations.filter(v => v.impact === "serious" || v.impact === "critical");
        expect(
            severe.map(v => `${v.id} (${v.impact}): ${v.help} -> ${v.nodes.map(n => n.target.join(" ")).join(" | ")}`),
            `${label} severe WCAG violations`
        ).toEqual([]);
    });
}

const THEMES = ["light", "dark", "hud"];
const SURFACES = ["bento", "glass", "hardware"];
const ACCENTS = ["moss", "ocean", "plum", "terracotta", "slate"];

test("3x3x5 theme/surface/accent contrast matrix meets WCAG AA", async ({ page }) => {
    await page.goto("/");
    const failures = await page.evaluate(({ themes, surfaces, accents }) => {
        const root = document.documentElement;
        const probe = document.createElement("span");
        probe.style.display = "none";
        document.body.appendChild(probe);

        const parseRgb = value => {
            if (!value) { return null; }
            probe.style.color = "";
            probe.style.color = value;
            const resolved = getComputedStyle(probe).color;
            const match = resolved.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            if (!match) { return null; }
            return [Number(match[1]), Number(match[2]), Number(match[3])];
        };

        const relLum = rgb => {
            const toLin = c => {
                const s = c / 255;
                return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
            };
            return 0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2]);
        };

        const ratio = (fg, bg) => {
            const a = relLum(fg);
            const b = relLum(bg);
            const hi = Math.max(a, b);
            const lo = Math.min(a, b);
            return (hi + 0.05) / (lo + 0.05);
        };

        const bad = [];
        const pairs = [
            ["--ink", "--bg", 4.5],
            ["--ink", "--card", 4.5],
            ["--mute", "--card", 4.5],
            ["--on", "--moss", 3.0],
        ];

        for (const theme of themes) {
            root.setAttribute("data-theme", theme);
            for (const surface of surfaces) {
                if (surface === "bento") { root.removeAttribute("data-surface"); }
                else { root.setAttribute("data-surface", surface); }
                for (const accent of accents) {
                    if (accent === "moss") { root.removeAttribute("data-accent"); }
                    else { root.setAttribute("data-accent", accent); }

                    const cs = getComputedStyle(root);
                    for (const [fgVar, bgVar, min] of pairs) {
                        const fg = parseRgb(cs.getPropertyValue(fgVar).trim());
                        const bg = parseRgb(cs.getPropertyValue(bgVar).trim());
                        if (!fg || !bg) { continue; }
                        const cr = ratio(fg, bg);
                        if (cr < min) {
                            bad.push(`${theme}/${surface}/${accent} ${fgVar} on ${bgVar}: ${cr.toFixed(2)} < ${min}`);
                        }
                    }
                }
            }
        }
        probe.remove();
        return bad;
    }, { themes: THEMES, surfaces: SURFACES, accents: ACCENTS });

    expect(failures, "Contrast matrix failures").toEqual([]);
});

test("mobile 390x844 bottom navigation targets meet 44x44 px minimum", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.waitForTimeout(150);

    const undersized = await page.evaluate(() => {
        const items = [...document.querySelectorAll(".bnav button, .bnav a, #settings-btn, #notif-btn")];
        return items
            .map(el => {
                const r = el.getBoundingClientRect();
                const visible = r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
                if (!visible) { return null; }
                return (r.width < 44 || r.height < 44)
                    ? `${el.id || el.dataset.view || el.textContent.trim()}: ${Math.round(r.width)}x${Math.round(r.height)}px`
                    : null;
            })
            .filter(Boolean);
    });

    expect(undersized, "Mobile touch targets smaller than 44x44 px").toEqual([]);
});
