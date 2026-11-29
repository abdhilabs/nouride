/**
 * The learning pass for an agent a coding CLI answers on an install with no model provider (a subscription and no API
 * key): it has no model to ask, by the install's own choice. Nothing is asked, and nothing is warned of at every turn
 * that might have taught it something, as a profile that cannot be found is.
 */

import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { learning, recovered, removeTempDirs } from "./harness.ts";

afterEach(removeTempDirs);

describe("the learning pass, for an agent on a coding CLI with no model of Nouride's", () => {
  test("asks nothing and warns of nothing", async () => {
    const h = learning();
    Object.assign(h.agent.config, { external: { cli: "claude-code" }, llm: { ...h.agent.config.llm, provider: "" } });
    const said = spyOn(console, "log");
    const warned = spyOn(console, "warn");
    const errored = spyOn(console, "error");
    try {
      await h.engine.observe(recovered("s1"));
      await h.engine.observe(recovered("s2"));
      expect(h.asked).toEqual([]);
      expect(h.drafts.recent()).toEqual([]);
      const lines = [...said.mock.calls, ...warned.mock.calls, ...errored.mock.calls].map((call) => String(call[0]));
      expect(lines.filter((line) => line.includes('"level":"warn"'))).toEqual([]);
    } finally {
      said.mockRestore();
      warned.mockRestore();
      errored.mockRestore();
    }
  });

  test("the same turns teach an agent that has a model, on a coding CLI or not: the pass looked", async () => {
    for (const external of [undefined, { cli: "claude-code" }]) {
      const h = learning();
      if (external) Object.assign(h.agent.config, { external });
      await h.engine.observe(recovered("s1"));
      await h.engine.observe(recovered("s2"));
      expect(h.asked.length).toBeGreaterThan(0);
    }
  });
});
