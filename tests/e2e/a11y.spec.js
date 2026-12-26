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
        if (view === "set") {
            await page.locator("#settings-btn").click();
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
