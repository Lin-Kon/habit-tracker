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

async function openLifeOs(page) {
    await page.goto("/");
    await page.locator('.bnav button[data-view="lifeos"]').click();
    await expect(page.locator(".los-hub")).toBeVisible();
}

test("Life OS Hub opens and supports mood, focus mode, XP, and dark humor mentor tone", async ({ page }) => {
    await openLifeOs(page);

    await page.locator('[data-los-mood="2"]').click();
    await expect(page.locator("#toast")).toContainText("Mood logged: 2/5");

    await page.locator("#los-shock").selectOption("grief");
    await expect(page.locator(".los-hub")).toContainText("care");

    await page.locator('[data-los-focus="1"]').click();
    await expect(page.locator(".los-hub")).toContainText("Active (silencing non-urgent alerts)");

    await page.locator('[data-los-xp="15"]').click();
    await expect(page.locator(".los-hub")).toContainText("15 XP");

    await page.locator("#los-tone").selectOption("dark_humor");
    await expect(page.locator("#toast")).toContainText("Witty dark humor");
});

test("Life OS Hub supports promises consent, Memory Palace recall, Wrapped reviews, and peer opt-in", async ({ page }) => {
    await openLifeOs(page);

    // Promise requires explicit consent
    await page.locator('#los-promise-form input[name="title"]').fill("Read daily");
    await page.locator('#los-promise-form button[type="submit"]').click();
    await expect(page.locator("#toast")).toContainText("consent");

    await page.locator('#los-promise-form input[name="consent"]').check();
    await page.locator('#los-promise-form button[type="submit"]').click();
    await expect(page.locator(".los-hub")).toContainText("Read daily");

    // Opt-in peer discovery toggle
    await page.locator('[data-los-peer-opt="1"]').click();
    await expect(page.locator(".los-hub")).toContainText("Opted in");

    // Memory Palace dedicated screen -> palace -> room -> locus -> recall
    await page.locator('button[data-view="palace"]').click();
    await page.locator('#mp-create-form input[name="name"]').fill("Starter Palace");
    await page.locator('#mp-create-form button[type="submit"]').click();
    await page.locator('#mp-room-form input[name="name"]').fill("Study");
    await page.locator('#mp-room-form button[type="submit"]').click();
    await page.locator('.mp-locus-form input[name="anchor"]').first().fill("Desk");
    await page.locator('.mp-locus-form input[name="fact"]').first().fill("Spaced repetition works");
    await page.locator('.mp-locus-form button[type="submit"]').first().click();
    await expect(page.locator(".los-palace")).toContainText("Spaced repetition works");
    await page.locator("[data-mp-reveal]").first().click();
    await page.locator('[data-mp-recall-q="5"]').first().click();
    await expect(page.locator("#toast")).toContainText("Recall logged");

    // Wrapped review generation in Insights tab
    await page.locator('button[data-view="insights"]').click();
    await page.locator('[data-los-review="weekly"]').click();
    await expect(page.locator("#toast")).toContainText("weekly review generated");
});
