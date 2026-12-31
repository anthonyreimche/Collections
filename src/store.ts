// Extension state + every action the UI calls. Collections are mutated in
// place via the pure model ops; `revision` is the change signal components
// subscribe to. DOM-free by design (node tests drive it through a fake API):
// user-facing feedback goes through core's notices (api.ui.notify).

import type { ComponentType } from "react";
import { api, React } from "./runtime.ts";
import type { AppStore, DialogContentProps, SettingsField } from "./safelight";
import type { AnyCollection, Collection, CollectionsFile, Match, Rule, SmartCollection } from "./model/types.ts";
import { EMPTY_FILE, sanitizeFile } from "./model/types.ts";
import { compileRules, ruleProblem, type PhotoPredicate, type RuleContext } from "./model/rules.ts";
import {
  addMembers,
  createCollection,
  duplicateCollection,
  findByName,
  nameProblem,
  removeCollection,
  removeMembers,
  renameCollection,
  uniqueName,
  type RenameResult,
} from "./model/collections.ts";

export const PANEL_ID = "com.safelight.collections.panel";

const SETTING_DATA = "data";
const SETTING_TARGET = "targetId";
const SETTING_UI = "ui";
const PERSIST_DELAY_MS = 300;
const PRUNE_DELAY_MS = 100;
const QUICK_NAME = "Quick Collection";

/** Preferences ▸ Extensions ▸ Collections: what a double-click to rename does
 *  to the grid. Its first click has already switched the row on or off by
 *  then, so "restore" puts the grid back (it shows the switch for a moment) and
 *  "show" leaves the collection shown while it's renamed. */
export const DOUBLE_CLICK_SETTING: Extract<SettingsField, { type: "select" }> = {
  key: "doubleClickRename",
  label: "Double-click to rename",
  type: "select",
  default: "restore",
  options: [
    { value: "restore", label: "Keep the grid as it was" },
    { value: "show", label: "Show the collection" },
  ],
};

/** Preferences ▸ Extensions ▸ Collections: whether a click on a row switches
 *  the grid at once, or waits until it can't be the first click of a
 *  double-click, which would otherwise switch the grid and put it back. */
export const CLICK_SETTING: Extract<SettingsField, { type: "select" }> = {
  key: "rowClick",
  label: "Clicking a collection",
  type: "select",
  default: "now",
  options: [
    { value: "now", label: "Shows it at once" },
    { value: "wait", label: "Waits out a double-click first" },
  ],
};

/** How long a click waits under "wait": most double-clicks land well inside
 *  it, and a slower one still puts the grid back as it does at once. */
export const CLICK_WAIT_MS = 300;

export type ShownIcon = "text" | "accent";

/** Preferences ▸ Extensions ▸ Collections: the shown collection's icon. Some
 *  themes' accent is a fill colour too dark to read on the selected tint
 *  (Neutral's is near-black), so by default the icon brightens with the row's
 *  text. */
export const ICON_SETTING: Extract<SettingsField, { type: "select" }> = {
  key: "shownIcon",
  label: "Shown collection's icon",
  type: "select",
  default: "text",
  options: [
    { value: "text", label: "Row text colour" },
    { value: "accent", label: "Accent colour" },
  ],
};

const shownIconFrom = (value: unknown): ShownIcon => (value === "accent" ? "accent" : "text");

export type DialogState =
  | { kind: "none" }
  | { kind: "smartEdit"; collectionId: string | null };

export interface AddToDialogProps extends DialogContentProps {
  photoIds: string[];
}

export interface CollectionsState {
  revision: number;
  collections: AnyCollection[];
  /** Collection currently shown in the grid (null = none). */
  activeId: string | null;
  /** Collection the `B` shortcut toggles against. */
  targetId: string | null;
  showUnrelated: boolean;
  dialog: DialogState;
  /** Row in inline-rename mode. */
  editingId: string | null;
  shownIcon: ShownIcon;
}

export let cs!: AppStore<CollectionsState>;

let persistTimer: ReturnType<typeof setTimeout> | undefined;
let pruneTimer: ReturnType<typeof setTimeout> | undefined;
let removedIds = new Set<string>();
let ownFolderWrite = false;
let disposers: (() => void)[] = [];
let live = false;
let pendingClick: { id: string; timer: ReturnType<typeof setTimeout> } | null = null;
/** The folder the grid showed before a collection took over: clicking the
 *  shown collection again goes back to it. */
let folderBeforeCollection: string | null = null;
interface GridSource {
  activeId: string | null;
  folder: string | null;
}
/** What the last row click changed, so a double-click (which clicks first)
 *  can put it back before it renames. */
let lastToggle: {
  id: string;
  before: GridSource & { folderBeforeCollection: string | null };
  after: GridSource;
} | null = null;

export function initCollectionsStore(): void {
  const file = sanitizeFile(api.settings.get<unknown>(SETTING_DATA, EMPTY_FILE));
  const storedTarget = api.settings.get<string | null>(SETTING_TARGET, null);
  const ui = api.settings.get<{ showUnrelated?: boolean }>(SETTING_UI, {});

  cs = api.stores.create<CollectionsState>(() => ({
    revision: 0,
    collections: file.collections,
    activeId: null,
    targetId: file.collections.some((c) => c.id === storedTarget) ? storedTarget : null,
    showUnrelated: ui.showUnrelated === true,
    dialog: { kind: "none" },
    editingId: null,
    shownIcon: shownIconFrom(api.settings.get<unknown>(ICON_SETTING.key, ICON_SETTING.default)),
  }));
  live = true;

  // Another window edited the data: adopt it, dropping session pointers that
  // no longer resolve. Adoption never re-persists (that would echo forever).
  disposers.push(api.settings.onChange((key, value) => {
    if (key === SETTING_DATA) {
      const next = sanitizeFile(value);
      const { activeId } = cs.getState();
      if (activeId !== null && !next.collections.some((c) => c.id === activeId)) dismissCollection();
      cs.setState((s) => ({
        collections: next.collections,
        targetId: next.collections.some((c) => c.id === s.targetId) ? s.targetId : null,
        revision: s.revision + 1,
      }));
    } else if (key === ICON_SETTING.key) {
      cs.setState({ shownIcon: shownIconFrom(value) });
    } else if (key === SETTING_TARGET) {
      const target = typeof value === "string" ? value : null;
      cs.setState((s) => ({
        targetId: s.collections.some((c) => c.id === target) ? target : null,
      }));
    }
  }));

  // Picking a folder switches the grid's source, so it dismisses the active
  // collection (Lightroom semantics) — except our own activation write.
  disposers.push(
    api.stores.useUIStore.subscribe((s, prev) => {
      if (s.activeFolder !== prev.activeFolder && !ownFolderWrite && cs.getState().activeId) {
        deactivateCollection();
      }
    }),
  );
}

/** Detach the core-store and settings listeners on extension disable — they
 *  would otherwise keep firing into an unloaded module. */
export function disposeCollectionsStore(): void {
  for (const dispose of disposers) dispose();
  disposers = [];
  cancelPendingClick();
  live = false;
}

function bump(): void {
  cs.setState((s) => ({ revision: s.revision + 1 }));
}

function persist(): void {
  if (persistTimer !== undefined) clearTimeout(persistTimer);
  persistTimer = setTimeout(flushPersist, PERSIST_DELAY_MS);
}

export function flushPersist(): void {
  if (persistTimer !== undefined) {
    clearTimeout(persistTimer);
    persistTimer = undefined;
  }
  try {
    const file: CollectionsFile = { version: 1, collections: cs.getState().collections };
    api.settings.set(SETTING_DATA, file);
  } catch (err) {
    console.warn("[collections] failed to persist:", err);
  }
}

function persistTarget(): void {
  try {
    api.settings.set(SETTING_TARGET, cs.getState().targetId);
  } catch (err) {
    console.warn("[collections] failed to persist target:", err);
  }
}

// ── lookups ──────────────────────────────────────────────────────────────────

const byId = (id: string | null): AnyCollection | undefined =>
  id === null ? undefined : cs.getState().collections.find((c) => c.id === id);

export function liveIdSet(): Set<string> {
  return new Set(api.stores.useCatalogStore.getState().photos.map((p) => p.id));
}

/** The clock and Safelight's shutter reading, for compiling rules now. */
export function ruleContext(): RuleContext {
  return { now: Date.now(), shutterSeconds: (exif) => api.library.shutterSeconds(exif) };
}

export function smartMatchCount(match: Match, rules: Rule[]): number {
  const pred = compileRules(rules, match, ruleContext());
  return api.stores.useCatalogStore.getState().photos.filter(pred).length;
}

// ── activation (grid filter source) ──────────────────────────────────────────

/** The grid predicate for the active collection; null when none is active. */
export function activePredicate(): PhotoPredicate | null {
  const active = byId(cs.getState().activeId);
  if (!active) return null;
  if (active.kind === "smart") return compileRules(active.rules, active.match, ruleContext());
  const members = new Set(active.memberIds);
  return (p) => members.has(p.id);
}

/** The photo fields activePredicate reads, for the grid filter's `reads`: none
 *  with no collection active, or a regular one, which goes by photo id (a change
 *  to its members registers the filter again). Undefined for a smart one, whose
 *  rules may read any field. */
export function activeReads(): readonly [] | undefined {
  return byId(cs.getState().activeId)?.kind === "smart" ? undefined : [];
}

const sourceNow = (): GridSource => ({
  activeId: cs.getState().activeId,
  folder: api.stores.useUIStore.getState().activeFolder,
});

function writeFolder(path: string | null): void {
  ownFolderWrite = true;
  try {
    api.stores.useUIStore.getState().setActiveFolder(path);
  } finally {
    ownFolderWrite = false;
  }
}

export function toggleActive(id: string): void {
  const before = { ...sourceNow(), folderBeforeCollection };
  if (before.activeId === id) {
    dismissCollection();
  } else {
    if (!byId(id)) return;
    if (before.activeId === null) folderBeforeCollection = before.folder;
    cs.setState({ activeId: id });
    // A collection is a source, not a folder refinement: widen to All Photos.
    writeFolder(null);
  }
  lastToggle = { id, before, after: sourceNow() };
}

function cancelPendingClick(): void {
  if (pendingClick) clearTimeout(pendingClick.timer);
  pendingClick = null;
}

/** A row's click. Enter and Space click with no count and switch at once; a
 *  double-click's second click is left to the double-click. A click still
 *  waiting is done first, so clicks in quick succession all count. */
export function clickRow(id: string, detail: number): void {
  if (detail > 1) return;
  const waiting = pendingClick;
  cancelPendingClick();
  if (waiting) toggleActive(waiting.id);
  const wait = api.settings.get<string>(CLICK_SETTING.key, CLICK_SETTING.default) === "wait";
  if (detail === 0 || !wait) {
    toggleActive(id);
    return;
  }
  pendingClick = {
    id,
    timer: setTimeout(() => {
      pendingClick = null;
      toggleActive(id);
    }, CLICK_WAIT_MS),
  };
}

/** A row's double-click: put the row into rename and undo what its first click
 *  switched, unless the grid's source has moved on since. "restore" undoes
 *  either switch; "show" undoes only the one that hid this collection. A first
 *  click still waiting never switches, so "show" shows the collection here. */
export function renameFromDoubleClick(id: string): void {
  const show = api.settings.get<string>(DOUBLE_CLICK_SETTING.key, DOUBLE_CLICK_SETTING.default) === "show";
  if (pendingClick?.id === id) {
    cancelPendingClick();
    if (show && cs.getState().activeId !== id) toggleActive(id);
    lastToggle = null;
    setEditing(id);
    return;
  }
  const toggle = lastToggle;
  lastToggle = null;
  const now = sourceNow();
  const unmoved = toggle?.id === id && toggle.after.activeId === now.activeId && toggle.after.folder === now.folder;
  if (toggle && unmoved && (!show || toggle.before.activeId === id)) {
    cs.setState({ activeId: toggle.before.activeId });
    folderBeforeCollection = toggle.before.folderBeforeCollection;
    if (toggle.before.folder !== now.folder) writeFolder(toggle.before.folder);
  }
  setEditing(id);
}

/** For the panel's mount effect. Its cleanup tells a close (the panel's ✕, or
 *  a layout without it) from a remount (moved to another rail, floated) or
 *  another module's dock taking over: only a close leaves nothing on screen to
 *  say why the grid is filtered, so only a close puts the grid back. */
export function panelMounted(): () => void {
  const module = api.stores.useUIStore.getState().activeModule;
  return () => {
    if (!live || api.stores.useUIStore.getState().activeModule !== module) return;
    if (!api.dock.isPanelOpen(PANEL_ID)) dismissCollection();
  };
}

/** Picking a folder: the grid is already on the folder picked. */
export function deactivateCollection(): void {
  if (cs.getState().activeId !== null) cs.setState({ activeId: null });
}

/** Every other way out of the shown collection (clicking it again, the grid's
 *  Clear filters, deleting it) puts the grid back on the folder it left. */
export function dismissCollection(): void {
  if (cs.getState().activeId === null) return;
  cs.setState({ activeId: null });
  if (folderBeforeCollection !== api.stores.useUIStore.getState().activeFolder) writeFolder(folderBeforeCollection);
}

// ── collection CRUD ──────────────────────────────────────────────────────────

export function createRegular(name?: string): string {
  const { collections } = cs.getState();
  const entry = createCollection(collections, "collection", name ?? api.i18n.t("New Collection"), crypto.randomUUID());
  collections.push(entry);
  cs.setState({ editingId: name === undefined ? entry.id : null });
  persist();
  bump();
  return entry.id;
}

export function createSmart(): void {
  cs.setState({ dialog: { kind: "smartEdit", collectionId: null } });
}

export function editSmart(id: string): void {
  cs.setState({ dialog: { kind: "smartEdit", collectionId: id } });
}

export function saveSmart(
  id: string | null,
  name: string,
  match: Match,
  rules: Rule[],
): { ok: boolean; reason?: string } {
  const { collections } = cs.getState();
  const clean = name.trim();
  const cloned = rules.map((r) => ({ ...r }));
  const ctx = ruleContext();
  for (const rule of cloned) {
    const problem = ruleProblem(rule, ctx, api.i18n.t);
    if (problem !== null) return { ok: false, reason: problem };
  }

  if (id === null) {
    const problem = nameProblem(collections, clean, undefined, api.i18n.t);
    if (problem !== null) return { ok: false, reason: problem };
    collections.push({ id: crypto.randomUUID(), name: clean, kind: "smart", match, rules: cloned });
  } else {
    const target = byId(id);
    if (!target || target.kind !== "smart") return { ok: false, reason: api.i18n.t("Collection no longer exists") };
    const renamed: RenameResult = renameCollection(collections, id, clean, api.i18n.t);
    if (!renamed.ok) return renamed;
    target.match = match;
    target.rules = cloned;
  }
  cs.setState({ dialog: { kind: "none" } });
  persist();
  bump();
  return { ok: true };
}

/** A refused name is told in a notice that goes by itself: the row is back on
 *  its old name, so a warning (which stays until dismissed) would outlive it. */
export function renameAction(id: string, name: string): RenameResult {
  const before = byId(id)?.name;
  const result = renameCollection(cs.getState().collections, id, name, api.i18n.t);
  if (result.ok) {
    cs.setState({ editingId: null });
    persist();
    bump();
  } else {
    const message = before === undefined ? result.reason : api.i18n.t("{reason}, so “{name}” kept its name", { reason: result.reason, name: before });
    api.ui.notify({ message, tone: "info" });
  }
  return result;
}

export function duplicateAction(id: string): void {
  if (duplicateCollection(cs.getState().collections, id, crypto.randomUUID())) {
    persist();
    bump();
  }
}

export function deleteAction(id: string): void {
  const { collections } = cs.getState();
  if (!removeCollection(collections, id)) return;
  if (cs.getState().activeId === id) dismissCollection();
  cs.setState((s) => ({
    targetId: s.targetId === id ? null : s.targetId,
    editingId: s.editingId === id ? null : s.editingId,
  }));
  if (api.settings.get<string | null>(SETTING_TARGET, null) === id) persistTarget();
  persist();
  bump();
}

/** Deleting has no undo, so the menu's Delete… asks first. */
export async function confirmDeleteAction(id: string): Promise<void> {
  const c = byId(id);
  if (!c) return;
  const ok = await api.ui.confirmDialog({
    title: api.i18n.t("Delete collection"),
    message: api.i18n.t("Delete “{name}”? Its photos stay in the catalogue. This can't be undone.", { name: c.name }),
    confirmLabel: api.i18n.t("Delete"),
    variant: "danger",
  });
  if (ok) deleteAction(id);
}

export function setTarget(id: string | null): void {
  if (id !== null && byId(id)?.kind !== "collection") return;
  cs.setState({ targetId: id });
  persistTarget();
}

// ── membership ───────────────────────────────────────────────────────────────

export function addPhotosTo(collectionId: string, photoIds: string[]): void {
  const c = byId(collectionId);
  if (c?.kind !== "collection" || photoIds.length === 0) return;
  const added = addMembers(c, photoIds);
  api.ui.notify(added > 0 ? api.i18n.t("Added {count} to “{name}”", { count: added, name: c.name }) : api.i18n.t("Already in “{name}”", { name: c.name }));
  if (added > 0) {
    persist();
    bump();
  }
}

export type AddToNamedResult =
  | { ok: true; name: string; added: number; created: boolean }
  | { ok: false; reason: string };

/** Puts photos in the regular collection called `name` (names go by
 *  nameProblem's rule, so case aside), made if there is none, for a caller that
 *  has a name rather than a row. It says nothing: the caller reports it. */
export function addToNamed(name: string, photoIds: string[]): AddToNamedResult {
  const { collections } = cs.getState();
  const wanted = name.trim();
  if (wanted === "") return { ok: false, reason: api.i18n.t("Name can't be empty") };
  if (photoIds.length === 0) return { ok: false, reason: api.i18n.t("No photos to add. Select some in the Library, or open one in Develop.") };
  const existing = findByName(collections, wanted);
  if (existing?.kind === "smart") {
    return { ok: false, reason: api.i18n.t("“{name}” is a smart collection: its rules pick its photos, so none can be added", { name: existing.name }) };
  }
  const target = existing ?? (createCollection(collections, "collection", wanted, crypto.randomUUID()) as Collection);
  if (!existing) collections.push(target);
  const added = addMembers(target, photoIds);
  if (added > 0) {
    persist();
    bump();
  }
  return { ok: true, name: target.name, added, created: !existing };
}

/** Adding to a collection copies, but the drop effect has to be one the drag
 *  allows or Chromium never sends the drop: the Library grid's drag allows
 *  only a move (it moves photos between folders). */
export function photoDropEffect(allowed: string): DataTransfer["dropEffect"] {
  switch (allowed) {
    case "copy":
    case "copyLink":
    case "copyMove":
    case "all":
    case "uninitialized":
      return "copy";
    case "move":
    case "linkMove":
      return "move";
    case "link":
      return "link";
    default:
      return "none";
  }
}

/** A row's dragover: takes a photo drag (the caller then prevents the
 *  default) with an effect the drag allows; false leaves the event alone. */
export function acceptPhotoDrag(e: { readonly dataTransfer: DataTransfer | null }): boolean {
  const dt = e.dataTransfer;
  if (!dt || !api.library.photoDrag.has(e)) return false;
  const effect = photoDropEffect(dt.effectAllowed);
  if (effect === "none") return false;
  dt.dropEffect = effect;
  return true;
}

/** Adds the photos a drop carries (core's photo drag) to the collection;
 *  false when the drop carries none, so the target leaves the event alone. */
export function dropPhotos(collectionId: string, e: { readonly dataTransfer: DataTransfer | null }): boolean {
  const ids = api.library.photoDrag.read(e);
  if (!ids) return false;
  addPhotosTo(collectionId, ids);
  return true;
}

export function removePhotosFrom(collectionId: string, photoIds: string[]): void {
  const c = byId(collectionId);
  if (c?.kind !== "collection" || photoIds.length === 0) return;
  const removed = removeMembers(c, photoIds);
  if (removed > 0) {
    api.ui.notify(api.i18n.t("Removed {count} from “{name}”", { count: removed, name: c.name }));
    persist();
    bump();
  }
}

/** The `B` shortcut: everything targeted is already in the target collection →
 *  take it out; otherwise complete the membership (Lightroom Quick Collection
 *  semantics). First use with no target creates one. */
export function toggleTargetMembership(photoIds: string[]): void {
  if (photoIds.length === 0) return;
  let target = byId(cs.getState().targetId);
  if (target?.kind !== "collection") {
    const { collections } = cs.getState();
    const entry = createCollection(collections, "collection", uniqueName(collections, api.i18n.t(QUICK_NAME)), crypto.randomUUID()) as Collection;
    collections.push(entry);
    cs.setState({ targetId: entry.id });
    persistTarget();
    target = entry;
  }
  const members = new Set(target.memberIds);
  if (photoIds.every((id) => members.has(id))) {
    removePhotosFrom(target.id, photoIds);
  } else {
    addPhotosTo(target.id, photoIds);
  }
}

/** Core reports a bulk removal one photo at a time, with other extensions'
 *  hooks (file I/O) in between, so removals gather until they go quiet and a
 *  bulk removal prunes, persists and re-derives the grid filter once. */
export function pruneRemovedPhoto(photoId: string): void {
  removedIds.add(photoId);
  if (pruneTimer !== undefined) clearTimeout(pruneTimer);
  pruneTimer = setTimeout(flushRemovedPhotos, PRUNE_DELAY_MS);
}

export function flushRemovedPhotos(): void {
  if (pruneTimer !== undefined) {
    clearTimeout(pruneTimer);
    pruneTimer = undefined;
  }
  if (removedIds.size === 0) return;
  const ids = [...removedIds];
  removedIds = new Set();
  let changed = false;
  for (const c of cs.getState().collections) {
    if (c.kind === "collection" && removeMembers(c, ids) > 0) changed = true;
  }
  if (changed) {
    persist();
    bump();
  }
}

// ── dialogue / panel state ─────────────────────────────────────────────────────

/** The grid's Add to collection…: the chooser opens over the window, so the
 *  panel's state (closed, collapsed, open) is never touched. */
export function openAddTo(photoIds: string[], Chooser: ComponentType<AddToDialogProps>): void {
  if (photoIds.length === 0) return;
  const ids = [...photoIds];
  api.ui.openDialog(({ close }) => React.createElement(Chooser, { photoIds: ids, close }));
}

/** The chooser's New collection row: a taken name is refused as rename and
 *  Save refuse it, never quietly suffixed. */
export function createAndAddTo(name: string, photoIds: string[]): RenameResult {
  const problem = nameProblem(cs.getState().collections, name, undefined, api.i18n.t);
  if (problem !== null) return { ok: false, reason: problem };
  addPhotosTo(createRegular(name.trim()), photoIds);
  return { ok: true };
}

export function closeDialog(): void {
  cs.setState({ dialog: { kind: "none" } });
}

export function setEditing(id: string | null): void {
  cs.setState({ editingId: id });
}

export function toggleShowUnrelated(): void {
  const next = !cs.getState().showUnrelated;
  cs.setState({ showUnrelated: next });
  try {
    api.settings.set(SETTING_UI, { showUnrelated: next });
  } catch (err) {
    console.warn("[collections] failed to persist ui state:", err);
  }
}

export type { AnyCollection, Collection, SmartCollection };
