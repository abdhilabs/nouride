/**
 * An agent a coding CLI answers on an install with no model provider: a subscription and no API key. Seen on a real
 * first run: every turn answered, then was logged as failed one millisecond later ("provider profile \"\" is not
 * defined"), because the client a summary would be asked of was looked up after each reply, with nothing to summarize.
 * The person read "My configuration is invalid" under each answer.
 */

import { describe, expect, test } from "bun:test";
import type { LoadedAgent, ToolContext } from "@nouride/shared";
import type { ExecutorDeps, TurnBrain, TurnRequest } from "@/modules/llm/executor/types.ts";
import { helperRole } from "@/modules/tools/builtins/delegate.ts";
import { envelope } from "../helpers.ts";
import { pipelineBench } from "../pipeline-bench.ts";
import { eventually } from "../wait.ts";

const NO_COMPACTION = { threshold: 1e15, limit: 1e15, totalLimit: 1e15, source: "external agent", summaryModel: "", summarizerWindow: 0 };

/** A CLI that answers "Done." and keeps the conversation, as the runner does. */
const cli = {
  runnerFor: (_agent: LoadedAgent, d: ExecutorDeps): TurnBrain => ({
    run: async (req) => {
      d.onText?.("Done.");
      const said = [req.userMessage, { role: "assistant" as const, content: "Done.", timestamp: Date.now() }];
      return { text: "Done.", messages: [...req.history, ...said], turnMessages: said, usage: { inputTokens: 0, outputTokens: 0 }, toolCalls: 0, iterations: 1, approvalsRefused: 0, toolSteps: [], stopReason: "stop", contextTokens: 0, truncated: false, compaction: NO_COMPACTION, tokenScale: 1, answeredBy: "Claude Code · sonnet" };
    },
  }),
};

const alone = () =>
  pipelineBench({
    config: { providers: {}, llm: { defaults: { provider: "", model: "" } } },
    agents: [{ id: "nouva", configToml: '[external]\ncli = "claude-code"\n' }],
    deps: { externalAgents: cli },
  });

describe("an agent on a coding CLI, on an install with no model provider", () => {
  test("answers, and its turn ends as answered: nothing is said under the answer", async () => {
    const b = await alone();
    expect(b.registry.get("nouva")?.config.llm.provider).toBe("");
    b.pipeline.attach();
    b.gateway.receive(envelope({ id: "m1", text: "halo", timestamp: Date.now() }));
    await eventually(() => b.turns.forChat("telegram:main", "chat-1").some((turn) => turn.status !== "running"), 4_000, "the turn's end");
    await b.pipeline.idle();
    expect(b.turns.forChat("telegram:main", "chat-1").map((turn) => turn.status)).toEqual(["done"]);
    expect(b.gateway.sent.map((message) => message.text)).toEqual(["Done."]);
    b.dispose();
  });

  test("/compact says it could not summarize, in its own words, and the conversation is kept", async () => {
    const b = await alone();
    b.pipeline.attach();
    for (const id of ["m1", "m2"]) {
      b.gateway.receive(envelope({ id, text: `message ${id}`, timestamp: Date.now() }));
      await eventually(() => b.gateway.sent.filter((message) => message.text === "Done.").length === (id === "m1" ? 1 : 2), 4_000, `the answer to ${id}`);
      await b.pipeline.idle();
    }
    b.gateway.receive(envelope({ id: "m3", text: "/compact", timestamp: Date.now() }));
    await eventually(() => b.gateway.sent.length === 3, 4_000, "the command's reply");
    expect(b.gateway.sent[2]?.text).toBe("Could not summarize just now. The conversation is unchanged.");
    b.dispose();
  });
});

describe("a helper of an agent whose coding CLI is its only model", () => {
  const BRIEF = { goal: "Check the free disk on the box.", context: "The data lives under /srv.", deliverable: "Free space, in GB." };
  const ctxOf = (signal: AbortSignal) => ({ agentId: "nouva", gateway: "telegram", gatewayId: "telegram:main", chatId: "chat-1", chatType: "dm", senderId: "555", sessionId: "ses_1", signal }) as unknown as ToolContext;

  test("runs through that CLI as a turn of its own: its role said with the brief, in a session beside the chat's, and its report comes back", async () => {
    const seen: { agent: string; req: TurnRequest }[] = [];
    const b = await pipelineBench({
      config: { providers: {}, llm: { defaults: { provider: "", model: "" } } },
      agents: [{ id: "nouva", configToml: '[external]\ncli = "claude-code"\n' }],
      deps: {
        externalAgents: {
          runnerFor: (agent: LoadedAgent): TurnBrain => ({
            run: async (req) => {
              seen.push({ agent: agent.config.id, req });
              const said = [req.userMessage, { role: "assistant" as const, content: "40 GB free.", timestamp: Date.now() }];
              return { text: "40 GB free.", messages: said, turnMessages: said, usage: { inputTokens: 0, outputTokens: 0 }, toolCalls: 0, iterations: 1, approvalsRefused: 0, toolSteps: [], stopReason: "stop", contextTokens: 0, truncated: false, compaction: NO_COMPACTION, tokenScale: 1 };
            },
          }),
        },
      },
    });
    const result = await b.pipeline.subagentRunner()({ brief: BRIEF, ctx: ctxOf(new AbortController().signal) });
    expect(result).toMatchObject({ status: "success", summary: "40 GB free." });
    expect(seen).toHaveLength(1);
    const { agent, req } = seen[0]!;
    expect(agent).toBe("nouva");
    // A conversation of its own in the CLI, named by the helper's session: the chat's is where its parent's prompt waits.
    expect(req.cliSession).toStartWith("helper|");
    expect(req.cliSession).toBe(`helper|${req.sessionId}`);
    expect(req.helper).toBe(true);
    // The role a model's helper has as its persona, said first: the CLI reads the agent's own instruction file.
    const content = String(req.userMessage.content);
    expect(content.startsWith(helperRole({ background: false }))).toBe(true);
    expect(content).toContain("Check the free disk on the box.");
    // No helper starts a helper, on a CLI as on a model.
    expect(req.toolset.definitions.map((definition) => definition.name)).not.toContain("delegate");
    b.dispose();
  });

  test("an agent on a coding CLI that has a model keeps its helper on that model, in Nouride's own loop", async () => {
    const through: string[] = [];
    const b = await pipelineBench({
      turns: [{ text: "40 GB free." }],
      agents: [{ id: "nouva", configToml: '[llm]\nprovider = "test"\n\n[external]\ncli = "claude-code"\n' }],
      deps: { externalAgents: { runnerFor: (agent: LoadedAgent): TurnBrain => ({ run: async () => (through.push(agent.config.id), Promise.reject(new Error("not the CLI's"))) }) } },
    });
    const result = await b.pipeline.subagentRunner()({ brief: BRIEF, ctx: ctxOf(new AbortController().signal) });
    expect(result).toMatchObject({ status: "success", summary: "40 GB free." });
    expect(through).toEqual([]);
    expect(b.requests).toHaveLength(1);
    b.dispose();
  });
});
