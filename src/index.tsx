// Collections — entry point. Registers the Collections panel, the active-
// collection grid filter, the Library context-menu actions, the B target-
// collection shortcut, its preference, the console command, and removal hygiene.

import { api as host, initRuntime } from "./runtime";
import type { SafelightAPI } from "./safelight";
import {
  activePredicate,
  activeReads,
  CLICK_SETTING,
  cs,
  dismissCollection,
  disposeCollectionsStore,
  DOUBLE_CLICK_SETTING,
  flushPersist,
  flushRemovedPhotos,
  ICON_SETTING,
  initCollectionsStore,
  openAddTo,
  PANEL_ID,
  pruneRemovedPhoto,
  removePhotosFrom,
  toggleTargetMembership,
} from "./store.ts";
import { collectionsCommand } from "./command.ts";
import { AddToDialog } from "./ui/AddToDialog.tsx";
import { CollectionsPanel } from "./ui/CollectionsPanel.tsx";
import { collectionsCss, STYLESHEET_ID } from "./ui/styles.ts";

const ID = "com.safelight.collections";
const FILTER_ID = `${ID}.filter`;

export function activate(api: SafelightAPI): void {
  initRuntime(api);
  initCollectionsStore();
  api.registerStylesheet({ id: STYLESHEET_ID, css: collectionsCss(api.ui.tokens) });

  api.registerPanel({
    id: PANEL_ID,
    title: "Collections",
    component: CollectionsPanel,
    // Between core's Folders (0) and Filters (1) — the Lightroom arrangement.
    defaultDock: { module: "library", direction: "left", order: 0.5, width: 240 },
  });

  api.registerSettings({ title: "Collections", fields: [CLICK_SETTING, DOUBLE_CLICK_SETTING, ICON_SETTING] });

  // The grid predicate follows the active collection. Re-registering the same
  // id replaces the entry; membership and rule edits while active re-derive it.
  const syncFilter = () => {
    const predicate = activePredicate();
    api.registerGridFilter({
      id: FILTER_ID,
      test: predicate ?? (() => true),
      reads: activeReads(),
      onClear: dismissCollection,
    });
  };
  syncFilter();
  let hadActive = false;
  cs.subscribe((s, prev) => {
    const has = s.activeId !== null;
    if (s.activeId !== prev.activeId || (has && s.revision !== prev.revision) || has !== hadActive) {
      hadActive = has;
      syncFilter();
    }
  });

  api.registerGridMenuItem({
    id: `${ID}.add`,
    order: 13,
    label: (ids) => (ids.length > 1 ? api.i18n.t("Add to collection… ({count})", { count: ids.length }) : api.i18n.t("Add to collection…")),
    onClick: (ids) => openAddTo(ids, AddToDialog),
  });

  // Targets the ACTIVE collection (the one the grid is showing), so it only
  // lights up while browsing a regular collection with members in the target.
  const activeRegular = () => {
    const s = cs.getState();
    const active = s.collections.find((c) => c.id === s.activeId);
    return active?.kind === "collection" ? active : null;
  };
  api.registerGridMenuItem({
    id: `${ID}.remove`,
    order: 14,
    label: (ids) => {
      const active = activeRegular();
      if (!active) return api.i18n.t("Remove from collection");
      return ids.length > 1
        ? api.i18n.t("Remove from “{name}” ({count})", { name: active.name, count: ids.length })
        : api.i18n.t("Remove from “{name}”", { name: active.name });
    },
    enabled: (ids) => {
      const active = activeRegular();
      return active !== null && ids.some((id) => active.memberIds.includes(id));
    },
    onClick: (ids) => {
      const active = activeRegular();
      if (active) removePhotosFrom(active.id, ids);
    },
  });

  api.registerKeybinding({
    id: `${ID}.target`,
    label: "Toggle selection in target collection",
    category: "Library",
    defaultCombo: "B",
    handler: () => toggleTargetMembership(api.catalog.targetIds()),
  });

  api.commands.register(collectionsCommand());

  api.registerCatalogHooks({
    id: `${ID}.hygiene`,
    async onPhotoRemove({ photo }) {
      pruneRemovedPhoto(photo.id);
    },
  });
}

export function deactivate(): void {
  // Contributions and notices are swept by the host; flush the debounced write
  // so a quick disable can't lose the last edit, then detach core-store listeners.
  flushRemovedPhotos();
  flushPersist();
  disposeCollectionsStore();
  host.unregisterStylesheet(STYLESHEET_ID);
}
