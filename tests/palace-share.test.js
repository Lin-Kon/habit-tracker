import test from "node:test";
import assert from "node:assert/strict";
import { state } from "../js/domain/state.js";
import { addLocus, addRoom, addRoomProp, createPalace, PROP_BOUNDS, removeRoomProp, updatePalaceMeta, updateRoomProp } from "../js/domain/memory-palace.js";
import { buildPalacePack, buildShareCardText, importPalacePack, PALACE_PACK_FORMAT, parsePalacePack } from "../js/domain/palace-share.js";
import { dispatch } from "../js/application/dispatcher.js";
import { registerKnowledgeCommands } from "../js/application/knowledge-commands.js";

registerKnowledgeCommands();

test("createPalace supports nostalgia metadata and creator attribution", () => {
    const res = createPalace({
        name: "Grandma's Courtyard House",
        theme: "childhood",
        subtitle: "Mango tree veranda",
        era: "1990s",
        location: "Old Town",
        story: "Summers spent reading on the cool red floor.",
        visibility: "family",
        creatorName: "Amina",
        creatorHandle: "@amina",
    });
    assert.equal(res.ok, true);
    assert.equal(res.palace.theme, "childhood");
    assert.equal(res.palace.era, "1990s");
    assert.equal(res.palace.visibility, "family");
    assert.equal(res.palace.attribution.creatorName, "Amina");
    assert.equal(res.palace.attribution.creatorHandle, "@amina");
    assert.equal(res.palace.attribution.isSharedCopy, false);
});

test("buildPalacePack strips private knowledgeId and recall stats while keeping attribution", () => {
    const created = createPalace({
        id: "mp_orig_1",
        name: "Childhood Kitchen",
        theme: "kitchen",
        era: "1998",
        creatorName: "Rafiq",
        creatorHandle: "@rafiq",
    }).palace;
    const withRoom = addRoom(created, { id: "rm_1", name: "Stove Wall", color: "amber" }).palace;
    const withProp = addRoomProp(withRoom, "rm_1", { kind: "kettle", label: "Brass Kettle", x: 160, y: 98 }).palace;
    const withLocus = addLocus(withProp, "rm_1", {
        anchor: "Brass Kettle",
        cue: "Whistle on Sunday morning",
        fact: "Grandpa's cardamom tea recipe",
        knowledgeId: "kb_secret_99",
    }).palace;

    const exported = buildPalacePack(withLocus, { note: "For all my cousins" });
    assert.equal(exported.ok, true);
    assert.equal(exported.pack.format, PALACE_PACK_FORMAT);
    assert.equal(exported.pack.attribution.creatorName, "Rafiq");
    assert.equal(exported.pack.attribution.sourcePalaceId, "mp_orig_1");
    assert.equal(exported.pack.attribution.note, "For all my cousins");
    assert.equal(exported.pack.palace.rooms[0].props.length, 1);
    const locus = exported.pack.palace.rooms[0].loci[0];
    assert.equal("knowledgeId" in locus, false);
    assert.equal("reps" in locus, false);
});

test("importPalacePack generates fresh IDs and preserves original creator credit immutably", () => {
    const base = createPalace({
        id: "mp_orig_2",
        name: "River House",
        theme: "childhood",
        story: "Evening lanterns by the ghat.",
        creatorName: "Nadia",
        creatorHandle: "@nadia",
    }).palace;
    const r = addRoom(base, { name: "Veranda" }).palace;
    const p = addRoomProp(r, r.rooms[0].id, { kind: "radio", label: "Old Radio" }).palace;
    const l = addLocus(p, p.rooms[0].id, { anchor: "Old Radio", fact: "Played rain songs" }).palace;
    const { pack } = buildPalacePack(l);

    const imported = importPalacePack(JSON.stringify(pack), { today: "2026-12-25" });
    assert.equal(imported.ok, true);
    assert.notEqual(imported.palace.id, "mp_orig_2");
    assert.equal(imported.palace.attribution.isSharedCopy, true);
    assert.equal(imported.palace.attribution.creatorName, "Nadia");
    assert.equal(imported.palace.attribution.creatorHandle, "@nadia");
    assert.equal(imported.palace.rooms[0].props.length, 1);
    assert.equal(imported.palace.rooms[0].loci[0].reps, 0);

    // Attempting to overwrite creatorName on a shared copy must NOT erase original credit.
    const edited = updatePalaceMeta(imported.palace, {
        creatorName: "Someone Else",
        story: "Updated family note",
    });
    assert.equal(edited.ok, true);
    assert.equal(edited.palace.story, "Updated family note");
    assert.equal(edited.palace.attribution.creatorName, "Nadia");
});

test("parsePalacePack rejects invalid input and buildShareCardText credits creator", () => {
    assert.equal(parsePalacePack("").ok, false);
    assert.equal(parsePalacePack("{bad json").ok, false);
    assert.equal(parsePalacePack({ format: "wrong" }).ok, false);

    const palace = createPalace({
        name: "Blue Roof Home",
        era: "2002",
        location: "Sylhet",
        story: "Tea garden mornings.",
        creatorName: "Tariq",
        creatorHandle: "@tariq",
    }).palace;
    const text = buildShareCardText(palace);
    assert.match(text, /Tariq/);
    assert.match(text, /@tariq/);
    assert.match(text, /Blue Roof Home/);
    assert.match(text, /Life OS/);
});

test("palace/updateMeta, addProp, removeProp, and importPack commands work end-to-end", () => {
    state.memoryPalaces = [];
    const created = dispatch("palace/create", { name: "Test Home", theme: "home", creatorName: "Sam" });
    assert.equal(created.ok, true);
    const room = dispatch("palace/addRoom", { palaceId: created.palace.id, name: "Living Room" });
    assert.equal(room.ok, true);

    const prop = dispatch("palace/addProp", {
        palaceId: created.palace.id,
        roomId: room.room.id,
        kind: "piano",
        label: "Upright Piano",
    });
    assert.equal(prop.ok, true);
    assert.equal(state.memoryPalaces[0].rooms[0].props.length, 1);

    const meta = dispatch("palace/updateMeta", {
        palaceId: created.palace.id,
        era: "1995",
        visibility: "family",
    });
    assert.equal(meta.ok, true);
    assert.equal(state.memoryPalaces[0].era, "1995");

    const { pack } = buildPalacePack(state.memoryPalaces[0]);
    const imp = dispatch("palace/importPack", { rawPack: pack });
    assert.equal(imp.ok, true);
    assert.equal(state.memoryPalaces.length, 2);
    assert.equal(state.memoryPalaces[1].attribution.creatorName, "Sam");
    assert.equal(state.memoryPalaces[1].attribution.isSharedCopy, true);

    const rm = dispatch("palace/removeProp", {
        palaceId: created.palace.id,
        roomId: room.room.id,
        propId: prop.prop.id,
    });
    assert.equal(rm.ok, true);
    assert.equal(removeRoomProp(state.memoryPalaces[0], room.room.id, "missing").ok, false);
});

test("updateRoomProp and palace/updateProp reposition props with coordinate clamping", () => {
    state.memoryPalaces = [];
    const created = dispatch("palace/create", { name: "Studio", theme: "home" });
    assert.equal(created.ok, true);
    const room = dispatch("palace/addRoom", { palaceId: created.palace.id, name: "Corner" });
    assert.equal(room.ok, true);

    const added = dispatch("palace/addProp", {
        palaceId: created.palace.id,
        roomId: room.room.id,
        kind: "lamp",
        label: "Floor Lamp",
        x: 120,
        y: 100,
    });
    assert.equal(added.ok, true);

    const moved = dispatch("palace/updateProp", {
        palaceId: created.palace.id,
        roomId: room.room.id,
        propId: added.prop.id,
        x: 245.6,
        y: 130.2,
    });
    assert.equal(moved.ok, true);
    assert.equal(moved.prop.x, 246);
    assert.equal(moved.prop.y, 130);
    assert.equal(state.memoryPalaces[0].rooms[0].props[0].x, 246);
    assert.equal(state.memoryPalaces[0].rooms[0].props[0].y, 130);

    const clamped = updateRoomProp(state.memoryPalaces[0], room.room.id, added.prop.id, {
        x: 999,
        y: -50,
        label: "Reading Lamp",
    });
    assert.equal(clamped.ok, true);
    assert.equal(clamped.prop.x, PROP_BOUNDS.maxX);
    assert.equal(clamped.prop.y, PROP_BOUNDS.minY);
    assert.equal(clamped.prop.label, "Reading Lamp");

    assert.equal(updateRoomProp(state.memoryPalaces[0], room.room.id, "missing", { x: 100 }).ok, false);
    assert.equal(dispatch("palace/updateProp", {
        palaceId: "missing",
        roomId: room.room.id,
        propId: added.prop.id,
        x: 100,
        y: 100,
    }).ok, false);
});

test("buildPalacePack and importPalacePack preserve locus coordinates and remap propId", () => {
    const base = createPalace({ name: "Courtyard Study", theme: "home", creatorName: "Lina" }).palace;
    const withRoom = addRoom(base, { id: "rm_a", name: "Study" }).palace;
    const propRes = addRoomProp(withRoom, "rm_a", { id: "prop_old_1", kind: "skylight", label: "Skylight", x: 180, y: 80 });
    const withLocus = addLocus(propRes.palace, "rm_a", {
        anchor: "Skylight",
        fact: "North light for morning reading",
        propId: propRes.prop.id,
        x: 210,
        y: 112,
    }).palace;

    const { pack } = buildPalacePack(withLocus);
    const exportedLocus = pack.palace.rooms[0].loci[0];
    assert.equal(exportedLocus.propIndex, 0);
    assert.equal(exportedLocus.x, 210);
    assert.equal(exportedLocus.y, 112);

    const imported = importPalacePack(pack, { today: "2026-12-26" });
    assert.equal(imported.ok, true);
    const importedProp = imported.palace.rooms[0].props[0];
    const importedLocus = imported.palace.rooms[0].loci[0];
    assert.notEqual(importedProp.id, "prop_old_1");
    assert.equal(importedLocus.propId, importedProp.id);
    assert.equal(importedLocus.x, 210);
    assert.equal(importedLocus.y, 112);
});
