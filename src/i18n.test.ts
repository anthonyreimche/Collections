// Collections in the interface's language (Safelight 3.2.11, #326). Its text is
// keyed by the English: the panel, its dialogues, notices and the grid menu's
// labels read it through api.i18n, the model's reasons through the translator
// the store hands it, and what it registers (the panel's title, Preferences ▸
// Collections, the shortcut's name) Safelight translates under the same keys.
// Every locale file translates every key the extension shows: each t("…") in
// the source, the rule editor's vocabulary, what activate registers, and what
// the store and the model say while they work. Collection names stay as typed.
// Run: node --experimental-strip-types --import ./src/test-support/tsx-loader.mjs src/i18n.test.ts

import assert from "node:assert";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { english } from "./model/text.ts";
import { countLabel, nameProblem, renameCollection } from "./model/collections.ts";
import { ruleProblem } from "./model/rules.ts";
import { FIELD_DEFS, valueHint, type Rule } from "./model/types.ts";
import { shutterSeconds } from "./test-support/shutter-seconds.ts";

type Message = string | Record<string, string>;
type Values = Readonly<Record<string, string | number>>;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES = join(ROOT, "locales");
const manifest = JSON.parse(readFileSync(join(ROOT, "safelight.json"), "utf8")) as {
  name: string;
  minAppVersion: string;
  languages: { available: string[] };
};
const locale = (code: string): Record<string, Message> => JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholdersOf = (message: Message): string[] => {
  const forms = typeof message === "string" ? [message] : Object.values(message);
  return [...new Set(forms.flatMap((f) => [...f.matchAll(/\{(\w+)\}/g)].map((m) => m[1])))].sort();
};

// ── a recording api.i18n over the language the test sets ────────────────────

let language = "en";
let messages: Record<string, Message> = {};
const asked = new Set<string>();

/** Picks the plural form by `count` and fills `{name}` placeholders, as core does. */
function t(key: string, values?: Values): string {
  asked.add(key);
  const message = messages[key] ?? key;
  if (typeof message === "string") return english(message, values);
  const count = values?.count;
  const form = typeof count === "number" ? (message[new Intl.PluralRules(language).select(count)] ?? message.other) : message.other;
  return english(form, values);
}
function speak(code: string): void {
  language = code;
  messages = code === "en" ? locale("en") : locale(code);
}

// ── a stand-in Safelight API with what activate and the store touch ─────────

type Patch<S> = Partial<S> | ((s: S) => Partial<S>);
function makeStore<S extends object>(init: S | ((set: (patch: Patch<S>) => void, get: () => S) => S)) {
  const listeners = new Set<(s: S, prev: S) => void>();
  const get = () => state;
  const set = (patch: Patch<S>) => {
    const prev = state;
    state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
    listeners.forEach((l) => l(state, prev));
  };
  let state: S = typeof init === "function" ? init(set, get) : init;
  const hook = <T,>(selector?: (s: S) => T) => (selector ? selector(state) : state);
  return Object.assign(hook, {
    getState: get,
    setState: set,
    subscribe: (l: (s: S, prev: S) => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  });
}

interface Field {
  label: string;
  hint?: string;
  options?: { label: string }[];
}
interface MenuItem {
  label: string | ((ids: string[]) => string);
}
const registered = {
  panels: [] as { title: string }[],
  settings: [] as { title?: string; fields: Field[] }[],
  keys: [] as { label: string }[],
  menus: [] as MenuItem[],
};
const notices: unknown[] = [];
const confirms: { title: string; message: string; confirmLabel?: string }[] = [];
const settingsMap = new Map<string, unknown>();
let targets: string[] = [];

const element = (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({
  type,
  props: { ...props, children: children.length === 1 ? children[0] : children },
});

const fakeApi = {
  version: 1,
  extensionId: "com.safelight.collections",
  react: { createElement: element, Fragment: Symbol("Fragment") },
  ui: {
    tokens: {},
    notify: (n: unknown) => void notices.push(n),
    openDialog: () => () => {},
    confirmDialog: async (o: (typeof confirms)[number]) => {
      confirms.push(o);
      return false;
    },
  },
  i18n: { t, useT: () => t, language: () => language, useLanguage: () => language, onChange: () => () => {} },
  catalog: { targetIds: () => targets },
  stores: {
    useCatalogStore: makeStore({ photos: [{ id: "p1" }, { id: "p2" }], selectedIds: new Set<string>(), activePhotoId: null }),
    useUIStore: makeStore({ activeModule: "library", activeFolder: null as string | null, setActiveFolder: () => {} }),
    create: makeStore,
  },
  dock: { togglePanel: () => {}, isPanelOpen: () => true },
  library: { photoDrag: { read: () => null, has: () => false }, shutterSeconds },
  settings: {
    get: <T,>(k: string, fb: T): T => (settingsMap.has(k) ? (settingsMap.get(k) as T) : fb),
    set: (k: string, v: unknown) => void settingsMap.set(k, v),
    onChange: () => () => {},
  },
  registerPanel: (c: { title: string }) => void registered.panels.push(c),
  registerSettings: (c: { title?: string; fields: Field[] }) => void registered.settings.push(c),
  registerGridFilter: () => {},
  registerGridMenuItem: (c: MenuItem) => void registered.menus.push(c),
  registerKeybinding: (c: { label: string }) => void registered.keys.push(c),
  registerCatalogHooks: () => {},
  commands: { register: () => {} },
  registerStylesheet: () => {},
  unregisterStylesheet: () => {},
};

const { activate } = await import("./index.tsx");
const store = await import("./store.ts");
const { CountText } = await import("./ui/CountText.tsx");
activate(fakeApi as never);

// ── every key Collections shows ──────────────────────────────────────────────

const keys = new Set<string>([manifest.name]);

// What activate registers, which core translates under the same keys.
for (const p of registered.panels) keys.add(p.title);
for (const k of registered.keys) keys.add(k.label);
for (const s of registered.settings) {
  if (s.title) keys.add(s.title);
  for (const f of s.fields) {
    keys.add(f.label);
    if (f.hint) keys.add(f.hint);
    for (const o of f.options ?? []) keys.add(o.label);
  }
}

// Each t("…") the source asks for by its English.
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.(test|d)\.ts$/.test(e.name) ? [join(dir, e.name)] : [],
  );
for (const file of sources(join(ROOT, "src"))) {
  for (const m of readFileSync(file, "utf8").matchAll(/\bt\(\s*("(?:[^"\\]|\\.)*")/g)) keys.add(JSON.parse(m[1]) as string);
}

// The rule editor's vocabulary: fields, operators, choices, value hints.
for (const def of FIELD_DEFS) {
  keys.add(def.label);
  for (const op of def.ops) {
    keys.add(op.label);
    const hint = valueHint(def, op.op);
    keys.add(hint.placeholder);
    if (hint.title) keys.add(hint.title);
  }
  for (const o of def.options ?? []) keys.add(o.label);
}

// What the model and the store say while they work.
const CTX = { now: Date.UTC(2027, 0, 15), shutterSeconds };
const unreadableRules: Rule[] = [
  { field: "rating", op: "atleast", value: "" },
  { field: "rating", op: "atleast", value: "abc" },
  { field: "shutter", op: "atleast", value: "fast" },
  { field: "captured", op: "lastdays", value: "a week" },
  { field: "captured", op: "before", value: "yesterday" },
  { field: "flag", op: "is", value: "maybe" },
  { field: "iso", op: "between", value: "800", value2: "100" },
];
for (const rule of unreadableRules) assert.ok(ruleProblem(rule, CTX, t), `${rule.field} ${rule.value} is refused`);
const seeded = [{ id: "a", name: "Birds", kind: "collection" as const, memberIds: [] }];
nameProblem(seeded, "", undefined, t);
nameProblem(seeded, "birds", undefined, t);
renameCollection(seeded, "gone", "x", t);
countLabel({ shown: 1, elsewhere: 2 }, t);
const panelFolder = store.createRegular();
targets = ["p1"];
store.toggleTargetMembership(targets);
store.toggleTargetMembership(targets);
store.addPhotosTo(panelFolder, ["p1"]);
store.addPhotosTo(panelFolder, ["p1"]);
store.renameAction(panelFolder, "   ");
await store.confirmDeleteAction(panelFolder);
for (const menu of registered.menus) {
  if (typeof menu.label === "function") for (const ids of [["p1"], ["p1", "p2"]]) menu.label(ids);
}
store.toggleActive(panelFolder);
for (const menu of registered.menus) {
  if (typeof menu.label === "function") for (const ids of [["p1"], ["p1", "p2"]]) menu.label(ids);
}
store.toggleActive(panelFolder);
for (const k of asked) keys.add(k);

// ── the manifest declares the languages it ships ─────────────────────────────

const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
assert.deepEqual([...manifest.languages.available].sort(), files, "the manifest declares exactly the locale files");
assert.equal(manifest.minAppVersion, "3.2.11", "it needs the Safelight that reads them");

// ── every language translates every key, with the same placeholders ─────────

const shown = [...keys].sort();
for (const code of manifest.languages.available.filter((c) => c !== "en")) {
  const table = locale(code);
  assert.deepEqual(shown.filter((k) => !(k in table)), [], `${code} is missing`);
  assert.deepEqual(Object.keys(table).filter((k) => !keys.has(k)), [], `${code} has unused`);
  const forms = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
  for (const k of shown) {
    assert.deepEqual(placeholdersOf(table[k]), placeholdersOf(k), `${code} ${k}`);
    const message = table[k];
    if (typeof message !== "string") assert.deepEqual(Object.keys(message).sort(), [...forms].sort(), `${code} ${k} has its plural forms`);
  }
}
const en = locale("en");
assert.deepEqual(Object.keys(en).filter((k) => !keys.has(k)), [], "en has unused");
for (const [k, message] of Object.entries(en)) {
  assert.equal(typeof message, "object", `en ${k} is a plural message`);
  assert.deepEqual(placeholdersOf(message), placeholdersOf(k), `en ${k}`);
}

// ── it speaks the language in use ────────────────────────────────────────────

speak("en");
assert.equal(t("Add {count} photos to collection", { count: 1 }), "Add 1 photo to collection", "one photo in English");
assert.equal(t("Matches {matched} of {count} photos", { matched: 2, count: 5 }), "Matches 2 of 5 photos");

speak("fr");
const fr = locale("fr");
assert.equal(CountText({ count: { shown: 1, elsewhere: 3 } }).props.title, english(String(fr["{shown} here · {elsewhere} in other projects"]), { shown: 1, elsewhere: 3 }));
const add = registered.menus.find((m) => typeof m.label === "function");
assert.ok(add && typeof add.label === "function");
assert.equal(add.label(["p1", "p2"]), english(String(fr["Add to collection… ({count})"]), { count: 2 }));

speak("de");
const de = locale("de");
const birds = store.createRegular("Vögel");
notices.length = 0;
store.renameAction(birds, "");
assert.deepEqual(notices, [
  {
    message: english(String(de["{reason}, so “{name}” kept its name"]), { reason: String(de["Name can't be empty"]), name: "Vögel" }),
    tone: "info",
  },
]);
notices.length = 0;
store.addPhotosTo(birds, ["p2"]);
assert.deepEqual(notices, [english(String(de["Added {count} to “{name}”"]), { count: 1, name: "Vögel" })], "the notice, the name as typed");

console.log("OK — i18n.test.ts");
