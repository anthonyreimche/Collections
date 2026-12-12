// A collection's count as the panel and the chooser both show it.

import type { ReactElement } from "react";
import { React, api } from "../runtime.ts";
import { countLabel, type ResolvedCount } from "../model/collections.ts";
import { CLASS } from "./styles.ts";

export function CountText({ count }: { count: ResolvedCount }): ReactElement {
  const label = countLabel(count, api.i18n.useT());
  return (
    <span className={CLASS.count} title={label.title}>
      {label.text}
    </span>
  );
}
