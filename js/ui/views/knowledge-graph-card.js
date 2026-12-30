import { state, getViewState } from "#domain/state.js";
import { selectGoals } from "#domain/selectors.js";
import { buildKnowledgeGraph } from "#domain/knowledge-graph.js";
import { buildKnowledgeFocusProfile } from "#domain/knowledge-focus.js";
import { buildMindActionOverview } from "#domain/mind-action-alignment.js";
import { buildTopicPack } from "#domain/knowledge-export.js";
import { ds } from "#domain/dates.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { navigateTo } from "#ui/kit/nav.js";
import { toast } from "#ui/kit/toast.js";

/* knowledge-graph-card.js: Lightweight zero-dependency inline SVG connected graph,
   topic cluster overview, inspectable Focus Profile, and Topic Pack JSON export/import. */

const NODE_COLORS = {
    topic: "var(--indigo)",
    goal: "var(--amber)",
    room: "var(--emerald)",
    link: "var(--pink)",
    idea: "var(--moss)",
    thought: "var(--moss)",
    belief: "var(--indigo)",
    question: "var(--amber)",
    allegory: "var(--pink)",
    advice: "var(--emerald)",
    theory: "var(--indigo)",
    quote: "var(--moss)",
    argument: "var(--amber)",
};

const graphUi = () => getViewState("knowledgeGraph", { topicFilter: "", palaceFilter: "", showImport: false, showFocusDetails: false });

function computeRadialLayout(nodes, width = 360, height = 240) {
    const cx = width / 2;
    const cy = height / 2;
    const positions = new Map();
    if (!nodes.length) { return positions; }

    const inner = nodes.filter(n => n.type === "topic" || n.type === "goal");
    const outer = nodes.filter(n => n.type !== "topic" && n.type !== "goal");

    const placeRing = (list, rx, ry, offset = -Math.PI / 2) => {
        if (!list.length) { return; }
        list.forEach((node, idx) => {
            const angle = offset + (2 * Math.PI * idx) / list.length;
            positions.set(node.id, {
                x: Math.round(cx + Math.cos(angle) * rx),
                y: Math.round(cy + Math.sin(angle) * ry),
            });
        });
    };

    if (inner.length === 1 && outer.length > 0) {
        positions.set(inner[0].id, { x: cx, y: cy });
        placeRing(outer, 128, 86);
    } else if (!inner.length) {
        placeRing(outer, 118, 80);
    } else {
        placeRing(inner, 62, 42);
        placeRing(outer, 134, 90, -Math.PI / 3);
    }
    return positions;
}

function truncateLabel(label, max = 16) {
    const text = String(label || "").trim();
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function downloadJsonFile(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const BALANCE_LABELS = {
    aligned: "Aligned",
    thinking_heavy: "Thinking ahead",
    acting_heavy: "Acting ahead",
    resting: "Resting",
};

function graphPalaceFilter(palaces, activePalaceId) {
    if (!palaces.length) { return ""; }
    return html`
      <label class="kg-palace-filter">
        <span class="sr-only">Filter Connected Brain by palace</span>
        <select class="kg-palace-sel" data-kg-palace aria-label="Filter Connected Brain by palace">
          <option value=""${!activePalaceId ? " selected" : ""}>All palaces</option>
          ${palaces.map(p => html`<option value="${p.id}"${activePalaceId === p.id ? " selected" : ""}>${p.name}</option>`)}
        </select>
      </label>`;
}

function graphHeader(stats, { palaces = [], activePalaceId = "" } = {}) {
    const stages = stats.stageCounts;
    return html`
      <div class="mp-head">
        <div>
          <h3>Connected Brain</h3>
          <p class="muted">${stats.totalNodes} nodes · ${stats.totalEdges} links across ideas, goals, and rooms</p>
        </div>
        <div class="los-stats-row">
          ${graphPalaceFilter(palaces, activePalaceId)}
          <span class="los-badge">Inbox: <b>${stages.inbox}</b></span>
          <span class="los-badge">Memorizing: <b>${stages.memorizing}</b></span>
          <span class="los-badge">Mastered: <b>${stages.mastered}</b></span>
          <span class="los-badge los-badge-active">Proven: <b>${stages.proven}</b></span>
        </div>
      </div>`;
}

function graphTopicPills(topicClusters, activeTopic, totalItems) {
    if (!topicClusters.length) { return ""; }
    return html`
      <div class="row wrap kg-topics">
        <button type="button" class="nb${!activeTopic ? " primary" : ""}" data-kg-topic="">All (${totalItems})</button>
        ${topicClusters.slice(0, 8).map(cluster => html`
        <button type="button" class="nb${activeTopic === cluster.tag ? " primary" : ""}" data-kg-topic="${cluster.tag}">${cluster.tag} (${cluster.count})</button>`)}
      </div>`;
}

const MAX_GRAPH_NODES = 18;

function capGraph(nodes, edges) {
    if (nodes.length <= MAX_GRAPH_NODES) {
        return { nodes, edges, truncated: false };
    }
    const kept = [...nodes]
        .sort((a, b) => (b.weight || 1) - (a.weight || 1))
        .slice(0, MAX_GRAPH_NODES);
    const keptIds = new Set(kept.map(n => n.id));
    return {
        nodes: kept,
        edges: edges.filter(e => keptIds.has(e.source) && keptIds.has(e.target)),
        truncated: true,
    };
}

function graphSvg(nodes, edges) {
    const width = 360;
    const height = 240;
    const positions = computeRadialLayout(nodes, width, height);
    return html`
      <svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Connected knowledge graph">
        ${edges.map(edge => {
            const from = positions.get(edge.source);
            const to = positions.get(edge.target);
            if (!from || !to) { return ""; }
            const dash = edge.kind === "palace" ? "4 3" : (edge.kind === "goal" ? "2 2" : "");
            return html`<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="var(--line)" stroke-width="1.5"${dash ? ` stroke-dasharray="${dash}"` : ""} />`;
        })}
        ${nodes.map(node => {
            const pos = positions.get(node.id);
            if (!pos) { return ""; }
            const fill = NODE_COLORS[node.type] || "var(--indigo)";
            const radius = Math.min(18, Math.max(7, Math.round(7 + Math.sqrt(node.weight || 1) * 2.5)));
            return html`
        <g class="kg-node-btn" role="button" tabindex="0" aria-label="Open ${node.type} ${node.label}" data-kg-node-type="${node.type}" data-kg-node-id="${node.id}" data-kg-node-label="${node.label}">
          <circle cx="${pos.x}" cy="${pos.y}" r="${radius}" fill="${fill}" opacity="0.88" />
          <text x="${pos.x}" y="${pos.y + radius + 11}" text-anchor="middle" font-size="9" fill="var(--ink)">${truncateLabel(node.label)}</text>
        </g>`;
        })}
      </svg>`;
}

function graphEdgeLegend(truncated, totalNodes) {
    return html`
      <div class="row wrap kg-legend">
        <small class="meta">Edges: <b>—</b> tag / related · <b>···</b> goal · <b>- -</b> palace</small>
        ${truncated ? html`<small class="meta">Showing top ${MAX_GRAPH_NODES} of ${totalNodes} nodes — filter by topic to focus</small>` : ""}
      </div>`;
}

function topicPackImportForm(showImport) {
    if (!showImport) { return ""; }
    return html`
      <form id="kg-import-form" class="reflection-form kg-import-form">
        <textarea name="rawPack" rows="3" placeholder="Paste Topic Pack JSON…" aria-label="Topic Pack JSON" required></textarea>
        <div class="row wrap kg-focus-bar-empty">
          <button type="submit" class="nb primary">Import</button>
          <button type="button" class="nb" data-kg-import-toggle>Cancel</button>
        </div>
      </form>`;
}

function focusDetailsPanel(focus, showFocusDetails) {
    if (!showFocusDetails) { return ""; }
    return html`
      <div class="knowledge-recall" aria-label="Focus profile details">
        ${focus.topThemes.length ? html`
        <div class="row wrap kb-check-row">
          <small class="meta">Themes:</small>
          ${focus.topThemes.map(t => html`
          <span class="los-badge"><b>${t.tag}</b> · ${t.count} saved${t.applied ? ` · ${t.applied} applied` : ""}</span>`)}
        </div>` : ""}
        ${focus.preferredPlatforms.length ? html`
        <div class="row wrap kb-check-row">
          <small class="meta">Platforms:</small>
          ${focus.preferredPlatforms.map(p => html`
          <span class="los-badge"><b>${p.platform}</b> · ${p.saved} saved${p.applied ? ` · ${p.applied} applied` : ""}</span>`)}
        </div>` : ""}
        ${focus.unanchoredGoalIdeas.length ? html`
        <div class="row wrap kb-check-row">
          <small class="meta">Unanchored goal ideas:</small>
          ${focus.unanchoredGoalIdeas.map(item => html`
          <button type="button" class="nb" data-kg-focus-idea="${item.id}">${item.title}</button>`)}
        </div>` : ""}
        ${focus.masteredUnusedIdeas.length ? html`
        <div class="row wrap kb-check-row">
          <small class="meta">Mastered, not yet applied:</small>
          ${focus.masteredUnusedIdeas.map(item => html`
          <button type="button" class="nb" data-kg-focus-idea="${item.id}">${item.title}</button>`)}
        </div>` : ""}
        <small class="meta">${focus.inspectableNote}</small>
      </div>`;
}

function graphFocusBar({ focus, mindAction, activeTopic, shareableCount, showImport, showFocusDetails }) {
    const activePct = Math.round((focus.buildVsCollectRatio || 0) * 100);
    const actionPct = Math.round((mindAction.limbs.actionRate || 0) * 100);
    const balanceLabel = BALANCE_LABELS[mindAction.balance] || "Balanced";
    const exportLabel = activeTopic ? `Export "${activeTopic}" pack` : `Export Topic Pack (${shareableCount})`;
    return html`
      <div class="row wrap kg-focus-bar">
        <span class="los-badge${mindAction.balance === "aligned" ? " los-badge-active" : ""}">Brain ↔ Limbs: <b>${balanceLabel}</b></span>
        <span class="los-badge">Active use: <b>${activePct}%</b></span>
        <span class="los-badge">Action rate: <b>${actionPct}%</b></span>
        ${focus.topThemes.slice(0, 3).map(t => html`
        <span class="los-badge">Focus: <b>${t.tag}</b></span>`)}
        ${focus.unanchoredGoalIdeas.length ? html`
        <button type="button" class="los-badge los-badge-warn" data-kg-focus-idea="${focus.unanchoredGoalIdeas[0].id}" title="Open unanchored goal idea">${focus.unanchoredGoalIdeas.length} goal idea${focus.unanchoredGoalIdeas.length > 1 ? "s" : ""} unanchored</button>` : ""}
        ${focus.masteredUnusedIdeas.length ? html`
        <button type="button" class="los-badge los-badge-warn" data-kg-focus-idea="${focus.masteredUnusedIdeas[0].id}" title="Open mastered unused idea">${focus.masteredUnusedIdeas.length} mastered unused</button>` : ""}
        <button type="button" class="nb" data-kg-focus-toggle aria-pressed="${String(Boolean(showFocusDetails))}">${showFocusDetails ? "Hide focus" : "Focus details"}</button>
        <button type="button" class="nb" data-kg-export-pack>${exportLabel}</button>
        <button type="button" class="nb" data-kg-import-toggle>${showImport ? "Close Import" : "Import Topic Pack"}</button>
      </div>
      <div class="los-bar" aria-label="Action rate progress">
        <div class="los-bar-fill" style="width:${actionPct}%"></div>
      </div>`;
}

export function knowledgeGraphCard() {
    const vs = graphUi();
    const knowledgeBank = state.knowledgeBank || [];
    const goals = selectGoals(state);
    const memoryPalaces = state.memoryPalaces || [];
    const activePalace = vs.palaceFilter ? memoryPalaces.find(p => p.id === vs.palaceFilter) : null;
    const palaceFilter = activePalace ? activePalace.id : "";
    const graph = buildKnowledgeGraph({ knowledgeBank, goals, memoryPalaces, topicFilter: vs.topicFilter, palaceFilter });
    const mindAction = buildMindActionOverview({
        knowledgeBank,
        memoryPalaces,
        goals,
        habits: state.habits || [],
        tasks: state.tasks || [],
        promises: state.promises || [],
        dateKey: ds(new Date()),
    });

    if (!graph.stats.totalItems) {
        const emptyMsg = activePalace
            ? `No Knowledge Bank ideas are linked to ${activePalace.name} yet.`
            : "Save an idea or paste a web link in your Knowledge Bank to grow your Connected Brain graph.";
        return html`
    <div class="los-card" aria-label="Knowledge Graph Overview">
      ${graphHeader(graph.stats, { palaces: memoryPalaces, activePalaceId: palaceFilter })}
      <p class="muted">${emptyMsg}</p>
      <div class="row wrap kg-focus-bar kg-focus-bar-empty">
        ${activePalace ? html`<button type="button" class="nb" data-kg-palace-reset>Show all palaces</button>` : ""}
        <span class="los-badge">Brain ↔ Limbs: <b>${BALANCE_LABELS[mindAction.balance] || "Resting"}</b></span>
        <span class="los-badge">Action rate: <b>${Math.round((mindAction.limbs.actionRate || 0) * 100)}%</b></span>
        <button type="button" class="nb" data-kg-import-toggle>${vs.showImport ? "Close Import" : "Import Topic Pack"}</button>
      </div>
      ${topicPackImportForm(vs.showImport)}
      <p class="meta">${mindAction.summary}</p>
    </div>`;
    }

    const focus = buildKnowledgeFocusProfile({ knowledgeBank, goals, memoryPalaces });
    const shareableCount = knowledgeBank.filter(i => i && i.visibility === "shareable").length;
    const capped = capGraph(graph.nodes, graph.edges);

    return html`
    <div class="los-card" aria-label="Knowledge Graph Overview">
      ${graphHeader(graph.stats, { palaces: memoryPalaces, activePalaceId: palaceFilter })}
      ${graphTopicPills(graph.topicClusters, vs.topicFilter, graph.stats.totalItems)}
      ${graphSvg(capped.nodes, capped.edges)}
      ${graphEdgeLegend(capped.truncated, graph.nodes.length)}
      ${graphFocusBar({ focus, mindAction, activeTopic: vs.topicFilter, shareableCount, showImport: vs.showImport, showFocusDetails: vs.showFocusDetails })}
      ${focusDetailsPanel(focus, vs.showFocusDetails)}
      ${topicPackImportForm(vs.showImport)}
      <p class="muted">${mindAction.summary}</p>
      <p class="meta">${mindAction.inspectableNote}</p>
    </div>`;
}

function handleGraphNodeActivate(el) {
    const type = el.dataset.kgNodeType || "";
    const id = el.dataset.kgNodeId || "";
    const label = el.dataset.kgNodeLabel || "";
    if (!id) { return; }
    if (type === "topic") {
        const tag = id.replace(/^topic:/, "");
        const vs = graphUi();
        vs.topicFilter = vs.topicFilter === tag ? "" : tag;
        render();
        return;
    }
    if (type === "room") {
        const roomId = id.replace(/^room:/, "");
        getViewState("palaceScene", { roomFilter: "all" }).roomFilter = roomId;
        toast(`Filtered scene to ${label}.`, false, { tone: "info" });
        render();
        return;
    }
    if (type === "goal") {
        navigateTo("goals", { push: true });
        toast(`Opened Goals for "${label}".`, false, { tone: "info" });
        return;
    }
    getViewState("knowledge", { editId: null }).editId = id;
    toast(`Opened "${label}" in editor.`, false, { tone: "info" });
    render();
}

onAction("data-kg-topic", el => {
    graphUi().topicFilter = el.dataset.kgTopic || "";
    render();
});

onChange("data-kg-palace", el => {
    const vs = graphUi();
    vs.palaceFilter = el.value || "";
    vs.topicFilter = "";
    render();
});

onAction("data-kg-palace-reset", () => {
    const vs = graphUi();
    vs.palaceFilter = "";
    vs.topicFilter = "";
    render();
});

onAction("data-kg-node-id", el => {
    handleGraphNodeActivate(el);
});

if (typeof document !== "undefined" && !document.documentElement.dataset.kgNodeKeyBound) {
    document.documentElement.dataset.kgNodeKeyBound = "1";
    document.addEventListener("keydown", e => {
        if (e.key !== "Enter" && e.key !== " ") { return; }
        const el = e.target?.closest?.("[data-kg-node-id]");
        if (!el) { return; }
        e.preventDefault();
        handleGraphNodeActivate(el);
    });
}

onAction("data-kg-focus-idea", el => {
    const id = el.dataset.kgFocusIdea;
    if (!id) { return; }
    getViewState("knowledge", { editId: null }).editId = id;
    toast("Opened idea for review.", false, { tone: "info" });
    render();
});

onAction("data-kg-export-pack", () => {
    const topic = graphUi().topicFilter || "";
    const pack = buildTopicPack({
        topic,
        knowledgeBank: state.knowledgeBank || [],
    });
    if (!pack.count) {
        toast("Mark at least one idea as Shareable before exporting a Topic Pack.", false, { tone: "info" });
        return;
    }
    const slug = (pack.topic || "topic-pack").replace(/[^a-z0-9-]+/gi, "-").toLowerCase();
    downloadJsonFile(`life-os-topic-pack-${slug}.json`, pack);
    toast(`Exported ${pack.count} shareable item${pack.count > 1 ? "s" : ""}.`, false, { tone: "ok" });
});

onAction("data-kg-import-toggle", () => {
    const vs = graphUi();
    vs.showImport = !vs.showImport;
    render();
});

onAction("data-kg-focus-toggle", () => {
    const vs = graphUi();
    vs.showFocusDetails = !vs.showFocusDetails;
    render();
});

onSubmit("kg-import-form", async form => {
    const rawPack = String(new FormData(form).get("rawPack") || "");
    const res = dispatch("knowledge/importPack", { rawPack });
    if (!res?.ok) {
        toast(res?.error || "Could not import Topic Pack.", false, { tone: "err" });
        return;
    }
    const skipped = res.skippedDuplicates || 0;
    const count = res.items.length;
    const msg = skipped > 0
        ? `Imported ${count} item${count === 1 ? "" : "s"} (${skipped} duplicate${skipped === 1 ? "" : "s"} skipped).`
        : `Imported ${count} item${count === 1 ? "" : "s"}.`;
    toast(msg, false, { tone: "ok" });
    graphUi().showImport = false;
    render();
});
