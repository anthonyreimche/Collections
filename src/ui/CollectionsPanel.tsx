// The Collections panel: sorted kit list rows with live counts, rename in
// place, context menu, grid-drop targets, and the smart-collection editor.

import type { ReactElement } from "react";
import { api, React, ui } from "../runtime.ts";
import type { AnyCollection } from "../model/types.ts";
import { isRelevant, resolveCount, sortedCollections } from "../model/collections.ts";
import { compileRules } from "../model/rules.ts";
import {
  acceptPhotoDrag,
  clickRow,
  confirmDeleteAction,
  createRegular,
  createSmart,
  cs,
  dropPhotos,
  duplicateAction,
  editSmart,
  panelMounted,
  renameAction,
  renameFromDoubleClick,
  ruleContext,
  setEditing,
  setTarget,
  toggleShowUnrelated,
} from "../store.ts";
import type { ContextMenuItem } from "../safelight";
import { useMenu } from "./menu.tsx";
import { collectionIcon, plusIcon, smartIcon } from "./icons.ts";
import { SmartEditor } from "./SmartEditor.tsx";
import { CLASS } from "./styles.ts";
import { CountText } from "./CountText.tsx";

export function CollectionsPanel(): ReactElement {
  const revision = cs((s) => s.revision);
  const activeId = cs((s) => s.activeId);
  const targetId = cs((s) => s.targetId);
  const showUnrelated = cs((s) => s.showUnrelated);
  const dialog = cs((s) => s.dialog);
  const photos = api.stores.useCatalogStore((s) => s.photos);
  const { menu, openMenu } = useMenu();
  React.useEffect(panelMounted, []);

  const live = React.useMemo(() => new Set(photos.map((p) => p.id)), [photos]);

  const counts = React.useMemo(() => {
    const ctx = ruleContext();
    const map = new Map<string, { shown: number; elsewhere: number }>();
    for (const c of cs.getState().collections) {
      map.set(
        c.id,
        resolveCount(c, live, (sc) => photos.filter(compileRules(sc.rules, sc.match, ctx)).length),
      );
    }
    return map;
    // revision covers collection edits; photos covers catalogue changes.
  }, [revision, photos, live]);

  const sorted = React.useMemo(
    () => sortedCollections(cs.getState().collections),
    [revision],
  );
  const hidden = sorted.filter((c) => !isRelevant(c, live));
  const visible = showUnrelated ? sorted : sorted.filter((c) => isRelevant(c, live));

  return (
    <div className={CLASS.panel}>
      {visible.length === 0 ? (
        <p className={CLASS.empty}>No collections</p>
      ) : (
        <ui.List ariaLabel="Collections">
          {visible.map((c) => (
            <Row
              key={c.id}
              c={c}
              active={activeId === c.id}
              isTarget={targetId === c.id}
              unrelated={!isRelevant(c, live)}
              count={counts.get(c.id) ?? { shown: 0, elsewhere: 0 }}
              openMenu={openMenu}
            />
          ))}
        </ui.List>
      )}

      <div className={CLASS.footer}>
        <ui.Button
          variant="ghost"
          size="sm"
          title="New collection. Add photos by right-click, drag-and-drop, or B for the target collection"
          onClick={() => createRegular()}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {plusIcon(10)} Collection
          </span>
        </ui.Button>
        <ui.Button
          variant="ghost"
          size="sm"
          title="New smart collection: photos that match rules"
          onClick={() => createSmart()}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {plusIcon(10)} Smart
          </span>
        </ui.Button>
        {hidden.length > 0 && (
          <ui.Button
            variant="ghost"
            size="sm"
            title="Collections whose photos live in other project folders"
            onClick={toggleShowUnrelated}
            className={CLASS.otherProjects}
          >
            <span>{showUnrelated ? "Hide other projects" : `Show ${hidden.length} from other projects`}</span>
          </ui.Button>
        )}
      </div>

      {menu}
      {dialog.kind === "smartEdit" && (
        <SmartEditor key={dialog.collectionId ?? "new"} collectionId={dialog.collectionId} />
      )}
    </div>
  );
}

interface RowProps {
  c: AnyCollection;
  active: boolean;
  isTarget: boolean;
  unrelated: boolean;
  count: { shown: number; elsewhere: number };
  openMenu(e: { clientX: number; clientY: number }, items: ContextMenuItem[]): void;
}

function Row({ c, active, isTarget, unrelated, count, openMenu }: RowProps): ReactElement {
  const editing = cs((s) => s.editingId) === c.id;
  const accentIcon = cs((s) => s.shownIcon) === "accent";
  const [dropHover, setDropHover] = React.useState(false);
  // Core's shortcuts listen on the window ahead of the row, so F2 would rename
  // the selected photo and Tab hide every panel. A row reached by keyboard
  // marks itself as owning its keys, as core's keyboard editors do; under the
  // pointer it leaves the photo shortcuts (rating, flags, B) to core.
  const [keyboardFocus, setKeyboardFocus] = React.useState(false);
  const t = ui.tokens;

  const menuItems = (): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [
      { label: "Rename", onClick: () => setEditing(c.id) },
      { label: "Duplicate", onClick: () => duplicateAction(c.id) },
    ];
    if (c.kind === "collection") {
      items.push(
        isTarget
          ? { label: "Unset as target collection", onClick: () => setTarget(null) }
          : { label: "Set as target collection", onClick: () => setTarget(c.id) },
      );
    } else {
      items.push({ label: "Edit rules…", onClick: () => editSmart(c.id) });
    }
    items.push({ label: "Delete…", danger: true, onClick: () => void confirmDeleteAction(c.id) });
    return items;
  };

  const acceptsDrop = c.kind === "collection";

  return (
    <ui.ListRow
      label={c.name}
      leading={
        <span style={{ display: "flex", color: active ? (accentIcon ? t.accent : undefined) : t.textMuted }}>
          {c.kind === "smart" ? smartIcon(12) : collectionIcon(12)}
        </span>
      }
      detail={
        <>
          {isTarget && (
            <span title="Target collection (B adds here)" style={{ display: "inline-flex" }}>
              <ui.Badge>+</ui.Badge>
            </span>
          )}
          <CountText count={count} />
        </>
      }
      selected={active}
      dimmed={unrelated}
      className={dropHover ? CLASS.rowDragOver : undefined}
      data-keyboard-capture={keyboardFocus ? "" : undefined}
      onFocus={(e) => setKeyboardFocus(e.currentTarget.matches(":focus-visible"))}
      onBlur={() => setKeyboardFocus(false)}
      onPointerDown={() => setKeyboardFocus(false)}
      renaming={editing}
      onRenamingChange={(next) => setEditing(next ? c.id : null)}
      onRename={(name) => void renameAction(c.id, name)}
      onMouseDown={(e) => {
        if (e.detail > 1) e.preventDefault();
      }}
      onClick={(e) => clickRow(c.id, e.detail)}
      onDoubleClick={(e) => {
        // The preference decides what the grid shows while the row renames.
        e.preventDefault();
        renameFromDoubleClick(c.id);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        openMenu(e, menuItems());
      }}
      onDragOver={
        acceptsDrop
          ? (e) => {
              if (acceptPhotoDrag(e)) {
                e.preventDefault();
                setDropHover(true);
              }
            }
          : undefined
      }
      onDragLeave={acceptsDrop ? () => setDropHover(false) : undefined}
      onDrop={
        acceptsDrop
          ? (e) => {
              setDropHover(false);
              if (dropPhotos(c.id, e)) e.preventDefault();
            }
          : undefined
      }
    />
  );
}
