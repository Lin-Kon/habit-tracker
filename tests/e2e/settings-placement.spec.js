// Settings placement: verify moved managers work on Habits, Calendar, Guide and Today, and Settings stays focused.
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

test("habit setup (categories, templates, times of day, budgets) works on the Habits tab", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    // print the exact filename, function name, and line number where the issue exists
    // page.on("pageerror", e => {
    //     console.error("PAGEERROR STACK:\n", e.stack);
    //     errors.push(String(e));
    // });
    await page.goto("/");
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('[data-ptab="hab"]').click();

    await page.locator("[data-habmanage]").click();
    await expect(page.locator(".hab-mgr")).toBeVisible();
    await page.locator("#cn").fill("Creative");
    await page.locator("#cfm button.add").click();
    // await expect(page.locator(".hab-mgr")).toContainText("Creative");
    await expect(page.locator('.hab-mgr input[data-cf="name"][value="Creative"]')).toBeVisible();

    await page.locator('[data-hmgtab="tpl"]').click();
    await expect(page.locator(".hab-mgr [data-tpl]").first()).toBeVisible();

    await page.locator('[data-hmgtab="tod"]').click();
    await expect(page.locator(".hab-mgr .prow").first()).toBeVisible();

    await page.locator('[data-hmgtab="bud"]').click();
    await expect(page.locator(".hab-mgr #prm")).toBeVisible();

    await page.locator("[data-habmanage]").click();
    await expect(page.locator(".hab-mgr")).toHaveCount(0);
    expect(errors).toEqual([]);
});

test("off days & holidays live on Calendar, coach settings on Guide, timers on Today, and Settings is grouped", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("/");

    // Today: Timer & Pomodoro settings
    await expect(page.locator('details[data-sec="pom"]')).toBeAttached();
    await page.locator('details[data-sec="pom"] summary').click();
    await expect(page.locator("#kd")).toBeVisible();

    // Plan -> Calendar: Off days & Holidays
    await page.locator('.bnav button[data-view="plan"]').click();
    await expect(page.locator('details[data-sec="off"]')).toBeAttached();
    await expect(page.locator('details[data-sec="hol"]')).toBeAttached();

    // More -> Guide: Coach & privacy settings
    await page.locator('.bnav button[data-view="more"]').click();
    await page.locator('[data-view="guide"]').first().click();
    await expect(page.locator('details[data-sec="coach"]')).toBeAttached();
    await page.locator('details[data-sec="coach"] summary').click();
    await page.locator("[data-coachtoggle]").click();
    await expect(page.locator('details[data-sec="coach"] .set-badge')).toHaveText("Paused");

    // More -> Settings: focused groups, moved sections removed
    await page.locator('.bnav button[data-view="more"]').click();
    await page.locator('[data-view="set"]').first().click();
    await expect(page.locator(".set-group")).toHaveCount(3);
    for (const id of ["pref", "a11y", "rem", "lock", "bak", "test", "rules"]) {
        await expect(page.locator(`details[data-sec="${id}"]`)).toBeAttached();
    }
    for (const moved of ["cats", "tpl", "tod", "bud", "off", "hol", "coach", "pom", "sync"]) {
        await expect(page.locator(`details[data-sec="${moved}"]`)).toHaveCount(0);
    }
    expect(errors).toEqual([]);
});
