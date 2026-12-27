// New habit: the form opens, a duplicate name is refused under the name field, and a habit is added.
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

test("a new habit can be added, and a duplicate name is refused under the name field", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("/");
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('[data-ptab="hab"]').click();
    await page.locator("[data-first-habit]").click();

    await page.locator("#upc-title").fill("Meditate");
    await page.locator('#upc-form button[type="submit"]').click();
    await expect(page.locator("#upc-err")).toContainText("already used");

    await page.locator("#upc-title").fill("Stretch");
    await page.locator("#upc-htype").selectOption("num");
    await expect(page.locator("#upc-numopts")).toBeVisible();
    await page.locator("#upc-unit").fill("minutes");
    await page.locator('#upc-form button[type="submit"]').click();
    await expect(page.locator("#view")).toContainText("Stretch");
    expect(errors).toEqual([]);
});
