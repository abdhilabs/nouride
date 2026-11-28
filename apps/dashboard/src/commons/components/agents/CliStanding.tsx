/**
 * A coding CLI's standing beside its name (0.8.24): a badge and a sentence (`standingWords`), its version numbers under
 * Details with the package they are of. The version is the one Nouride starts and reads, its connector's, which is not
 * the number the CLI itself shows: kept out of the sentence for that reason. For an admin, the update on offer or the
 * way back after a failed check, pressed here (`CliJob`).
 */

import type { CliPart, CliVersionView } from "@nouride/wire";
import { standingWords } from "@/commons/lib/cli-standing";
import { CliJob, type CliOffer } from "./CliJob";
import { Details } from "@/commons/components/ui/Details";
import { CliPartsRest } from "./CliParts";

const TONE = { success: "badge-success", info: "badge-info", warning: "badge-warning" } as const;

interface Props {
  name: string;
  /** Its id, for the update the button starts; none where the page offers no update. */
  cli?: string;
  /** Only an admin installs or updates a CLI: anyone else reads the standing, with no button. */
  admin?: boolean;
  /** Its version failed its check and this one passed before it: offered back. */
  wayBack?: string | null | undefined;
  pkg?: string | undefined;
  version?: string | undefined;
  standing?: CliVersionView | undefined;
  /** What it runs on: its other dependencies go under Details, beside the numbers. */
  parts?: readonly CliPart[] | undefined;
  /** Where the page has a Details of its own beside it, its numbers go there (`CliVersionNumbers`): two read as one too many. */
  ownDetails?: boolean;
}

/** The version numbers, for whoever runs the server: the package they are of, what an update installs, what is out. */
export function CliVersionNumbers({ pkg, version, standing, parts }: Pick<Props, "pkg" | "version" | "standing" | "parts">) {
  if (!standing && !parts?.length) return null;
  return (
    <>
      {standing ? (
        <p className="font-mono">
          {version ? `${pkg ?? "version"} ${version}` : null}
          {standing.offer ? ` · an update installs ${standing.offer}${standing.offerUntested ? ", not tested with this Nouride yet" : ""}` : null}
        </p>
      ) : null}
      <CliPartsRest parts={parts} />
    </>
  );
}

/**
 * What the card offers to press: the version before, after a failed check; else the update on offer, named by the CLI's
 * own version where the server read it ("Update to 2.1.331"), else by its connector's.
 */
function cliOffer(standing: CliVersionView | undefined, pkg: string | undefined, wayBack: string | null | undefined): CliOffer | null {
  if (wayBack) return { kind: "back", version: wayBack };
  if (!standing?.offer || !pkg || !standingWords("", standing).update) return null;
  return { kind: "update", version: standing.offer, label: standing.brings ?? standing.offer };
}

export function CliStanding({ name, cli, admin = false, wayBack, pkg, version, standing, parts, ownDetails = true }: Props) {
  const job = admin && cli ? <CliJob cli={cli} name={name} offer={cliOffer(standing, pkg, wayBack)} /> : null;
  if (!standing) return job;
  const words = standingWords(name, standing);
  return (
    <div className="space-y-1" data-standing={standing.standing}>
      <p className="flex flex-wrap items-center gap-2 text-xs text-base-content/75">
        <span className={`badge badge-sm badge-soft shrink-0 font-mono ${TONE[words.tone]}`}>{words.badge}</span>{" "}
        <span>{words.says}</span>
      </p>
      {job}
      {ownDetails ? (
        <Details>
          <CliVersionNumbers pkg={pkg} version={version} standing={standing} parts={parts} />
        </Details>
      ) : null}
    </div>
  );
}
