import { test } from "node:test";
import assert from "node:assert/strict";
import { orchestrateStartup } from "#application/start.js";

test("orchestrateStartup registers infra before booting and initializing plugins", () => {
    const order = [];
    const res = orchestrateStartup({
        infra: { store: { marker: "s" } },
        boot: () => order.push("boot"),
        initPlugins: () => order.push("plugins"),
    });
    assert.deepEqual(res, {
        infraRegistered: true,
        booted: true,
        pluginsInitialized: true,
    });
    assert.deepEqual(order, ["boot", "plugins"]);
});

test("orchestrateStartup handles missing optional hooks safely", () => {
    const res = orchestrateStartup();
    assert.deepEqual(res, {
        infraRegistered: false,
        booted: false,
        pluginsInitialized: false,
    });
});
