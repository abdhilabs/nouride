/**
 * The learning pass for an agent a coding CLI answers on an install with no model provider (a subscription and no API
 * key): the person picked that CLI's model for everything the agent does, so the pass asks the CLI, in words. It asked
 * a provider that was not there, warned of it at every turn that might have taught the agent something, and learned
 * nothing.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { addLogSink } from "@nouride/shared";
import { learning, recovered, removeTempDirs } from "./harness.ts";

afterEach(removeTempDirs);

const ON_CLI = (h: ReturnType<typeof learning>) => Object.assign(h.agent.config, { external: { cli: "claude-code" }, llm: { ...h.agent.config.llm, provider: "" } });

describe("the learning pass, for an agent on a coding CLI with no model of Nouride's", () => {
  test("asks its coding CLI, every call of it, and warns of nothing", async () => {
    const h = learning({ throughCli: true });
    ON_CLI(h);
    const warned: string[] = [];
    addLogSink((entry) => void (entry.level === "warn" && entry.component.startsWith("reflection") && warned.push(entry.message)));
    await h.engine.observe(recovered("s1"));
    await h.engine.observe(recovered("s2"));
    expect(h.asked.length).toBeGreaterThan(0);
    expect(h.throughCli.calls).toBe(h.asked.length);
    expect(warned).toEqual([]);
  });

  test("an agent that has a model is asked of that model, on a coding CLI or not: never the CLI", async () => {
    for (const external of [undefined, { cli: "claude-code" }]) {
      const h = learning({ throughCli: true });
      if (external) Object.assign(h.agent.config, { external });
      await h.engine.observe(recovered("s1"));
      await h.engine.observe(recovered("s2"));
      expect(h.asked.length).toBeGreaterThan(0);
      expect(h.throughCli.calls).toBe(0);
    }
  });

  test("an agent on a model that names no profile is a mistake, as before: nothing is asked of anything", async () => {
    const h = learning({ throughCli: true });
    Object.assign(h.agent.config, { llm: { ...h.agent.config.llm, provider: "" } });
    await h.engine.observe(recovered("s1"));
    await h.engine.observe(recovered("s2"));
    expect([h.asked.length, h.throughCli.calls]).toEqual([0, 0]);
  });
});
