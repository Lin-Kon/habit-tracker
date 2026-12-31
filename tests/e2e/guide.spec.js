// Guide: the questionnaire moves through its steps, and a rest day can be set and undone from the Log.
import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

test.beforeEach(async ({ page }) => {
    // The seeded state has a profile, so the coach and its rest-day controls are on.
    const seed = JSON.stringify(seedState());
    await page.addInitScript(s => {
        if (!sessionStorage.getItem("seeded")) {
            localStorage.setItem("habit-tracker-v1", s);
            sessionStorage.setItem("seeded", "1");
        }
    }, seed);
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

test("the questionnaire steps forward and back, and a rest day can be set and undone", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("/");
    await page.locator('.bnav button[data-view="guide"]').click();
    // with a saved profile the questionnaire opens from the Coach overflow menu
    await page.locator('details:has([aria-label="More options for Coach"]) > summary').click();
    await page.locator('[data-obstart]:visible').first().click();
    await expect(page.locator("#view")).toContainText("First, a little about you");
    await page.locator("[data-obback]").first().click();
    await expect(page.locator("#view")).toContainText("Let me get to know you");
    await page.locator("[data-obnext]").first().click();
    await expect(page.locator("#view")).toContainText("First, a little about you");
    await page.locator("[data-obquit]").first().click();

    // the rough-day controls are on the Log, for a past day via the date strip
    await page.locator('.bnav button[data-view="home"]').click();
    await page.locator('.date-strip .date-pill').first().click();
    await page.locator('[data-nav="1"]').click();
    await page.locator("[data-rough]").first().click();
    await page.locator("[data-rest]").first().click();
    await expect(page.locator("#toast")).toContainText("Rest day set");
    await expect(page.locator("[data-restundo]").first()).toBeVisible();
    await page.locator("[data-restundo]").first().click();
    await expect(page.locator("#toast")).toBeVisible();
    expect(errors).toEqual([]);
});
