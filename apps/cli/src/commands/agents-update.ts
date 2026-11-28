/**
 * `nouride agents update <cli> [<version>]` (0.8.24): a coding CLI to the newest version out, tested with this Nouride
 * or not, or to `<version>`, the way back after a failed check. The daemon runs it as the card's Update button has it
 * run (`external-agents/cli-jobs.ts`): held until no turn runs in it (one still running after ten minutes:
 * nothing is installed, and it says so), installed through the shared tools folder, then checked, the CLI started again
 * for its first agent and its new version's handshake read. A failed check leaves only that CLI's agents unavailable,
 * and names the version to go back to. This command starts it and prints how it goes.
 */

import { BOLD, GREEN, RESET, cliNamed, emit, fail, say, usageError } from "@nouride/cli-kit";
import type { Client, ExternalClisResponse } from "@nouride/cli-kit";
import { followJob, realPause, type Pause } from "./agents-job.ts";

const USAGE = "Usage: nouride agents update <cli> [<version>] (`nouride agents scan` lists them)";

export async function updateCli(client: Client, args: readonly string[], pause: Pause = realPause): Promise<void> {
  const [id, version] = args;
  if (!id) usageError("Which coding CLI?", USAGE);
  const { clis } = await client.get<ExternalClisResponse>("/external-clis?fresh=1");
  const cli = clis.find((entry) => entry.id === id);
  if (!cli) usageError(`No coding CLI "${id}" here.`, USAGE);
  const job = await followJob(client, `/external-clis/${id}/update`, cli.name, pause, version ? { version } : {});
  emit({ cli: id, from: job.from ?? null, to: job.to ?? null, changed: job.changed, passed: job.phase === "done", ...(job.version ? { version: job.version } : {}), ...(job.problem ? { problem: job.problem } : {}) });
  if (job.phase === "failed") fail(job.problem ?? `${cli.name} was not updated`, job.wayBack ? `Go back: nouride agents update ${id} ${job.wayBack}` : `${cli.name}'s agents answer with what was there before.`);
  if (!job.changed) return say(`${GREEN}✓${RESET} ${cli.name} is at ${job.to ?? cli.version} already`);
  // What is there now, the CLI's own version and its connector's: "Claude Code is at 0.107.0" named the connector's as the CLI's.
  const now = (await client.get<ExternalClisResponse>("/external-clis?fresh=1").catch(() => null))?.clis.find((entry) => entry.id === id);
  say(`${GREEN}✓${RESET} ${BOLD}${cli.name}${RESET} is updated to ${(now && cliNamed(now)) ?? `${cli.package} ${job.to}`}, from ${cliNamed(cli) ?? cli.version ?? "its version before"}. Its handshake has what Nouride uses`);
}
