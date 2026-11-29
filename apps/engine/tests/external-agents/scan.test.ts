/**
 * Which coding CLIs a box has (0.8.1, `nouride agents scan`): a CLI that runs is installed, with the version it
 * printed; one the box cannot find is not, and says how to install it.
 */

import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CliRow } from "@nouride/acp";
import type { runCommand } from "@nouride/runtime";
import { scanCli } from "@/modules/external-agents/scan.ts";

const row: CliRow = { id: "fake", name: "Fake CLI", command: process.execPath, args: [], install: "npm i -g fake", versionArgs: ["--version"], instructionFile: "AGENTS.md", login: ["login"] };
const ran = (exitCode: number, stdout: string, stderr = "") => (async () => ({ exitCode, stdout, stderr })) as unknown as typeof runCommand;

describe("a scan of the CLIs", () => {
  test("a CLI that runs is installed, at the version it printed", async () => {
    // No package carries it, so the version it printed is its own: it is named by it, where its row said only "installed".
    expect(await scanCli(row, ran(0, "fake-cli 2.1.3 (build 7)\n"))).toEqual({ id: "fake", name: "Fake CLI", command: process.execPath, install: "npm i -g fake", login: true, installed: true, version: "2.1.3", parts: [{ kind: "cli", name: "Fake CLI", version: "2.1.3" }] });
    const silent = await scanCli(row, ran(0, "no version here"));
    expect([silent.version, "parts" in silent]).toEqual([undefined, false]);
    // One a package carries is named by what the files installed say, never by its connector's own number.
    expect("parts" in (await scanCli({ ...row, command: "no-such-acp-on-path-0", package: "@fake/acp" }, ran(0, "fake-acp 0.9.0")))).toBe(false);
  });

  test("one the box cannot find is not installed — by its shell's word, and for real", async () => {
    expect((await scanCli(row, ran(127, "", "sh: fake: command not found"))).installed).toBe(false);
    expect(await scanCli({ ...row, command: "no-such-cli-anywhere-0" })).toMatchObject({ installed: false, install: "npm i -g fake" });
    // A real one, run for real: this test's own runtime.
    expect(await scanCli(row)).toMatchObject({ installed: true, version: process.versions.bun });
  });
});

describe("which installed CLI is Nouride's to take off", () => {
  test("one whose command is in the install's own bin, where Nouride's install leaves it; one found elsewhere is not, nor one Nouride never installs", async () => {
    const root = mkdtempSync(join(tmpdir(), "nr-scan-ours-"));
    try {
      const bin = join(root, "bin");
      mkdirSync(bin);
      writeFileSync(join(root, "real"), "");
      symlinkSync(join(root, "real"), join(bin, "fake-acp"));
      const env = { PATH: "/usr/bin:/bin", NOURIDE_BIN: bin };
      const packaged: CliRow = { ...row, command: "fake-acp", package: "@fake/acp" };
      expect((await scanCli(packaged, ran(0, "fake 1.0.0"), env)).uninstalls).toBe(true);
      // The same CLI answering from somewhere else on the PATH: whoever runs the server put it there.
      expect("uninstalls" in (await scanCli({ ...packaged, command: "elsewhere-acp" }, ran(0, "fake 1.0.0"), env))).toBe(false);
      // In the bin, but with no package or script of its own: a person's CLI, which Nouride neither installs nor removes.
      expect("uninstalls" in (await scanCli({ ...row, command: "fake-acp" }, ran(0, "fake 1.0.0"), env))).toBe(false);
      // Not installed: nothing to take off, whatever is in the bin.
      expect("uninstalls" in (await scanCli(packaged, ran(127, "", "not found"), env))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
