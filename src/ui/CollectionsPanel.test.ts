// The panel and the grid filter against a fake SafelightAPI, rendered through
// a tiny hook runtime: rows are kit list rows a keyboard reaches, and the
// grid's Clear filters puts the grid back on the folder a collection left.
// Run: node --experimental-strip-types --import ./src/test-support/tsx-loader.mjs src/ui/CollectionsPanel.test.ts

import assert from "node:assert";
import { english } from "../model/text.ts";

// ── mini zustand, selector-aware like core's stores ─────────────────────────

type Patch<S> = Partial<S> | ((s: S) => Partial<S>);
type Listener<S> = (s: S, prev: S) => void;
interface FakeStore<S> {
  <T>(selector?: (s: S) => T): T;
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
  const hook = (<T,>(selector?: (s: S) => T) => (selector ? selector(state) : state)) as FakeStore<S>;
  hook.getState = get;
  hook.setState = set;
  hook.subscribe = (l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  return hook;
}

// ── a hook runtime: slots in call order, which a fixed tree keeps stable ────

const slots: unknown[] = [];
const effects: (() => void | (() => void))[] = [];
let cursor = 0;
function slot<T>(init: () => T): [T, (v: T) => void] {
  const i = cursor++;
  if (!(i in slots)) slots[i] = init();
  return [slots[i] as T, (v: T) => void (slots[i] = v)];
}
const react = {
  Fragment: Symbol("Fragment"),
  createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({
    type,
    props: { ...props, children: children.length === 1 ? children[0] : children },
  }),
  useState: <T,>(init: T | (() => T)) => {
    const [value, set] = slot(() => (typeof init === "function" ? (init as () => T)() : init));
    return [value, (next: T | ((v: T) => T)) => set(typeof next === "function" ? (next as (v: T) => T)(value) : next)];
  },
  useRef: <T,>(init: T) => slot(() => ({ current: init }))[0],
  useMemo: <T,>(fn: () => T) => fn(),
  useCallback: <T,>(fn: T) => fn,
  useEffect: (effect: () => void | (() => void)) => void effects.push(effect),
  useLayoutEffect: () => {},
};

// The kit's pieces render as themselves, so a test can find them by type.
function List() {}
function ListRow() {}
function Badge() {}
function Button() {}
function TextInput() {}
function ContextMenu() {}
function Dialog() {}
function Checkbox() {}
function Select() {}
const KIT = new Set<unknown>([List, ListRow, Badge, Button, TextInput, ContextMenu, Dialog, Checkbox, Select]);

interface El {
  type: unknown;
  props: Record<string, unknown> & { children?: unknown };
}
const isEl = (n: unknown): n is El => typeof n === "object" && n !== null && "type" in n && "props" in n;

function expand(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(expand);
  if (!isEl(node)) return node;
  if (typeof node.type === "function" && !KIT.has(node.type)) {
    return expand((node.type as (p: unknown) => unknown)(node.props));
  }
  return { type: node.type, props: { ...node.props, children: expand(node.props.children) } };
}

function findAll(node: unknown, type: unknown, out: El[] = []): El[] {
  if (Array.isArray(node)) node.forEach((n) => findAll(n, type, out));
  else if (isEl(node)) {
    if (node.type === type) out.push(node);
    findAll(node.props.children, type, out);
  }
  return out;
}

const TOKENS = { accent: "var(--color-accent)", textMuted: "var(--color-text-muted)" };

// ── fake api ─────────────────────────────────────────────────────────────────

const useCatalogStore = makeStore({ photos: [] as { id: string }[], selectedIds: new Set<string>() });
interface FakeUIState {
  activeModule: string;
  activeFolder: string | null;
  setActiveFolder(path: string | null): void;
}
const useUIStore = makeStore<FakeUIState>((set) => ({
  activeModule: "library",
  activeFolder: "2027",
  setActiveFolder: (path) => set({ activeFolder: path }),
}));
const settingsMap = new Map<string, unknown>();
interface GridFilter {
  onClear?(): void;
}
let filter: GridFilter | null = null;
let Panel: (() => unknown) | null = null;
let panelOpen = true;

const fakeApi = {
  version: 1,
  extensionId: "com.safelight.collections",
  react,
  ui: {
    tokens: TOKENS,
    List,
    ListRow,
    Badge,
    Button,
    TextInput,
    Checkbox,
    Select,
    notify: () => {},
    confirmDialog: async () => true,
    openDialog: () => () => {},
  },
  components: { ContextMenu, Dialog },
  stores: { useCatalogStore, useUIStore, create: makeStore },
  i18n: { t: english, useT: () => english },
  library: { photoDrag: { read: () => null, has: () => false }, shutterSeconds: () => null },
  catalog: { targetIds: () => [] },
  dock: { isPanelOpen: () => panelOpen },
  settings: {
    get: <T,>(k: string, fb: T): T => (settingsMap.has(k) ? (settingsMap.get(k) as T) : fb),
    set: (k: string, v: unknown) => void settingsMap.set(k, v),
    onChange: () => () => {},
  },
  registerStylesheet: () => {},
  unregisterStylesheet: () => {},
  registerPanel: (p: { component: () => unknown }) => void (Panel = p.component),
  registerSettings: () => {},
  registerGridFilter: (f: GridFilter) => void (filter = f),
  registerGridMenuItem: () => {},
  registerKeybinding: () => {},
  registerCatalogHooks: () => {},
  commands: { register: () => {} },
};

const { activate } = await import("../index.tsx");
const store = await import("../store.ts");
activate(fakeApi as never);
const birds = store.createRegular("Birds");
const peaks = store.createRegular("Peaks");

function renderPanel(): unknown {
  cursor = 0;
  effects.length = 0;
  return expand(Panel!());
}
interface FocusEvent {
  currentTarget: { matches(selector: string): boolean };
}
type RowProps = Record<string, unknown> & {
  leading: El;
  onFocus(e: FocusEvent): void;
  onBlur(e: object): void;
  onPointerDown(e: object): void;
  onClick(e: { detail: number }): void;
  onDoubleClick(e: { preventDefault(): void }): void;
  onContextMenu(e: { preventDefault(): void; clientX: number; clientY: number }): void;
  onRenamingChange(renaming: boolean): void;
  onRename(name: string): void;
};
const rowFor = (id: string): RowProps => {
  const name = store.cs.getState().collections.find((c) => c.id === id)!.name;
  const row = findAll(renderPanel(), ListRow).find((r) => r.props.label === name);
  assert.ok(row, `a row for ${name}`);
  return row.props as RowProps;
};

// ── rows are kit list rows: each one a button Tab reaches ───────────────────

const lists = findAll(renderPanel(), List);
assert.equal(lists.length, 1, "the rows sit in the kit's list");
assert.equal(lists[0].props.ariaLabel, "Collections");
assert.deepEqual(
  findAll(lists[0], ListRow).map((r) => r.props.label),
  ["Birds", "Peaks"],
  "every collection is a kit list row, whose main button takes focus",
);
assert.equal(rowFor(birds).selected, false);

// Enter and Space click a focused button with no click count.
rowFor(birds).onClick({ detail: 0 });
assert.equal(store.cs.getState().activeId, birds, "Enter or Space shows the collection");
assert.equal(rowFor(birds).selected, true, "the shown collection is the selected row");
assert.equal(useUIStore.getState().activeFolder, null);
rowFor(birds).onClick({ detail: 0 });
assert.equal(store.cs.getState().activeId, null, "and again goes back");
assert.equal(useUIStore.getState().activeFolder, "2027");

// A double-click's second click is left to the double-click.
rowFor(peaks).onClick({ detail: 2 });
assert.equal(store.cs.getState().activeId, null);

// F2 on the focused row asks to rename; the row holds the field open.
assert.equal(rowFor(peaks).renaming, false);
rowFor(peaks).onRenamingChange(true);
assert.equal(store.cs.getState().editingId, peaks, "F2 puts the row into rename");
assert.equal(rowFor(peaks).renaming, true);
rowFor(peaks).onRename("Summits");
assert.equal(store.cs.getState().collections.find((c) => c.id === peaks)!.name, "Summits");
rowFor(peaks).onRenamingChange(false);
assert.equal(store.cs.getState().editingId, null, "Enter, Escape or leaving the field closes it");

// The menu's Rename holds the row's field open too.
store.setEditing(peaks);
assert.equal(rowFor(peaks).renaming, true);
store.setEditing(null);

// A double-click renames through the preference, never the row's own path.
let prevented = false;
rowFor(birds).onClick({ detail: 1 });
rowFor(birds).onDoubleClick({ preventDefault: () => void (prevented = true) });
assert.equal(prevented, true, "the row's own rename is kept shut");
assert.equal(store.cs.getState().editingId, birds, "the double-click puts the row into rename");
assert.equal(store.cs.getState().activeId, null, "and by default the grid stays as it was");
assert.equal(useUIStore.getState().activeFolder, "2027");
store.setEditing(null);

// Shift+F10 or the menu key fires contextmenu on the focused button.
assert.equal(findAll(renderPanel(), ContextMenu).length, 0);
rowFor(birds).onContextMenu({ preventDefault: () => {}, clientX: 12, clientY: 34 });
const menus = findAll(renderPanel(), ContextMenu);
assert.equal(menus.length, 1, "the row's menu opens from the keyboard");
assert.deepEqual([menus[0].props.x, menus[0].props.y], [12, 34]);
assert.deepEqual(
  (menus[0].props.items as { label: string }[]).map((i) => i.label),
  ["Rename", "Duplicate", "Set as target collection", "Delete…"],
);

// ── keys: a row reached by keyboard keeps them from core's shortcuts ────────
// Core's shortcuts listen on the window ahead of the row, so F2 on a focused
// row opened Rename photo whenever a photo was selected, and Tab hid every
// panel. A row reached by keyboard marks itself as owning its keys, as core's
// own keyboard editors do; one under the pointer leaves the photo shortcuts
// (rating, flags, B) to core, as clicking a folder does.

const byKeyboard: FocusEvent = { currentTarget: { matches: (s) => s === ":focus-visible" } };
const byPointer: FocusEvent = { currentTarget: { matches: () => false } };
const CAPTURE = "data-keyboard-capture";
assert.equal(rowFor(birds)[CAPTURE], undefined, "an unfocused row leaves keys to core");
rowFor(birds).onFocus(byKeyboard);
assert.equal(rowFor(birds)[CAPTURE], "", "a row reached by keyboard keeps F2 and Tab");
assert.equal(rowFor(peaks)[CAPTURE], undefined, "only that row");
rowFor(birds).onPointerDown({});
assert.equal(rowFor(birds)[CAPTURE], undefined, "a click on it hands the photo shortcuts back");
rowFor(birds).onFocus(byKeyboard);
rowFor(birds).onBlur({});
assert.equal(rowFor(birds)[CAPTURE], undefined, "and so does leaving it");
rowFor(birds).onFocus(byPointer);
assert.equal(rowFor(birds)[CAPTURE], undefined, "a row clicked into focus leaves keys to core");

// ── the shown collection's icon follows the row's text by default ──────────

const iconColour = (id: string) => (rowFor(id).leading.props.style as { color?: string }).color;
rowFor(birds).onClick({ detail: 0 });
assert.equal(iconColour(birds), undefined, "the shown row's icon brightens with its text");
assert.equal(iconColour(peaks), TOKENS.textMuted, "the others stay muted");
settingsMap.set("shownIcon", "accent");
store.cs.setState({ shownIcon: "accent" });
assert.equal(iconColour(birds), TOKENS.accent, "the preference can take the accent");
store.cs.setState({ shownIcon: "text" });
settingsMap.delete("shownIcon");
rowFor(birds).onClick({ detail: 0 });

// ── closing the panel puts the grid back ────────────────────────────────────

rowFor(birds).onClick({ detail: 0 });
renderPanel();
const cleanups = effects.map((effect) => effect());
panelOpen = false;
for (const cleanup of cleanups) if (typeof cleanup === "function") cleanup();
assert.equal(store.cs.getState().activeId, null, "the panel's ✕ takes the collection off the grid");
assert.equal(useUIStore.getState().activeFolder, "2027", "and the grid goes back to the folder it left");
panelOpen = true;

// ── the grid's Clear filters goes back to the folder the collection left ────

rowFor(birds).onClick({ detail: 1 });
assert.equal(useUIStore.getState().activeFolder, null);
filter!.onClear!();
assert.equal(store.cs.getState().activeId, null, "Clear filters dismisses the collection");
assert.equal(useUIStore.getState().activeFolder, "2027", "and the grid goes back to the folder it left");

// ── the chooser's new-collection field has a name, not only a placeholder ───

{
  const { AddToDialog } = await import("./AddToDialog.tsx");
  slots.length = 0;
  cursor = 0;
  const dialog = expand(AddToDialog({ photoIds: ["p1"], close: () => {} }));
  const field = findAll(dialog, TextInput).find((f) => f.props.placeholder === "New collection…");
  assert.ok(field, "the chooser offers a new collection");
  assert.equal(field.props["aria-label"], "New collection name", "a screen reader names the field");
}

// ── the rule editor's operator picker takes its own column ──────────────────

{
  const { SmartEditor } = await import("./SmartEditor.tsx");
  const { CLASS } = await import("./styles.ts");
  slots.length = 0;
  cursor = 0;
  const editor = expand(SmartEditor({ collectionId: null }));
  const divs = findAll(editor, "div");
  const holding = (aria: string) =>
    divs.find((d) => isEl(d.props.children) && d.props.children.type === Select && d.props.children.props.ariaLabel === aria);
  assert.equal(holding("Rule operator")?.props.className, CLASS.ruleOp, "the operator sits in a column sized for its longest label");
  assert.equal(holding("Rule field")?.props.className, CLASS.ruleChoice, "the field takes the rest of the row");
}

console.log("OK — CollectionsPanel.test.ts");
