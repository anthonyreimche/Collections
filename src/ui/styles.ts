// The panel's and dialogues' look as plain CSS (the app's Tailwind build never
// scans an extension); the rows themselves are the kit's list rows. `:where()`
// drops the rules to zero specificity so a theme stylesheet still wins over
// them. Text takes core's small type size, which grows under Accessibility ▸
// Larger text. Dialog's width prop is CSS pixels, so the card reaches Larger
// text through a min-width.

import type { UITokens } from "../safelight";

export const STYLESHEET_ID = "collections.panel";

const P = "safelight-collections";

export const CLASS = {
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
  ruleValue: `${P}-rule-value`,
} as const;

type CssTokens = Pick<UITokens, "textMuted" | "accent" | "danger" | "textSm">;

export function collectionsCss(t: CssTokens): string {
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
