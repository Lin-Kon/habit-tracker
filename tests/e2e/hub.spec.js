// Life OS Hub end-to-end tests: adaptive mood/context, Focus Mode, Mentor tone,
// Evidence-Gated Promises, Memory Palace, Wrapped Reviews, XP/upgrades, and opt-in Peer Discovery.
import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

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

test.beforeEach(async ({ page }, testInfo) => {
    testInfo.errors = [];
    page.on("pageerror", e => testInfo.errors.push(String(e)));
});
test.afterEach(async ({ page }, testInfo) => {
    void page;
    expect(testInfo.errors, "uncaught page errors").toEqual([]);
});

test("Life OS features work across Home, Profile, and Settings", async ({ page }) => {
    await page.goto("/");

    // Home: Adaptive Day & Mood (dialog modal) + Focus Mode
    await page.locator("[data-mood-toggle]").click();
    const moodDialog = page.locator("dialog.los-form-dialog");
    await expect(moodDialog).toBeVisible();
    await moodDialog.locator('[data-fd-mood="2"]').click();
    await expect(moodDialog.locator('[data-fd-mood="2"]')).toHaveAttribute("aria-pressed", "true");

    await moodDialog.locator("#fd-shock").selectOption("grief");
    await moodDialog.locator("[data-fd-draft-save]").click();
    await expect(moodDialog).toBeHidden();
    await expect(page.locator("[data-mood-toggle]")).toContainText("care");

    await page.locator('[data-los-focus="1"]').click();
    await expect(page.locator('section[aria-label="Focus Mode and Alerts"] [data-los-focus="0"]')).toBeVisible();

    // Profile -> Badges: XP, Level & Unlocks
    await page.locator("#menu-btn").click();
    await page.locator("#avatar").click();
    await page.locator('[data-pftab="badges"]').click();
    await page.locator('[data-los-xp="15"]').click();
    await expect(page.locator('section[aria-label="Base Progression and Unlocks"]')).toContainText("15 XP");

    // Settings: Mentor Tone & Honesty
    await page.locator("#menu-btn").click();
    await page.locator("#settings-btn").click();
    await page.locator('details[data-sec="mentor"] > summary').click();
    await page.locator("#los-tone").selectOption("dark_humor");
    await expect(page.locator("#toast")).toContainText("Witty dark humor");
});

test("Promises consent, peer opt-in, Memory Palace recall, and Wrapped reviews work", async ({ page }) => {
    await page.goto("/");

    // Plan -> Promises: requires explicit consent
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('[data-ptab="promises"]').click();
    await page.locator("[data-los-promise-new-toggle]").first().click();
    await page.locator('#upc-form input[name="title"]').fill("Read daily");
    await page.locator('#upc-form button[type="submit"]').click();
    await expect(page.locator("#upc-err")).toContainText("consent");

    await page.locator('#upc-form input[name="consent"]').check();
    await page.locator('#upc-form button[type="submit"]').click();
    await expect(page.locator('section[aria-label="Evidence-Gated Promises"]')).toContainText("Read daily");

    // Settings: Opt-in peer discovery toggle
    await page.locator("#menu-btn").click();
    await page.locator("#settings-btn").click();
    await page.locator('details[data-sec="peers"] > summary').click();
    await page.locator('[data-los-peer-opt="1"]').click();
    await expect(page.locator('details[data-sec="peers"]')).toContainText("Opted in");

    // Memory Palace dedicated screen -> template create -> Explore (SVG + Zones & Pins) -> Recall
    await page.locator('button[data-view="palace"]').click();
    await page.locator('[data-mp-toggle-create]').first().click();
    await page.locator('#mp-create-form input[name="name"]').fill("Starter Palace");

    await page.locator('#mp-create-form button[type="submit"]').click();
    await expect(page.locator("#mp-create-form")).toBeHidden();
    const stopsPane = page.locator('[data-mp-mobile-pane="list"]');
    if (await stopsPane.isVisible()) {
        await stopsPane.click();
    }
    await page.locator('[data-mp-toggle-add-room]').click();
    await page.locator('#mp-room-form input[name="name"]').fill("Study");
    await page.locator('#mp-room-form button[type="submit"]').click();
    const addForm = page.locator('.mp-locus-form:visible, .mp-sc-add:visible').first();
    await addForm.locator('input[name="anchor"]').fill("Desk");
    await addForm.locator('textarea[name="fact"], input[name="fact"]').fill("Spaced repetition works");
    await addForm.locator('button[type="submit"]').click();
    await page.locator('[role="tab"][data-mp-tab="recall"]').click();
    await page.locator("[data-mp-reveal]").first().click();
    await expect(page.locator(".los-palace")).toContainText("Spaced repetition works");
    await page.locator('[data-mp-recall-q="5"]').first().click();
    await expect(page.locator("#toast")).toContainText("Recall logged");

    // Wrapped review generation in Insights tab
    await page.locator("#menu-btn").click();
    await page.locator('#app-menu button[data-view="insights"]').click();
    await page.locator('[data-los-review="weekly"]').click();
    await expect(page.locator("#toast")).toContainText("weekly review generated");
});
