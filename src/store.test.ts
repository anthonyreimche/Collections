// Store behaviour against a fake SafelightAPI: persistence, activation
// semantics (folder-null + guarded deactivation), target-collection B-flow,
// removal hygiene, cross-window adoption.
// Run: node --experimental-strip-types src/store.test.ts

import assert from "node:assert";
import { collectionsCommand } from "./command.ts";
import { initRuntime } from "./runtime.ts";
import {
  activePredicate,
  activeReads,
  addPhotosTo,
  createRegular,
  confirmDeleteAction,
  cs,
  deactivateCollection,
  deleteAction,
  dismissCollection,
  CLICK_SETTING,
  CLICK_WAIT_MS,
  clickRow,
  DOUBLE_CLICK_SETTING,
  disposeCollectionsStore,
  ICON_SETTING,
  panelMounted,
  dropPhotos,
  flushPersist,
  flushRemovedPhotos,
  initCollectionsStore,
  acceptPhotoDrag,
  createAndAddTo,
  openAddTo,
  photoDropEffect,
  renameFromDoubleClick,
  pruneRemovedPhoto,
  removePhotosFrom,
  renameAction,
  saveSmart,
  setEditing,
  setTarget,
  smartMatchCount,
  toggleActive,
  toggleTargetMembership,
} from "./store.ts";
import type { Collection, SmartCollection } from "./model/types.ts";
import { english } from "./model/text.ts";

// ── mini zustand ─────────────────────────────────────────────────────────────

type Patch<S> = Partial<S> | ((s: S) => Partial<S>);
type Listener<S> = (s: S, prev: S) => void;
interface FakeStore<S> {
  (): S;
  getState(): S;
  setState(patch: Patch<S>): void;
  subscribe(listener: Listener<S>): () => void;
}

function makeStore<S extends object>(init: S | ((set: (patch: Patch<S>) => void, get: () => S) => S)): FakeStore<S> {
  const listeners = new Set<Listener<S>>();
  const get = () => state;
  const set = (patch: Patch<S>) => {
    const prev = state;
    state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
    listeners.forEach((l) => l(state, prev));
  };
  let state: S = typeof init === "function" ? init(set, get) : init;
  const hook = (() => state) as FakeStore<S>;
  hook.getState = get;
  hook.setState = set;
  hook.subscribe = (l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  return hook;
}

// ── fake api ─────────────────────────────────────────────────────────────────

const photo = (id: string, rating: number) => ({
  id,
  filename: `${id}.NEF`,
  relPath: `${id}.NEF`,
  folder: "",
  mimeType: "image/x-nikon-nef",
  rating,
  colorLabel: "none",
  flag: "none",
  keywords: [],
  dateCreated: 0,
  dateImported: 0,
  width: 3,
  height: 2,
  exif: {},
});

const useCatalogStore = makeStore({
  photos: [photo("p1", 5), photo("p2", 2), photo("p3", 4)],
  selectedIds: new Set<string>(),
  activePhotoId: null as string | null,
});

const folderWrites: (string | null)[] = [];
interface FakeUIState {
  activeModule: string;
  activeFolder: string | null;
  setActiveFolder(path: string | null): void;
}
const useUIStore = makeStore<FakeUIState>((set) => ({
  activeModule: "library",
  activeFolder: "2026/trip",
  setActiveFolder(path) {
    folderWrites.push(path);
    set({ activeFolder: path });
  },
}));

const settingsMap = new Map<string, unknown>();
const settingsListeners = new Set<(key: string, value: unknown) => void>();
const fireSettings = (key: string, value: unknown) => {
  settingsMap.set(key, value);
  settingsListeners.forEach((cb) => cb(key, value));
};

const dockToggles: string[] = [];
let panelOpen = true;
const notices: unknown[] = [];
const confirmAsks: { title: string; message: string; confirmLabel?: string; variant?: string }[] = [];
let confirmAnswer = false;
type Mounted = (props: { close(): void }) => { type: unknown; props: Record<string, unknown> };
const mountedDialogs: Mounted[] = [];
const PHOTOS_TYPE = "application/x-safelight-photos";

// Stored file from a "previous run", including one junk entry to sanitize out.
settingsMap.set("data", {
  version: 1,
  collections: [
    { id: "seed", name: "Seeded", kind: "collection", memberIds: ["p1", "gone"] },
    { id: "junk" },
  ],
});
settingsMap.set("targetId", "seed");

initRuntime({
  version: 1,
  extensionId: "com.safelight.collections",
  react: {
    createElement: (type: unknown, props: Record<string, unknown>) => ({ type, props }),
  } as never,
  ui: {
    tokens: {},
    openDialog: (component: Mounted) => {
      mountedDialogs.push(component);
      return () => {};
    },
    notify: (n: unknown) => void notices.push(n),
    confirmDialog: async (options: (typeof confirmAsks)[number]) => {
      confirmAsks.push(options);
      return confirmAnswer;
    },
  } as never,
  stores: { useCatalogStore, useUIStore, create: makeStore } as never,
  i18n: { t: english, useT: () => english } as never,
  dock: {
    togglePanel: (id: string) => dockToggles.push(id),
    isPanelOpen: (id: string) => id === "com.safelight.collections.panel" && panelOpen,
  },
  library: {
    photoDrag: {
      read: (e: { ids?: string[] }) => e.ids ?? null,
      has: (e: { dataTransfer: { types: string[] } | null }) => e.dataTransfer?.types.includes(PHOTOS_TYPE) ?? false,
    },
  },
  settings: {
    get: <T,>(k: string, fb: T): T => (settingsMap.has(k) ? (settingsMap.get(k) as T) : fb),
    set: (k: string, v: unknown) => settingsMap.set(k, v),
    onChange: (cb: (key: string, value: unknown) => void) => {
      settingsListeners.add(cb);
      return () => settingsListeners.delete(cb);
    },
  },
} as never);

initCollectionsStore();

// ── init: loads, sanitizes, adopts persisted target ──────────────────────────

assert.deepEqual(
  cs.getState().collections.map((c) => c.id),
  ["seed"],
  "junk entry dropped on load",
);
assert.equal(cs.getState().targetId, "seed");


// ── activation: predicate + folder null + guarded subscription ───────────────

assert.equal(activePredicate(), null);
assert.deepEqual(activeReads(), [], "with no collection active the filter reads no photo field");
toggleActive("seed");
assert.equal(cs.getState().activeId, "seed");
assert.deepEqual(folderWrites, [null], "activating nulls the folder source");
assert.deepEqual(activeReads(), [], "a regular collection goes by photo id alone");
const pred = activePredicate();
assert.ok(pred, "active predicate exists");
assert.ok(pred!(photo("p1", 5) as never));
assert.ok(!pred!(photo("p2", 2) as never));

// Our own folder write didn't deactivate; an external one does.
assert.equal(cs.getState().activeId, "seed");
useUIStore.getState().setActiveFolder("2027");
assert.equal(cs.getState().activeId, null, "picking a folder deactivates");
assert.equal(useUIStore.getState().activeFolder, "2027", "and the grid stays on the folder picked");
assert.equal(activePredicate(), null);

// Toggle on, toggle off: the second click goes back to the folder it left.
toggleActive("seed");
assert.equal(cs.getState().activeId, "seed");
assert.equal(useUIStore.getState().activeFolder, null);
toggleActive("seed");
assert.equal(cs.getState().activeId, null);
assert.equal(useUIStore.getState().activeFolder, "2027", "clicking the shown collection again goes back to the folder");
assert.equal(cs.getState().activeId, null, "going back doesn't count as picking a folder");

// Moving between collections keeps the folder the first one left.
saveSmart(null, "Any", "all", []);
const anyId = cs.getState().collections.find((c) => c.name === "Any")!.id;
toggleActive("seed");
toggleActive(anyId);
assert.equal(cs.getState().activeId, anyId);
toggleActive(anyId);
assert.equal(useUIStore.getState().activeFolder, "2027", "back to the folder shown before any collection");

// A folder picked while a collection is shown is where the grid stays.
toggleActive("seed");
useUIStore.getState().setActiveFolder("2026/trip");
toggleActive("seed");
toggleActive("seed");
assert.equal(useUIStore.getState().activeFolder, "2026/trip", "the folder picked last is the one gone back to");
deleteAction(anyId);

// The grid's Clear filters (the filter's onClear) goes back the same way.
useUIStore.getState().setActiveFolder("2027");
toggleActive("seed");
dismissCollection();
assert.equal(cs.getState().activeId, null, "Clear filters dismisses the collection");
assert.equal(useUIStore.getState().activeFolder, "2027", "and the grid goes back to the folder it left");
folderWrites.length = 0;
dismissCollection();
assert.deepEqual(folderWrites, [], "with nothing shown, Clear filters leaves the folder alone");

// Deleting the shown collection goes back too; deleting another one doesn't
// touch the grid.
saveSmart(null, "Doomed shown", "all", []);
const shownId = cs.getState().collections.find((c) => c.name === "Doomed shown")!.id;
toggleActive(shownId);
deleteAction(shownId);
assert.equal(cs.getState().activeId, null);
assert.equal(useUIStore.getState().activeFolder, "2027", "deleting the shown collection goes back to the folder");
saveSmart(null, "Doomed other", "all", []);
const otherId = cs.getState().collections.find((c) => c.name === "Doomed other")!.id;
toggleActive("seed");
deleteAction(otherId);
assert.equal(cs.getState().activeId, "seed", "deleting another collection keeps the shown one");
assert.equal(useUIStore.getState().activeFolder, null);
toggleActive("seed");
assert.equal(useUIStore.getState().activeFolder, "2027");

// ── smart collections: save, activate, live count ────────────────────────────

const saved = saveSmart(null, "Keepers", "all", [{ field: "rating", op: "atleast", value: "4" }]);
assert.equal(saved.ok, true);
const keepers = cs.getState().collections.find((c) => c.name === "Keepers") as SmartCollection;
assert.equal(keepers.kind, "smart");
assert.equal(saveSmart(null, "keepers", "all", []).ok, false, "name collision rejected");
assert.equal(saveSmart(null, "   ", "all", []).ok, false, "blank name rejected");
const unreadable = saveSmart(null, "Bad ISO", "all", [{ field: "iso", op: "atleast", value: "abc" }]);
assert.equal(unreadable.ok, false, "a value the rules can't read is refused");
assert.match(unreadable.reason ?? "", /ISO.*“abc”/, "and the reason names the field and the value");
assert.ok(!cs.getState().collections.some((c) => c.name === "Bad ISO"), "nothing is saved");
const keptRules = keepers.rules.map((r) => ({ ...r }));
assert.equal(saveSmart(keepers.id, "Keepers", "all", [{ field: "iso", op: "atleast", value: "abc" }]).ok, false);
assert.deepEqual(keepers.rules, keptRules, "an edit with an unreadable value leaves the rules as they were");

assert.equal(smartMatchCount("all", keepers.rules), 2, "p1 and p3 rate ≥ 4");

toggleActive(keepers.id);
assert.equal(activeReads(), undefined, "a smart collection's rules may read any field");
const smartPred = activePredicate()!;
assert.ok(smartPred(photo("x", 4) as never));
assert.ok(!smartPred(photo("x", 3) as never));

// Editing the active smart collection re-derives the predicate on next read.
saveSmart(keepers.id, "Keepers", "all", [{ field: "rating", op: "atleast", value: "5" }]);
assert.ok(!activePredicate()!(photo("x", 4) as never));

// ── membership actions ───────────────────────────────────────────────────────

notices.length = 0;
addPhotosTo("seed", ["p2", "p1"]);
const seed = () => cs.getState().collections.find((c) => c.id === "seed") as Collection;
assert.deepEqual(seed().memberIds, ["p1", "gone", "p2"], "dedup keeps existing order");
addPhotosTo("seed", ["p2"]);
removePhotosFrom("seed", ["p1"]);
assert.deepEqual(seed().memberIds, ["gone", "p2"]);
assert.deepEqual(
  notices,
  ["Added 1 to “Seeded”", "Already in “Seeded”", "Removed 1 from “Seeded”"],
  "membership changes are told in core's notices",
);

// ── rename: a refused name is told in a notice that goes by itself ──────────
// A warning would stay until dismissed, long after the row went back to its
// old name; the notice says what happened instead and leaves with core's timer.

notices.length = 0;
const refused = renameAction("seed", "   ");
assert.equal(refused.ok, false);
assert.deepEqual(notices, [{ message: "Name can't be empty, so “Seeded” kept its name", tone: "info" }]);
notices.length = 0;
const clashId = createRegular("Mountains");
assert.equal(renameAction("seed", "mountains").ok, false);
assert.deepEqual(notices, [{ message: "“Mountains” already exists, so “Seeded” kept its name", tone: "info" }]);
deleteAction(clashId);

// ── closing the panel takes its collection off the grid ─────────────────────
// With the panel gone nothing on screen says why the grid is filtered, so its
// ✕ puts the grid back on the folder the collection left. Moving it to another
// rail or floating it remounts it, and another module's dock unmounts it; the
// collection stays shown through both.

dismissCollection();
const folderBeforeClose = useUIStore.getState().activeFolder;
toggleActive("seed");
assert.equal(cs.getState().activeId, "seed");
let unmount = panelMounted();
panelOpen = true;
unmount();
assert.equal(cs.getState().activeId, "seed", "a panel moved or floated keeps its collection shown");
unmount = panelMounted();
useUIStore.setState({ activeModule: "develop" });
panelOpen = false;
unmount();
assert.equal(cs.getState().activeId, "seed", "leaving for another module keeps it shown");
useUIStore.setState({ activeModule: "library" });
unmount = panelMounted();
panelOpen = false;
unmount();
assert.equal(cs.getState().activeId, null, "the panel's ✕ takes the collection off the grid");
assert.equal(useUIStore.getState().activeFolder, folderBeforeClose, "and the grid goes back to the folder it left");
panelOpen = true;

// ── shown collection's icon: a preference, the row's text by default ────────
// Neutral's accent is a near-black fill colour, so an accent icon on the
// selected row looked disabled; the row's own text brightens with it.

assert.equal(ICON_SETTING.type, "select");
assert.equal(ICON_SETTING.default, "text");
assert.deepEqual(ICON_SETTING.type === "select" ? ICON_SETTING.options.map((o) => o.value) : [], ["text", "accent"]);
assert.equal(cs.getState().shownIcon, "text");
fireSettings(ICON_SETTING.key, "accent");
assert.equal(cs.getState().shownIcon, "accent", "a change in Preferences reaches the panel");
fireSettings(ICON_SETTING.key, "bogus");
assert.equal(cs.getState().shownIcon, "text", "an unknown value falls back to the default");

// ── B-flow: no target → Quick Collection; all-members toggle removes ─────────

setTarget(null);
toggleTargetMembership([]);
assert.equal(
  cs.getState().collections.some((c) => c.name === "Quick Collection"),
  false,
  "empty targets never create anything",
);
toggleTargetMembership(["p1", "p3"]);
const quick = () => cs.getState().collections.find((c) => c.name === "Quick Collection") as Collection;
assert.ok(quick(), "Quick Collection created on first use");
assert.equal(cs.getState().targetId, quick().id);
assert.deepEqual(quick().memberIds, ["p1", "p3"]);
toggleTargetMembership(["p1"]);
assert.deepEqual(quick().memberIds, ["p3"], "all-members selection toggles off");
toggleTargetMembership(["p1", "p3"]);
assert.deepEqual(quick().memberIds, ["p3", "p1"], "partial selection completes membership");

// ── persistence: debounced, flushable ────────────────────────────────────────

flushPersist();
const persisted = settingsMap.get("data") as { collections: { id: string }[] };
assert.ok(
  persisted.collections.some((c) => c.id === quick().id),
  "flush writes the current file",
);
assert.equal(settingsMap.get("targetId"), quick().id);

// ── add-to: the chooser mounts over the window, the panel is never touched ──

const Chooser = () => null;
const close = () => {};
openAddTo(["p1"], Chooser);
assert.equal(dockToggles.length, 0, "the chooser never opens, closes or collapses the panel");
assert.deepEqual(cs.getState().dialog, { kind: "none" }, "nothing waits in the panel to pop up later");
assert.equal(mountedDialogs.length, 1, "the chooser is mounted through core's dialogue host");
const chooser = mountedDialogs[0]({ close });
assert.equal(chooser.type, Chooser);
assert.deepEqual(chooser.props.photoIds, ["p1"]);
assert.equal(chooser.props.close, close, "Done and Esc take the chooser down");
openAddTo([], Chooser);
assert.equal(mountedDialogs.length, 1, "no photos, no chooser");

// ── create from the chooser: the same naming rule as rename and Save ────────

notices.length = 0;
const before = cs.getState().collections.length;
const clash = createAndAddTo("seeded", ["p1"]);
assert.deepEqual(clash, { ok: false, reason: "“Seeded” already exists" }, "an existing name is refused, not suffixed");
assert.equal(cs.getState().collections.length, before, "nothing is created on a clash");
assert.equal(createAndAddTo("   ", ["p1"]).ok, false, "a blank name is refused");
const made = createAndAddTo("  Fresh  ", ["p1"]);
assert.equal(made.ok, true);
const fresh = cs.getState().collections.find((c) => c.name === "Fresh") as Collection;
assert.ok(fresh, "a free name is created as typed, trimmed");
assert.deepEqual(fresh.memberIds, ["p1"], "and the photos join it");
assert.equal(cs.getState().editingId, null, "the panel row isn't put into rename");
deleteAction(fresh.id);

// ── drag over: the drop effect is one the drag allows ───────────────────────

assert.equal(photoDropEffect("move"), "move", "the grid's move-only drag is taken as a move");
assert.equal(photoDropEffect("copyMove"), "copy", "adding is a copy when the drag allows one");
assert.equal(photoDropEffect("copy"), "copy");
assert.equal(photoDropEffect("all"), "copy");
assert.equal(photoDropEffect("uninitialized"), "copy");
assert.equal(photoDropEffect("linkMove"), "move");
assert.equal(photoDropEffect("link"), "link");
assert.equal(photoDropEffect("none"), "none");

const overWith = (types: string[], effectAllowed: string) => ({
  dataTransfer: { types, effectAllowed, dropEffect: "none" },
});
const gridDrag = overWith([PHOTOS_TYPE], "move");
assert.equal(acceptPhotoDrag(gridDrag as never), true, "a photo drag from the grid is taken");
assert.equal(gridDrag.dataTransfer.dropEffect, "move", "Chromium drops only an effect the source allows");
const shared = overWith([PHOTOS_TYPE], "copyMove");
assert.equal(acceptPhotoDrag(shared as never), true);
assert.equal(shared.dataTransfer.dropEffect, "copy");
assert.equal(acceptPhotoDrag(overWith(["text/plain"], "copy") as never), false, "other drags are left alone");
assert.equal(acceptPhotoDrag(overWith([PHOTOS_TYPE], "none") as never), false, "a drag that allows nothing is refused");
assert.equal(acceptPhotoDrag({ dataTransfer: null } as never), false);

// ── double-click to rename leaves the grid's source where it was ────────────

useUIStore.getState().setActiveFolder("");
deactivateCollection();
folderWrites.length = 0;
toggleActive("seed");
renameFromDoubleClick("seed");
assert.equal(cs.getState().activeId, null, "the double-click's first click doesn't activate");
assert.equal(useUIStore.getState().activeFolder, "", "the picked folder is restored, not left on All Photos");
assert.equal(cs.getState().editingId, "seed", "the row goes into rename");
setEditing(null);

toggleActive("seed");
toggleActive("seed");
renameFromDoubleClick("seed");
assert.equal(cs.getState().activeId, "seed", "double-clicking the active row keeps it active");
assert.equal(useUIStore.getState().activeFolder, null, "and keeps the grid on the collection's source");
setEditing(null);
toggleActive("seed");
assert.equal(useUIStore.getState().activeFolder, "", "a later click still goes back to the folder");

deactivateCollection();
useUIStore.getState().setActiveFolder("2026/trip");
toggleActive("seed");
useUIStore.getState().setActiveFolder("2027");
renameFromDoubleClick("seed");
assert.equal(useUIStore.getState().activeFolder, "2027", "a stale click is never reverted");
assert.equal(cs.getState().activeId, null);
setEditing(null);

// Putting the grid back means it shows the collection for a moment; the
// preference to show the collection being renamed leaves the first click be.
assert.equal(DOUBLE_CLICK_SETTING.type, "select");
assert.equal(DOUBLE_CLICK_SETTING.default, "restore", "by default the grid goes back to what it showed");
assert.deepEqual(
  DOUBLE_CLICK_SETTING.type === "select" ? DOUBLE_CLICK_SETTING.options.map((o) => o.value) : [],
  ["restore", "show"],
);
settingsMap.set(DOUBLE_CLICK_SETTING.key, "show");
useUIStore.getState().setActiveFolder("");
deactivateCollection();
folderWrites.length = 0;
toggleActive("seed");
renameFromDoubleClick("seed");
assert.equal(cs.getState().activeId, "seed", "the collection being renamed stays shown");
assert.deepEqual(folderWrites, [null], "the folder source is written once, never put back");
assert.equal(cs.getState().editingId, "seed");
setEditing(null);

// The active row: its double-click's first click turned it off; showing the
// collection means turning it back on.
toggleActive("seed");
renameFromDoubleClick("seed");
assert.equal(cs.getState().activeId, "seed", "the shown collection stays shown while it's renamed");
assert.equal(useUIStore.getState().activeFolder, null, "the grid stays on the collection");
assert.equal(cs.getState().editingId, "seed");
setEditing(null);
toggleActive("seed");
assert.equal(useUIStore.getState().activeFolder, "", "a later click still goes back to the folder");
deactivateCollection();
settingsMap.delete(DOUBLE_CLICK_SETTING.key);

// A double-click's first click switches the grid, so the grid flashes before
// the double-click puts it back. The preference to wait out a double-click
// switches only once one is ruled out; by default a click switches at once.
assert.equal(CLICK_SETTING.type, "select");
assert.equal(CLICK_SETTING.default, "now", "by default a click switches the grid at once");
assert.deepEqual(CLICK_SETTING.type === "select" ? CLICK_SETTING.options.map((o) => o.value) : [], ["now", "wait"]);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
useUIStore.getState().setActiveFolder("");
clickRow("seed", 1);
assert.equal(cs.getState().activeId, "seed", "the default switches at once");
clickRow("seed", 2);
assert.equal(cs.getState().activeId, "seed", "a double-click's second click is left to the double-click");
clickRow("seed", 1);
assert.equal(cs.getState().activeId, null);

settingsMap.set(CLICK_SETTING.key, "wait");
folderWrites.length = 0;
clickRow("seed", 1);
assert.equal(cs.getState().activeId, null, "waiting: the click hasn't switched yet");
renameFromDoubleClick("seed");
await sleep(CLICK_WAIT_MS + 30);
assert.equal(cs.getState().activeId, null, "the double-click took the waiting click");
assert.deepEqual(folderWrites, [], "so the grid never switched");
assert.equal(cs.getState().editingId, "seed", "and the row went into rename");
setEditing(null);
clickRow("seed", 1);
await sleep(CLICK_WAIT_MS + 30);
assert.equal(cs.getState().activeId, "seed", "a single click switches once the wait is over");
clickRow("seed", 0);
assert.equal(cs.getState().activeId, null, "Enter and Space never wait");
assert.equal(useUIStore.getState().activeFolder, "");

// Waiting, with the preference to show the collection being renamed: the
// double-click still shows it, though its first click never switched.
settingsMap.set(DOUBLE_CLICK_SETTING.key, "show");
clickRow("seed", 1);
renameFromDoubleClick("seed");
await sleep(CLICK_WAIT_MS + 30);
assert.equal(cs.getState().activeId, "seed", "waiting + show: the renamed collection is shown");
assert.equal(useUIStore.getState().activeFolder, null, "and the grid is on the collection");
assert.equal(cs.getState().editingId, "seed");
setEditing(null);
clickRow("seed", 1);
renameFromDoubleClick("seed");
await sleep(CLICK_WAIT_MS + 30);
assert.equal(cs.getState().activeId, "seed", "waiting + show: an already shown collection stays shown");
assert.equal(cs.getState().editingId, "seed");
setEditing(null);
toggleActive("seed");
assert.equal(useUIStore.getState().activeFolder, "", "a later click still goes back to the folder");
settingsMap.delete(DOUBLE_CLICK_SETTING.key);
settingsMap.delete(CLICK_SETTING.key);

// ── drops: the ids core's photo drag carries join a regular collection ───────

const dragWith = (ids?: string[]) => ({ dataTransfer: null, ids });
assert.equal(dropPhotos("seed", dragWith(["p3"])), true, "a photo drag is taken");
assert.ok(seed().memberIds.includes("p3"), "the dragged photo joins");
assert.equal(dropPhotos("seed", dragWith()), false, "a drag without photos is left alone");
removePhotosFrom("seed", ["p3"]);

// ── removal hygiene ──────────────────────────────────────────────────────────

pruneRemovedPhoto("p3");
flushRemovedPhotos();
assert.deepEqual(quick().memberIds, ["p1"]);
assert.deepEqual(seed().memberIds, ["gone", "p2"], "other ids untouched");

// Core reports a bulk removal one photo at a time, awaiting each extension's
// hook (other extensions may do file I/O in between): one prune, one bump.
const bulk = Array.from({ length: 1000 }, (_, i) => `bulk${i}`);
addPhotosTo("seed", bulk);
let bumps = 0;
const stopCounting = cs.subscribe((s, prev) => {
  if (s.revision !== prev.revision) bumps += 1;
});
for (const [i, id] of bulk.entries()) {
  pruneRemovedPhoto(id);
  await (i % 100 === 0 ? new Promise((r) => setTimeout(r, 0)) : Promise.resolve());
}
await new Promise((r) => setTimeout(r, 300));
stopCounting();
assert.equal(bumps, 1, "1,000 removals bump once");
assert.deepEqual(seed().memberIds, ["gone", "p2"], "every removed id pruned");

// ── delete: active + target fall back ────────────────────────────────────────

toggleActive(quick().id);
setTarget(quick().id);
deleteAction(quick().id);
assert.equal(cs.getState().activeId, null, "deleting the active collection deactivates");
assert.equal(cs.getState().targetId, null, "deleting the target clears it");
assert.equal(cs.getState().collections.some((c) => c.name === "Quick Collection"), false);

// ── delete from the menu: asks first, in the app's own danger dialogue ───────

const doomed = createRegular("Doomed");
confirmAnswer = false;
await confirmDeleteAction(doomed);
assert.equal(confirmAsks.length, 1, "delete asks before acting");
assert.equal(confirmAsks[0].variant, "danger");
assert.equal(confirmAsks[0].confirmLabel, "Delete");
assert.ok(confirmAsks[0].message.includes("“Doomed”"), "the ask names the collection");
assert.ok(cs.getState().collections.some((c) => c.id === doomed), "Cancel keeps the collection");
confirmAnswer = true;
await confirmDeleteAction(doomed);
assert.equal(cs.getState().collections.some((c) => c.id === doomed), false, "confirming deletes it");
await confirmDeleteAction("missing");
assert.equal(confirmAsks.length, 2, "an unknown id asks nothing");

// ── the collections command: photos into a named collection ──────────────────

const runCommand = async (words: string[], ids: string[]) => {
  const printed: string[] = [];
  let result: unknown;
  await collectionsCommand().run({
    words,
    photos: ids.map((id) => photo(id, 0)),
    print: (line: string) => void printed.push(line),
    result: (value: unknown) => {
      result = value;
    },
  } as never);
  return { printed, result };
};
const named = (name: string) => cs.getState().collections.find((c) => c.name === name);

saveSmart(null, "Best", "all", [{ field: "rating", op: "atleast", value: "4" }]);
const others = structuredClone(cs.getState().collections);
const stateBefore = { activeId: cs.getState().activeId, targetId: cs.getState().targetId };
notices.length = 0;

assert.deepEqual((await runCommand(["add", "Iceland"], ["p1", "p2"])).result, { name: "Iceland", added: 2, created: true });
assert.deepEqual((named("Iceland") as Collection).memberIds, ["p1", "p2"], "a missing collection is made");
assert.equal(cs.getState().editingId, null, "without opening its name for typing");

assert.deepEqual((await runCommand(["add", " iceland "], ["p2", "p3"])).result, { name: "Iceland", added: 1, created: false });
assert.deepEqual((named("Iceland") as Collection).memberIds, ["p1", "p2", "p3"], "a photo already in isn't added again");
assert.deepEqual((await runCommand(["add", "Iceland"], ["p1", "p2", "p3"])).result, { name: "Iceland", added: 0, created: false });

await runCommand(["add", "North", "coast"], ["p1"]);
assert.ok(named("North coast"), "a name typed without quotes keeps its words");

await assert.rejects(runCommand(["add", "best"], ["p1"]), /“Best” is a smart collection/);
await assert.rejects(runCommand(["add", "  "], ["p1"]), /Name can't be empty/);
await assert.rejects(runCommand(["add", "Empty"], []), /No photos to add/);
assert.equal(named("Empty"), undefined, "nothing is made without photos");
assert.deepEqual((await runCommand([], ["p1"])).printed, collectionsCommand().usage, "no verb shows the usage");
await assert.rejects(runCommand(["drop", "Iceland"], ["p1"]), /collections add/);

assert.deepEqual(cs.getState().collections.slice(0, others.length), others, "every other collection is as it was, smart ones included");
assert.deepEqual({ activeId: cs.getState().activeId, targetId: cs.getState().targetId }, stateBefore, "the grid and the target stay");
assert.deepEqual(notices, [], "the console says it, not a notice");
flushPersist();
assert.deepEqual((settingsMap.get("data") as { collections: unknown[] }).collections, cs.getState().collections, "and it is saved");

// ── cross-window adoption ────────────────────────────────────────────────────

useUIStore.getState().setActiveFolder("2026/trip");
toggleActive("seed");
setTarget("seed");
fireSettings("data", {
  version: 1,
  collections: [{ id: "other", name: "From another window", kind: "collection", memberIds: [] }],
});
assert.deepEqual(cs.getState().collections.map((c) => c.id), ["other"]);
assert.equal(cs.getState().activeId, null, "vanished active drops");
assert.equal(useUIStore.getState().activeFolder, "2026/trip", "and the grid goes back to the folder it left");
assert.equal(cs.getState().targetId, null, "vanished target drops");

fireSettings("targetId", "other");
assert.equal(cs.getState().targetId, "other");

// createRegular auto-name + inline rename state.
const newId = createRegular();
assert.equal(cs.getState().editingId, newId);
assert.ok(cs.getState().collections.some((c) => c.id === newId && c.name === "New Collection"));

deactivateCollection();
assert.equal(cs.getState().activeId, null);

// ── dispose: detached listeners stop reacting ────────────────────────────────

toggleActive("other");
assert.equal(cs.getState().activeId, "other");
disposeCollectionsStore();
useUIStore.getState().setActiveFolder("2028");
assert.equal(cs.getState().activeId, "other", "disposed folder listener no longer deactivates");
fireSettings("data", { version: 1, collections: [] });
assert.equal(cs.getState().collections.length, 2, "disposed settings listener no longer adopts");
const lateUnmount = panelMounted();
panelOpen = false;
lateUnmount();
assert.equal(cs.getState().activeId, "other", "a panel unmounted after the extension stopped changes nothing");

console.log("OK — store.test.ts");
