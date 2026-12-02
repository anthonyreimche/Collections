// A dialogue footer's error, in core's error look (its rename dialogue's).
// Plain createElement rather than JSX so the node tests can draw it.

import type { ReactElement } from "react";
import { React, ui } from "../runtime.ts";
import { CLASS } from "./styles.ts";

export function FooterError({ message }: { message: string }): ReactElement {
  return React.createElement(
    "span",
    { className: CLASS.footerLead },
    React.createElement(ui.Text, { tone: "danger", size: "xs", role: "alert", selectable: true, children: message }),
  );
}
