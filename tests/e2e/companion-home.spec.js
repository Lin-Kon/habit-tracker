import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

async function seedAndOpen(page, state = seedState()) {
    await page.addInitScript(s => localStorage.setItem("habit-tracker-v1", s), JSON.stringify(state));
    await page.goto("/");
}

test.beforeEach(async ({ page }) => {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

test("Explore Home supports pet choice, friend chat, reflection, and draft planning", async ({ page }) => {
    await seedAndOpen(page);
    await page.locator(".home-utils-more > summary").click();
    await page.locator("[data-explore-open]").click();
    await expect(page.getByText("Welcome home")).toBeVisible();
    await expect(page.getByLabel("Living garden")).toBeVisible();
    const feedBtn = page.locator('section[aria-label="My pets"] button[data-pet-care="feed"]');
    for (let i = 0; i < 3; i++) {
        await feedBtn.click();
    }
    const unlockDogBtn = page.locator('button[data-pet-unlock="dog"]');
    await expect(unlockDogBtn).toHaveClass(/is-ready/);
    await unlockDogBtn.click();
    await expect(page.getByText("Biscuit the dog", { exact: true })).toBeVisible();
    await page.locator('button[data-friend-open-chat="mira"]').click();
    await page.locator("#cchatInput").fill("I want a quiet evening");
    await page.locator("#cchatForm button[type=submit]").click();
    await expect(page.locator("#cchatLog").getByText(/helps your mind unclench|low-power cozy evening|earn a soft evening/i)).toBeVisible();
    await page.getByRole("button", { name: "Close chat" }).click();
    await page.getByRole("button", { name: "Return to Today" }).click();
    await page.locator('[data-sec="home-reflect"] > summary').click();
    await page.locator("[data-refl-new-toggle]").click();
    await page.locator("#period-reflection-form textarea[name=text]").fill("I kept going gently.");
    await page.locator("#period-reflection-form button[type=submit]").click();
    await expect(page.getByText("Reflection saved.")).toBeVisible();
    await page.getByRole("button", { name: "Create draft plan" }).click();
    await expect(page.getByText(/Latest draft:/)).toBeVisible();
});

test("Knowledge Bank supports create, edit, apply, delete confirmation, and plan approval", async ({ page }) => {
    await seedAndOpen(page);
    await page.locator('[data-sec="home-brain"] > summary').click();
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

    await page.locator('[data-sec="home-reflect"] > summary').click();
    await page.locator("[data-plan-new-toggle]").click();
    await page.locator("#period-plan-form input[name=title]").fill("Gentle study week");
    await page.locator("#period-plan-form button[type=submit]").click();
    await expect(page.getByText(/Latest draft: Gentle study week/)).toBeVisible();
    await page.getByRole("button", { name: "Approve draft" }).click();
    await expect(page.getByText(/Latest approved: Gentle study week/)).toBeVisible();
    const focusBanner = page.locator('[aria-label="Active plan focus"]');
    await expect(focusBanner).toBeVisible();
    await expect(focusBanner).toContainText("Gentle study week");
    await expect(focusBanner).toContainText("Approved");

    // In-app confirmDialog: cancel keeps the idea
    await page.getByRole("button", { name: "Delete" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Spaced repetition", { exact: true })).toBeVisible();

    // In-app confirmDialog: confirm deletes the idea
    await page.getByRole("button", { name: "Delete" }).first().click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("Idea deleted.")).toBeVisible();
});

test("Knowledge Bank search/filter and Show all toggle browse past 5 ideas", async ({ page }) => {
    const base = seedState();
    base.knowledgeBank = Array.from({ length: 7 }, (_, i) => ({
        id: `kb_${i + 1}`,
        title: i === 0 ? "Deep work ritual" : `Idea ${i + 1}`,
        summary: i === 0 ? "Protect 90-minute focus blocks." : `Summary for idea ${i + 1}.`,
        tags: i === 0 ? ["focus"] : ["general"],
        createdAt: new Date(Date.now() - (7 - i) * 60_000).toISOString(),
    }));
    await seedAndOpen(page, base);

    await page.locator('[data-sec="home-brain"] > summary').click();
    const kb = page.locator(".knowledge-bank");
    await expect(kb.locator(".knowledge-item")).toHaveCount(5);
    await expect(kb).not.toContainText("Deep work ritual");

    await kb.locator("[data-kb-show-all]").click();
    await expect(kb.locator(".knowledge-item")).toHaveCount(7);
    await expect(kb).toContainText("Deep work ritual");

    await kb.locator("[data-kb-show-all]").click();
    await expect(kb.locator(".knowledge-item")).toHaveCount(5);

    // Search re-renders #view on input; re-read input via locator each time
    await kb.locator("#kb-search-input").fill("deep work");
    await expect(kb.locator(".knowledge-item")).toHaveCount(1);
    await expect(kb).toContainText("Deep work ritual");

    await kb.locator("#kb-search-input").fill("no-such-idea-xyz");
    await expect(kb.locator(".knowledge-item")).toHaveCount(0);
    await expect(kb).toContainText("No matching ideas.");

    await kb.locator("[data-kb-search-clear]").click();
    await expect(kb.locator(".knowledge-item")).toHaveCount(5);
});

test("Today renders tasks on a habit-free day alongside the empty hero", async ({ page }) => {
    const base = seedState();
    base.habits = [];
    base.tasks = [
        { id: "t_free_1", title: "Organize desk drawer", status: "open", priority: "normal", estMinutes: 15, subtasks: [] },
    ];
    await seedAndOpen(page, base);

    await expect(page.locator("#today-empty-title")).toContainText("Start with one small habit");
    const tasks = page.locator(".today-tasks");
    await expect(tasks).toBeVisible();
    await expect(tasks).toContainText("Organize desk drawer");

    await page.locator('[data-task-complete="t_free_1"]').click();
    await expect(tasks).not.toContainText("Organize desk drawer");
});
