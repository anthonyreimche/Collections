//#region src/runtime.ts
let React;
let api;
let ui;
function initRuntime(a) {
	api = a;
	React = a.react;
	ui = a.ui;
}
//#endregion
//#region src/model/types.ts
const EMPTY_FILE = {
	version: 1,
	collections: []
};
const is = (values = 1) => ({
	op: "is",
	label: "is",
	values
});
const isnot = (values = 1) => ({
	op: "isnot",
	label: "is not",
	values
});
const contains = {
	op: "contains",
	label: "contains",
	values: 1
};
const ncontains = {
	op: "ncontains",
	label: "doesn't contain",
	values: 1
};
const numeric = [
	is(),
	{
		op: "atleast",
		label: "is at least",
		values: 1
	},
	{
		op: "atmost",
		label: "is at most",
		values: 1
	},
	{
		op: "between",
		label: "is between",
		values: 2
	}
];
const dated = [
	{
		op: "lastdays",
		label: "is in the last (days)",
		values: 1
	},
	{
		op: "notlastdays",
		label: "is not in the last (days)",
		values: 1
	},
	{
		op: "before",
		label: "is before",
		values: 1
	},
	{
		op: "after",
		label: "is after",
		values: 1
	},
	{
		op: "between",
		label: "is between",
		values: 2
	}
];
const FIELD_DEFS = [
	{
		field: "rating",
		label: "Rating",
		kind: "number",
		ops: [
			is(),
			{
				op: "atleast",
				label: "is at least",
				values: 1
			},
			{
				op: "atmost",
				label: "is at most",
				values: 1
			}
		]
	},
	{
		field: "flag",
		label: "Flag",
		kind: "enum",
		ops: [is(), isnot()],
		options: [
			{
				value: "pick",
				label: "picked"
			},
			{
				value: "none",
				label: "unflagged"
			},
			{
				value: "reject",
				label: "rejected"
			}
		]
	},
	{
		field: "label",
		label: "Colour label",
		kind: "enum",
		ops: [is(), isnot()],
		options: [
			"none",
			"red",
			"yellow",
			"green",
			"blue",
			"purple"
		].map((value) => ({
			value,
			label: value
		}))
	},
	{
		field: "keyword",
		label: "Keyword",
		kind: "text",
		ops: [
			contains,
			ncontains,
			is()
		]
	},
	{
		field: "filename",
		label: "Filename",
		kind: "text",
		ops: [
			contains,
			ncontains,
			{
				op: "starts",
				label: "starts with",
				values: 1
			},
			{
				op: "ends",
				label: "ends with",
				values: 1
			}
		]
	},
	{
		field: "folder",
		label: "Folder",
		kind: "text",
		ops: [
			is(),
			{
				op: "under",
				label: "is under",
				values: 1
			},
			{
				op: "notunder",
				label: "is not under",
				values: 1
			}
		]
	},
	{
		field: "filetype",
		label: "File type",
		kind: "text",
		ops: [is(), isnot()]
	},
	{
		field: "captured",
		label: "Capture date",
		kind: "date",
		ops: dated
	},
	{
		field: "imported",
		label: "Import date",
		kind: "date",
		ops: dated
	},
	{
		field: "camera",
		label: "Camera",
		kind: "text",
		ops: [
			contains,
			is(),
			isnot()
		]
	},
	{
		field: "lens",
		label: "Lens",
		kind: "text",
		ops: [contains, is()]
	},
	{
		field: "iso",
		label: "ISO",
		kind: "number",
		ops: numeric
	},
	{
		field: "focal",
		label: "Focal length",
		kind: "number",
		ops: numeric
	},
	{
		field: "aperture",
		label: "Aperture",
		kind: "number",
		ops: numeric
	},
	{
		field: "shutter",
		label: "Shutter speed",
		kind: "number",
		ops: [{
			op: "atleast",
			label: "is at least (s)",
			values: 1
		}, {
			op: "atmost",
			label: "is at most (s)",
			values: 1
		}]
	},
	{
		field: "orientation",
		label: "Orientation",
		kind: "enum",
		ops: [is()],
		options: [
			{
				value: "landscape",
				label: "landscape"
			},
			{
				value: "portrait",
				label: "portrait"
			},
			{
				value: "square",
				label: "square"
			}
		]
	},
	{
		field: "gps",
		label: "GPS location",
		kind: "none",
		ops: [{
			op: "has",
			label: "is present",
			values: 0
		}, {
			op: "hasnot",
			label: "is missing",
			values: 0
		}]
	},
	{
		field: "virtualcopy",
		label: "Virtual copy",
		kind: "none",
		ops: [is(0), isnot(0)]
	}
];
function fieldDef(field) {
	return FIELD_DEFS.find((d) => d.field === field);
}
/** The placeholder and tooltip of a rule's value field. */
function valueHint(def, op) {
	if (def.kind === "date") return op === "lastdays" || op === "notlastdays" ? { placeholder: "days" } : { placeholder: "YYYY-MM-DD" };
	if (def.field === "shutter") return { placeholder: "e.g. 1/250" };
	if (def.field === "filetype") return {
		placeholder: "jpg, NEF or RAW",
		title: "A file extension such as jpg or NEF, or RAW for every raw format"
	};
	if (def.kind === "number") return { placeholder: "value" };
	return { placeholder: "text" };
}
function isRecord(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function sanitizeRule(raw) {
	if (!isRecord(raw)) return null;
	const { field, op, value, value2 } = raw;
	if (typeof field !== "string" || typeof op !== "string") return null;
	return {
		field,
		op,
		...typeof value === "string" ? { value } : {},
		...typeof value2 === "string" ? { value2 } : {}
	};
}
function sanitizeCollection(raw) {
	if (!isRecord(raw)) return null;
	const { id, name, kind } = raw;
	if (typeof id !== "string" || id === "") return null;
	if (typeof name !== "string" || name.trim() === "") return null;
	if (kind === "collection") {
		const memberIds = [];
		const seen = /* @__PURE__ */ new Set();
		if (Array.isArray(raw.memberIds)) {
			for (const m of raw.memberIds) if (typeof m === "string" && !seen.has(m)) {
				seen.add(m);
				memberIds.push(m);
			}
		}
		return {
			id,
			name,
			kind,
			memberIds
		};
	}
	if (kind === "smart") return {
		id,
		name,
		kind,
		match: raw.match === "any" ? "any" : "all",
		rules: Array.isArray(raw.rules) ? raw.rules.map(sanitizeRule).filter((r) => r !== null) : []
	};
	return null;
}
/** Validate a persisted CollectionsFile defensively: recognizable entries
*  survive, garbage drops entry-by-entry, anything unrecognizable at the top
*  level yields a fresh empty file. */
function sanitizeFile(raw) {
	if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.collections)) return {
		version: 1,
		collections: []
	};
	const collections = [];
	const ids = /* @__PURE__ */ new Set();
	for (const entry of raw.collections) {
		const c = sanitizeCollection(entry);
		if (c && !ids.has(c.id)) {
			ids.add(c.id);
			collections.push(c);
		}
	}
	return {
		version: 1,
		collections
	};
}
//#endregion
//#region src/model/text.ts
/** The English itself, its `{name}` placeholders filled. */
const english = (key, values) => key.replace(/\{(\w+)\}/g, (token, name) => values?.[name] === void 0 ? token : String(values[name]));
//#endregion
//#region src/model/rules.ts
/** Compile a rule list. An empty list matches everything. */
function compileRules(rules, match, ctx) {
	const clauses = rules.map((r) => compileRule(r, ctx) ?? never);
	if (clauses.length === 0) return () => true;
	return match === "all" ? (p) => clauses.every((c) => c(p)) : (p) => clauses.some((c) => c(p));
}
function compileRule(rule, ctx) {
	const value = rule.value ?? "";
	switch (rule.field) {
		case "rating": return numberRule(rule, (p) => p.rating);
		case "flag": return enumRule(rule.op, value, (p) => p.flag);
		case "label": return enumRule(rule.op, value, (p) => p.colorLabel);
		case "keyword": return keywordRule(rule.op, value);
		case "filename": return textRule(rule.op, value, (p) => p.filename);
		case "folder": return folderRule(rule.op, value);
		case "filetype": return filetypeRule(rule.op, value);
		case "captured": return dateRule(rule, ctx.now, (p) => p.dateCreated);
		case "imported": return dateRule(rule, ctx.now, (p) => p.dateImported);
		case "camera": return textRule(rule.op, value, cameraText);
		case "lens": return textRule(rule.op, value, (p) => p.exif.lens);
		case "iso": return numberRule(rule, (p) => p.exif.iso);
		case "focal": return numberRule(rule, (p) => p.exif.focalLength);
		case "aperture": return numberRule(rule, (p) => p.exif.aperture);
		case "shutter": return shutterRule(rule.op, value, ctx.shutterSeconds);
		case "orientation": return orientationRule(rule.op, value);
		case "gps": return gpsRule(rule.op);
		case "virtualcopy": return copyRule(rule.op);
		default: return null;
	}
}
/** Why a known rule matches nothing because of its values, or null. The editor
*  refuses to save such a rule; a rule from a newer version is left alone. */
function ruleProblem(rule, ctx, t = english) {
	const def = fieldDef(rule.field);
	const opDef = def?.ops.find((o) => o.op === rule.op);
	if (!def || !opDef) return null;
	const field = t(def.label);
	const slots = [rule.value ?? "", rule.value2 ?? ""].slice(0, opDef.values);
	for (const v of slots) {
		if (v.trim() === "" && def.field !== "folder") return t("{field} needs a value", { field });
		const unread = unreadable(def, rule.op, v, ctx);
		if (unread !== null) return t(unread, {
			field,
			value: v.trim()
		});
	}
	if (compileRule(rule, ctx) === never) return t("{field}: the first value is above the second", { field });
	return null;
}
/** Why a value slot's text isn't what the slot should hold, or null. */
function unreadable(def, op, v, ctx) {
	const { field, kind } = def;
	if (field === "shutter") return ctx.shutterSeconds({ shutterSpeed: v }) === null ? "{field}: “{value}” isn't a shutter speed" : null;
	if (kind === "number") return Number.isNaN(Number(v)) ? "{field}: “{value}” isn't a number" : null;
	if (kind === "date" && (op === "lastdays" || op === "notlastdays")) return Number.isFinite(Number(v)) ? null : "{field}: “{value}” isn't a number of days";
	if (kind === "date") return parseDay(v) === null ? "{field}: “{value}” isn't a date (YYYY-MM-DD)" : null;
	if (kind === "enum") return def.options?.some((o) => o.value === v) ? null : "{field}: “{value}” isn't one of the choices";
	return null;
}
/** Strict local "YYYY-MM-DD" → ms at that day's 00:00, or null. */
function parseDay(s) {
	const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
	if (!m) return null;
	const [y, mo, d] = [
		Number(m[1]),
		Number(m[2]),
		Number(m[3])
	];
	const date = new Date(y, mo - 1, d);
	if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
	return date.getTime();
}
function extensionOf(filename) {
	const dot = filename.lastIndexOf(".");
	return dot > 0 ? filename.slice(dot + 1).toLowerCase() : "";
}
const RAW_EXTENSIONS = /* @__PURE__ */ new Set([
	"nef",
	"nrw",
	"cr2",
	"cr3",
	"crw",
	"arw",
	"srf",
	"sr2",
	"raf",
	"orf",
	"rw2",
	"dng",
	"pef",
	"srw",
	"x3f",
	"kdc",
	"dcr",
	"3fr",
	"fff",
	"iiq",
	"erf",
	"mrw",
	"mef",
	"raw",
	"rwl"
]);
function isRawExtension(ext) {
	return RAW_EXTENSIONS.has(ext.toLowerCase());
}
const NUM_EPSILON = .05 + 1e-9;
const DAY_MS = 864e5;
const never = () => false;
function numberRule(rule, get) {
	const v = Number(rule.value);
	const test = (cmp) => Number.isNaN(v) ? never : (p) => {
		const n = get(p);
		return n !== void 0 && cmp(n);
	};
	switch (rule.op) {
		case "is": return test((n) => Math.abs(n - v) <= NUM_EPSILON);
		case "atleast": return test((n) => n >= v);
		case "atmost": return test((n) => n <= v);
		case "between": {
			const hi = Number(rule.value2);
			if (Number.isNaN(v) || Number.isNaN(hi) || v > hi) return never;
			return (p) => {
				const n = get(p);
				return n !== void 0 && n >= v && n <= hi;
			};
		}
		default: return null;
	}
}
function enumRule(op, value, get) {
	const v = value.toLowerCase();
	switch (op) {
		case "is": return v === "" ? never : (p) => get(p) === v;
		case "isnot": return v === "" ? never : (p) => get(p) !== v;
		default: return null;
	}
}
/** Text ops over an optional field. Negated ops match a photo lacking the
*  field entirely ("lens doesn't contain X" is true of a photo with no lens);
*  an empty rule value is degenerate and never matches either way. */
function textRule(op, value, get) {
	const v = value.toLowerCase();
	const has = (p, test) => {
		const s = get(p);
		return s !== void 0 && test(s.toLowerCase());
	};
	if (v === "") return [
		"contains",
		"ncontains",
		"is",
		"isnot",
		"starts",
		"ends"
	].includes(op) ? never : null;
	switch (op) {
		case "contains": return (p) => has(p, (s) => s.includes(v));
		case "ncontains": return (p) => !has(p, (s) => s.includes(v));
		case "is": return (p) => has(p, (s) => s === v);
		case "isnot": return (p) => !has(p, (s) => s === v);
		case "starts": return (p) => has(p, (s) => s.startsWith(v));
		case "ends": return (p) => has(p, (s) => s.endsWith(v));
		default: return null;
	}
}
function keywordRule(op, value) {
	const v = value.toLowerCase();
	if (v === "") return [
		"contains",
		"ncontains",
		"is"
	].includes(op) ? never : null;
	switch (op) {
		case "contains": return (p) => p.keywords.some((k) => k.toLowerCase().includes(v));
		case "ncontains": return (p) => !p.keywords.some((k) => k.toLowerCase().includes(v));
		case "is": return (p) => p.keywords.some((k) => k.toLowerCase() === v);
		default: return null;
	}
}
/** Folder paths compare case-insensitively; "" is the project root, and
*  everything is under it. */
function folderRule(op, value) {
	const v = value.toLowerCase().replace(/[\\/]+$/, "");
	switch (op) {
		case "is": return (p) => p.folder.toLowerCase() === v;
		case "under": return v === "" ? () => true : (p) => {
			const f = p.folder.toLowerCase();
			return f === v || f.startsWith(v + "/");
		};
		case "notunder": {
			const under = folderRule("under", value);
			return (p) => !under(p);
		}
		default: return null;
	}
}
function filetypeRule(op, value) {
	const v = value.toLowerCase().replace(/^\./, "");
	if (v === "") return op === "is" || op === "isnot" ? never : null;
	const hit = v === "raw" ? (p) => isRawExtension(extensionOf(p.filename)) : (p) => extensionOf(p.filename) === v;
	switch (op) {
		case "is": return hit;
		case "isnot": return (p) => !hit(p);
		default: return null;
	}
}
function dateRule(rule, now, get) {
	const value = rule.value ?? "";
	switch (rule.op) {
		case "lastdays":
		case "notlastdays": {
			const days = Number(value);
			if (!Number.isFinite(days) || value.trim() === "") return never;
			const cutoff = now - days * DAY_MS;
			return rule.op === "lastdays" ? (p) => get(p) >= cutoff : (p) => get(p) < cutoff;
		}
		case "before": {
			const day = parseDay(value);
			return day === null ? never : (p) => get(p) < day;
		}
		case "after": {
			const day = parseDay(value);
			return day === null ? never : (p) => get(p) >= day + DAY_MS;
		}
		case "between": {
			const lo = parseDay(value);
			const hi = parseDay(rule.value2 ?? "");
			if (lo === null || hi === null || lo > hi) return never;
			return (p) => {
				const t = get(p);
				return t >= lo && t < hi + DAY_MS;
			};
		}
		default: return null;
	}
}
function cameraText(p) {
	const s = [p.exif.cameraMake, p.exif.cameraModel].filter(Boolean).join(" ");
	return s === "" ? void 0 : s;
}
function shutterRule(op, value, seconds) {
	const v = seconds({ shutterSpeed: value });
	const test = (cmp) => v === null ? never : (p) => {
		const s = seconds(p.exif);
		return s !== null && cmp(s);
	};
	switch (op) {
		case "atleast": return test((s) => s >= v);
		case "atmost": return test((s) => s <= v);
		default: return null;
	}
}
function orientationRule(op, value) {
	if (op !== "is") return null;
	switch (value) {
		case "landscape": return (p) => p.width > p.height;
		case "portrait": return (p) => p.width < p.height;
		case "square": return (p) => p.width === p.height;
		default: return never;
	}
}
function gpsRule(op) {
	const has = (p) => p.exif.gpsLatitude !== void 0 && p.exif.gpsLongitude !== void 0;
	switch (op) {
		case "has": return has;
		case "hasnot": return (p) => !has(p);
		default: return null;
	}
}
function copyRule(op) {
	switch (op) {
		case "is": return (p) => p.copyOf !== void 0;
		case "isnot": return (p) => p.copyOf === void 0;
		default: return null;
	}
}
//#endregion
//#region src/model/collections.ts
const nameKey = (name) => name.trim().toLowerCase();
/** The collection called `name`, by the rule that keeps names unique. */
function findByName(list, name, exceptId) {
	return list.find((c) => c.id !== exceptId && nameKey(c.name) === nameKey(name));
}
/** "Base", else "Base 2", "Base 3", … until free (case-insensitive). */
function uniqueName(list, base) {
	const taken = new Set(list.map((c) => nameKey(c.name)));
	if (!taken.has(nameKey(base))) return base;
	for (let n = 2;; n++) {
		const candidate = `${base} ${n}`;
		if (!taken.has(nameKey(candidate))) return candidate;
	}
}
/** Build a new, uniquely named collection. The caller inserts it. */
function createCollection(list, kind, baseName, id) {
	const name = uniqueName(list, baseName);
	return kind === "collection" ? {
		id,
		name,
		kind,
		memberIds: []
	} : {
		id,
		name,
		kind,
		match: "all",
		rules: []
	};
}
/** Why `name` can't be given to a collection (`exceptId`, when renaming one),
*  or null when it can. The same rule holds wherever a name is typed. */
function nameProblem(list, name, exceptId, t = english) {
	const clean = name.trim();
	if (clean === "") return t("Name can't be empty");
	const clash = findByName(list, clean, exceptId);
	return clash ? t("“{name}” already exists", { name: clash.name }) : null;
}
function renameCollection(list, id, name, t = english) {
	const target = list.find((c) => c.id === id);
	if (!target) return {
		ok: false,
		reason: t("Collection no longer exists")
	};
	const problem = nameProblem(list, name, id, t);
	if (problem !== null) return {
		ok: false,
		reason: problem
	};
	target.name = name.trim();
	return { ok: true };
}
/** Deep-copy a collection under a fresh unique name and append it. */
function duplicateCollection(list, id, newId) {
	const source = list.find((c) => c.id === id);
	if (!source) return null;
	const name = uniqueName(list, source.name);
	const copy = source.kind === "collection" ? {
		id: newId,
		name,
		kind: "collection",
		memberIds: [...source.memberIds]
	} : {
		id: newId,
		name,
		kind: "smart",
		match: source.match,
		rules: source.rules.map((r) => ({ ...r }))
	};
	list.push(copy);
	return copy;
}
function removeCollection(list, id) {
	const idx = list.findIndex((c) => c.id === id);
	if (idx === -1) return false;
	list.splice(idx, 1);
	return true;
}
/** Append the ids not already present. Returns how many were added. */
function addMembers(c, ids) {
	const have = new Set(c.memberIds);
	let added = 0;
	for (const id of ids) if (!have.has(id)) {
		have.add(id);
		c.memberIds.push(id);
		added++;
	}
	return added;
}
/** Remove the given ids. Returns how many were actually members. */
function removeMembers(c, ids) {
	const drop = new Set(ids);
	const before = c.memberIds.length;
	c.memberIds = c.memberIds.filter((id) => !drop.has(id));
	return before - c.memberIds.length;
}
/** Whether the panel lists this collection for the open catalogue: smart
*  collections are queries (always), regular ones when empty or when at least
*  one member resolves here. Hidden ones stay intact — their photos live in
*  another project folder. */
function isRelevant(c, liveIds) {
	if (c.kind === "smart") return true;
	return c.memberIds.length === 0 || c.memberIds.some((id) => liveIds.has(id));
}
function resolveCount(c, liveIds, smartCount) {
	if (c.kind === "smart") return {
		shown: smartCount(c),
		elsewhere: 0
	};
	const shown = c.memberIds.filter((id) => liveIds.has(id)).length;
	return {
		shown,
		elsewhere: c.memberIds.length - shown
	};
}
/** A count as the panel and the chooser show it: a `*` when members live in
*  other projects, with the split in the tooltip. */
function countLabel(count, t = english) {
	return count.elsewhere > 0 ? {
		text: `${count.shown}*`,
		title: t("{shown} here · {elsewhere} in other projects", {
			shown: count.shown,
			elsewhere: count.elsewhere
		})
	} : {
		text: String(count.shown),
		title: void 0
	};
}
/** Alphabetical, case-insensitive, stable; the input is left untouched. */
function sortedCollections(list) {
	return [...list].sort((a, b) => a.name.localeCompare(b.name, void 0, { sensitivity: "base" }));
}
//#endregion
//#region src/store.ts
const PANEL_ID = "com.safelight.collections.panel";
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
const DOUBLE_CLICK_SETTING = {
	key: "doubleClickRename",
	label: "Double-click to rename",
	type: "select",
	default: "restore",
	options: [{
		value: "restore",
		label: "Keep the grid as it was"
	}, {
		value: "show",
		label: "Show the collection"
	}]
};
/** Preferences ▸ Extensions ▸ Collections: whether a click on a row switches
*  the grid at once, or waits until it can't be the first click of a
*  double-click, which would otherwise switch the grid and put it back. */
const CLICK_SETTING = {
	key: "rowClick",
	label: "Clicking a collection",
	type: "select",
	default: "now",
	options: [{
		value: "now",
		label: "Shows it at once"
	}, {
		value: "wait",
		label: "Waits out a double-click first"
	}]
};
/** Preferences ▸ Extensions ▸ Collections: the shown collection's icon. Some
*  themes' accent is a fill colour too dark to read on the selected tint
*  (Neutral's is near-black), so by default the icon brightens with the row's
*  text. */
const ICON_SETTING = {
	key: "shownIcon",
	label: "Shown collection's icon",
	type: "select",
	default: "text",
	options: [{
		value: "text",
		label: "Row text colour"
	}, {
		value: "accent",
		label: "Accent colour"
	}]
};
const shownIconFrom = (value) => value === "accent" ? "accent" : "text";
let cs;
let persistTimer;
let pruneTimer;
let removedIds = /* @__PURE__ */ new Set();
let ownFolderWrite = false;
let disposers = [];
let live = false;
let pendingClick = null;
/** The folder the grid showed before a collection took over: clicking the
*  shown collection again goes back to it. */
let folderBeforeCollection = null;
/** What the last row click changed, so a double-click (which clicks first)
*  can put it back before it renames. */
let lastToggle = null;
function initCollectionsStore() {
	const file = sanitizeFile(api.settings.get(SETTING_DATA, EMPTY_FILE));
	const storedTarget = api.settings.get(SETTING_TARGET, null);
	const ui = api.settings.get(SETTING_UI, {});
	cs = api.stores.create(() => ({
		revision: 0,
		collections: file.collections,
		activeId: null,
		targetId: file.collections.some((c) => c.id === storedTarget) ? storedTarget : null,
		showUnrelated: ui.showUnrelated === true,
		dialog: { kind: "none" },
		editingId: null,
		shownIcon: shownIconFrom(api.settings.get(ICON_SETTING.key, ICON_SETTING.default))
	}));
	live = true;
	disposers.push(api.settings.onChange((key, value) => {
		if (key === SETTING_DATA) {
			const next = sanitizeFile(value);
			const { activeId } = cs.getState();
			if (activeId !== null && !next.collections.some((c) => c.id === activeId)) dismissCollection();
			cs.setState((s) => ({
				collections: next.collections,
				targetId: next.collections.some((c) => c.id === s.targetId) ? s.targetId : null,
				revision: s.revision + 1
			}));
		} else if (key === ICON_SETTING.key) cs.setState({ shownIcon: shownIconFrom(value) });
		else if (key === SETTING_TARGET) {
			const target = typeof value === "string" ? value : null;
			cs.setState((s) => ({ targetId: s.collections.some((c) => c.id === target) ? target : null }));
		}
	}));
	disposers.push(api.stores.useUIStore.subscribe((s, prev) => {
		if (s.activeFolder !== prev.activeFolder && !ownFolderWrite && cs.getState().activeId) deactivateCollection();
	}));
}
/** Detach the core-store and settings listeners on extension disable — they
*  would otherwise keep firing into an unloaded module. */
function disposeCollectionsStore() {
	for (const dispose of disposers) dispose();
	disposers = [];
	cancelPendingClick();
	live = false;
}
function bump() {
	cs.setState((s) => ({ revision: s.revision + 1 }));
}
function persist() {
	if (persistTimer !== void 0) clearTimeout(persistTimer);
	persistTimer = setTimeout(flushPersist, PERSIST_DELAY_MS);
}
function flushPersist() {
	if (persistTimer !== void 0) {
		clearTimeout(persistTimer);
		persistTimer = void 0;
	}
	try {
		const file = {
			version: 1,
			collections: cs.getState().collections
		};
		api.settings.set(SETTING_DATA, file);
	} catch (err) {
		console.warn("[collections] failed to persist:", err);
	}
}
function persistTarget() {
	try {
		api.settings.set(SETTING_TARGET, cs.getState().targetId);
	} catch (err) {
		console.warn("[collections] failed to persist target:", err);
	}
}
const byId = (id) => id === null ? void 0 : cs.getState().collections.find((c) => c.id === id);
/** The clock and Safelight's shutter reading, for compiling rules now. */
function ruleContext() {
	return {
		now: Date.now(),
		shutterSeconds: (exif) => api.library.shutterSeconds(exif)
	};
}
/** The grid predicate for the active collection; null when none is active. */
function activePredicate() {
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
function activeReads() {
	return byId(cs.getState().activeId)?.kind === "smart" ? void 0 : [];
}
const sourceNow = () => ({
	activeId: cs.getState().activeId,
	folder: api.stores.useUIStore.getState().activeFolder
});
function writeFolder(path) {
	ownFolderWrite = true;
	try {
		api.stores.useUIStore.getState().setActiveFolder(path);
	} finally {
		ownFolderWrite = false;
	}
}
function toggleActive(id) {
	const before = {
		...sourceNow(),
		folderBeforeCollection
	};
	if (before.activeId === id) dismissCollection();
	else {
		if (!byId(id)) return;
		if (before.activeId === null) folderBeforeCollection = before.folder;
		cs.setState({ activeId: id });
		writeFolder(null);
	}
	lastToggle = {
		id,
		before,
		after: sourceNow()
	};
}
function cancelPendingClick() {
	if (pendingClick) clearTimeout(pendingClick.timer);
	pendingClick = null;
}
/** A row's click. Enter and Space click with no count and switch at once; a
*  double-click's second click is left to the double-click. A click still
*  waiting is done first, so clicks in quick succession all count. */
function clickRow(id, detail) {
	if (detail > 1) return;
	const waiting = pendingClick;
	cancelPendingClick();
	if (waiting) toggleActive(waiting.id);
	const wait = api.settings.get(CLICK_SETTING.key, CLICK_SETTING.default) === "wait";
	if (detail === 0 || !wait) {
		toggleActive(id);
		return;
	}
	pendingClick = {
		id,
		timer: setTimeout(() => {
			pendingClick = null;
			toggleActive(id);
		}, 300)
	};
}
/** A row's double-click: put the row into rename and undo what its first click
*  switched, unless the grid's source has moved on since. "restore" undoes
*  either switch; "show" undoes only the one that hid this collection. A first
*  click still waiting never switches, so "show" shows the collection here. */
function renameFromDoubleClick(id) {
	const show = api.settings.get(DOUBLE_CLICK_SETTING.key, DOUBLE_CLICK_SETTING.default) === "show";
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
function panelMounted() {
	const module = api.stores.useUIStore.getState().activeModule;
	return () => {
		if (!live || api.stores.useUIStore.getState().activeModule !== module) return;
		if (!api.dock.isPanelOpen("com.safelight.collections.panel")) dismissCollection();
	};
}
/** Picking a folder: the grid is already on the folder picked. */
function deactivateCollection() {
	if (cs.getState().activeId !== null) cs.setState({ activeId: null });
}
/** Every other way out of the shown collection (clicking it again, the grid's
*  Clear filters, deleting it) puts the grid back on the folder it left. */
function dismissCollection() {
	if (cs.getState().activeId === null) return;
	cs.setState({ activeId: null });
	if (folderBeforeCollection !== api.stores.useUIStore.getState().activeFolder) writeFolder(folderBeforeCollection);
}
function createRegular(name) {
	const { collections } = cs.getState();
	const entry = createCollection(collections, "collection", name ?? api.i18n.t("New Collection"), crypto.randomUUID());
	collections.push(entry);
	cs.setState({ editingId: name === void 0 ? entry.id : null });
	persist();
	bump();
	return entry.id;
}
function createSmart() {
	cs.setState({ dialog: {
		kind: "smartEdit",
		collectionId: null
	} });
}
function editSmart(id) {
	cs.setState({ dialog: {
		kind: "smartEdit",
		collectionId: id
	} });
}
function saveSmart(id, name, match, rules) {
	const { collections } = cs.getState();
	const clean = name.trim();
	const cloned = rules.map((r) => ({ ...r }));
	const ctx = ruleContext();
	for (const rule of cloned) {
		const problem = ruleProblem(rule, ctx, api.i18n.t);
		if (problem !== null) return {
			ok: false,
			reason: problem
		};
	}
	if (id === null) {
		const problem = nameProblem(collections, clean, void 0, api.i18n.t);
		if (problem !== null) return {
			ok: false,
			reason: problem
		};
		collections.push({
			id: crypto.randomUUID(),
			name: clean,
			kind: "smart",
			match,
			rules: cloned
		});
	} else {
		const target = byId(id);
		if (!target || target.kind !== "smart") return {
			ok: false,
			reason: api.i18n.t("Collection no longer exists")
		};
		const renamed = renameCollection(collections, id, clean, api.i18n.t);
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
function renameAction(id, name) {
	const before = byId(id)?.name;
	const result = renameCollection(cs.getState().collections, id, name, api.i18n.t);
	if (result.ok) {
		cs.setState({ editingId: null });
		persist();
		bump();
	} else {
		const message = before === void 0 ? result.reason : api.i18n.t("{reason}, so “{name}” kept its name", {
			reason: result.reason,
			name: before
		});
		api.ui.notify({
			message,
			tone: "info"
		});
	}
	return result;
}
function duplicateAction(id) {
	if (duplicateCollection(cs.getState().collections, id, crypto.randomUUID())) {
		persist();
		bump();
	}
}
function deleteAction(id) {
	const { collections } = cs.getState();
	if (!removeCollection(collections, id)) return;
	if (cs.getState().activeId === id) dismissCollection();
	cs.setState((s) => ({
		targetId: s.targetId === id ? null : s.targetId,
		editingId: s.editingId === id ? null : s.editingId
	}));
	if (api.settings.get(SETTING_TARGET, null) === id) persistTarget();
	persist();
	bump();
}
/** Deleting has no undo, so the menu's Delete… asks first. */
async function confirmDeleteAction(id) {
	const c = byId(id);
	if (!c) return;
	if (await api.ui.confirmDialog({
		title: api.i18n.t("Delete collection"),
		message: api.i18n.t("Delete “{name}”? Its photos stay in the catalogue. This can't be undone.", { name: c.name }),
		confirmLabel: api.i18n.t("Delete"),
		variant: "danger"
	})) deleteAction(id);
}
function setTarget(id) {
	if (id !== null && byId(id)?.kind !== "collection") return;
	cs.setState({ targetId: id });
	persistTarget();
}
function addPhotosTo(collectionId, photoIds) {
	const c = byId(collectionId);
	if (c?.kind !== "collection" || photoIds.length === 0) return;
	const added = addMembers(c, photoIds);
	api.ui.notify(added > 0 ? api.i18n.t("Added {count} to “{name}”", {
		count: added,
		name: c.name
	}) : api.i18n.t("Already in “{name}”", { name: c.name }));
	if (added > 0) {
		persist();
		bump();
	}
}
/** Puts photos in the regular collection called `name` (names go by
*  nameProblem's rule, so case aside), made if there is none, for a caller that
*  has a name rather than a row. It says nothing: the caller reports it. */
function addToNamed(name, photoIds) {
	const { collections } = cs.getState();
	const wanted = name.trim();
	if (wanted === "") return {
		ok: false,
		reason: api.i18n.t("Name can't be empty")
	};
	if (photoIds.length === 0) return {
		ok: false,
		reason: api.i18n.t("No photos to add. Select some in the Library, or open one in Develop.")
	};
	const existing = findByName(collections, wanted);
	if (existing?.kind === "smart") return {
		ok: false,
		reason: api.i18n.t("“{name}” is a smart collection: its rules pick its photos, so none can be added", { name: existing.name })
	};
	const target = existing ?? createCollection(collections, "collection", wanted, crypto.randomUUID());
	if (!existing) collections.push(target);
	const added = addMembers(target, photoIds);
	if (added > 0) {
		persist();
		bump();
	}
	return {
		ok: true,
		name: target.name,
		added,
		created: !existing
	};
}
/** Adding to a collection copies, but the drop effect has to be one the drag
*  allows or Chromium never sends the drop: the Library grid's drag allows
*  only a move (it moves photos between folders). */
function photoDropEffect(allowed) {
	switch (allowed) {
		case "copy":
		case "copyLink":
		case "copyMove":
		case "all":
		case "uninitialized": return "copy";
		case "move":
		case "linkMove": return "move";
		case "link": return "link";
		default: return "none";
	}
}
/** A row's dragover: takes a photo drag (the caller then prevents the
*  default) with an effect the drag allows; false leaves the event alone. */
function acceptPhotoDrag(e) {
	const dt = e.dataTransfer;
	if (!dt || !api.library.photoDrag.has(e)) return false;
	const effect = photoDropEffect(dt.effectAllowed);
	if (effect === "none") return false;
	dt.dropEffect = effect;
	return true;
}
/** Adds the photos a drop carries (core's photo drag) to the collection;
*  false when the drop carries none, so the target leaves the event alone. */
function dropPhotos(collectionId, e) {
	const ids = api.library.photoDrag.read(e);
	if (!ids) return false;
	addPhotosTo(collectionId, ids);
	return true;
}
function removePhotosFrom(collectionId, photoIds) {
	const c = byId(collectionId);
	if (c?.kind !== "collection" || photoIds.length === 0) return;
	const removed = removeMembers(c, photoIds);
	if (removed > 0) {
		api.ui.notify(api.i18n.t("Removed {count} from “{name}”", {
			count: removed,
			name: c.name
		}));
		persist();
		bump();
	}
}
/** The `B` shortcut: everything targeted is already in the target collection →
*  take it out; otherwise complete the membership (Lightroom Quick Collection
*  semantics). First use with no target creates one. */
function toggleTargetMembership(photoIds) {
	if (photoIds.length === 0) return;
	let target = byId(cs.getState().targetId);
	if (target?.kind !== "collection") {
		const { collections } = cs.getState();
		const entry = createCollection(collections, "collection", uniqueName(collections, api.i18n.t(QUICK_NAME)), crypto.randomUUID());
		collections.push(entry);
		cs.setState({ targetId: entry.id });
		persistTarget();
		target = entry;
	}
	const members = new Set(target.memberIds);
	if (photoIds.every((id) => members.has(id))) removePhotosFrom(target.id, photoIds);
	else addPhotosTo(target.id, photoIds);
}
/** Core reports a bulk removal one photo at a time, with other extensions'
*  hooks (file I/O) in between, so removals gather until they go quiet and a
*  bulk removal prunes, persists and re-derives the grid filter once. */
function pruneRemovedPhoto(photoId) {
	removedIds.add(photoId);
	if (pruneTimer !== void 0) clearTimeout(pruneTimer);
	pruneTimer = setTimeout(flushRemovedPhotos, PRUNE_DELAY_MS);
}
function flushRemovedPhotos() {
	if (pruneTimer !== void 0) {
		clearTimeout(pruneTimer);
		pruneTimer = void 0;
	}
	if (removedIds.size === 0) return;
	const ids = [...removedIds];
	removedIds = /* @__PURE__ */ new Set();
	let changed = false;
	for (const c of cs.getState().collections) if (c.kind === "collection" && removeMembers(c, ids) > 0) changed = true;
	if (changed) {
		persist();
		bump();
	}
}
/** The grid's Add to collection…: the chooser opens over the window, so the
*  panel's state (closed, collapsed, open) is never touched. */
function openAddTo(photoIds, Chooser) {
	if (photoIds.length === 0) return;
	const ids = [...photoIds];
	api.ui.openDialog(({ close }) => React.createElement(Chooser, {
		photoIds: ids,
		close
	}));
}
/** The chooser's New collection row: a taken name is refused as rename and
*  Save refuse it, never quietly suffixed. */
function createAndAddTo(name, photoIds) {
	const problem = nameProblem(cs.getState().collections, name, void 0, api.i18n.t);
	if (problem !== null) return {
		ok: false,
		reason: problem
	};
	addPhotosTo(createRegular(name.trim()), photoIds);
	return { ok: true };
}
function closeDialog() {
	cs.setState({ dialog: { kind: "none" } });
}
function setEditing(id) {
	cs.setState({ editingId: id });
}
function toggleShowUnrelated() {
	const next = !cs.getState().showUnrelated;
	cs.setState({ showUnrelated: next });
	try {
		api.settings.set(SETTING_UI, { showUnrelated: next });
	} catch (err) {
		console.warn("[collections] failed to persist ui state:", err);
	}
}
//#endregion
//#region src/command.ts
const USAGE = ["collections add \"<name>\""];
function collectionsCommand() {
	return {
		name: "collections",
		summary: "Put photos in a collection, made if there is none by that name",
		usage: USAGE,
		examples: ["collections add \"Iceland 2026\""],
		subcommands: [{
			name: "add",
			summary: "Puts the photos in the collection named"
		}],
		async run(ctx) {
			const [verb, ...words] = ctx.words;
			if (verb === void 0) {
				for (const line of USAGE) ctx.print(line);
				return;
			}
			if (verb !== "add") throw new Error(`Unknown: ${verb}. Use ${USAGE[0]}`);
			const outcome = addToNamed(words.join(" "), ctx.photos.map((p) => p.id));
			if (!outcome.ok) throw new Error(outcome.reason);
			const { name, added, created } = outcome;
			ctx.print(added > 0 ? api.i18n.t("Added {count} to “{name}”", {
				count: added,
				name
			}) : api.i18n.t("Already in “{name}”", { name }));
			ctx.result({
				name,
				added,
				created
			});
		}
	};
}
//#endregion
//#region src/ui/styles.ts
const STYLESHEET_ID = "collections.panel";
const P = "safelight-collections";
const CLASS = {
	panel: `${P}-panel`,
	empty: `${P}-empty`,
	rowDragOver: `${P}-row-dragover`,
	name: `${P}-name`,
	count: `${P}-count`,
	actionDanger: `${P}-action-danger`,
	dialog: `${P}-dialog`,
	footer: `${P}-footer`,
	footerLead: `${P}-footer-lead`,
	otherProjects: `${P}-other-projects`,
	ruleRow: `${P}-rule-row`,
	ruleChoice: `${P}-rule-choice`,
	ruleOp: `${P}-rule-op`,
	ruleValues: `${P}-rule-values`,
	ruleValue: `${P}-rule-value`
};
function collectionsCss(t) {
	const c = CLASS;
	return `
:where(.${c.panel}) { display: flex; flex-direction: column; gap: 0.25rem; padding: 0.75rem; }
:where(.${c.empty}) { padding: 0.25rem 0.5rem; font-size: ${t.textSm}; color: ${t.textMuted}; }
:where(.${c.rowDragOver}) { background-color: color-mix(in oklab, ${t.accent} 20%, transparent); box-shadow: 0 0 0 1px ${t.accent}; }
:where(.${c.name}) { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
:where(.${c.count}) { margin-left: 0.125rem; color: ${t.textMuted}; }
@media (hover: hover) { :where(.${c.actionDanger}:hover) { color: ${t.danger}; } }
:where(.${c.dialog}) { font-size: ${t.textSm}; min-width: min(calc(${t.textSm} * 560 / 11), 90%); }
:where(.${c.footer}) { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 6px; }
:where(.${c.footerLead}) { margin-right: auto; align-self: center; }
:where(.${c.otherProjects}) { margin-left: auto; white-space: nowrap; max-width: 100%; overflow: hidden; }
:where(.${c.otherProjects} > span) { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
:where(.${c.ruleRow}) { display: flex; align-items: center; gap: 6px; }
:where(.${c.ruleChoice}) { flex: 1 1 0; min-width: 0; }
:where(.${c.ruleOp}) { flex: 0 0 calc(${t.textSm} * 155 / 11); min-width: 0; }
:where(.${c.ruleValues}) { flex: 0 0 calc(${t.textSm} * 210 / 11); display: flex; align-items: center; gap: 6px; }
:where(.${c.ruleValue}) { flex: 1 1 0; min-width: 0; }
`;
}
//#endregion
//#region src/ui/CountText.tsx
function CountText({ count }) {
	const label = countLabel(count, api.i18n.useT());
	return /* @__PURE__ */ React.createElement("span", {
		className: CLASS.count,
		title: label.title
	}, label.text);
}
//#endregion
//#region src/ui/footer-error.ts
function FooterError({ message }) {
	return React.createElement("span", { className: CLASS.footerLead }, React.createElement(ui.Text, {
		tone: "danger",
		size: "xs",
		role: "alert",
		selectable: true,
		children: message
	}));
}
//#endregion
//#region src/ui/AddToDialog.tsx
function AddToDialog({ photoIds, close }) {
	const revision = cs((s) => s.revision);
	const photos = api.stores.useCatalogStore((s) => s.photos);
	const [newName, setNewName] = React.useState("");
	const [error, setError] = React.useState(null);
	const tokens = ui.tokens;
	const t = api.i18n.useT();
	const live = React.useMemo(() => new Set(photos.map((p) => p.id)), [photos]);
	const regulars = React.useMemo(() => sortedCollections(cs.getState().collections).filter((c) => c.kind === "collection"), [revision]);
	const createAndAdd = () => {
		if (newName.trim() === "") return;
		const result = createAndAddTo(newName, photoIds);
		if (result.ok) setNewName("");
		else setError(result.reason);
	};
	return /* @__PURE__ */ React.createElement(api.components.Dialog, {
		title: t("Add {count} photos to collection", { count: photoIds.length }),
		width: 380,
		onClose: close,
		dismissOnBackdrop: false,
		className: CLASS.dialog,
		footer: /* @__PURE__ */ React.createElement(React.Fragment, null, error && /* @__PURE__ */ React.createElement(FooterError, { message: error }), /* @__PURE__ */ React.createElement(ui.Button, {
			variant: "primary",
			size: "sm",
			onClick: close
		}, t("Done")))
	}, regulars.length === 0 && /* @__PURE__ */ React.createElement("p", { style: { color: tokens.textMuted } }, t("No collections yet")), regulars.map((c) => /* @__PURE__ */ React.createElement(CheckRow, {
		key: c.id,
		c,
		photoIds,
		live
	})), /* @__PURE__ */ React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		gap: 6,
		marginTop: 4
	} }, /* @__PURE__ */ React.createElement(ui.TextInput, {
		value: newName,
		onChange: (v) => {
			setNewName(v);
			setError(null);
		},
		placeholder: t("New collection…"),
		"aria-label": t("New collection name"),
		onKeyDown: (e) => {
			if (e.key === "Enter") createAndAdd();
		}
	}), /* @__PURE__ */ React.createElement(ui.Button, {
		variant: "secondary",
		size: "sm",
		onClick: createAndAdd,
		disabled: newName.trim() === ""
	}, t("Create"))));
}
function CheckRow({ c, photoIds, live }) {
	const members = new Set(c.memberIds);
	const inCount = photoIds.filter((id) => members.has(id)).length;
	const checked = inCount === 0 ? false : inCount === photoIds.length ? true : "mixed";
	return /* @__PURE__ */ React.createElement("div", { style: {
		display: "flex",
		alignItems: "center",
		gap: 8
	} }, /* @__PURE__ */ React.createElement("div", { style: {
		flex: 1,
		minWidth: 0
	} }, /* @__PURE__ */ React.createElement(ui.Checkbox, {
		checked,
		onChange: (next) => next ? addPhotosTo(c.id, photoIds) : removePhotosFrom(c.id, photoIds),
		ariaLabel: c.name,
		label: /* @__PURE__ */ React.createElement("span", { style: {
			display: "block",
			overflow: "hidden",
			textOverflow: "ellipsis",
			whiteSpace: "nowrap"
		} }, c.name)
	})), /* @__PURE__ */ React.createElement(CountText, { count: resolveCount(c, live, () => 0) }));
}
//#endregion
//#region src/ui/menu.tsx
function useMenu() {
	const [open, setOpen] = React.useState(null);
	const openMenu = React.useCallback((e, items) => {
		setOpen({
			x: e.clientX,
			y: e.clientY,
			items
		});
	}, []);
	const close = React.useCallback(() => setOpen(null), []);
	const { ContextMenu } = api.components;
	return {
		menu: open ? /* @__PURE__ */ React.createElement(ContextMenu, {
			x: open.x,
			y: open.y,
			items: open.items,
			onClose: close
		}) : null,
		openMenu
	};
}
//#endregion
//#region src/ui/icons.ts
function svg(size, children, viewBox = "0 0 12 12") {
	return React.createElement("svg", {
		width: size,
		height: size,
		viewBox,
		fill: "none",
		"aria-hidden": true
	}, ...children);
}
/** A stack of photos: the regular-collection glyph. */
function collectionIcon(size = 12) {
	return svg(size, [React.createElement("rect", {
		key: "back",
		x: 3,
		y: 1.5,
		width: 7.5,
		height: 6,
		rx: 1,
		stroke: "currentColor",
		strokeWidth: 1,
		opacity: .55
	}), React.createElement("rect", {
		key: "front",
		x: 1.5,
		y: 4,
		width: 7.5,
		height: 6,
		rx: 1,
		stroke: "currentColor",
		strokeWidth: 1,
		fill: ui.tokens.surface1
	})]);
}
/** The photo stack with a spark: the smart-collection glyph. */
function smartIcon(size = 12) {
	return svg(size, [
		React.createElement("rect", {
			key: "back",
			x: 3,
			y: 1.5,
			width: 7.5,
			height: 6,
			rx: 1,
			stroke: "currentColor",
			strokeWidth: 1,
			opacity: .55
		}),
		React.createElement("rect", {
			key: "front",
			x: 1.5,
			y: 4,
			width: 7.5,
			height: 6,
			rx: 1,
			stroke: "currentColor",
			strokeWidth: 1,
			fill: ui.tokens.surface1
		}),
		React.createElement("path", {
			key: "spark",
			d: "M5.25 5.1 L5.85 6.4 L7.15 7 L5.85 7.6 L5.25 8.9 L4.65 7.6 L3.35 7 L4.65 6.4 Z",
			fill: "currentColor"
		})
	]);
}
function plusIcon(size = 12) {
	return svg(size, [React.createElement("path", {
		key: "p",
		d: "M6 2.5 V9.5 M2.5 6 H9.5",
		stroke: "currentColor",
		strokeWidth: 1.2,
		strokeLinecap: "round"
	})]);
}
//#endregion
//#region src/ui/SmartEditor.tsx
const STARTER_RULE = {
	field: "rating",
	op: "atleast",
	value: "3"
};
/** A fresh rule for a field: its first op, enum value preseeded so the rule is
*  well-formed from the moment it appears. */
function freshRule(def) {
	const op = def.ops[0];
	const rule = {
		field: def.field,
		op: op.op
	};
	if (op.values >= 1 && def.kind === "enum" && def.options) rule.value = def.options[0].value;
	return rule;
}
function SmartEditor({ collectionId }) {
	const revision = cs((s) => s.revision);
	const existing = React.useMemo(() => collectionId === null ? null : cs.getState().collections.find((c) => c.id === collectionId && c.kind === "smart") ?? null, [collectionId, revision]);
	const [name, setName] = React.useState(existing?.name ?? "");
	const [match, setMatch] = React.useState(existing?.match ?? "all");
	const [rules, setRules] = React.useState(existing && existing.rules.length > 0 ? existing.rules.map((r) => ({ ...r })) : [{ ...STARTER_RULE }]);
	const [error, setError] = React.useState(null);
	const photos = api.stores.useCatalogStore((s) => s.photos);
	const tokens = ui.tokens;
	const t = api.i18n.useT();
	const matchCount = React.useMemo(() => photos.filter(compileRules(rules, match, ruleContext())).length, [
		rules,
		match,
		photos
	]);
	const vanished = collectionId !== null && existing === null;
	React.useEffect(() => {
		if (vanished) closeDialog();
	}, [vanished]);
	if (vanished) return null;
	const changeRules = (next) => {
		setRules(next);
		setError(null);
	};
	const patchRule = (i, next) => {
		changeRules(rules.map((r, idx) => idx === i ? next : r));
	};
	const save = () => {
		const result = saveSmart(collectionId, name, match, rules);
		if (!result.ok) setError(result.reason ?? t("Couldn't save"));
	};
	return /* @__PURE__ */ React.createElement(api.components.Dialog, {
		title: collectionId === null ? t("New smart collection") : t("Edit smart collection"),
		width: 560,
		onClose: closeDialog,
		onSubmit: save,
		dismissOnBackdrop: false,
		className: CLASS.dialog,
		footer: /* @__PURE__ */ React.createElement(React.Fragment, null, error && /* @__PURE__ */ React.createElement(FooterError, { message: error }), /* @__PURE__ */ React.createElement("span", {
			className: error ? void 0 : CLASS.footerLead,
			style: {
				alignSelf: "center",
				color: tokens.textMuted
			}
		}, t("Matches {matched} of {count} photos", {
			matched: matchCount,
			count: photos.length
		})), /* @__PURE__ */ React.createElement(ui.Button, {
			variant: "ghost",
			size: "sm",
			onClick: closeDialog
		}, t("Cancel")), /* @__PURE__ */ React.createElement(ui.Button, {
			variant: "primary",
			size: "sm",
			onClick: save
		}, t("Save")))
	}, /* @__PURE__ */ React.createElement(ui.TextInput, {
		value: name,
		onChange: (v) => {
			setName(v);
			setError(null);
		},
		placeholder: t("Smart collection name")
	}), /* @__PURE__ */ React.createElement("div", { style: { width: 170 } }, /* @__PURE__ */ React.createElement(ui.Select, {
		value: match,
		onChange: (v) => setMatch(v === "any" ? "any" : "all"),
		options: [{
			value: "all",
			label: t("Match all rules")
		}, {
			value: "any",
			label: t("Match any rule")
		}],
		ariaLabel: t("Rule matching")
	})), rules.map((rule, i) => /* @__PURE__ */ React.createElement(RuleRow, {
		key: i,
		rule,
		onChange: (next) => patchRule(i, next),
		onRemove: rules.length > 1 ? () => changeRules(rules.filter((_, idx) => idx !== i)) : void 0
	})), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement(ui.Button, {
		variant: "ghost",
		size: "sm",
		onClick: () => changeRules([...rules, { ...STARTER_RULE }]),
		title: t("Add rule")
	}, /* @__PURE__ */ React.createElement("span", { style: {
		display: "inline-flex",
		alignItems: "center",
		gap: 4
	} }, plusIcon(10), " ", t("Add rule")))));
}
function RuleRow({ rule, onChange, onRemove }) {
	const tokens = ui.tokens;
	const t = api.i18n.useT();
	const def = fieldDef(rule.field);
	const opDef = def?.ops.find((o) => o.op === rule.op);
	if (!def || !opDef) return /* @__PURE__ */ React.createElement("div", {
		className: CLASS.ruleRow,
		style: { color: tokens.textMuted }
	}, /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }, t("Unsupported rule ({field} {op}) — kept, but matches nothing here.", {
		field: rule.field,
		op: rule.op
	})), onRemove && /* @__PURE__ */ React.createElement(RemoveButton, { onRemove }));
	const changeField = (field) => {
		const nextDef = fieldDef(field);
		if (nextDef) onChange(freshRule(nextDef));
	};
	const changeOp = (op) => {
		const nextOp = def.ops.find((o) => o.op === op);
		if (!nextOp) return;
		const next = {
			field: rule.field,
			op
		};
		if (nextOp.values >= 1 && rule.value !== void 0) next.value = rule.value;
		if (nextOp.values >= 1 && next.value === void 0 && def.kind === "enum" && def.options) next.value = def.options[0].value;
		if (nextOp.values === 2 && rule.value2 !== void 0) next.value2 = rule.value2;
		onChange(next);
	};
	const valueSlot = (slot) => {
		const key = slot === 1 ? "value" : "value2";
		const current = rule[key] ?? "";
		if (def.kind === "enum" && def.options) return /* @__PURE__ */ React.createElement("div", { className: CLASS.ruleValue }, /* @__PURE__ */ React.createElement(ui.Select, {
			value: current,
			onChange: (v) => onChange({
				...rule,
				[key]: v
			}),
			options: def.options.map((o) => ({
				value: o.value,
				label: t(o.label)
			})),
			ariaLabel: t("{field} value", { field: t(def.label) })
		}));
		const hint = valueHint(def, rule.op);
		return /* @__PURE__ */ React.createElement("div", { className: CLASS.ruleValue }, /* @__PURE__ */ React.createElement(ui.TextInput, {
			value: current,
			onChange: (v) => onChange({
				...rule,
				[key]: v
			}),
			placeholder: t(hint.placeholder),
			title: hint.title && t(hint.title),
			"aria-label": t("{field} value", { field: t(def.label) })
		}));
	};
	return /* @__PURE__ */ React.createElement("div", { className: CLASS.ruleRow }, /* @__PURE__ */ React.createElement("div", { className: CLASS.ruleChoice }, /* @__PURE__ */ React.createElement(ui.Select, {
		value: rule.field,
		onChange: changeField,
		options: FIELD_DEFS.map((d) => ({
			value: d.field,
			label: t(d.label)
		})),
		ariaLabel: t("Rule field")
	})), /* @__PURE__ */ React.createElement("div", { className: CLASS.ruleOp }, /* @__PURE__ */ React.createElement(ui.Select, {
		value: rule.op,
		onChange: changeOp,
		options: def.ops.map((o) => ({
			value: o.op,
			label: t(o.label)
		})),
		ariaLabel: t("Rule operator")
	})), /* @__PURE__ */ React.createElement("div", { className: CLASS.ruleValues }, opDef.values >= 1 && valueSlot(1), opDef.values === 2 && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("span", { style: { color: tokens.textMuted } }, t("and")), valueSlot(2))), /* @__PURE__ */ React.createElement("span", { style: { marginLeft: "auto" } }, onRemove && /* @__PURE__ */ React.createElement(RemoveButton, { onRemove })));
}
function RemoveButton({ onRemove }) {
	const t = api.i18n.useT();
	return /* @__PURE__ */ React.createElement(ui.Button, {
		variant: "ghost",
		size: "sm",
		className: CLASS.actionDanger,
		title: t("Remove rule"),
		"aria-label": t("Remove rule"),
		onClick: onRemove
	}, "×");
}
//#endregion
//#region src/ui/CollectionsPanel.tsx
function CollectionsPanel() {
	const revision = cs((s) => s.revision);
	const activeId = cs((s) => s.activeId);
	const targetId = cs((s) => s.targetId);
	const showUnrelated = cs((s) => s.showUnrelated);
	const dialog = cs((s) => s.dialog);
	const photos = api.stores.useCatalogStore((s) => s.photos);
	const { menu, openMenu } = useMenu();
	const t = api.i18n.useT();
	React.useEffect(panelMounted, []);
	const live = React.useMemo(() => new Set(photos.map((p) => p.id)), [photos]);
	const counts = React.useMemo(() => {
		const ctx = ruleContext();
		const map = /* @__PURE__ */ new Map();
		for (const c of cs.getState().collections) map.set(c.id, resolveCount(c, live, (sc) => photos.filter(compileRules(sc.rules, sc.match, ctx)).length));
		return map;
	}, [
		revision,
		photos,
		live
	]);
	const sorted = React.useMemo(() => sortedCollections(cs.getState().collections), [revision]);
	const hidden = sorted.filter((c) => !isRelevant(c, live));
	const visible = showUnrelated ? sorted : sorted.filter((c) => isRelevant(c, live));
	return /* @__PURE__ */ React.createElement("div", { className: CLASS.panel }, visible.length === 0 ? /* @__PURE__ */ React.createElement("p", { className: CLASS.empty }, t("No collections")) : /* @__PURE__ */ React.createElement(ui.List, { ariaLabel: t("Collections") }, visible.map((c) => /* @__PURE__ */ React.createElement(Row, {
		key: c.id,
		c,
		active: activeId === c.id,
		isTarget: targetId === c.id,
		unrelated: !isRelevant(c, live),
		count: counts.get(c.id) ?? {
			shown: 0,
			elsewhere: 0
		},
		openMenu
	}))), /* @__PURE__ */ React.createElement("div", { className: CLASS.footer }, /* @__PURE__ */ React.createElement(ui.Button, {
		variant: "ghost",
		size: "sm",
		title: t("New collection. Add photos by right-click, drag-and-drop, or B for the target collection"),
		onClick: () => createRegular()
	}, /* @__PURE__ */ React.createElement("span", { style: {
		display: "inline-flex",
		alignItems: "center",
		gap: 4
	} }, plusIcon(10), " ", t("Collection"))), /* @__PURE__ */ React.createElement(ui.Button, {
		variant: "ghost",
		size: "sm",
		title: t("New smart collection: photos that match rules"),
		onClick: () => createSmart()
	}, /* @__PURE__ */ React.createElement("span", { style: {
		display: "inline-flex",
		alignItems: "center",
		gap: 4
	} }, plusIcon(10), " ", t("Smart"))), hidden.length > 0 && /* @__PURE__ */ React.createElement(ui.Button, {
		variant: "ghost",
		size: "sm",
		title: t("Collections whose photos live in other project folders"),
		onClick: toggleShowUnrelated,
		className: CLASS.otherProjects
	}, /* @__PURE__ */ React.createElement("span", null, showUnrelated ? t("Hide other projects") : t("Show {count} from other projects", { count: hidden.length })))), menu, dialog.kind === "smartEdit" && /* @__PURE__ */ React.createElement(SmartEditor, {
		key: dialog.collectionId ?? "new",
		collectionId: dialog.collectionId
	}));
}
function Row({ c, active, isTarget, unrelated, count, openMenu }) {
	const editing = cs((s) => s.editingId) === c.id;
	const accentIcon = cs((s) => s.shownIcon) === "accent";
	const [dropHover, setDropHover] = React.useState(false);
	const [keyboardFocus, setKeyboardFocus] = React.useState(false);
	const tokens = ui.tokens;
	const t = api.i18n.useT();
	const menuItems = () => {
		const items = [{
			label: t("Rename"),
			onClick: () => setEditing(c.id)
		}, {
			label: t("Duplicate"),
			onClick: () => duplicateAction(c.id)
		}];
		if (c.kind === "collection") items.push(isTarget ? {
			label: t("Unset as target collection"),
			onClick: () => setTarget(null)
		} : {
			label: t("Set as target collection"),
			onClick: () => setTarget(c.id)
		});
		else items.push({
			label: t("Edit rules…"),
			onClick: () => editSmart(c.id)
		});
		items.push({
			label: t("Delete…"),
			danger: true,
			onClick: () => void confirmDeleteAction(c.id)
		});
		return items;
	};
	const acceptsDrop = c.kind === "collection";
	return /* @__PURE__ */ React.createElement(ui.ListRow, {
		label: c.name,
		leading: /* @__PURE__ */ React.createElement("span", { style: {
			display: "flex",
			color: active ? accentIcon ? tokens.accent : void 0 : tokens.textMuted
		} }, c.kind === "smart" ? smartIcon(12) : collectionIcon(12)),
		detail: /* @__PURE__ */ React.createElement(React.Fragment, null, isTarget && /* @__PURE__ */ React.createElement("span", {
			title: t("Target collection (B adds here)"),
			style: { display: "inline-flex" }
		}, /* @__PURE__ */ React.createElement(ui.Badge, null, "+")), /* @__PURE__ */ React.createElement(CountText, { count })),
		selected: active,
		dimmed: unrelated,
		className: dropHover ? CLASS.rowDragOver : void 0,
		"data-keyboard-capture": keyboardFocus ? "" : void 0,
		onFocus: (e) => setKeyboardFocus(e.currentTarget.matches(":focus-visible")),
		onBlur: () => setKeyboardFocus(false),
		onPointerDown: () => setKeyboardFocus(false),
		renaming: editing,
		onRenamingChange: (next) => setEditing(next ? c.id : null),
		onRename: (name) => void renameAction(c.id, name),
		onMouseDown: (e) => {
			if (e.detail > 1) e.preventDefault();
		},
		onClick: (e) => clickRow(c.id, e.detail),
		onDoubleClick: (e) => {
			e.preventDefault();
			renameFromDoubleClick(c.id);
		},
		onContextMenu: (e) => {
			e.preventDefault();
			openMenu(e, menuItems());
		},
		onDragOver: acceptsDrop ? (e) => {
			if (acceptPhotoDrag(e)) {
				e.preventDefault();
				setDropHover(true);
			}
		} : void 0,
		onDragLeave: acceptsDrop ? () => setDropHover(false) : void 0,
		onDrop: acceptsDrop ? (e) => {
			setDropHover(false);
			if (dropPhotos(c.id, e)) e.preventDefault();
		} : void 0
	});
}
//#endregion
//#region src/index.tsx
const ID = "com.safelight.collections";
const FILTER_ID = `${ID}.filter`;
function activate(api) {
	initRuntime(api);
	initCollectionsStore();
	api.registerStylesheet({
		id: STYLESHEET_ID,
		css: collectionsCss(api.ui.tokens)
	});
	api.registerPanel({
		id: PANEL_ID,
		title: "Collections",
		component: CollectionsPanel,
		defaultDock: {
			module: "library",
			direction: "left",
			order: .5,
			width: 240
		}
	});
	api.registerSettings({
		title: "Collections",
		fields: [
			CLICK_SETTING,
			DOUBLE_CLICK_SETTING,
			ICON_SETTING
		]
	});
	const syncFilter = () => {
		const predicate = activePredicate();
		api.registerGridFilter({
			id: FILTER_ID,
			test: predicate ?? (() => true),
			reads: activeReads(),
			onClear: dismissCollection
		});
	};
	syncFilter();
	let hadActive = false;
	cs.subscribe((s, prev) => {
		const has = s.activeId !== null;
		if (s.activeId !== prev.activeId || has && s.revision !== prev.revision || has !== hadActive) {
			hadActive = has;
			syncFilter();
		}
	});
	api.registerGridMenuItem({
		id: `${ID}.add`,
		order: 13,
		label: (ids) => ids.length > 1 ? api.i18n.t("Add to collection… ({count})", { count: ids.length }) : api.i18n.t("Add to collection…"),
		onClick: (ids) => openAddTo(ids, AddToDialog)
	});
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
			return ids.length > 1 ? api.i18n.t("Remove from “{name}” ({count})", {
				name: active.name,
				count: ids.length
			}) : api.i18n.t("Remove from “{name}”", { name: active.name });
		},
		enabled: (ids) => {
			const active = activeRegular();
			return active !== null && ids.some((id) => active.memberIds.includes(id));
		},
		onClick: (ids) => {
			const active = activeRegular();
			if (active) removePhotosFrom(active.id, ids);
		}
	});
	api.registerKeybinding({
		id: `${ID}.target`,
		label: "Toggle selection in target collection",
		category: "Library",
		defaultCombo: "B",
		handler: () => toggleTargetMembership(api.catalog.targetIds())
	});
	api.commands.register(collectionsCommand());
	api.registerCatalogHooks({
		id: `${ID}.hygiene`,
		async onPhotoRemove({ photo }) {
			pruneRemovedPhoto(photo.id);
		}
	});
}
function deactivate() {
	flushRemovedPhotos();
	flushPersist();
	disposeCollectionsStore();
	api.unregisterStylesheet(STYLESHEET_ID);
}
//#endregion
export { activate, deactivate };
