// Reflections lock: set a passphrase, lock, and unlock with it. Runs on localhost, a secure context, so encryption is available.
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

test("reflections can be locked with a passphrase and unlocked again", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("/");
    await page.locator('.bnav button[data-view="more"]').click();
    await page.locator('[data-view="set"]').first().click();
    await page.locator('details[data-sec="lock"] summary').click();

    await page.locator("#vp").fill("short");
    await page.locator("#vp2").fill("short");
    await page.locator("[data-von]").first().click();
    await expect(page.locator("#toast")).toContainText("at least 8 characters");

    await page.locator("#vp").fill("correct horse battery");
    await page.locator("#vp2").fill("correct horse battery");
    await page.locator("[data-von]").first().click();
    await expect(page.locator("#toast")).toContainText("locked with your passphrase");

    await page.locator("[data-vlock]").first().click();
    await page.locator("#vp").fill("wrong passphrase");
    await page.locator("[data-vunlock]").first().click();
    await expect(page.locator("#toast")).toContainText("not right");

    await page.locator("#vp").fill("correct horse battery");
    await page.locator("[data-vunlock]").first().click();
    await expect(page.locator("#toast")).toContainText("Unlocked");
    expect(errors).toEqual([]);
});
