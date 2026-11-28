/**
 * With which sign-in an account's use is read where it is not a kept token (`use-sources.ts`): the files an account
 * signed in on the Models page keeps, read by the daemon, and a CLI's own usage words run in the account's folder, or as
 * one agent with its own. An account that was never signed in here has no folder, and none is made by asking.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CliRow } from "@nouride/acp";
import type { runCommand } from "@nouride/runtime";
import { AccountSignIns, signInRoot } from "@/modules/external-agents/account-sign-in.ts";
import { useSources } from "@/modules/external-agents/use-sources.ts";

const ROW: CliRow = { id: "words", name: "Words CLI", command: "wcli", args: ["acp"], install: "x", versionArgs: ["--version"], instructionFile: "AGENTS.md", profileEnv: "WORDS_HOME", signInFiles: ["auth.json", "deep/state.json"], env: { WORDS_NO_UPDATE: "1" } };

let dir: string;
let signIns: AccountSignIns;
let ran: { cmd: string[]; env: Record<string, string>; agent?: string }[];
let sources: ReturnType<typeof useSources>;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nr-use-sources-"));
  signIns = new AccountSignIns({ dir: () => join(dir, "accounts") });
  ran = [];
  const run = (async (cmd: string[], options: { env: Record<string, string>; agent?: string }) => {
    ran.push({ cmd, env: options.env, ...(options.agent ? { agent: options.agent } : {}) });
    return { exitCode: cmd.includes("--fail") ? 1 : 0, stdout: cmd.includes("--silent") ? "  \n" : "printed", stderr: "" };
  }) as unknown as typeof runCommand;
  sources = useSources({ signIns, privateDir: (agentId) => join(dir, "private", agentId), secretsFor: () => ({ BOUND: "bound-secret" }), run });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function signedIn(account: string): void {
  const root = signInRoot(ROW, signIns.home(ROW.id, account));
  mkdirSync(join(root, "deep"), { recursive: true });
  writeFileSync(join(root, "auth.json"), '{"token":"t"}');
  writeFileSync(join(root, "deep", "state.json"), "{}");
}

describe("the files an account keeps", () => {
  test("read by their path in the CLI's sign-in folder, a folder deep too; none for an account not signed in here, or a file it does not keep", async () => {
    signedIn("work");
    expect(await sources.accountFile(ROW, "work", "auth.json")).toBe('{"token":"t"}');
    expect(await sources.accountFile(ROW, "work", "deep/state.json")).toBe("{}");
    expect(await sources.accountFile(ROW, "work", "other.json")).toBeUndefined();
    expect(await sources.accountFile(ROW, "home", "auth.json")).toBeUndefined();
  });
});

describe("a CLI's own usage words", () => {
  test("run in the account's own folder with its sign-in, as the daemon's user, with what the row starts the CLI with", async () => {
    signedIn("work");
    expect(await sources.runWith(ROW, "work", undefined, ["--print", "/usage"], 5_000)).toBe("printed");
    const home = signIns.home(ROW.id, "work");
    expect(ran).toHaveLength(1);
    expect(ran[0]!.cmd.slice(-4)).toEqual([home, "wcli", "--print", "/usage"]);
    expect(ran[0]!.env).toMatchObject({ HOME: home, WORDS_HOME: join(home, "profile"), WORDS_NO_UPDATE: "1" });
    // No agent's secrets, and run as nobody's agent.
    expect([ran[0]!.env.BOUND, ran[0]!.agent]).toEqual([undefined, undefined]);
  });

  test("an account never signed in here: nothing is run, and no folder is made for it", async () => {
    expect(await sources.runWith(ROW, "home", undefined, ["--print", "/usage"], 5_000)).toBeUndefined();
    expect([ran, existsSync(signIns.home(ROW.id, "home"))]).toEqual([[], false]);
  });

  test("with one agent's own sign-in: as that agent, in its own folder", async () => {
    expect(await sources.runWith(ROW, "own", "kuro", ["--print", "/usage"], 5_000)).toBe("printed");
    expect(ran[0]!.agent).toBe("kuro");
    expect(ran[0]!.cmd.slice(-3)).toEqual(["wcli", "--print", "/usage"]);
    expect(ran[0]!.env.BOUND).toBe("bound-secret");
    expect(ran[0]!.env.HOME).not.toBe(signIns.home(ROW.id, "own"));
  });

  test("words that failed, or printed nothing, are no answer", async () => {
    signedIn("work");
    expect([await sources.runWith(ROW, "work", undefined, ["--fail"], 5_000), await sources.runWith(ROW, "work", undefined, ["--silent"], 5_000)]).toEqual([undefined, undefined]);
  });
});
