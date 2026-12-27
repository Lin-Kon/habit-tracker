// Settings placement: verify moved managers work on Habits, Calendar, Guide and Settings, and Settings stays focused.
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

test("habit setup (templates on Habits; categories, times of day, budgets in Plan Settings) works", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("/");
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('[data-ptab="hab"]').click();

    // Templates stay directly accessible from the Habits overflow menu
    await page.locator('details:has([aria-label="More options for Habits"]) > summary').click();
    await page.locator("[data-habmanage]").click();
    await expect(page.locator(".hab-mgr")).toBeVisible();
    await expect(page.locator(".hab-mgr [data-tpl]").first()).toBeVisible();
    await page.locator('details:has([aria-label="More options for Habits"]) > summary').click();
    await page.locator("[data-habmanage]").click();
    await expect(page.locator(".hab-mgr")).toHaveCount(0);

    // Categories, Times of day, and Budgets live in Plan -> Settings
    await page.locator('[data-ptab="overview"]').click();
    await page.locator('details:has([aria-label="More options for Plan"]) > summary').click();
    await page.locator("[data-plan-toggle-settings]").click();

    await page.locator('details[data-sec="pset-cats"] > summary').click();
    await page.locator("#cn").fill("Creative");
    await page.locator('#cfm button[type="submit"]').click();
    await expect(page.locator('details[data-sec="pset-cats"] input[data-cf="name"][value="Creative"]')).toBeVisible();

    await page.locator('details[data-sec="pset-tod"] > summary').click();
    await expect(page.locator('details[data-sec="pset-tod"] .prow').first()).toBeVisible();

    await page.locator('details[data-sec="pset-bud"] > summary').click();
    await expect(page.locator('details[data-sec="pset-bud"] #prm')).toBeVisible();

    expect(errors).toEqual([]);
});

test("off days & holidays live in Plan Settings, coach settings on Guide, and timers in Settings", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("/");

    // Today stays uncluttered: Timer & Pomodoro settings moved to Settings
    await expect(page.locator('details[data-sec="pom"]')).toHaveCount(0);

    // Plan -> Settings: Off days & Holidays
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('details:has([aria-label="More options for Plan"]) > summary').click();
    await page.locator("[data-plan-toggle-settings]").click();
    await expect(page.locator('details[data-sec="off"]')).toBeAttached();
    await expect(page.locator('details[data-sec="hol"]')).toBeAttached();

    // Coach tab -> Settings: Coach & privacy settings
    await page.locator('.bnav button[data-view="guide"]').click();
    await expect(page.locator('details[data-sec="coach"]')).toHaveCount(0);
    await page.locator('details:has([aria-label="More options for Coach"]) > summary').click();
    await page.locator("[data-guide-toggle-settings]").click();
    await expect(page.locator('details[data-sec="coach"]')).toBeAttached();
    await page.locator('details[data-sec="coach"] [data-coachtoggle]').click();
    await expect(page.locator('details[data-sec="coach"] .set-badge')).toHaveText("Paused");

    // Header -> Settings: focused groups including Timer & Pomodoro settings
    await page.locator('#menu-btn').click();
    await page.locator('#settings-btn').click();
    await expect(page.locator(".set-group")).toHaveCount(4);
    for (const id of ["pref", "pom", "a11y", "rem", "lock", "bak", "test", "rules"]) {
        await expect(page.locator(`details[data-sec="${id}"]`)).toBeAttached();
    }
    await page.locator('details[data-sec="pom"] summary').click();
    await expect(page.locator("#kd")).toBeVisible();
    for (const moved of ["cats", "tpl", "tod", "bud", "off", "hol", "coach", "sync"]) {
        await expect(page.locator(`details[data-sec="${moved}"]`)).toHaveCount(0);
    }
    expect(errors).toEqual([]);
});
