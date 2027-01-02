# Collections

Collections and smart collections for SafeLight — virtual photo groupings independent of folder structure. Gather your best work into named collections, or let rule-based smart collections assemble themselves from ratings, flags, keywords, capture dates, camera gear and more, updating live as your library changes.

Your photos never move and nothing is written into them: a collection is a lightweight list the extension keeps for you, so membership composes cleanly with folders, filters, and every other tool.

## The Collections panel

Docked on the left side of the Library between Folders and Filters (View menu ▸ Collections if you've closed it).

- **Click a collection** to show its photos in the grid, wherever they live on disk (the folder source switches to All Photos). Click it again, Clear filters, delete it or close the panel to go back to the folder you were on; pick a folder to go there instead.
- **Keyboard** — a row reached by keyboard keeps its keys: Enter or Space shows the collection, F2 renames it, Tab moves to the next row, and Shift+F10 or the menu key opens its menu. Tab hides all panels by default, so to Tab into the panel give *Hide / show all panels* another key in Preferences ▸ Shortcuts. A clicked row leaves the photo shortcuts (ratings, flags, F2 to rename the photo) to the grid.
- **Shown collection's icon** — brightens with the row's text by default; Preferences ▸ Extensions ▸ Collections ▸ *Shown collection's icon* can give it the theme's accent instead.
- **Counts** — each row shows how many of its photos are in the open project. A `*` means some members live in other project folders (hover for the split); they're safe, just not visible here.
- **Create** — the two ＋ buttons at the bottom make a collection or a smart collection. Double-click any row to rename; by default the grid goes back to what it was showing, or set Preferences ▸ Extensions ▸ Collections ▸ *Double-click to rename* to show the collection instead. A double-click's first click switches the grid for a moment; set *Clicking a collection* to wait out a double-click first if that flash bothers you. A name that's empty or already taken leaves the old name in place. Right-click for Rename, Duplicate, Set as target collection, Edit rules…, and Delete.
- **Drag and drop** — drag photos from the grid onto a collection row to add them.
- **Other projects** — collections whose photos all belong to other project folders are hidden by default; the footer link reveals them.

![Three dolphin photos are dragged to the collection By the sea, which shows them beside photos from other folders.](media/clip-drag.webp)

## Adding photos

- **Right-click ▸ Add to collection…** opens a chooser with membership checkboxes for the selected photos (checked = all in, dash = some), plus an inline "New collection" row. Changes apply immediately. The chooser opens over the window, so it works whether the panel is open, collapsed or closed, and leaves the panel as it was.
- **B — the target collection.** Press `B` to toggle the selection in your target collection, marked with a `+` badge in the panel (right-click a collection ▸ *Set as target collection*). The first press with no target creates a "Quick Collection" for you. A notice confirms each add/remove, so it works with the panel closed.
- **Remove** — while browsing a collection, right-click ▸ *Remove from "‹name›"*; or untick it in the chooser.
- Removing a photo from the catalogue removes it from every collection automatically.

## From the console and other extensions

From 1.2.0, `collections add "<name>"` in the **Terminal** extension's console puts the photos you're working on (the Library selection, or the photo open in Develop) in the collection of that name, made if there is none. Photos already in it aren't added twice, and a smart collection's name is refused, since its rules pick its photos. Another extension that works on photos, such as an importer, can run the same command through `api.commands.run`.

## Smart collections

A smart collection is a saved query: photos match its rules live, nothing is stored per photo. The editor previews the match count as you type.

- **Match all / any** of the rules.
- **Fields** — rating, flag, colour label, keyword, filename, folder, file type (including a `RAW` group), capture and import dates (last N days, before/after, between), camera, lens, ISO, focal length, aperture, shutter speed, orientation, GPS presence, and virtual copies.
- Rules written by a newer version of the extension are kept and shown as unsupported rather than discarded, so files round-trip safely between versions. Here they match no photos, so under *Match all* the collection shows nothing until the rule is removed or the extension updated.

## Languages

From 1.1.0, on Safelight 3.2.11 or newer, the panel, its dialogues, its notices, the grid menu's items and Preferences ▸ Collections follow Safelight's language: English, French, German, Simplified Chinese and Traditional Chinese. The translations are in `locales/`, keyed by the English text. Collection names stay as you typed them; a new collection or the Quick Collection takes its name in the language in use when it's made.

## Development

Needs Safelight 3.2.11 (`api.i18n`, for the languages). From 3.2.9: `api.library.shutterSeconds` reads each photo's shutter speed for the shutter-speed rule, `api.library.photoDrag` takes photos dragged from the grid, `api.ui.openDialog` mounts the Add to collection chooser over the window, the panel's rows are core's `ui.List` and `ui.ListRow`, the dialogues use core's `api.components.Dialog`, `ui.Checkbox` and `ui.Text`, and the type takes core's `ui.tokens.textSm`.

```
npm install
npm run build          # bundle → index.js
npm run install-local  # build + copy into SafeLight's plugins dir
npm test               # model, store and panel unit tests (rules, list ops, sanitize, activation, rows)
npm run smoke          # build + mocked-API smoke test
npm run typecheck
```

Single-file ESM bundle, classic-JSX against the app's React (`api.react`), built from `api.ui` primitives. The look is a stylesheet of prefixed classes (`src/ui/styles.ts`) made from `api.ui.tokens` and registered with `registerStylesheet`, with a few inline styles for one-off layout. Collections persist via extension settings and sync across windows; membership references photo ids, which are unique per photo, so a collection can never pick up another project's images. The grid integration is one `registerGridFilter` predicate — core stays blind to why photos are shown.

## Licence

MIT
