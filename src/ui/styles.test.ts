// The panel's stylesheet takes core's small type size, so Larger text reaches
// it through core's token; the rows are the kit's, with a drag-over tint.
// Run: node --experimental-strip-types src/ui/styles.test.ts

import assert from "node:assert";
import { CLASS, collectionsCss } from "./styles.ts";

const tokens: Parameters<typeof collectionsCss>[0] = {
  textMuted: "var(--color-text-muted)",
  accent: "var(--color-accent)",
  danger: "var(--color-danger)",
  textSm: "var(--sl-text-sm)",
};

const css = collectionsCss(tokens);

for (const name of Object.values(CLASS)) {
  assert.ok(name.startsWith("safelight-collections-"), `${name} carries the extension prefix`);
}

// Core's small size token: it grows under Larger text with core's own line
// height, so no copy of core's Larger text rule is needed.
const smallText = "font-size: var\\(--sl-text-sm\\)";
assert.match(css, new RegExp(`:where\\(\\.${CLASS.empty}\\) \\{[^}]*${smallText}`), "the empty line takes core's small size");
assert.match(css, new RegExp(`:where\\(\\.${CLASS.dialog}\\) \\{[^}]*${smallText}`), "and dialogue text");
assert.doesNotMatch(css, /font-size: \d/, "no hard-coded type size");
assert.doesNotMatch(css, /sl-larger-text|!important/, "no copy of core's Larger text rule");

// The panel's inset is core's panel inset (12 px, px-3 py-3), as Library
// Filters has it, so the counts line up down the rail.
assert.match(css, new RegExp(`:where\\(\\.${CLASS.panel}\\) \\{[^}]*padding: 0\\.75rem;`));

// A footer's leading text (an error, the match count) pushes its buttons right.
assert.match(css, new RegExp(`:where\\(\\.${CLASS.footerLead}\\) \\{[^}]*margin-right: auto`));
assert.match(css, new RegExp(`:where\\(\\.${CLASS.rowDragOver}\\) \\{ background-color: color-mix\\(in oklab, var\\(--color-accent\\) 20%, transparent\\)`));
// A destructive action turns the danger colour a theme sets, as core's row
// remove buttons do; the colour-label red is for labels.
assert.match(css, new RegExp(`:where\\(\\.${CLASS.actionDanger}:hover\\) \\{ color: var\\(--color-danger\\)`));
assert.doesNotMatch(css, /label-red/, "no chrome takes the colour-label red");

// The footer wraps its buttons rather than their text: at a 200 px rail, or
// with Larger text, the other-projects toggle takes a line of its own.
assert.match(css, new RegExp(`:where\\(\\.${CLASS.footer}\\) \\{[^}]*flex-wrap: wrap`));
assert.match(css, new RegExp(`:where\\(\\.${CLASS.otherProjects}\\) \\{[^}]*margin-left: auto[^}]*white-space: nowrap[^}]*max-width: 100%`));

// A rule row's values sit in one column of one width, one value or a range, so
// the two pickers take the same width in every row and the columns line up.
assert.match(css, new RegExp(`:where\\(\\.${CLASS.ruleRow}\\) \\{[^}]*display: flex`));
assert.match(css, new RegExp(`:where\\(\\.${CLASS.ruleChoice}\\) \\{[^}]*flex: 1 1 0[^}]*min-width: 0`));
assert.match(css, new RegExp(`:where\\(\\.${CLASS.ruleValues}\\) \\{[^}]*display: flex`));
// The column grows with core's small type size: a fixed 210 px left each half
// of an "is between" date range 89 px under Larger text, narrower than a full
// date at 13 px. It stays 210 px at the normal 11 px.
const basis = new RegExp(`:where\\(\\.${CLASS.ruleValues}\\) \\{[^}]*flex: 0 0 calc\\(var\\(--sl-text-sm\\) \\* (\\d+) / (\\d+)\\);`).exec(css);
assert.ok(basis, "the values column is sized from core's small type size");
const columnAt = (textPx: number): number => (textPx * Number(basis[1])) / Number(basis[2]);
assert.strictEqual(columnAt(11), 210, "normal text keeps today's 210 px column");
// Measured in the app at 13 px: a half was 89 px of 210, so the "and" and the
// gaps take 32 px; a full date needs 91 px (scrollWidth 89 plus the border).
assert.ok((columnAt(13) - 32) / 2 >= 91, "each half of a range fits a full date under Larger text");
assert.match(css, new RegExp(`:where\\(\\.${CLASS.ruleValue}\\) \\{[^}]*flex: 1 1 0[^}]*min-width: 0`));
assert.doesNotMatch(css, /rule-value-range/, "a range doesn't take a width of its own");

// The operator picker takes a column sized from core's small type size, the
// field picker the rest, and the card grows with the same size, so the longest
// operator, "is not in the last (days)", reads whole with two or more rules.
// Dialog's width prop is CSS pixels, so Larger text reaches the card through a
// min-width, held under the 90% of the window the card never exceeds.
const ratio = (cls: string, prop: string): number => {
  const m = new RegExp(`:where\\(\\.${cls}\\) \\{[^}]*${prop} calc\\(var\\(--sl-text-sm\\) \\* (\\d+) / (\\d+)\\)`).exec(css);
  assert.ok(m, `${cls} ${prop} is sized from core's small type size`);
  return Number(m[1]) / Number(m[2]);
};
assert.match(css, new RegExp(`:where\\(\\.${CLASS.ruleOp}\\) \\{[^}]*min-width: 0`));
assert.match(
  css,
  new RegExp(`:where\\(\\.${CLASS.dialog}\\) \\{[^}]*min-width: min\\(calc\\(var\\(--sl-text-sm\\) \\* \\d+ / \\d+\\), 90%\\)`),
  "the card grows with the text, never past 90% of the window",
);
const dialogPer = (() => {
  const m = new RegExp(`:where\\(\\.${CLASS.dialog}\\) \\{[^}]*min-width: min\\(calc\\(var\\(--sl-text-sm\\) \\* (\\d+) / (\\d+)\\)`).exec(css);
  return m ? Number(m[1]) / Number(m[2]) : 0;
})();
const opPer = ratio(CLASS.ruleOp, "flex: 0 0");
const valuesPer = ratio(CLASS.ruleValues, "flex: 0 0");
assert.strictEqual(Math.round(dialogPer * 11), 560, "normal text keeps today's 560 px card");
// From the in-app sweep: the card's body is its width less 26 px (px-3 and the
// border), a row's three gaps take 18 px and its remove button 22 px, and a
// Select's padding and chevron 34 px around its label.
for (const textPx of [11, 13]) {
  const body = dialogPer * textPx - 26;
  const op = opPer * textPx;
  const field = body - op - valuesPer * textPx - 18 - 22;
  // "is not in the last (days)" needs 117 px at 11 px and 138 px at 13 px.
  assert.ok(op - 34 >= (117 * textPx) / 11, `the longest operator reads whole at ${textPx} px (${(op - 34).toFixed(0)} px)`);
  // Every field label read whole in 89 px at 13 px.
  assert.ok(field - 34 >= (89 * textPx) / 13, `every field reads whole at ${textPx} px (${(field - 34).toFixed(0)} px)`);
}

assert.doesNotMatch(css, /user-select/, "rows stay selectable");
assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i, "chrome colours come from tokens");

console.log("OK — styles.test.ts");
