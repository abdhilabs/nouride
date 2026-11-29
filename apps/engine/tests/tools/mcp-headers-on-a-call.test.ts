/**
 * `--header` repeated on one http server (issue #43, the one case its reporter did not exercise): two literal headers
 * and a header from a secret, saved to the library as `nouride mcp add` sends them, all reach the server on one tool
 * call — through the library file, an agent's switch and a real connection, against a server on a socket.
 *
 * `nouride mcp add`'s own half, the repeated flags turned into `headers` and `headerSecrets`, is in
 * `apps/cli/tests/cli-mcp-library.test.ts`.
 */

import { afterEach, expect, test } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SecretStore } from "@nouride/secrets";
import { effectiveMcpServers, readMcpLibrary } from "@nouride/persona";
import type { GlobalConfig, ToolContext } from "@nouride/shared";
import { DEFAULT_CONFIG } from "@/modules/config/defaults.ts";
import { ProviderRegistry } from "@/modules/llm/providers.ts";
import { SettingsService } from "@/modules/config/settings/index.ts";
import { McpManager } from "@/modules/tools/mcp.ts";
import { httpServer } from "../../../../packages/mcp/tests/fixtures/http-server.ts";
import { fakeAgent, tempDir } from "../helpers.ts";

const cleanup: (() => unknown)[] = [];
afterEach(async () => {
  for (const step of cleanup.splice(0).reverse()) await step();
});

test("two literal headers and a secret header, saved together, all reach the server on one tool call", async () => {
  const server = httpServer({});
  cleanup.push(() => server.stop());
  const dir = tempDir("mcp-headers-call");
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
  const agentsDir = join(dir, "agents");
  mkdirSync(join(agentsDir, "nox"), { recursive: true });
  writeFileSync(join(dir, "config.toml"), "[daemon]\n");
  const config: GlobalConfig = structuredClone(DEFAULT_CONFIG);
  config.daemon.dataDir = dir;
  const secrets = await SecretStore.open(dir, {});
  await secrets.set("crm_token", "Bearer the-token");
  const settings = new SettingsService({
    config,
    configPath: join(dir, "config.toml"),
    secrets,
    providers: new ProviderRegistry(config.providers, secrets),
    gatewayStatus: () => new Map(),
    retireGateway: async () => ({ stopped: true, loggedOut: true }),
  });
  const packs = { agentsDir, agents: () => [{ id: "nox", dir: join(agentsDir, "nox"), mcp: {} }], reload: async () => {} };

  // What `nouride mcp add --name crm --url … --header x-client-version=2 --header x-app-tenant=acme
  // --header authorization=secret:crm_token --agent nox` posts.
  const saved = await settings.saveLibraryServer({
    packs,
    actor: "test",
    server: { name: "crm", transport: "streamable-http", url: server.url, headers: { "x-client-version": "2", "x-app-tenant": "acme" }, headerSecrets: { authorization: "crm_token" } },
  });
  expect(saved.ok).toBe(true);

  const library = await readMcpLibrary(agentsDir);
  const manager = new McpManager({ connectWaitMs: 10_000, timeoutMs: 5_000, secrets });
  cleanup.push(() => manager.close());
  await manager.connectAgent(fakeAgent({ config: { id: "nox", mcpServers: effectiveMcpServers("nox", library.servers, { crm: { on: true } }) } as never }));
  const result = await manager.toolsFor("nox").get("crm__echo")!.execute({ text: "hi" }, { agentId: "nox" } as ToolContext);
  expect(result.isError).toBeFalsy();

  const [call, ...more] = server.posts("tools/call");
  expect(more).toEqual([]);
  expect(call!.headers).toMatchObject({ "x-client-version": "2", "x-app-tenant": "acme", authorization: "Bearer the-token" });
});
