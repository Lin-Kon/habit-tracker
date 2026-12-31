/* discover-bulk-handlers.js: Multi-select and bulk-add event handlers for Discover Library. */

import { bulkAddDiscoverCatalogItems, bulkLinkDiscoverCatalogToGoal } from "#application/settings-commands.js";
import { closeActiveFormDialog } from "#ui/kit/dialog.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { discoverState } from "./discover-state.js";
import { openBulkAddDialog, openBulkLinkGoalDialog } from "./discover-library.js";

onAction("data-disc-select-toggle", () => {
  discoverState.selectMode = !discoverState.selectMode;
  if (!discoverState.selectMode) { discoverState.selectedIds = []; }
  render();
});

onChange("data-disc-select-id", el => {
  const id = String(el.dataset.discSelectId || "").trim();
  if (!id) { return; }
  const set = new Set(Array.isArray(discoverState.selectedIds) ? discoverState.selectedIds : []);
  if (el.checked) { set.add(id); } else { set.delete(id); }
  discoverState.selectedIds = [...set];
  render();
});

onAction("data-disc-select-page", () => {
  const checkboxes = document.querySelectorAll("[data-disc-select-id]");
  const set = new Set(Array.isArray(discoverState.selectedIds) ? discoverState.selectedIds : []);
  checkboxes.forEach(cb => {
    const id = cb.dataset?.discSelectId;
    if (id) { set.add(id); }
  });
  discoverState.selectedIds = [...set];
  render();
});

onAction("data-disc-select-clear", () => {
  discoverState.selectedIds = [];
  render();
});

onAction("data-disc-bulk-add", () => {
  openBulkAddDialog();
});

onAction("data-disc-bulk-goal", () => {
  openBulkLinkGoalDialog(discoverState.selectedIds || []);
});

onSubmit("disc-bulk-add-form", form => {
  const fd = new FormData(form);
  const type = String(fd.get("type") || "book").trim() || "book";
  const linkedGoalId = String(fd.get("linkedGoalId") || "").trim();
  const raw = String(fd.get("titles") || "");
  const entries = raw
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const m = line.split(/\s+[—|]\s+/);
      if (m.length >= 2) {
        return { title: m[0].trim(), creator: m.slice(1).join(" ").trim() };
      }
      return { title: line };
    });
  const res = bulkAddDiscoverCatalogItems(entries, { type, linkedGoalId });
  if (!res?.ok) {
    toast(res?.error || "Could not add items.", false, { tone: "warn" });
    return;
  }
  const parts = [];
  if (res.added) { parts.push(`Added ${res.added}`); }
  if (res.linked) { parts.push(`linked ${res.linked} existing`); }
  if (res.skipped) { parts.push(`${res.skipped} skipped`); }
  toast(`${parts.join(", ")}.`, false, { tone: "ok", duration: 2400 });
  closeActiveFormDialog();
  discoverState.libraryPage = 1;
  render();
});

onSubmit("disc-bulk-goal-form", form => {
  const fd = new FormData(form);
  const goalId = String(fd.get("goalId") || "").trim();
  const res = bulkLinkDiscoverCatalogToGoal(discoverState.selectedIds || [], goalId);
  if (!res?.ok) {
    toast(res?.error || "Could not update items.", false, { tone: "warn" });
    return;
  }
  toast(goalId ? `Linked ${res.count} items to goal.` : `Unlinked ${res.count} items from goal.`, false, { tone: "ok", duration: 2200 });
  discoverState.selectedIds = [];
  discoverState.selectMode = false;
  closeActiveFormDialog();
  render();
});
