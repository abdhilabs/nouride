/**
 * `nouride tools run -- <command…>` — install or update a program every agent runs (0.8.0, `toolchain/shared-tools.ts`).
 *
 * Run as the daemon's user, in its HOME, with every installer pointed at the shared folders — `npm i -g` into
 * `.nouride/bin`, `claude update` and `rustup update` where they were installed — and then made every agent's to run.
 * No daemon involved. An agent reaches it through the `nouride` tool, which offers it to the orchestrator alone; an
 * agent's own command cannot, being its own user, which may not write there.
 */

import { dirname } from "@nouride/runtime";
import { DIM, GREEN, RESET, YELLOW, emit, fail, say, usageError } from "@nouride/cli-kit";
import { loadConfig } from "@/cli/load-config.ts";
import { notAnInstall } from "@/modules/toolchain/installers.ts";
import { runShared } from "@/modules/toolchain/run-shared.ts";

const USAGE = "nouride tools run -- <installer …>";

export async function tools(args: readonly string[]): Promise<void> {
  const [action, separator, ...command] = args;
  if (action !== "run" || separator !== "--" || command.length === 0) return usageError(`unknown: nouride tools ${args.join(" ")}`, USAGE);
  const refused = notAnInstall(command);
  if (refused) return fail(refused, "To change an agent, use its own commands: `nouride agent …`.");
  const { config } = await loadConfig();
  const { exitCode, shared } = await runShared(dirname(config.daemon.dataDir), command, {
    onOutput: (stream, text) => (stream === "stdout" ? process.stdout : process.stderr).write(`${DIM}${text}${RESET}`),
  });
  if (!shared) return fail(`${command.join(" ")} did not finish (exit ${exitCode ?? "killed"})`, "Nothing was shared with the other agents.");
  emit({ command, exitCode, shared: shared.ok, ...(shared.problem ? { problem: shared.problem } : {}) });
  if (!shared.ok) {
    say(`${YELLOW}!${RESET} installed, but not every agent can run it yet: ${shared.problem}`);
    process.exitCode = 1;
    return;
  }
  say(`${GREEN}✓${RESET} done, and every agent can run it`);
}
