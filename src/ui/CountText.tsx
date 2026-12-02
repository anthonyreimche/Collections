// A collection's count as the panel and the chooser both show it.

import type { ReactElement } from "react";
import { React } from "../runtime.ts";
import { countLabel, type ResolvedCount } from "../model/collections.ts";
import { CLASS } from "./styles.ts";

export function CountText({ count }: { count: ResolvedCount }): ReactElement {
  const label = countLabel(count);
  return (
    <span className={CLASS.count} title={label.title}>
      {label.text}
    </span>
  );
}
