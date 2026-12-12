// "Add photos to collection" chooser: tri-state membership checkboxes over the
// regular collections, plus an inline create-and-add row. Toggles apply
// immediately (the dialogue is a live view, not a form). Mounted over the
// window by openAddTo, so it never depends on the panel being open.

import type { ReactElement } from "react";
import { api, React, ui } from "../runtime.ts";
import type { Collection } from "../model/types.ts";
import { resolveCount, sortedCollections } from "../model/collections.ts";
import {
  addPhotosTo,
  createAndAddTo,
  cs,
  removePhotosFrom,
  type AddToDialogProps,
} from "../store.ts";
import { CLASS } from "./styles.ts";
import { CountText } from "./CountText.tsx";
import { FooterError } from "./footer-error.ts";

export function AddToDialog({ photoIds, close }: AddToDialogProps): ReactElement {
  const revision = cs((s) => s.revision);
  const photos = api.stores.useCatalogStore((s) => s.photos);
  const [newName, setNewName] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const tokens = ui.tokens;
  const t = api.i18n.useT();

  const live = React.useMemo(() => new Set(photos.map((p) => p.id)), [photos]);
  const regulars = React.useMemo(
    () =>
      sortedCollections(cs.getState().collections).filter(
        (c): c is Collection => c.kind === "collection",
      ),
    [revision],
  );

  const createAndAdd = () => {
    if (newName.trim() === "") return;
    const result = createAndAddTo(newName, photoIds);
    if (result.ok) setNewName("");
    else setError(result.reason);
  };

  return (
    <api.components.Dialog
      title={t("Add {count} photos to collection", { count: photoIds.length })}
      width={380}
      onClose={close}
      dismissOnBackdrop={false}
      className={CLASS.dialog}
      footer={
        <>
          {error && <FooterError message={error} />}
          <ui.Button variant="primary" size="sm" onClick={close}>
            {t("Done")}
          </ui.Button>
        </>
      }
    >
      {regulars.length === 0 && (
        <p style={{ color: tokens.textMuted }}>{t("No collections yet")}</p>
      )}
      {regulars.map((c) => (
        <CheckRow key={c.id} c={c} photoIds={photoIds} live={live} />
      ))}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
        <ui.TextInput
          value={newName}
          onChange={(v) => {
            setNewName(v);
            setError(null);
          }}
          placeholder={t("New collection…")}
          aria-label={t("New collection name")}
          onKeyDown={(e) => {
            if (e.key === "Enter") createAndAdd();
          }}
        />
        <ui.Button variant="secondary" size="sm" onClick={createAndAdd} disabled={newName.trim() === ""}>
          {t("Create")}
        </ui.Button>
      </div>
    </api.components.Dialog>
  );
}

function CheckRow({
  c,
  photoIds,
  live,
}: {
  c: Collection;
  photoIds: string[];
  live: ReadonlySet<string>;
}): ReactElement {
  const members = new Set(c.memberIds);
  const inCount = photoIds.filter((id) => members.has(id)).length;
  const checked = inCount === 0 ? false : inCount === photoIds.length ? true : "mixed";

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <ui.Checkbox
          checked={checked}
          onChange={(next) => (next ? addPhotosTo(c.id, photoIds) : removePhotosFrom(c.id, photoIds))}
          ariaLabel={c.name}
          label={
            <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {c.name}
            </span>
          }
        />
      </div>
      <CountText count={resolveCount(c, live, () => 0)} />
    </div>
  );
}
