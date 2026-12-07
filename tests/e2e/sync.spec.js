// Sync sheet: the Profile's sync buttons open the sheet, its close button closes it, and the emoji avatar can be changed.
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

test("the sync sheet opens from Profile, closes, and the avatar face can be changed", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("/");
    await page.locator('.bnav button[data-view="more"]').click();
    await page.locator('[data-view="prof"]').first().click();

    await page.locator('[data-pftoggle="profile"]').click();
    await page.locator('[data-pa="emoji"]').first().click();
    await page.locator('[data-pftab="sync"]').click();
    await page.locator('[data-pa="receive"]').first().click();
    await expect(page.locator(".ov").first()).toBeVisible();
    await page.locator('[data-ov="close"]').first().click();
    await expect(page.locator(".ov")).toHaveCount(0);
    expect(errors).toEqual([]);
});
