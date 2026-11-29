/**
 * `nouride config check` over the install's MCP library, `agents/mcp.toml` (issue #43).
 *
 * The check did not read the library, so a file that does not load was found only when an agent was reloaded: every
 * agent then starts without its MCP servers. Read by the loader the packs use, it is a `✗` with the loader's reason and
 * the check fails. Spawned, as an operator runs it, at a terminal's log floor.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCli } from "../cli-harness.ts";

let root: string;
let configPath: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "nouride-check-mcp-"));
  configPath = join(root, "config.toml");
  writeFileSync(
    configPath,
    `[daemon]\ndata_dir = "${join(root, "data")}"\nagents_dir = "${join(root, "agents")}"\n\n[dashboard]\nport = 9\n\n` +
      '[providers.nougate]\nkind = "openai"\nbase_url = "https://example.invalid/v1"\napi_key = "nougate"\n',
  );
  mkdirSync(join(root, "agents", "nouva"), { recursive: true });
  writeFileSync(join(root, "agents", "nouva", "IDENTITY.md"), "nouva\n");
  writeFileSync(join(root, "agents", "nouva", "config.toml"), '[llm]\nprovider = "nougate"\nmodel = "m"\n');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

const library = (text: string) => writeFileSync(join(root, "agents", "mcp.toml"), text);
const check = (...flags: string[]) => runCli(["config", "check", ...flags], { cwd: root, config: configPath, env: { LOG_LEVEL: "warn" } });
const crm = '[[servers]]\nname = "crm"\ntransport = "streamable-http"\nurl = "https://crm.example/mcp"\n';
const identity = '[servers.identity]\nheader = "x-actor"\nformat = "{accounts}"\n';

describe("nouride config check, with agents/mcp.toml", () => {
  test("an identity above its server: the loader's reason, by line, and the check fails", async () => {
    library(`${identity}\n${crm}`);
    const run = await check();
    expect(run.code).toBe(1);
    expect(run.out).toContain("this configuration would start, but agents/mcp.toml does not load: no agent would have its MCP servers");
    expect(run.out).toContain('✗ agents/mcp.toml does not load: agents/mcp.toml line 1: [servers.identity] comes before every [[servers]] entry; the first is "crm" (line 5).');
    // Said once, in the report: not again as the loader's log line.
    expect(run.out.split("does not load").length - 1).toBe(2);
    expect(run.out + run.err).not.toContain('"level":');
  });

  test("a server the loader refuses is said as the daemon would say it", async () => {
    library('[[servers]]\nname = "files"\ntransport = "stdio"\n');
    const run = await check();
    expect(run.code).toBe(1);
    expect(run.out).toContain('✗ agents/mcp.toml does not load: agents/mcp.toml [[servers]] #1 transport "stdio" needs a command');
  });

  test("--json carries it, and is not ok", async () => {
    library(identity);
    const run = await check("--json");
    expect(run.code).toBe(1);
    const envelope = JSON.parse(run.out) as { ok: boolean; error: string; data: { mcpLibrary: { error: string } | null } };
    expect(envelope.ok).toBe(false);
    expect(envelope.data.mcpLibrary?.error).toContain("line 1: [servers.identity] belongs to no server");
  });

  test("a library that loads, or none, passes", async () => {
    library(`${crm}\n${identity}`);
    const run = await check("--json");
    expect(run.code).toBe(0);
    expect((JSON.parse(run.out) as { data: { mcpLibrary: unknown } }).data.mcpLibrary).toBeNull();
    rmSync(join(root, "agents", "mcp.toml"));
    expect((await check()).out).toContain("✓ this configuration would start");
  });
});
