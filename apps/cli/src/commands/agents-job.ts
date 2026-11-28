/**
 * A coding CLI's install, update or uninstall, followed from the command: the daemon runs it (`external-agents/cli-jobs.ts`),
 * as the card's buttons have it run, and the command prints its steps and the installer's lines as they come, until it
 * ends. The command and the page run the one implementation.
 */

import { DIM, RESET, fail, say } from "@nouride/cli-kit";
import type { CliJobResponse, Client } from "@nouride/cli-kit";
import type { CliJobView } from "@nouride/wire";

const POLL_MS = 1_000;

export type Pause = (ms: number) => Promise<void>;

export const realPause: Pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const STEPS: Partial<Record<CliJobView["phase"], (name: string, job: CliJobView) => string>> = {
  waiting: (name) => `waiting until no turn runs in ${name}; no new one starts in it meanwhile`,
  installing: (name, job) => `installing ${name}${job.to ? ` ${job.to}` : ""}`,
  removing: (name) => `removing ${name} from this server`,
  checking: (name, job) =>
    job.action === "update" ? `checking that ${name} ${job.to ?? ""} has what Nouride uses`.trimEnd() : job.action === "uninstall" ? `checking that ${name} is gone` : `checking that ${name} runs where the agents run it`,
};

/** The job started at `path`, followed until it ends: done, or failed (`fail`, exit 1). */
export async function followJob(client: Client, path: string, name: string, pause: Pause, body?: Record<string, unknown>): Promise<CliJobView> {
  let job = (await client.post<CliJobResponse>(path, body)).job;
  let printed = 0;
  let step: CliJobView["phase"] | null = null;
  for (;;) {
    if (!job) fail(`the daemon no longer knows this ${name} job`, "It restarted while the job ran: check how it went with `nouride agents scan`.");
    const words = job.changed && job.phase !== step ? STEPS[job.phase] : undefined;
    step = job.phase;
    // The installer's lines are its step's: printed under "installing" or "removing", and before a step that came after it.
    const printsLines = job.phase === "installing" || job.phase === "removing";
    if (words && printsLines) say(`${DIM}${words(name, job)}${RESET}`);
    // Only the lines not printed yet: the job keeps the last few dozen, and says how many there were in all.
    const first = job.lines - job.output.length;
    for (let at = Math.max(printed, first); at < job.lines; at += 1) say(`${DIM}${job.output[at - first]}${RESET}`);
    printed = job.lines;
    if (words && !printsLines) say(`${DIM}${words(name, job)}${RESET}`);
    if (job.phase === "done" || job.phase === "failed") return job;
    await pause(POLL_MS);
    job = (await client.get<CliJobResponse>(`/external-clis/${job.cli}/job`)).job;
  }
}
