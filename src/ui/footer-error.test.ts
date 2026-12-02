// A dialogue footer's error takes core's error look: the kit's small text in
// the danger colour a theme sets, at the size of core's rename error.
// Run: node --experimental-strip-types src/ui/footer-error.test.ts

import assert from "node:assert";
import { readFileSync } from "node:fs";
import { initRuntime } from "../runtime.ts";
import { FooterError } from "./footer-error.ts";
import { CLASS } from "./styles.ts";

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
  children: unknown[];
}

const Text = () => null;

initRuntime({
  react: {
    createElement: (type: unknown, props: Record<string, unknown>, ...children: unknown[]): Drawn => ({
      type,
      props,
      children,
    }),
  },
  ui: { Text, tokens: {} },
} as never);

const drawn = FooterError({ message: "That name is taken" }) as unknown as Drawn;
assert.equal(drawn.props.className, CLASS.footerLead, "the error leads the footer");
const text = drawn.children[0] as Drawn;
assert.equal(text.type, Text, "drawn with the kit's Text");
assert.equal(text.props.tone, "danger");
assert.equal(text.props.size, "xs");
assert.equal(text.props.role, "alert");
assert.equal(text.props.selectable, true);
assert.equal(text.props.children, "That name is taken");

for (const file of ["AddToDialog.tsx", "SmartEditor.tsx"]) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  assert.ok(source.includes("<FooterError"), `${file} shows its error with FooterError`);
  assert.ok(!source.includes("labelRed"), `${file} doesn't colour text with the colour-label red`);
}

console.log("OK — footer-error.test.ts");
