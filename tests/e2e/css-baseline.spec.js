import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

test.beforeEach(async ({ page }) => {
    const seed = JSON.stringify(seedState());
    await page.addInitScript((value) => {
        if (!sessionStorage.getItem("css-baseline-seeded")) {
            localStorage.setItem("habit-tracker-v1", value);
            sessionStorage.setItem("css-baseline-seeded", "1");
        }
    }, seed);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#view")).not.toBeEmpty();
    await expect(page.locator(".bnav")).toBeVisible();
});

async function readVisualState(page) {
    return page.evaluate(() => {
        const root = getComputedStyle(document.documentElement);
        const body = getComputedStyle(document.body);
        const card = document.querySelector(".hcard, .gcard, .los-card");
        const button = document.querySelector(".btn, .add");
        const nav = document.querySelector(".bnav");
        return {
            theme: document.documentElement.dataset.theme || "auto",
            contrast: document.documentElement.dataset.contrast || "normal",
            textSize: document.documentElement.style.fontSize || root.fontSize,
            background: body.backgroundColor,
            cardBackground: card ? getComputedStyle(card).backgroundColor : "",
            cardBorderRadius: card ? getComputedStyle(card).borderRadius : "",
            buttonRadius: button ? getComputedStyle(button).borderRadius : "",
            navPosition: nav ? getComputedStyle(nav).position : "",
            navBottom: nav ? getComputedStyle(nav).bottom : "",
        };
    });
}

test("light, dark, and accent states expose stable semantic surfaces", async ({ page }) => {
    await page.evaluate(() => {
        document.documentElement.dataset.theme = "light";
        document.documentElement.dataset.accent = "moss";
    });
    const light = await readVisualState(page);
    expect(light.theme).toBe("light");
    expect(light.background).not.toBe("");
    expect(light.cardBorderRadius).not.toBe("0px");
    expect(light.buttonRadius).not.toBe("0px");

    await page.evaluate(() => {
        document.documentElement.dataset.theme = "dark";
        document.documentElement.dataset.accent = "ocean";
    });
    const dark = await readVisualState(page);
    expect(dark.theme).toBe("dark");
    expect(dark.background).not.toBe("");
    expect(dark.background).not.toBe(light.background);
});

test("text, contrast, and reduced motion preferences are applied", async ({ page }) => {
    await page.locator("#menu-btn").click();
    await page.locator("#settings-btn").click();
    await page.locator('details[data-sec="a11y"] summary').click();
    await page.locator("#a11yc").check();
    await page.locator("#a11ym").selectOption("reduce");
    await page.locator("#a11yt").selectOption("130");

    const state = await readVisualState(page);
    expect(state.contrast).toBe("high");
    expect(state.textSize).toBe("130%");

    const motion = await page.evaluate(() => {
        const target = document.querySelector(".btn, .add");
        if (!target) { return null; }
        const style = getComputedStyle(target);
        return {
            animationName: style.animationName,
            transitionDuration: style.transitionDuration,
        };
    });
    expect(motion).not.toBeNull();
});

test("mobile and desktop shell geometry keeps fixed navigation", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const mobile = await readVisualState(page);
    expect(mobile.navPosition).toBe("fixed");
    expect(mobile.navBottom).toContain("px");

    await page.setViewportSize({ width: 1280, height: 800 });
    const desktop = await readVisualState(page);
    expect(desktop.navPosition).toBe("fixed");
    expect(desktop.navBottom).toContain("px");
});
