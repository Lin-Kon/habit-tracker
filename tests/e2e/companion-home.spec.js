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
    await expect(page.getByText("Biscuit the dog", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Chat with Mira/i }).click();
    await page.locator("#cchatInput").fill("I want a quiet evening");
    await page.locator("#cchatForm button[type=submit]").click();
    await expect(page.locator("#cchatLog").getByText(/helps your mind unclench|low-power cozy evening|earn a soft evening/i)).toBeVisible();
    await page.getByRole("button", { name: "Close chat" }).click();
    await page.getByRole("button", { name: "Return to Today" }).click();
    await page.locator("[data-refl-new-toggle]").click();
    await page.locator("#period-reflection-form textarea[name=text]").fill("I kept going gently.");
    await page.locator("#period-reflection-form button[type=submit]").click();
    await expect(page.getByText("Reflection saved.")).toBeVisible();
    await page.getByRole("button", { name: "Create draft plan" }).click();
    await expect(page.getByText(/Latest draft:/)).toBeVisible();
});

test("Knowledge Bank supports create, edit, apply, delete confirmation, and plan approval", async ({ page }) => {
    await page.goto("/");
    await page.locator("[data-kb-new-toggle]").click();
    await page.locator("#knowledge-create-form input[name=title]").fill("Spaced repetition");
    await page.locator("#knowledge-create-form textarea[name=summary]").fill("Review before forgetting.");
    await page.locator("#knowledge-create-form button[type=submit]").click();
    await expect(page.getByText("Spaced repetition", { exact: true })).toBeVisible();

    await page.locator(".knowledge-item button[data-knowledge-edit]").first().click();
    await page.locator("#knowledge-edit-form textarea[name=notes]").fill("Use for core concepts.");
    await page.locator("#knowledge-edit-form input[name=tags]").fill("learning, memory");
    await page.locator("#knowledge-edit-form button[type=submit]").click();
    await expect(page.getByText("Idea updated.")).toBeVisible();

    await page.getByRole("button", { name: "Mark applied" }).first().click();
    await expect(page.locator(".knowledge-bank").getByText(/Applied /)).toBeVisible();

    await page.locator("[data-plan-new-toggle]").click();
    await page.locator("#period-plan-form input[name=title]").fill("Gentle study week");
    await page.locator("#period-plan-form button[type=submit]").click();
    await expect(page.getByText(/Latest draft: Gentle study week/)).toBeVisible();
    await page.getByRole("button", { name: "Approve draft" }).click();
    await expect(page.getByText(/Latest approved: Gentle study week/)).toBeVisible();

    page.once("dialog", dialog => dialog.dismiss());
    await page.getByRole("button", { name: "Delete" }).first().click();
    await expect(page.getByText("Spaced repetition", { exact: true })).toBeVisible();

    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "Delete" }).first().click();
    await expect(page.getByText("Idea deleted.")).toBeVisible();
});
