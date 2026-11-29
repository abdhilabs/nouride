/**
 * With which sign-in an account's use is read (`account-use.ts`), where it is not a kept token: the files an account
 * signed in on the Models page keeps for all its agents, read by the daemon in the account's own folder; and a CLI's
 * own usage words, run there with that sign-in, or as one agent with its own where the account was not signed in on
 * the page. Never an agent's turn, and nothing an agent's folder does not already hold.
 */

import { join, readTextFileIfExists, runCommand } from "@nouride/runtime";
import type { CliRow } from "@nouride/acp";
import type { AccountUseDeps } from "./account-use.ts";
import { signInRoot, type AccountSignIns } from "./account-sign-in.ts";
import { accountLaunch, launchFor, ownFolder } from "./launch.ts";

/** What a CLI's usage words may print: a few limits as JSON. */
const PRINTED_MAX = 256 * 1024;

export interface UseSourcesHost {
  signIns: Pick<AccountSignIns, "home" | "signedIn">;
  /** An agent's own folder, where its CLI keeps its sign-in. */
  privateDir: (agentId: string) => string;
  /** The secrets bound to the CLI's command for an agent, as variables. */
  secretsFor: (agentId: string, command: readonly string[]) => Record<string, string>;
  run?: typeof runCommand;
}

export function useSources(host: UseSourcesHost): Required<Pick<AccountUseDeps, "accountFile" | "runWith">> {
  return {
    accountFile: async (row: CliRow, account: string, file: string) =>
      host.signIns.signedIn(row, account) ? ((await readTextFileIfExists(join(signInRoot(row, host.signIns.home(row.id, account)), ...file.split("/")))) ?? undefined) : undefined,
    runWith: async (row, account, agentId, args, timeoutMs) => {
      // An account not signed in here has no folder of its own to run in: making one would be a sign-in that never was.
      if (agentId === undefined && !host.signIns.signedIn(row, account)) return undefined;
      const launch =
        agentId === undefined
          ? accountLaunch(row, host.signIns.home(row.id, account), args)
          : launchFor({ row, profile: account, privateDir: ownFolder(host.privateDir(agentId)), secrets: host.secretsFor(agentId, [row.command, ...args]), args, given: host.signIns.signedIn(row, account) });
      const out = await (host.run ?? runCommand)(launch.cmd, { cwd: launch.cwd, env: launch.env, timeoutMs, maxOutputBytes: PRINTED_MAX, ...(agentId === undefined ? {} : { agent: agentId }) });
      return out.exitCode === 0 && out.stdout.trim() !== "" ? out.stdout : undefined;
    },
  };
}
