/**
 * A coding CLI installed, updated or uninstalled by the daemon (`external-agents/cli-jobs.ts`): started here and
 * returned at once, its job then read until it ends. The card's buttons and `nouride agents install|update|uninstall`
 * alike. An admin's: it changes what every agent on that CLI runs. Pressed again while one runs, the answer is that job.
 * Audited in the job, with who asked. Apart from the CLIs' other routes (`external-agents.ts`), which had grown past a
 * function's length with these four in them.
 */

import type { CliJobView } from "@nouride/wire";
import { atLeast } from "@/modules/users/auth.ts";
import type { JobRefused } from "@/modules/external-agents/cli-jobs.ts";
import type { ControlApp, ControlDeps } from "../types.ts";
import { jsonBody } from "../payloads.ts";
import { NOT_RUNNING } from "../plain.ts";

export function registerCliJobRoutes(control: ControlApp, deps: ControlDeps): void {
  /**
   * A coding CLI installed or updated by the daemon (`external-agents/cli-jobs.ts`): started here and returned at
   * once, its job then read until it ends. The card's buttons and `nouride agents install|update` alike. An admin's: it
   * changes what every agent on that CLI runs. Pressed again while one runs, the answer is that job. Audited in the job.
   */
  control.post("/external-clis/:cli/install", async (c) => {
    const external = deps.externalAgents;
    if (!external) return c.json({ error: "external agents are not available on this daemon", plain: NOT_RUNNING }, 501);
    const principal = c.get("principal");
    if (!atLeast(principal, "admin")) return c.json({ error: "admin only" }, 403);
    const job = await external.jobs.install(c.req.param("cli"), principal.actor);
    return "status" in job ? c.json({ error: job.error, plain: refusedWords(job) }, job.status) : c.json({ job } satisfies { job: CliJobView });
  });

  /** `version`: the way back after a failed check; absent, what is on offer, the newest out. */
  control.post("/external-clis/:cli/update", async (c) => {
    const external = deps.externalAgents;
    if (!external) return c.json({ error: "external agents are not available on this daemon", plain: NOT_RUNNING }, 501);
    const principal = c.get("principal");
    if (!atLeast(principal, "admin")) return c.json({ error: "admin only" }, 403);
    const body = ((await jsonBody(c)) ?? {}) as { version?: unknown };
    if (body.version !== undefined && typeof body.version !== "string") return c.json({ error: "version must be text" }, 400);
    const job = await external.jobs.update(c.req.param("cli"), body.version, principal.actor, () => deps.registry.all());
    return "status" in job ? c.json({ error: job.error, plain: refusedWords(job) }, job.status) : c.json({ job } satisfies { job: CliJobView });
  });

  /**
   * The CLI taken off this server, where Nouride installed it: the program, with its accounts and their sign-ins left
   * as they are. An admin's, as an install is; its agents cannot answer until it is installed again.
   */
  control.post("/external-clis/:cli/uninstall", async (c) => {
    const external = deps.externalAgents;
    if (!external) return c.json({ error: "external agents are not available on this daemon", plain: NOT_RUNNING }, 501);
    const principal = c.get("principal");
    if (!atLeast(principal, "admin")) return c.json({ error: "admin only" }, 403);
    const job = await external.jobs.uninstall(c.req.param("cli"), principal.actor);
    return "status" in job ? c.json({ error: job.error, plain: refusedWords(job) }, job.status) : c.json({ job } satisfies { job: CliJobView });
  });

  /** The CLI's install, update or uninstall: running, or ended in the last ten minutes; else null. */
  control.get("/external-clis/:cli/job", (c) => {
    const external = deps.externalAgents;
    if (!external) return c.json({ error: "external agents are not available on this daemon", plain: NOT_RUNNING }, 501);
    if (!atLeast(c.get("principal"), "admin")) return c.json({ error: "admin only" }, 403);
    return c.json({ job: external.jobs.view(c.req.param("cli")) } satisfies { job: CliJobView | null });
  });
}

function refusedWords(refused: JobRefused): string {
  switch (refused.why) {
    case "unknown":
      return "Nouride does not know that coding CLI. Reload the page.";
    case "other-way":
      return `Nouride cannot install or update ${refused.name} itself. Whoever runs this server needs to do it.`;
    case "not-installed":
      return `${refused.name} is not set up on this server yet. Install it first.`;
    case "nothing-newer":
      return `There is no newer ${refused.name} to update to.`;
    case "not-a-version":
      return "That is not a version Nouride can install.";
    case "not-there":
      return `${refused.name} is not on this server, so there is nothing to uninstall.`;
    case "not-ours":
      return `Nouride did not install ${refused.name} here, so it does not remove it. Whoever runs this server needs to do it.`;
  }
}
