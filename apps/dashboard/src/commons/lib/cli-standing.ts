/**
 * Where a coding CLI's version stands, in the words a person reads (0.8.24): on the Models page and the Brain tab of an
 * agent that works in it. The daemon decides the standing (`cliStanding`); this says it. Three, each with whether an
 * update is on offer: up to date, a newer version out, older than this Nouride supports; and, up to date in all but
 * name, a newer CLI out that nothing carries yet.
 */

import type { CliVersionView } from "@nouride/wire";

export interface StandingWords {
  /** A word or two, on a badge. */
  badge: string;
  tone: "success" | "info" | "warning";
  /** One sentence beside it. */
  says: string;
  /** Whether an update is on offer. */
  update: boolean;
}

/**
 * The newest out is offered as it is, and a version past the ones tried here is up to date like any other: "newer
 * than tested" was a yellow badge on an install that had just taken the newest, about nothing its person could do.
 * Where the server read the CLI's own versions, the sentence names them.
 */
export function standingWords(name: string, view: CliVersionView): StandingWords {
  const out = view.brings ? `${name} ${view.brings} is out.` : `A newer version of ${name} is out.`;
  switch (view.standing) {
    case "current":
      // Up to date only when nothing newer is out at all: a newer CLI no connector carries yet is said, in another colour.
      return view.ahead
        ? { badge: "newest you can get", tone: "info", says: `${name} ${view.ahead} is out, but it cannot be installed here yet. There is nothing to update.`, update: false }
        : { badge: "up to date", tone: "success", says: `This is the newest ${name}.`, update: false };
    case "update":
      return { badge: "update out", tone: "info", says: out, update: true };
    case "older":
      return { badge: "too old", tone: "warning", says: `This ${name} is older than this Nouride supports. Update it.`, update: true };
  }
}
