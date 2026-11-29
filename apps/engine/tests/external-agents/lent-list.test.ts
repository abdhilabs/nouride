/**
 * What a coding CLI is lent of Nouride's own tools (`external-agents/lent-tools.ts`): its own reach, not what the CLI does
 * as well itself. `agent_configure` since 0.8.7: asked to think harder, a CLI agent had no way to set its effort — its
 * config.toml is not its user's to write, and no tool reached it.
 */

import { describe, expect, test } from "bun:test";
import type { LoadedAgent } from "@nouride/shared";
import type { ExecutorDeps, TurnRequest } from "@/modules/llm/executor/types.ts";
import { LentTools, lends } from "@/modules/external-agents/lent-tools.ts";
import { fakeAgent } from "../helpers.ts";

describe("what a coding CLI is lent", () => {
  test("its own missions, work, memory and its effort", () => {
    for (const name of ["mission", "work", "memory_search", "ask_agent", "agent_configure"]) expect(lends(name)).toBe(true);
  });

  test("not what it does itself: files, the shell, the web", () => {
    for (const name of ["read", "write", "exec", "web_fetch"]) expect(lends(name)).toBe(false);
  });
});

describe("`delegate`, a helper that runs on the agent's own model of Nouride's", () => {
  const definitions = ["delegate", "notes"].map((name) => ({ name, description: name, parameters: { type: "object", properties: {} } }));
  const turnOf = (provider: string): TurnRequest => {
    const base = fakeAgent().config;
    const agent = { ...fakeAgent(), config: { ...base, id: "coder", external: { cli: "claude-code" }, llm: { ...base.llm, provider } } } as unknown as LoadedAgent;
    return { agent, toolset: { definitions } } as unknown as TurnRequest;
  };
  const session = { agentId: "coder", key: "c1" };
  const names = (lent: LentTools) => lent.definitions(session).map((definition) => definition.name);

  test("is lent to an agent whose pack names a model", () => {
    const lent = new LentTools();
    const end = lent.begin("coder", "c1", turnOf("test"), {} as ExecutorDeps);
    expect(names(lent)).toEqual(["delegate", "notes"]);
    end();
    expect(names(lent)).toEqual(["delegate", "notes"]);
  });

  test("and not to one that names none, an install on a subscription alone: the helper had nothing to answer it", async () => {
    const lent = new LentTools();
    const end = lent.begin("coder", "c1", turnOf(""), {} as ExecutorDeps);
    expect(names(lent)).toEqual(["notes"]);
    // Called all the same, by a CLI that remembered it from another install: refused as a tool that is not lent.
    expect(await lent.call(session, "delegate", {})).toEqual({ content: "delegate is not one of the tools Nouride lends. Use your own", isError: true });
    end();
    // Between turns too, where a CLI lists its tools.
    expect(names(lent)).toEqual(["notes"]);
  });
});
