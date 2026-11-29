/**
 * What answers an agent that exists, changed: a coding CLI and its account, another, or its own model again. A
 * register function of its own beside the coding CLIs' routes, and before the agents', whose `/agents/:id/:action`
 * would take `answered-by` for an action.
 */

import { atLeast } from "@/modules/users/auth.ts";
import type { ControlApp, ControlDeps } from "../types.ts";
import { jsonBody } from "../payloads.ts";
import { INCOMPLETE, NOT_RUNNING, notSaved } from "../plain.ts";

export function registerAnsweredByRoutes(control: ControlApp, deps: ControlDeps): void {
  /**
   * Which coding CLI answers an agent that exists — `{ cli, profile }` — or none, `{ cli: null }`. Admin only, as
   * every pack write is. A CLI that is not installed here is refused before anything is written: the agent would
   * answer nothing.
   */
  control.post("/agents/:id/answered-by", async (c) => {
    if (!deps.setup) return c.json({ error: "setup is not available on this daemon", plain: NOT_RUNNING }, 501);
    const principal = c.get("principal");
    if (!atLeast(principal, "admin")) return c.json({ error: "admin only" }, 403);
    const body = ((await jsonBody(c)) ?? {}) as { cli?: unknown; profile?: unknown };
    if (body.cli !== null && typeof body.cli !== "string") return c.json({ error: "cli is a CLI's id, or null for none", plain: INCOMPLETE }, 400);
    if (body.profile !== undefined && typeof body.profile !== "string") return c.json({ error: "profile must be text" }, 400);
    if (typeof body.cli === "string") {
      if (!deps.externalAgents) return c.json({ error: "external agents are not available on this daemon", plain: NOT_RUNNING }, 501);
      const row = (await deps.externalAgents.scan(true)).find((candidate) => candidate.id === body.cli);
      if (row && !row.installed) return c.json({ error: `${row.name} is not installed on this machine: ${row.install}` }, 400);
    }
    const result = await deps.setup.setAnsweredBy({ agentId: c.req.param("id"), cli: body.cli, ...(typeof body.profile === "string" ? { profile: body.profile } : {}), actor: principal.actor });
    // Its one field, Answered by, where the choice itself was refused (the orchestrator's own).
    if (!result.ok) return c.json({ error: result.error, plain: notSaved(result.field && "who answers it") }, 400);
    // What the one before offered, and what its chats picked of it, are let go: neither is the new one's.
    deps.externalAgents?.letGoOffered(c.req.param("id"));
    deps.pipeline.forgetChoicesOf(c.req.param("id"));
    // And the new CLI is asked now for what it offers, not at its first message: its page lists its models as soon as
    // it has answered that, which opens a session and calls no model. Not waited for, and a CLI that cannot say is
    // one whose page says why.
    const now = deps.registry.get(c.req.param("id"));
    if (now?.config.external && deps.externalAgents) void deps.externalAgents.profiles(now).catch(() => undefined);
    return c.json({ ok: true } satisfies { ok: true });
  });
}
