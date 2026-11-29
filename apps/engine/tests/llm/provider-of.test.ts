/**
 * An agent's provider on an install with no model provider at all: a person with a subscription and no API key runs
 * every agent on a coding CLI. Such an agent names no profile, and what looked its profile up by name threw "provider
 * profile \"\" is not defined" before its CLI was started, and again after each reply. It is given a stand-in that says
 * what is missing when a model is asked of it, in words a person can act on.
 */

import { describe, expect, test } from "bun:test";
import { ConfigError, NourideError, type LLMProvider, type LoadedAgent } from "@nouride/shared";
import { NO_MODEL, providerOf, providersOf, type AgentProfiles } from "@/modules/llm/providers.ts";
import { fakeAgent } from "../helpers.ts";

const real = { kind: "openai", baseUrl: "https://fake.test/v1" } as unknown as LLMProvider;
const registry = {
  get: (name: string) => {
    if (name !== "test") throw new ConfigError(`provider profile "${name}" is not defined (known: test)`);
    return real;
  },
} as AgentProfiles;
const agent = (llm: { provider: string }, external = true): LoadedAgent =>
  ({ ...fakeAgent(), config: { ...fakeAgent().config, id: "nox", displayName: "Nox", llm: { ...fakeAgent().config.llm, ...llm }, ...(external ? { external: { cli: "claude-code" } } : {}) } }) as unknown as LoadedAgent;

describe("the provider of an agent a coding CLI answers, which names none", () => {
  test("is a stand-in: asked for a model, it says there is none and where one is added", async () => {
    const provider = providerOf(registry, agent({ provider: "" }));
    const refused = await provider.chat({ model: "", messages: [] } as never).then(() => null, (err: unknown) => err);
    expect(refused).toBeInstanceOf(NourideError);
    expect((refused as NourideError).code).toBe(NO_MODEL);
    expect((refused as NourideError).userMessage).toBe("Nox answers through its coding CLI and has no model of its own for this. Add a model provider on the Models page to give it one.");
    const streamed = await (async () => { for await (const _ of provider.stream({ model: "", messages: [] } as never)) void _; })().then(() => null, (err: unknown) => err);
    expect((streamed as NourideError).code).toBe(NO_MODEL);
  });

  test("looked up by its name on the agent's behalf, as a summary's is, it is the same stand-in, and a named profile is the registry's own", async () => {
    const profiles = providersOf(registry, agent({ provider: "" }));
    await expect(profiles.get("").chat({ model: "", messages: [] } as never)).rejects.toMatchObject({ code: NO_MODEL });
    expect(profiles.get("test")).toBe(real);
    expect(() => profiles.get("gone")).toThrow('provider profile "gone" is not defined');
  });

  test("where its coding CLI is wired as a provider, that is what it is given: the person picked the CLI's model for all the agent does", () => {
    const cli = { kind: "openai", baseUrl: "" } as unknown as LLMProvider;
    const seen: string[] = [];
    const wired = { ...registry, throughCli: (asked: Pick<LoadedAgent, "config">) => (seen.push(asked.config.id), cli) };
    expect(providerOf(wired, agent({ provider: "" }))).toBe(cli);
    expect(providersOf(wired, agent({ provider: "" })).get("")).toBe(cli);
    expect(seen).toEqual(["nox", "nox"]);
    // Never for a profile it names, nor for an agent on a model.
    expect(providerOf(wired, agent({ provider: "test" }))).toBe(real);
    expect(providersOf(wired, agent({ provider: "" })).get("test")).toBe(real);
    expect(() => providerOf(wired, agent({ provider: "" }, false))).toThrow(ConfigError);
    expect(seen).toHaveLength(2);
  });

  test("a profile it does name is the registry's, and one that is not defined still throws", () => {
    expect(providerOf(registry, agent({ provider: "test" }))).toBe(real);
    expect(providersOf(registry, agent({ provider: "test" }))).toBe(registry);
    expect(() => providerOf(registry, agent({ provider: "gone" }))).toThrow(ConfigError);
  });

  test("an agent on a model that names none is a mistake, as before: no stand-in", () => {
    expect(() => providerOf(registry, agent({ provider: "" }, false))).toThrow('provider profile "" is not defined');
    expect(() => providersOf(registry, agent({ provider: "" }, false)).get("")).toThrow(ConfigError);
  });
});
