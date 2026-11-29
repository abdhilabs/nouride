/**
 * An agent a coding CLI answers on an install with no model provider: a subscription and no API key. Seen on a real
 * first run: every turn answered, then was logged as failed one millisecond later ("provider profile \"\" is not
 * defined"), because the client a summary would be asked of was looked up after each reply, with nothing to summarize.
 * The person read "My configuration is invalid" under each answer.
 */

import { describe, expect, test } from "bun:test";
import type { LoadedAgent } from "@nouride/shared";
import type { ExecutorDeps, TurnBrain } from "@/modules/llm/executor/types.ts";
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
