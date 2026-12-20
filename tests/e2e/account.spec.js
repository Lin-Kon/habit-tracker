import { expect, test } from "@playwright/test";

test.describe("Optional Cloud Account & Encrypted Backup (ADR 0005 Phase 1 & 2)", () => {
    test("anonymous offline mode works with zero login walls and granular slice controls", async ({ page }) => {
        await page.goto("/?view=set");

        const acctSec = page.locator('details[data-sec="acct"]');
        await acctSec.locator("summary").click();
        await expect(acctSec.locator(".set-badge")).toHaveText("Offline Root");

        const optIn = acctSec.locator('input[data-acct-optin="1"]');
        await expect(optIn).not.toBeChecked();

        await optIn.check();
        await expect(acctSec.locator(".set-badge")).toHaveText("Opted In");
        await expect(acctSec.locator("#acct-handle")).toBeVisible();

        const goalsSlice = acctSec.locator('input[data-acct-slice="goals"]');
        await expect(goalsSlice).not.toBeChecked();
        await goalsSlice.check();
        await expect(goalsSlice).toBeChecked();
    });

    test("sign-up, encrypted cloud backup upload/restore, and sign-out preserve local habits", async ({ page }) => {
        await page.goto("/?view=set");

        // Inject an in-memory cloud adapter and seed a local habit
        await page.evaluate(async () => {
            const { registerCloudAdapter } = await import("/js/infrastructure/cloud-adapter.js");
            const { state } = await import("/js/domain/state.js");
            const { commit } = await import("/js/application/commit.js");

            let session = null;
            const snapshots = new Map();
            window.__testSnapshots = snapshots;

            registerCloudAdapter({
                id: "e2e-memory",
                isConfigured: () => true,
                auth: {
                    async signUp({ handle }) {
                        return { ok: true, userId: "u_e2e_1", handle, session: { userId: "u_e2e_1", handle } };
                    },
                    async signIn({ handle }) {
                        return { ok: true, userId: "u_e2e_1", handle, session: { userId: "u_e2e_1", handle } };
                    },
                    async signOut() {
                        return { ok: true };
                    },
                    getSession: () => session,
                    setSession: s => { session = s; }
                },
                encryptedBackup: {
                    async uploadSnapshot({ userId, envelope }) {
                        snapshots.set(userId, envelope);
                        return { ok: true };
                    },
                    async downloadLatestSnapshot({ userId }) {
                        const envelope = snapshots.get(userId);
                        return envelope ? { ok: true, envelope } : { ok: false, error: "No snapshot found" };
                    }
                },
                publicFeed: {
                    publishHabit: async () => ({ ok: true }),
                    unpublishHabit: async () => ({ ok: true }),
                    fetchFeed: async () => ({ ok: true, items: [], cursor: null }),
                    reportItem: async () => ({ ok: true })
                },
                circles: {
                    createInvite: async () => ({ ok: true }),
                    acceptInvite: async () => ({ ok: true }),
                    sendSuggestion: async () => ({ ok: true }),
                    fetchCircleUpdates: async () => ({ ok: true, suggestions: [], checkIns: [] })
                }
            });

            const today = new Date().toISOString().slice(0, 10);
            state.habits.push({
                id: "h_e2e_1",
                name: "E2E Morning Run",
                cat: "health",
                type: "yes",
                color: "#2f9e6e",
                created: today,
                cycles: 1,
                // freq: { t: "daily" },
                // start: today,
                done: {},
                skip: {},
                notes: {},
                // ent: {}
            });
            commit();
        });

        const acctSec = page.locator('details[data-sec="acct"]');
        await acctSec.locator("summary").click();
        await acctSec.locator('input[data-acct-optin="1"]').check();
        await expect(acctSec.locator(".set-badge")).toHaveText("Opted In");

        // Re-open section if render() collapsed <details>
        if (!(await acctSec.locator("#acct-handle").isVisible())) {
            await acctSec.locator("summary").click();
        }

        // Sign up for an optional cloud account
        await acctSec.locator("#acct-handle").fill("monirul");
        await acctSec.locator("#acct-pass").fill("strongpass123");
        await acctSec.locator('[data-acct-signup="1"]').click();

        await expect(acctSec).toContainText("Signed in as @monirul");

        // Enable end-to-end encrypted cloud backup and upload snapshot
        const backupToggle = acctSec.locator('input[data-acct-backup="1"]');
        await backupToggle.check();

        await acctSec.locator("#acct-bak-pass").fill("vault-backup-pass-99");
        await acctSec.locator('[data-acct-backup-now="1"]').click();

        await expect(acctSec).not.toContainText("Last encrypted sync: Never");

        // Verify stored cloud envelope is ciphertext (no plaintext habit name leaked)
        const rawEnvelope = await page.evaluate(() => JSON.stringify(window.__testSnapshots.get("u_e2e_1")));
        expect(rawEnvelope).toBeTruthy();
        expect(rawEnvelope).not.toContain("E2E Morning Run");

        // Clear local habits in memory, then restore from encrypted cloud snapshot
        await page.evaluate(async () => {
            const { state } = await import("/js/domain/state.js");
            state.habits = [];
        });

        await acctSec.locator("#acct-bak-pass").fill("vault-backup-pass-99");
        await acctSec.locator('[data-acct-restore-now="1"]').click();

        await expect.poll(async () => page.evaluate(async () => {
            const { state } = await import("/js/domain/state.js");
            return state.habits.map(h => h.name);
        })).toContain("E2E Morning Run");

        // Sign out and confirm local habit remains on device
        await acctSec.locator('[data-acct-signout="1"]').click();
        await expect(acctSec.locator(".set-badge")).toHaveText("Opted In");
        await expect(acctSec.locator("#acct-handle")).toBeVisible();

        const localHabitNamesAfterSignOut = await page.evaluate(async () => {
            const { state } = await import("/js/domain/state.js");
            return state.habits.map(h => h.name);
        });
        expect(localHabitNamesAfterSignOut).toContain("E2E Morning Run");
    });
});
