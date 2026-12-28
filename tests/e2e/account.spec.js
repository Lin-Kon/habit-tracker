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
        await expect(acctSec.locator(".set-badge")).toHaveText("Opted In (offline)");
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
        await expect(acctSec.locator(".set-badge")).toHaveText("Opted In (offline)");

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
        await expect(acctSec.locator(".set-badge")).toHaveText("Opted In (offline)");
        await expect(acctSec.locator("#acct-handle")).toBeVisible();

        const localHabitNamesAfterSignOut = await page.evaluate(async () => {
            const { state } = await import("/js/domain/state.js");
            return state.habits.map(h => h.name);
        });
        expect(localHabitNamesAfterSignOut).toContain("E2E Morning Run");
    });
});

test("per-habit visibility, public feed publishing without notes, and one-action template cloning (SOC-001 & SOC-002)", async ({ page }) => {
    await page.goto("/?view=hab");

    // Inject an in-memory cloud adapter with a shared publicFeed store and seed a habit with private notes
    await page.evaluate(async () => {
        const { registerCloudAdapter } = await import("/js/infrastructure/cloud-adapter.js");
        const { state } = await import("/js/domain/state.js");
        const { commit } = await import("/js/application/commit.js");

        let session = { userId: "u_e2e_pub", handle: "monirul" };
        const publishedItems = [
            {
                habitId: "h_community_1",
                authorHandle: "alex",
                name: "Evening Mobility Flow",
                cat: "health",
                type: "yes",
                color: "#2f9e6e",
                freq: { t: "daily" },
                cycles: 1,
                streak: 21,
                publishedAt: Date.now()
            }
        ];
        window.__publishedItems = publishedItems;

        registerCloudAdapter({
            id: "e2e-feed-memory",
            isConfigured: () => true,
            auth: {
                signUp: async ({ handle }) => ({ ok: true, userId: "u_e2e_pub", handle, session }),
                signIn: async ({ handle }) => ({ ok: true, userId: "u_e2e_pub", handle, session }),
                signOut: async () => ({ ok: true }),
                getSession: () => session,
                setSession: s => { session = s; }
            },
            encryptedBackup: {
                uploadSnapshot: async () => ({ ok: true }),
                downloadLatestSnapshot: async () => ({ ok: false })
            },
            publicFeed: {
                async publishHabit({ item }) {
                    const idx = publishedItems.findIndex(x => x.habitId === item.habitId);
                    if (idx >= 0) { publishedItems[idx] = item; }
                    else { publishedItems.push(item); }
                    return { ok: true };
                },
                async unpublishHabit({ habitId }) {
                    const idx = publishedItems.findIndex(x => x.habitId === habitId);
                    if (idx >= 0) { publishedItems.splice(idx, 1); }
                    return { ok: true };
                },
                async fetchFeed({ cat }) {
                    const items = cat ? publishedItems.filter(x => x.cat === cat) : [...publishedItems];
                    return { ok: true, items, cursor: null };
                },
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
        state.account.enabled = true;
        state.account.userId = "u_e2e_pub";
        state.account.handle = "monirul";
        state.habits.push({
            id: "h_e2e_pub",
            name: "Deep Work Sprint",
            cat: "study",
            type: "yes",
            color: "#3b82f6",
            created: today,
            cycles: 1,
            visibility: "private",
            done: {},
            skip: {},
            notes: { [today]: "Confidential vault reflection" }
        });
        commit();
    });

    // 1. Open the habit detail page, then open Edit from the ⋮ overflow menu
    await page.locator('[data-plan-detail="hab"][data-plan-item="h_e2e_pub"]').first().click();
    await page.locator("details.los-more-menu > summary").click();
    await page.locator('[data-edit="h_e2e_pub"]').click();
    await page.locator("summary", { hasText: "Links & visibility" }).click();
    const visSelect = page.locator('select[data-hvis="h_e2e_pub"]');
    await expect(visSelect).toHaveValue("private");

    await visSelect.selectOption("public");
    const pubBtn = page.locator('[data-hpub="h_e2e_pub"]');
    await expect(pubBtn).toBeVisible();
    await pubBtn.click();

    // Verify published item exists in the feed without private notes
    await expect.poll(async () => page.evaluate(() => window.__publishedItems.length)).toBe(2);
    const leakedNotes = await page.evaluate(() => {
        const item = window.__publishedItems.find(x => x.habitId === "h_e2e_pub");
        return JSON.stringify(item).includes("Confidential vault reflection") || item.notes !== undefined;
    });
    expect(leakedNotes).toBe(false);

    // 2. Navigate to Settings -> Community Habit Feed, filter by category, and clone a template
    await page.goto("/?view=set");

    // Re-inject the same in-memory adapter after page navigation
    await page.evaluate(async () => {
        const { registerCloudAdapter } = await import("/js/infrastructure/cloud-adapter.js");
        const { state } = await import("/js/domain/state.js");
        const { commit } = await import("/js/application/commit.js");

        const items = [
            {
                habitId: "h_community_1",
                authorHandle: "alex",
                name: "Evening Mobility Flow",
                cat: "health",
                type: "yes",
                color: "#2f9e6e",
                freq: { t: "daily" },
                cycles: 1,
                streak: 21,
                publishedAt: Date.now()
            },
            {
                habitId: "h_e2e_pub",
                authorHandle: "monirul",
                name: "Deep Work Sprint",
                cat: "study",
                type: "yes",
                color: "#3b82f6",
                freq: { t: "daily" },
                cycles: 1,
                streak: 0,
                publishedAt: Date.now()
            }
        ];

        registerCloudAdapter({
            id: "e2e-feed-memory",
            isConfigured: () => true,
            auth: {
                signUp: async () => ({ ok: true }),
                signIn: async () => ({ ok: true }),
                signOut: async () => ({ ok: true }),
                getSession: () => ({ userId: "u_e2e_pub", handle: "monirul" }),
                setSession: () => { }
            },
            encryptedBackup: {
                uploadSnapshot: async () => ({ ok: true }),
                downloadLatestSnapshot: async () => ({ ok: false })
            },
            publicFeed: {
                publishHabit: async () => ({ ok: true }),
                unpublishHabit: async () => ({ ok: true }),
                async fetchFeed({ cat }) {
                    return { ok: true, items: cat ? items.filter(x => x.cat === cat) : items, cursor: null };
                },
                reportItem: async () => ({ ok: true })
            },
            circles: {
                createInvite: async () => ({ ok: true }),
                acceptInvite: async () => ({ ok: true }),
                sendSuggestion: async () => ({ ok: true }),
                fetchCircleUpdates: async () => ({ ok: true, suggestions: [], checkIns: [] })
            }
        });

        state.account.enabled = true;
        state.account.userId = "u_e2e_pub";
        state.account.handle = "monirul";
        commit();
    });

    const feedCard = page.locator('details[data-sec="feed"]');
    await feedCard.locator("summary").click();
    await expect(feedCard).toBeVisible();

    // Filter feed to "health" category and refresh
    await feedCard.locator("#feed-cat").selectOption("health");
    await expect(feedCard).toContainText("Evening Mobility Flow");
    await expect(feedCard).not.toContainText("Deep Work Sprint");

    // Clone the community template into local private habits
    await feedCard.locator('[data-feed-clone="0"]').click();

    const clonedHabit = await page.evaluate(async () => {
        const { state } = await import("/js/domain/state.js");
        return state.habits.find(h => h.name === "Evening Mobility Flow");
    });
    expect(clonedHabit).toBeTruthy();
    expect(clonedHabit.visibility).toBe("private");
});

test("non-coercive guidance circles: starter invites, voluntary check-ins, and user-approved suggestions (SOC-003)", async ({ page }) => {
    await page.goto("/?view=set");

    await page.evaluate(async () => {
        const { registerCloudAdapter } = await import("/js/infrastructure/cloud-adapter.js");
        const { state } = await import("/js/domain/state.js");
        const { commit } = await import("/js/application/commit.js");

        let session = null;
        const checkIns = [];
        window.__testCircleCheckIns = checkIns;

        registerCloudAdapter({
            id: "e2e-circles",
            isConfigured: () => true,
            auth: {
                async signUp({ handle }) {
                    return { ok: true, userId: "u_e2e_circ", handle, session: { userId: "u_e2e_circ", handle } };
                },
                async signIn({ handle }) {
                    return { ok: true, userId: "u_e2e_circ", handle, session: { userId: "u_e2e_circ", handle } };
                },
                async signOut() {
                    return { ok: true };
                },
                getSession: () => session,
                setSession: s => { session = s; }
            },
            encryptedBackup: {
                uploadSnapshot: async () => ({ ok: true }),
                downloadLatestSnapshot: async () => ({ ok: false })
            },
            publicFeed: {
                publishHabit: async () => ({ ok: true }),
                unpublishHabit: async () => ({ ok: true }),
                fetchFeed: async () => ({ ok: true, items: [], cursor: null }),
                reportItem: async () => ({ ok: true })
            },
            circles: {
                async createInvite({ member }) {
                    return { ok: true, inviteCode: `INV_${member.id}` };
                },
                acceptInvite: async () => ({ ok: true }),
                async sendSuggestion(msg) {
                    checkIns.push(msg);
                    return { ok: true };
                },
                async fetchCircleUpdates() {
                    return {
                        ok: true,
                        suggestions: [
                            { id: "e2e_sug_1", fromName: "Cousin Tariq", fromHandle: "tariq", name: "10m Evening Stretch", cat: "health", type: "yes", note: "Helps sleep!" },
                            { id: "e2e_sug_2", fromName: "Cousin Tariq", fromHandle: "tariq", name: "5am Wakeup", cat: "health", type: "yes" }
                        ],
                        checkIns: []
                    };
                }
            }
        });

        const today = new Date().toISOString().slice(0, 10);
        state.habits.push({
            id: "h_circ_partner",
            name: "Partner Walk",
            cat: "health",
            type: "yes",
            color: "#2f9e6e",
            created: today,
            cycles: 1,
            visibility: "partners",
            done: {},
            skip: {},
            notes: {}
        });
        commit();
    });

    // Sign up for optional cloud account in Settings
    const acctSec = page.locator('details[data-sec="acct"]');
    await acctSec.locator("summary").click();
    await acctSec.locator('input[data-acct-optin="1"]').check();
    await acctSec.locator("#acct-handle").fill("monirul");
    await acctSec.locator("#acct-pass").fill("strongpass123");
    await acctSec.locator('[data-acct-signup="1"]').click();
    await expect(acctSec).toContainText("Signed in as @monirul");

    const circleCard = page.locator('details[data-sec="circles"]');
    await circleCard.locator("summary").click();
    await expect(circleCard).toBeVisible();

    // 1. Create a customizable starter invite for a family member
    await circleCard.locator('[data-circ-toggle-form="1"]').click();
    await circleCard.locator("#circ-name").fill("Cousin Tariq");
    await circleCard.locator("#circ-rel").selectOption("cousin");
    await circleCard.locator('input[name="notes"]').fill("Editable starter profile");
    await circleCard.locator('#circ-invite-form button[type="submit"]').click();
    await expect(circleCard).toContainText("Cousin Tariq");
    await expect(circleCard).toContainText("cousin");

    // 2. Share a voluntary check-in for the partners-visible habit
    await circleCard.locator("#circ-checkin-habit").selectOption("h_circ_partner");
    await circleCard.locator('[data-circ-checkin="1"]').click();
    const sharedCount = await page.evaluate(() => window.__testCircleCheckIns.length);
    expect(sharedCount).toBe(1);

    // 3. Refresh circle updates: suggestions appear as pending, never auto-added to habits
    await circleCard.locator('[data-circ-sync="1"]').click();
    await expect(circleCard).toContainText("10m Evening Stretch");
    await expect(circleCard).toContainText("5am Wakeup");

    const beforeApproval = await page.evaluate(async () => {
        const { state } = await import("/js/domain/state.js");
        return state.habits.map(h => h.name);
    });
    expect(beforeApproval).not.toContain("10m Evening Stretch");
    expect(beforeApproval).not.toContain("5am Wakeup");

    // 4. Accept first suggestion as private; decline second suggestion
    await circleCard.locator('[data-circ-sug="e2e_sug_1"][data-circ-dec="accept"]').click();
    await circleCard.locator('[data-circ-sug="e2e_sug_2"][data-circ-dec="decline"]').click();

    const afterApproval = await page.evaluate(async () => {
        const { state } = await import("/js/domain/state.js");
        return state.habits.map(h => ({ name: h.name, visibility: h.visibility }));
    });
    expect(afterApproval).toContainEqual({ name: "10m Evening Stretch", visibility: "private" });
    expect(afterApproval.map(h => h.name)).not.toContain("5am Wakeup");
});

test("community feed paginates with Load more and hides items after Report", async ({ page }) => {
    await page.goto("/?view=set");

    await page.evaluate(async () => {
        const { registerCloudAdapter } = await import("/js/infrastructure/cloud-adapter.js");
        const { dispatch } = await import("/js/application/dispatcher.js");

        window.__feedReports = [];
        const pages = {
            first: {
                items: [{ id: "feed_1", habitId: "feed_1", name: "Morning Stretch", cat: "health", authorHandle: "amina", streak: 5 }],
                cursor: "page_2"
            },
            page_2: {
                items: [{ id: "feed_2", habitId: "feed_2", name: "Evening Reading", cat: "study", authorHandle: "tariq", streak: 11 }],
                cursor: null
            }
        };

        registerCloudAdapter({
            id: "e2e-feed-pagination",
            isConfigured: () => true,
            auth: {
                signUp: async ({ handle }) => ({ ok: true, userId: "u_e2e", handle, session: { userId: "u_e2e", handle } }),
                signIn: async ({ handle }) => ({ ok: true, userId: "u_e2e", handle, session: { userId: "u_e2e", handle } }),
                signOut: async () => ({ ok: true }),
                getSession: () => null,
                setSession: () => { }
            },
            encryptedBackup: {
                uploadSnapshot: async () => ({ ok: true }),
                downloadLatestSnapshot: async () => ({ ok: false })
            },
            publicFeed: {
                publishHabit: async () => ({ ok: true }),
                unpublishHabit: async () => ({ ok: true }),
                async fetchFeed({ cursor }) {
                    const page = pages[cursor || "first"] || { items: [], cursor: null };
                    return { ok: true, items: page.items, cursor: page.cursor };
                },
                async reportItem(payload) {
                    window.__feedReports.push(payload);
                    return { ok: true };
                }
            },
            circles: {
                createInvite: async () => ({ ok: true }),
                acceptInvite: async () => ({ ok: true }),
                sendSuggestion: async () => ({ ok: true }),
                fetchCircleUpdates: async () => ({ ok: true, suggestions: [], checkIns: [] })
            }
        });

        await dispatch("account/signUp", { handle: "john", password: "password123" }).result;
        const { render } = await import("/js/ui/kit/ui-kit.js");
        render();
    });

    const feedSection = page.locator('details[data-sec="feed"]');
    await feedSection.locator("summary").click();
    await expect(feedSection).toBeVisible();

    await feedSection.locator("[data-feed-refresh]").click();
    await expect(feedSection).toContainText("Morning Stretch");
    await expect(feedSection).not.toContainText("Evening Reading");

    const loadMoreBtn = feedSection.locator("[data-feed-more]");
    await expect(loadMoreBtn).toBeVisible();
    await loadMoreBtn.click();

    await expect(feedSection).toContainText("Evening Reading");
    await expect(loadMoreBtn).toHaveCount(0);

    await feedSection.locator('[data-feed-report="0"]').click();
    await expect(feedSection).not.toContainText("Morning Stretch");
    await expect(feedSection).toContainText("Evening Reading");

    const reports = await page.evaluate(() => window.__feedReports);
    expect(reports).toEqual([{ userId: "u_e2e", itemId: "feed_1", reason: "user_flag" }]);
});
