/**
 * `nouride agents uninstall <cli>`: a coding CLI taken off this server by the daemon, as the card's Uninstall button
 * has it done (`external-agents/cli-jobs.ts`): the program Nouride installed, never an account or its sign-in, which an
 * install later finds as they were. Its agents cannot answer until then, so the command ends by naming them. This
 * command starts it and prints how it goes.
 */

import { GREEN, RESET, emit, fail, say, usageError } from "@nouride/cli-kit";
import type { CliAccountsResponse, Client, ExternalClisResponse } from "@nouride/cli-kit";
import { followJob, realPause, type Pause } from "./agents-job.ts";

const USAGE = "Usage: nouride agents uninstall <cli> (`nouride agents scan` lists them)";

export async function uninstallCli(client: Client, args: readonly string[], pause: Pause = realPause): Promise<void> {
  const [id] = args;
  if (!id) usageError("Which coding CLI?", USAGE);
  const cli = (await client.get<ExternalClisResponse>("/external-clis?fresh=1")).clis.find((entry) => entry.id === id);
  if (!cli) usageError(`No coding CLI "${id}" here.`, USAGE);
  // Who answered with it, read before it goes: what the page's confirmation names.
  const on = (await client.get<CliAccountsResponse>("/cli-accounts").catch(() => null))?.clis.find((entry) => entry.id === id);
  const agents = [...new Set(on?.accounts.flatMap((account) => account.agents.map((agent) => agent.name)) ?? [])];
  const job = await followJob(client, `/external-clis/${id}/uninstall`, cli.name, pause);
  emit({ cli: id, uninstalled: job.phase === "done", agents, ...(job.problem ? { problem: job.problem } : {}) });
  if (job.phase === "failed") fail(job.problem ?? `${cli.name} was not uninstalled`, "Check what is there with `nouride agents scan`.");
  say(`${GREEN}✓${RESET} ${cli.name} is uninstalled.${(on?.accounts.length ?? 0) > 0 ? " Its accounts are kept as they were, sign-ins included, for when it is installed again." : ""}`);
  if (agents.length > 0) say(`${agents.join(", ")} cannot answer until then: nouride agents install ${id}`);
}
