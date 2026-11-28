/**
 * An account of a CLI whose sign-in is files, signed in once on the Models page for all its agents: its use is read
 * once, with the sign-in the account itself keeps, and a window of it used up marks the account, so its agents move to
 * their next before a message is refused there. Claude Code's accounts alone were read so: every other CLI's were
 * treated as each agent's own and marked nothing, and an agent stayed on a spent account.
 *
 * Read by words of the CLI's own here (as Antigravity's is), run for real: this test's own runtime prints what a usage
 * command would, with the HOME it was given.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CliRow, CliUse } from "@nouride/acp";
import type { LoadedAgent } from "@nouride/shared";
import { privateWorkspace } from "@nouride/persona";
import { ExternalAgents } from "@/modules/external-agents/index.ts";
import { cliAccountsState } from "@/commons/daemon-state.ts";
import { stateRows } from "../helpers.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const FAR = Date.parse("2099-01-01T00:00:00Z");
/** Prints the sign-in it finds under the HOME it was started with, and how full the account is, as a usage command would. */
const USAGE = `const fs = require("fs"); const at = process.env.HOME + "/auth.json"; console.log(JSON.stringify({ home: process.env.HOME, signIn: fs.existsSync(at) ? fs.readFileSync(at, "utf8") : null }))`;
const use = (printed: string): CliUse | null => {
  const said = JSON.parse(printed) as { signIn: string | null };
  // A spent account, where it found a sign-in at all.
  return said.signIn ? { limits: [{ id: "weekly", label: `Weekly, as ${said.signIn}`, windows: [{ usedPercent: 100, minutes: 10_080, resetsAt: FAR }] }], creditsLeft: false } : null;
};
const WORDS: CliRow = { id: "words", name: "Words CLI", command: process.execPath, args: [], install: "x", versionArgs: ["--version"], instructionFile: "AGENTS.md", signInFiles: ["auth.json"], readUse: { kind: "command", args: ["-e", USAGE], parse: use } };
const SILENT: CliRow = { id: "silent", name: "Silent CLI", command: process.execPath, args: [], install: "x", versionArgs: ["--version"], instructionFile: "AGENTS.md" };

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "external-shared-use-"));
  dirs.push(dir);
  const accounts = join(dir, "accounts");
  const service = new ExternalAgents({
    rows: () => [WORDS, SILENT],
    workspaceDir: () => dir,
    signInsDir: () => accounts,
    secretsFor: () => ({}),
    sessions: { load: () => ({}), save: () => {} },
    scan: async (row) => ({ id: row.id, name: row.name, command: row.command, installed: true, version: "1.0", install: row.install, login: false }),
    accounts: { file: cliAccountsState(stateRows()) },
  });
  const agent = (id: string, cli: string, profile: string, more: string[] = []) => {
    mkdirSync(privateWorkspace(dir, id), { recursive: true });
    return { config: { id, displayName: id, external: { cli, profile, ...(more.length ? { accounts: [profile, ...more] } : {}) } }, persona: { identity: "" }, dir } as unknown as LoadedAgent;
  };
  /** An account signed in on the Models page: what its sign-in wrote, in the account's own folder. */
  const signIn = (account: string, token: string) => {
    mkdirSync(join(accounts, "words", account), { recursive: true });
    writeFileSync(join(accounts, "words", account, "auth.json"), token);
  };
  return { service, agent, signIn, accounts };
}

describe("an account of a file CLI signed in on the Models page", () => {
  test("its use is read once for all its agents, with the account's own sign-in, in the account's own folder", async () => {
    const { service, agent, signIn, accounts } = setup();
    signIn("one", "the-account's-sign-in");
    const coder = agent("coder", "words", "one");
    const read = await service.useOf(WORDS, "one", [coder, agent("nox", "words", "one")]);
    // One read, the account's: not a list of what each agent's own sign-in says.
    expect("agents" in read).toBe(false);
    expect(read.seen?.use.limits.map((limit) => limit.label)).toEqual(["Weekly, as the-account's-sign-in"]);
    expect(existsSync(join(accounts, "words", "one", "auth.json"))).toBe(true);
  });

  test("a window of it read used up marks the account for every agent on it, and an agent with another account starts there", async () => {
    const { service, agent, signIn } = setup();
    signIn("one", "first");
    signIn("two", "second");
    const coder = agent("coder", "words", "one", ["two"]);
    expect(service.rotation.limited("words", "one", "any-model")).toBeNull();
    await service.useOf(WORDS, "one", [coder]);
    expect(service.rotation.limited("words", "one", "any-model")).toEqual({ until: FAR, known: true, read: true });
    expect(service.rotation.accountFor(WORDS, { id: "coder", name: "Coder", external: coder.config.external! }, "any-model")).toBe("two");
  });

  test("one not signed in on the page is still each agent's own: read as that agent, marking nothing, and no folder is made for it", async () => {
    const { service, agent, accounts } = setup();
    const coder = agent("coder", "words", "own");
    const read = await service.useOf(WORDS, "own", [coder]);
    expect(read.seen).toBeNull();
    // Coder has no sign-in of its own either: its words printed none, which is no use, said of Coder alone.
    expect(read.agents).toEqual([{ id: "coder", seen: null }]);
    expect(service.rotation.limited("words", "own", "any-model")).toBeNull();
    expect(existsSync(join(accounts, "words", "own"))).toBe(false);
  });
});

describe("whether a CLI tells a limit of its accounts", () => {
  test("said on its accounts where its row reads its use or marks a refusal; not where it says nothing, and nothing would move its agent", async () => {
    const { service, agent } = setup();
    const list = await service.accountList([agent("coder", "words", "one"), agent("nox", "silent", "default")]);
    expect(list.map((cli) => [cli.id, cli.moves ?? false, cli.shared])).toEqual([["words", true, false], ["silent", false, false]]);
  });
});
