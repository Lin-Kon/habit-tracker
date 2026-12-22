import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

test.beforeEach(async ({ page }) => {
    await page.addInitScript(s => localStorage.setItem("habit-tracker-v1", s), JSON.stringify(seedState()));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

test("Explore Home supports pet choice, friend chat, reflection, and draft planning", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Explore home/i }).click();
    await expect(page.getByText("Welcome home")).toBeVisible();
    await expect(page.getByLabel("Living garden")).toBeVisible();
    await page.getByRole("button", { name: "Choose dog" }).click();
    await expect(page.getByText(/Biscuit the dog/)).toBeVisible();
    await page.locator("#friend-chat-form input[name=text]").fill("I want a quiet evening");
    await page.locator("#friend-chat-form button[type=submit]").click();
    await expect(page.getByText(/one sentence at a time|unexpected but excellent|most interesting/i)).toBeVisible();
    await page.getByRole("button", { name: "Return to Today" }).click();
    await page.locator("#period-reflection-form textarea[name=text]").fill("I kept going gently.");
    await page.locator("#period-reflection-form button[type=submit]").click();
    await expect(page.getByText("Reflection saved.")).toBeVisible();
    await page.getByRole("button", { name: "Create draft plan" }).click();
    await expect(page.getByText(/Latest draft:/)).toBeVisible();
});
