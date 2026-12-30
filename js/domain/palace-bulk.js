/* palace-bulk.js: Bulk loci parsing, duplicate detection, batch operations,
   snapshot restore, and RFC 4180 CSV/TSV export for Memory Palace (MEM-001).
   Pure, browser-free domain module. */

function splitCsvLine(line, delimiter) {
    const cells = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') { cur += '"'; i += 1; }
            else { inQuotes = !inQuotes; }
        } else if (ch === delimiter && !inQuotes) {
            cells.push(cur.trim());
            cur = "";
        } else {
            cur += ch;
        }
    }
    cells.push(cur.trim());
    return cells;
}

function locusDupKey(anchor, fact) {
    return `${String(anchor || "").trim().toLowerCase()}||${String(fact || "").trim().toLowerCase()}`;
}

/**
 * Parse pasted or uploaded TSV, CSV, or Markdown pipe-delimited rows into `{ anchor, fact, cue }` entries,
 * detecting duplicates against `existingLoci` and within the same batch.
 */
export function parseBulkLociInput(rawText, { existingLoci = [] } = {}) {
    const text = String(rawText || "");
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const rows = [];
    const skipped = [];
    const duplicates = [];
    const existingMap = new Map();
    for (const loc of existingLoci || []) {
        if (loc && loc.anchor && loc.fact) {
            const k = locusDupKey(loc.anchor, loc.fact);
            if (!existingMap.has(k)) { existingMap.set(k, loc.id || true); }
        }
    }
    const seenInBatch = new Set();
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        if (/^\|?[\s:-]+(\|[\s:-]+)+\|?$/.test(line)) { continue; }
        let delimiter;
        if (line.includes("\t")) { delimiter = "\t"; }
        else if (line.includes("|")) {
            delimiter = "|";
            if (line.startsWith("|")) { line = line.slice(1); }
            if (line.endsWith("|")) { line = line.slice(0, -1); }
        } else if (line.includes(",")) {
            delimiter = ",";
        } else {
            skipped.push({ line: i + 1, raw: lines[i], reason: "No delimiter found (use Tab, |, or comma)" });
            continue;
        }
        const cols = splitCsvLine(line, delimiter);
        const anchor = (cols[0] || "").trim();
        const fact = (cols[1] || "").trim();
        const cue = (cols[2] || "").trim();
        if (rows.length === 0 && duplicates.length === 0 && /^anchor$/i.test(anchor) && /^fact/i.test(fact)) { continue; }
        if (!anchor || !fact) {
            skipped.push({ line: i + 1, raw: lines[i], reason: "Both Anchor and Fact are required" });
            continue;
        }
        const key = locusDupKey(anchor, fact);
        const existingId = existingMap.get(key) || null;
        const inBatch = seenInBatch.has(key);
        seenInBatch.add(key);
        if (existingId || inBatch) {
            duplicates.push({ anchor, fact, cue, line: i + 1, existingId: typeof existingId === "string" ? existingId : null, inBatch });
        }
        rows.push({ anchor, fact, cue });
    }
    return {
        rows,
        skipped,
        duplicates,
        newCount: Math.max(0, rows.length - duplicates.length),
        duplicateCount: duplicates.length,
    };
}

/**
 * Add multiple loci to a room in a single immutable update.
 * duplicateMode: "add" (insert all), "skip" (skip existing anchor+fact), or "update" (update cue on existing match).
 */
export function bulkAddLoci(palace, roomId, entries = [], { today = new Date().toISOString().slice(0, 10), duplicateMode = "add" } = {}) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    if (!Array.isArray(entries) || !entries.length) {
        return { ok: false, error: "No valid rows to import." };
    }
    const roomExists = palace.rooms.some(r => r.id === roomId);
    if (!roomExists) {
        return { ok: false, error: `Room not found: ${roomId}` };
    }
    const existingKeys = new Map();
    if (duplicateMode !== "add") {
        for (const r of palace.rooms) {
            for (const l of r.loci || []) {
                const k = locusDupKey(l.anchor, l.fact);
                if (!existingKeys.has(k)) { existingKeys.set(k, { roomId: r.id, locusId: l.id }); }
            }
        }
    }
    const stamp = Date.now();
    const created = [];
    const updates = new Map();
    let skippedCount = 0;
    const seenBatch = new Set();
    for (let i = 0; i < entries.length; i++) {
        const e = entries[i] || {};
        const anchor = String(e.anchor || "").trim();
        const fact = String(e.fact || "").trim();
        const cue = String(e.cue || "").trim();
        if (!anchor || !fact) { continue; }
        if (duplicateMode !== "add") {
            const k = locusDupKey(anchor, fact);
            const match = existingKeys.get(k);
            if (match) {
                if (duplicateMode === "update") {
                    updates.set(match.locusId, cue);
                } else {
                    skippedCount += 1;
                }
                continue;
            }
            if (seenBatch.has(k)) {
                skippedCount += 1;
                continue;
            }
            seenBatch.add(k);
        }
        created.push({
            id: e.id || `loc_${stamp}_${i}_${Math.random().toString(36).slice(2, 5)}`,
            anchor,
            cue,
            fact,
            knowledgeId: null,
            propId: null,
            x: null,
            y: null,
            intervalDays: 1,
            ease: 2.5,
            reps: 0,
            lapses: 0,
            suspended: false,
            nextReview: today,
            lastReview: null,
            attempts: 0,
        });
    }
    const updatedCount = updates.size;
    if (!created.length && !updatedCount) {
        return { ok: false, error: skippedCount ? `All ${skippedCount} rows were duplicates.` : "No valid rows with both Anchor and Fact." };
    }
    const rooms = palace.rooms.map(r => {
        let loci = (r.loci || []).map(l => updates.has(l.id) ? { ...l, cue: updates.get(l.id) } : l);
        if (r.id === roomId && created.length) { loci = [...loci, ...created]; }
        return { ...r, loci };
    });
    return { ok: true, count: created.length, updatedCount, skippedCount, loci: created, palace: { ...palace, rooms } };
}

/**
 * Move multiple loci (from any room in the same palace) into `targetRoomId`.
 */
export function moveLoci(palace, locusIds = [], targetRoomId) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    if (!palace.rooms.some(r => r.id === targetRoomId)) {
        return { ok: false, error: `Target zone not found: ${targetRoomId}` };
    }
    const idSet = new Set(locusIds);
    const moved = [];
    const stripped = palace.rooms.map(r => {
        const keep = [];
        for (const l of r.loci || []) {
            if (idSet.has(l.id)) { moved.push({ ...l, propId: null }); }
            else { keep.push(l); }
        }
        return { ...r, loci: keep };
    });
    if (!moved.length) {
        return { ok: false, error: "No matching stops found to move." };
    }
    const rooms = stripped.map(r => r.id === targetRoomId ? { ...r, loci: [...(r.loci || []), ...moved] } : r);
    return { ok: true, count: moved.length, palace: { ...palace, rooms } };
}

/**
 * Delete multiple loci across any room in a palace.
 */
export function deleteLociBulk(palace, locusIds = []) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    const idSet = new Set(locusIds);
    const removed = [];
    const rooms = palace.rooms.map(r => {
        const keep = [];
        for (const l of r.loci || []) {
            if (idSet.has(l.id)) { removed.push(l); }
            else { keep.push(l); }
        }
        return { ...r, loci: keep };
    });
    if (!removed.length) {
        return { ok: false, error: "No matching stops found to delete." };
    }
    return { ok: true, count: removed.length, removed, palace: { ...palace, rooms } };
}

/**
 * Suspend or resume multiple loci across a palace.
 */
export function setLociSuspended(palace, locusIds = [], suspended = true) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    const idSet = new Set(locusIds);
    let count = 0;
    const flag = Boolean(suspended);
    const rooms = palace.rooms.map(r => ({
        ...r,
        loci: (r.loci || []).map(l => {
            if (!idSet.has(l.id)) { return l; }
            count += 1;
            return { ...l, suspended: flag };
        }),
    }));
    if (!count) { return { ok: false, error: "No matching stops found." }; }
    return { ok: true, count, palace: { ...palace, rooms } };
}

/**
 * Reset SM-2 progress for multiple loci (useful before an exam).
 */
export function resetLociProgress(palace, locusIds = [], today = new Date().toISOString().slice(0, 10)) {
    if (!palace || !Array.isArray(palace.rooms)) {
        return { ok: false, error: "Valid palace is required." };
    }
    const idSet = new Set(locusIds);
    let count = 0;
    const rooms = palace.rooms.map(r => ({
        ...r,
        loci: (r.loci || []).map(l => {
            if (!idSet.has(l.id)) { return l; }
            count += 1;
            return { ...l, intervalDays: 1, ease: 2.5, reps: 0, lapses: 0, attempts: 0, lastReview: null, nextReview: today, suspended: false };
        }),
    }));
    if (!count) { return { ok: false, error: "No matching stops found." }; }
    return { ok: true, count, palace: { ...palace, rooms } };
}

/**
 * Restore a previously snapshotted locus (e.g. instant undo during Review).
 */
export function restoreLocus(palace, roomId, snapshot) {
    if (!palace || !Array.isArray(palace.rooms) || !snapshot || !snapshot.id) {
        return { ok: false, error: "Valid palace and locus snapshot are required." };
    }
    let restored = false;
    const rooms = palace.rooms.map(r => {
        if (r.id !== roomId) { return r; }
        return {
            ...r,
            loci: (r.loci || []).map(l => {
                if (l.id !== snapshot.id) { return l; }
                restored = true;
                return { ...snapshot };
            }),
        };
    });
    if (!restored) { return { ok: false, error: "Locus not found." }; }
    return { ok: true, locus: { ...snapshot }, palace: { ...palace, rooms } };
}

function escapeDelimitedCell(value, delimiter) {
    const str = String(value ?? "");
    if (delimiter === "\t") { return str.replace(/[\t\r\n]+/g, " "); }
    if (/[",\r\n]/.test(str)) { return `"${str.replace(/"/g, '""')}"`; }
    return str;
}

/**
 * Serialize loci rows into RFC 4180 CSV or TSV for Excel / Sheets / Anki round-tripping.
 */
export function exportLociDelimited(rows = [], format = "csv") {
    const delim = format === "tsv" ? "\t" : ",";
    const header = ["Anchor", "Fact", "Cue", "Zone", "Palace", "Status", "IntervalDays", "Ease", "Reps", "Lapses", "NextReview", "Suspended"];
    const lines = [header.join(delim)];
    for (const r of rows || []) {
        const cells = [
            r.anchor || "",
            r.fact || "",
            r.cue || "",
            r.roomName || "",
            r.palaceName || "",
            r.status || "",
            r.intervalDays ?? 1,
            Number(r.ease || 2.5).toFixed(2),
            r.reps ?? 0,
            r.lapses ?? 0,
            r.nextReview || "",
            r.suspended ? "yes" : "no",
        ].map(c => escapeDelimitedCell(c, delim));
        lines.push(cells.join(delim));
    }
    return lines.join("\n");
}
