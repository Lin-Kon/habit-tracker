// Habits: open the edit panel, archive and restore a habit, then delete it with two taps.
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

test("a habit can be edited, archived, restored and deleted", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("/");
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('[data-ptab="hab"]').click();

    // the archive, restore and delete controls live in the open edit panel
    await page.locator('[data-edit="m"]').first().click();
    await expect(page.locator(".edit").first()).toBeVisible();
    await page.locator('[data-arch="m"]').first().click();
    await page.getByRole("button", { name: /^Archived/ }).click();
    await expect(page.locator('[data-arch="m"]').first()).toContainText("Restore");
    await page.locator('[data-arch="m"]').first().click();
    await page.getByRole("button", { name: /^Active/ }).click();
    await expect(page.locator('[data-arch="m"]').first()).toContainText("Archive");

    // delete takes two taps: the first arms it
    await page.locator('[data-rm="m"]').first().click();
    await page.locator('[data-rm="m"]').first().click();
    await expect(page.locator("#view")).not.toContainText("Meditate");
    expect(errors).toEqual([]);
});
