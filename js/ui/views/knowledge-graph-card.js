import { state, getViewState } from "#domain/state.js";
import { buildKnowledgeGraph } from "#domain/knowledge-graph.js";
import { buildKnowledgeFocusProfile } from "#domain/knowledge-focus.js";
import { buildMindActionOverview } from "#domain/mind-action-alignment.js";
import { buildTopicPack } from "#domain/knowledge-export.js";
import { ds } from "#domain/dates.js";
import { html } from "#ui/kit/template.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* knowledge-graph-card.js: Lightweight zero-dependency inline SVG connected graph,
   topic cluster overview, inspectable Focus Profile, and Topic Pack JSON export. */

const NODE_COLORS = {
    topic: "var(--indigo)",
    goal: "var(--amber)",
    room: "var(--emerald)",
    link: "var(--pink)",
    idea: "var(--moss)",
    thought: "var(--moss)",
};

const graphUi = () => getViewState("knowledgeGraph", { topicFilter: "" });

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

function graphHeader(stats) {
    const stages = stats.stageCounts;
    return html`
      <div class="mp-head">
        <div>
          <h3>Connected Brain</h3>
          <p class="muted">${stats.totalNodes} nodes · ${stats.totalEdges} links across ideas, goals, and rooms</p>
        </div>
        <div class="los-stats-row">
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
      <div class="row wrap" style="gap:6px;margin:8px 0">
        <button type="button" class="nb${!activeTopic ? " primary" : ""}" data-kg-topic="">All (${totalItems})</button>
        ${topicClusters.slice(0, 8).map(cluster => html`
        <button type="button" class="nb${activeTopic === cluster.tag ? " primary" : ""}" data-kg-topic="${cluster.tag}">${cluster.tag} (${cluster.count})</button>`)}
      </div>`;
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
        <g>
          <circle cx="${pos.x}" cy="${pos.y}" r="${radius}" fill="${fill}" opacity="0.88" />
          <text x="${pos.x}" y="${pos.y + radius + 11}" text-anchor="middle" font-size="9" fill="var(--ink)">${truncateLabel(node.label)}</text>
        </g>`;
        })}
      </svg>`;
}

function graphFocusBar({ focus, mindAction, activeTopic, shareableCount }) {
    const activePct = Math.round((focus.buildVsCollectRatio || 0) * 100);
    const actionPct = Math.round((mindAction.limbs.actionRate || 0) * 100);
    const balanceLabel = BALANCE_LABELS[mindAction.balance] || "Balanced";
    const exportLabel = activeTopic ? `Export "${activeTopic}" pack` : `Export Topic Pack (${shareableCount})`;
    return html`
      <div class="row wrap" style="gap:6px;margin-top:8px;align-items:center">
        <span class="los-badge${mindAction.balance === "aligned" ? " los-badge-active" : ""}">Brain ↔ Limbs: <b>${balanceLabel}</b></span>
        <span class="los-badge">Active use: <b>${activePct}%</b></span>
        <span class="los-badge">Action rate: <b>${actionPct}%</b></span>
        ${focus.topThemes.slice(0, 3).map(t => html`
        <span class="los-badge">Focus: <b>${t.tag}</b></span>`)}
        ${focus.unanchoredGoalIdeas.length ? html`
        <span class="los-badge los-badge-warn">${focus.unanchoredGoalIdeas.length} goal idea${focus.unanchoredGoalIdeas.length > 1 ? "s" : ""} unanchored</span>` : ""}
        ${focus.masteredUnusedIdeas.length ? html`
        <span class="los-badge los-badge-warn">${focus.masteredUnusedIdeas.length} mastered unused</span>` : ""}
        <button type="button" class="nb" data-kg-export-pack>${exportLabel}</button>
      </div>
      <div class="los-bar" aria-label="Action rate progress">
        <div class="los-bar-fill" style="width:${actionPct}%"></div>
      </div>`;
}

export function knowledgeGraphCard() {
    const vs = graphUi();
    const knowledgeBank = state.knowledgeBank || [];
    const goals = state.goals || [];
    const memoryPalaces = state.memoryPalaces || [];
    const graph = buildKnowledgeGraph({ knowledgeBank, goals, memoryPalaces, topicFilter: vs.topicFilter });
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
        return html`
    <div class="los-card" aria-label="Knowledge Graph Overview">
      ${graphHeader(graph.stats)}
      <p class="muted">Save an idea or paste a web link in your Knowledge Bank to grow your Connected Brain graph.</p>
      <div class="row wrap" style="gap:6px;margin-top:6px;align-items:center">
        <span class="los-badge">Brain ↔ Limbs: <b>${BALANCE_LABELS[mindAction.balance] || "Resting"}</b></span>
        <span class="los-badge">Action rate: <b>${Math.round((mindAction.limbs.actionRate || 0) * 100)}%</b></span>
      </div>
      <p class="meta">${mindAction.summary}</p>
    </div>`;
    }

    const focus = buildKnowledgeFocusProfile({ knowledgeBank, goals, memoryPalaces });
    const shareableCount = knowledgeBank.filter(i => i && i.visibility === "shareable").length;

    return html`
    <div class="los-card" aria-label="Knowledge Graph Overview">
      ${graphHeader(graph.stats)}
      ${graphTopicPills(graph.topicClusters, vs.topicFilter, graph.stats.totalItems)}
      ${graphSvg(graph.nodes, graph.edges)}
      ${graphFocusBar({ focus, mindAction, activeTopic: vs.topicFilter, shareableCount })}
      <p class="muted">${mindAction.summary}</p>
      <p class="meta">${mindAction.inspectableNote}</p>
    </div>`;
}

onAction("data-kg-topic", el => {
    graphUi().topicFilter = el.dataset.kgTopic || "";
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
