// The `collections` console command: how the Terminal, and another extension
// through api.commands.run, puts photos in a collection by name.

import { api } from "./runtime.ts";
import type { CommandContribution } from "./safelight";
import { addToNamed } from "./store.ts";

const USAGE = ['collections add "<name>"'];

export function collectionsCommand(): CommandContribution {
  return {
    name: "collections",
    summary: "Put photos in a collection, made if there is none by that name",
    usage: USAGE,
    examples: ['collections add "Iceland 2026"'],
    subcommands: [{ name: "add", summary: "Puts the photos in the collection named" }],
    async run(ctx) {
      const [verb, ...words] = ctx.words;
      if (verb === undefined) {
        for (const line of USAGE) ctx.print(line);
        return;
      }
      if (verb !== "add") throw new Error(`Unknown: ${verb}. Use ${USAGE[0]}`);
      const outcome = addToNamed(words.join(" "), ctx.photos.map((p) => p.id));
      if (!outcome.ok) throw new Error(outcome.reason);
      const { name, added, created } = outcome;
      ctx.print(
        added > 0
          ? api.i18n.t("Added {count} to “{name}”", { count: added, name })
          : api.i18n.t("Already in “{name}”", { name }),
      );
      ctx.result({ name, added, created });
    },
  };
}
