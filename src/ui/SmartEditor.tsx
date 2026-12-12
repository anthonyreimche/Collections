// Smart-collection rule editor. FIELD_DEFS drives every control (field → ops →
// value slots), so the editor can never build a rule the compiler doesn't
// understand. The count line previews the current rules live before saving.

import type { ReactElement } from "react";
import { api, React, ui } from "../runtime.ts";
import type { FieldDef, Match, Rule, SmartCollection } from "../model/types.ts";
import { FIELD_DEFS, fieldDef, valueHint } from "../model/types.ts";
import { compileRules } from "../model/rules.ts";
import { closeDialog, cs, ruleContext, saveSmart } from "../store.ts";
import { plusIcon } from "./icons.ts";
import { CLASS } from "./styles.ts";
import { FooterError } from "./footer-error.ts";

const STARTER_RULE: Rule = { field: "rating", op: "atleast", value: "3" };

/** A fresh rule for a field: its first op, enum value preseeded so the rule is
 *  well-formed from the moment it appears. */
function freshRule(def: FieldDef): Rule {
  const op = def.ops[0];
  const rule: Rule = { field: def.field, op: op.op };
  if (op.values >= 1 && def.kind === "enum" && def.options) rule.value = def.options[0].value;
  return rule;
}

export function SmartEditor({ collectionId }: { collectionId: string | null }): ReactElement | null {
  const revision = cs((s) => s.revision);
  const existing = React.useMemo(
    () =>
      collectionId === null
        ? null
        : ((cs.getState().collections.find((c) => c.id === collectionId && c.kind === "smart") as
            | SmartCollection
            | undefined) ?? null),
    [collectionId, revision],
  );

  const [name, setName] = React.useState(existing?.name ?? "");
  const [match, setMatch] = React.useState<Match>(existing?.match ?? "all");
  const [rules, setRules] = React.useState<Rule[]>(
    existing && existing.rules.length > 0 ? existing.rules.map((r) => ({ ...r })) : [{ ...STARTER_RULE }],
  );
  const [error, setError] = React.useState<string | null>(null);
  const photos = api.stores.useCatalogStore((s) => s.photos);
  const tokens = ui.tokens;
  const t = api.i18n.useT();

  const matchCount = React.useMemo(
    () => photos.filter(compileRules(rules, match, ruleContext())).length,
    [rules, match, photos],
  );

  // The collection vanished under us (deleted in another window).
  const vanished = collectionId !== null && existing === null;
  React.useEffect(() => {
    if (vanished) closeDialog();
  }, [vanished]);
  if (vanished) return null;

  const changeRules = (next: Rule[]) => {
    setRules(next);
    setError(null);
  };
  const patchRule = (i: number, next: Rule) => {
    changeRules(rules.map((r, idx) => (idx === i ? next : r)));
  };

  const save = () => {
    const result = saveSmart(collectionId, name, match, rules);
    if (!result.ok) setError(result.reason ?? t("Couldn't save"));
  };

  return (
    <api.components.Dialog
      title={collectionId === null ? t("New smart collection") : t("Edit smart collection")}
      width={560}
      onClose={closeDialog}
      onSubmit={save}
      dismissOnBackdrop={false}
      className={CLASS.dialog}
      footer={
        <>
          {error && <FooterError message={error} />}
          <span
            className={error ? undefined : CLASS.footerLead}
            style={{ alignSelf: "center", color: tokens.textMuted }}
          >
            {t("Matches {matched} of {count} photos", { matched: matchCount, count: photos.length })}
          </span>
          <ui.Button variant="ghost" size="sm" onClick={closeDialog}>
            {t("Cancel")}
          </ui.Button>
          <ui.Button variant="primary" size="sm" onClick={save}>
            {t("Save")}
          </ui.Button>
        </>
      }
    >
      <ui.TextInput
        value={name}
        onChange={(v) => {
          setName(v);
          setError(null);
        }}
        placeholder={t("Smart collection name")}
      />
      {/* The kit Select is w-full; the wrapper keeps it from claiming the row. */}
      <div style={{ width: 170 }}>
        <ui.Select
          value={match}
          onChange={(v) => setMatch(v === "any" ? "any" : "all")}
          options={[
            { value: "all", label: t("Match all rules") },
            { value: "any", label: t("Match any rule") },
          ]}
          ariaLabel={t("Rule matching")}
        />
      </div>

      {rules.map((rule, i) => (
        <RuleRow
          key={i}
          rule={rule}
          onChange={(next) => patchRule(i, next)}
          onRemove={rules.length > 1 ? () => changeRules(rules.filter((_, idx) => idx !== i)) : undefined}
        />
      ))}

      <div>
        <ui.Button
          variant="ghost"
          size="sm"
          onClick={() => changeRules([...rules, { ...STARTER_RULE }])}
          title={t("Add rule")}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {plusIcon(10)} {t("Add rule")}
          </span>
        </ui.Button>
      </div>
    </api.components.Dialog>
  );
}

function RuleRow({
  rule,
  onChange,
  onRemove,
}: {
  rule: Rule;
  onChange(next: Rule): void;
  onRemove?: () => void;
}): ReactElement {
  const tokens = ui.tokens;
  const t = api.i18n.useT();
  const def = fieldDef(rule.field);
  const opDef = def?.ops.find((o) => o.op === rule.op);

  // A rule from a newer version of this extension: kept intact, matching nothing.
  if (!def || !opDef) {
    return (
      <div className={CLASS.ruleRow} style={{ color: tokens.textMuted }}>
        <span style={{ flex: 1 }}>
          {t("Unsupported rule ({field} {op}) — kept, but matches nothing here.", { field: rule.field, op: rule.op })}
        </span>
        {onRemove && <RemoveButton onRemove={onRemove} />}
      </div>
    );
  }

  const changeField = (field: string) => {
    const nextDef = fieldDef(field);
    if (nextDef) onChange(freshRule(nextDef));
  };

  const changeOp = (op: string) => {
    const nextOp = def.ops.find((o) => o.op === op);
    if (!nextOp) return;
    const next: Rule = { field: rule.field, op };
    if (nextOp.values >= 1 && rule.value !== undefined) next.value = rule.value;
    if (nextOp.values >= 1 && next.value === undefined && def.kind === "enum" && def.options) {
      next.value = def.options[0].value;
    }
    if (nextOp.values === 2 && rule.value2 !== undefined) next.value2 = rule.value2;
    onChange(next);
  };

  const valueSlot = (slot: 1 | 2): ReactElement => {
    const key = slot === 1 ? "value" : "value2";
    const current = rule[key] ?? "";
    if (def.kind === "enum" && def.options) {
      return (
        <div className={CLASS.ruleValue}>
          <ui.Select
            value={current}
            onChange={(v) => onChange({ ...rule, [key]: v })}
            options={def.options.map((o) => ({ value: o.value, label: t(o.label) }))}
            ariaLabel={t("{field} value", { field: t(def.label) })}
          />
        </div>
      );
    }
    const hint = valueHint(def, rule.op);
    return (
      <div className={CLASS.ruleValue}>
        <ui.TextInput
          value={current}
          onChange={(v) => onChange({ ...rule, [key]: v })}
          placeholder={t(hint.placeholder)}
          title={hint.title && t(hint.title)}
          aria-label={t("{field} value", { field: t(def.label) })}
        />
      </div>
    );
  };

  return (
    <div className={CLASS.ruleRow}>
      <div className={CLASS.ruleChoice}>
        <ui.Select
          value={rule.field}
          onChange={changeField}
          options={FIELD_DEFS.map((d) => ({ value: d.field, label: t(d.label) }))}
          ariaLabel={t("Rule field")}
        />
      </div>
      <div className={CLASS.ruleOp}>
        <ui.Select
          value={rule.op}
          onChange={changeOp}
          options={def.ops.map((o) => ({ value: o.op, label: t(o.label) }))}
          ariaLabel={t("Rule operator")}
        />
      </div>
      <div className={CLASS.ruleValues}>
        {opDef.values >= 1 && valueSlot(1)}
        {opDef.values === 2 && (
          <>
            <span style={{ color: tokens.textMuted }}>{t("and")}</span>
            {valueSlot(2)}
          </>
        )}
      </div>
      <span style={{ marginLeft: "auto" }}>{onRemove && <RemoveButton onRemove={onRemove} />}</span>
    </div>
  );
}

function RemoveButton({ onRemove }: { onRemove(): void }): ReactElement {
  const t = api.i18n.useT();
  return (
    <ui.Button
      variant="ghost"
      size="sm"
      className={CLASS.actionDanger}
      title={t("Remove rule")}
      aria-label={t("Remove rule")}
      onClick={onRemove}
    >
      ×
    </ui.Button>
  );
}
