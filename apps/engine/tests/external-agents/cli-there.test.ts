/**
 * A coding CLI taken off a server or put back, as its agents' standing: each agent on it says "not installed" at once,
 * in the words a failed start would have used, and the reason goes when the CLI is installed again. Before, each agent
 * learned it at its own next message, and after an install its page went on saying the CLI was missing.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { notInstalled } from "@/modules/external-agents/connection.ts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CliRow } from "@nouride/acp";
import { ExternalAgents } from "@/modules/external-agents/index.ts";
import type { ScannedCli } from "@/modules/external-agents/scan.ts";
import { eventually } from "../wait.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "external-there-"));
  dirs.push(dir);
  const row: CliRow = { id: "fake", name: "Fake CLI", command: "fake-acp", args: [], install: "npm i -g @fake/acp", package: "@fake/acp", versionArgs: ["--version"], instructionFile: "AGENTS.md" };
  let installed = true;
  const scanned = (): ScannedCli => ({ id: "fake", name: "Fake CLI", command: "fake-acp", install: row.install, login: false, package: "@fake/acp", installs: true, installed, ...(installed ? { version: "1.0.0", uninstalls: true as const } : {}) });
  const service = new ExternalAgents({
    rows: () => [row],
    workspaceDir: () => dir,
    secretsFor: () => ({}),
    sessions: { load: () => ({}), save: () => {} },
    scan: async () => scanned(),
    agentsOn: (cli) => (cli === "fake" ? ["coder", "writer"] : []),
    installShared: async (command) => {
      installed = command.includes("install");
      return { exitCode: 0, shared: { ok: true } };
    },
  });
  const ended = () => eventually(() => ["done", "failed"].includes(service.jobs.view("fake")?.phase ?? ""), 4_000, "the job to end");
  return { service, ended };
}

describe("a CLI taken off, then put back", () => {
  test("each agent on it says it is not installed at once, with how to install it; installed again, that reason goes", async () => {
    const { service, ended } = setup();
    await service.jobs.uninstall("fake", "admin:mira");
    await ended();
    expect(service.jobs.view("fake")).toMatchObject({ action: "uninstall", phase: "done" });
    // One Nouride installs itself names the page with the button, not a command: said in a chat, "npm i -g …" was for nobody there.
    const missing = "Fake CLI is not installed on this server. An admin can install it on the Models page, under Coding CLIs";
    expect([service.unavailable("coder"), service.unavailable("writer")]).toEqual([missing, missing]);
    // One a person installs their own way still says how.
    expect(notInstalled({ name: "Mine", install: "brew install mine" })).toBe("Mine is not installed here: brew install mine");
    await service.jobs.install("fake", "admin:mira");
    await ended();
    expect(service.jobs.view("fake")).toMatchObject({ action: "install", phase: "done" });
    expect([service.unavailable("coder"), service.unavailable("writer")]).toEqual([null, null]);
  });

  test("an install takes away only that reason: an agent that is not signed in still says so", async () => {
    const { service, ended } = setup();
    await service.jobs.uninstall("fake", "admin:mira");
    await ended();
    service.setUnavailable("writer", "Fake CLI is not signed in. Sign in on the agent's Brain tab");
    await service.jobs.install("fake", "admin:mira");
    await ended();
    expect(service.unavailable("coder")).toBeNull();
    expect(service.unavailable("writer")).toBe("Fake CLI is not signed in. Sign in on the agent's Brain tab");
  });
});
