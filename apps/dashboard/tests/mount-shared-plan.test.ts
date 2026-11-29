/**
 * An install whose orchestrator answers through a coding CLI, said on the pages where it matters: one person's
 * subscription answers everyone who reaches it (Access, where others are let in, and Models, where the account is),
 * with the maker's terms linked; and what an install with no model provider at all runs through the CLI and waits
 * for a provider for. In a file of its own over the shared harness (`mount-harness.ts`).
 */

import { describe, expect, test } from "bun:test";
import type { CliAccountsView, StatusPayload } from "@nouride/wire";
import { sharedPlanOf } from "../src/commons/components/agents/SharedPlan.tsx";
import { answer, renderPage, useMountHarness, WIRE } from "./mount-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();

const ok = (body: unknown) => ({ status: 200, body });
const status = WIRE["/status"] as unknown as StatusPayload;
const nouva = status.agents[0]!;
const ON_CLI = { ...nouva, id: "nourider", displayName: "Nourider", external: { cli: "claude-code", profile: "default", name: "Claude Code" } };
const statusOf = (orchestrator: string | null, ...agents: unknown[]) => ({ ...status, orchestrator, agents }) as unknown as StatusPayload;
const cli = (more: Partial<CliAccountsView> = {}): CliAccountsView => ({ id: "claude-code", name: "Claude Code", maker: "Anthropic", terms: "https://www.anthropic.com/legal/consumer-terms", installed: true, install: "", shared: false, canLogin: true, accounts: [{ name: "default", signedIn: true, agents: [{ id: "nourider", name: "Nourider", signedIn: true }] }], ...more }) as CliAccountsView;
const ACCESS = ok({ mode: "pair", editable: true, allowlist: [], senders: [], approvedTotal: 0, approvedOn: {} });
const JOBS = { "/external-clis/claude-code/job": ok({ job: null }) };
const text = (node: Element | null) => (node?.textContent ?? "").replace(/\s+/g, " ").trim();

const SAID = "One subscription answers everyone. Nourider answers through Claude Code, signed in with one person's account. Whoever you let reach it, a person you pair, a group or a room, is answered from that subscription and counts against its limits. Check what a subscription may be used for in Anthropic's terms .";

describe("whose plan answers, where the orchestrator is on a coding CLI", () => {
  test("the orchestrator's name, its CLI's, the maker and the terms' page", () => {
    expect(sharedPlanOf(statusOf("nourider", ON_CLI), [cli()])).toEqual({ agent: "Nourider", cli: "Claude Code", maker: "Anthropic", terms: "https://www.anthropic.com/legal/consumer-terms" });
  });

  test("nobody's where the orchestrator is on a model, where there is none, or where another agent is the one on a CLI", () => {
    expect(sharedPlanOf(statusOf("nouva", nouva, ON_CLI), [cli()])).toBeNull();
    expect(sharedPlanOf(statusOf(null, ON_CLI), [cli()])).toBeNull();
    expect(sharedPlanOf(statusOf("gone", ON_CLI), [cli()])).toBeNull();
    expect(sharedPlanOf(undefined, [cli()])).toBeNull();
  });

  test("a CLI the list does not hold, or one whose row names no terms, is still named: no link is made up", () => {
    expect(sharedPlanOf(statusOf("nourider", ON_CLI), [])).toEqual({ agent: "Nourider", cli: "Claude Code" });
    expect(sharedPlanOf(statusOf("nourider", { ...ON_CLI, external: { cli: "mine", profile: "default" } }), [])).toEqual({ agent: "Nourider", cli: "mine" });
    const { terms: _terms, maker: _maker, ...bare } = cli();
    expect(sharedPlanOf(statusOf("nourider", ON_CLI), [bare as CliAccountsView])).toEqual({ agent: "Nourider", cli: "Claude Code" });
  });
});

describe("said on the pages", () => {
  test("Access, where others are let in: the line, and the maker's terms opened in a tab of their own", async () => {
    answer({ "/status": ok(statusOf("nourider", ON_CLI)), "/cli-accounts": ok({ clis: [cli()] }), "/access": ACCESS, ...JOBS });
    let said = "";
    let link: (string | null)[] = [];
    await renderPage("/access", async (host) => {
      await eventually(() => host.querySelector("[data-shared-plan] a") !== null, 3_000, "the line");
      said = text(host.querySelector("[data-shared-plan]"));
      const a = host.querySelector("[data-shared-plan] a")!;
      link = [a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")];
    });
    expect(said).toBe(SAID);
    expect(link).toEqual(["https://www.anthropic.com/legal/consumer-terms", "_blank", "noreferrer"]);
  });

  test("not on Access where the orchestrator is on a model", async () => {
    answer({ "/status": ok(statusOf("nouva", nouva, ON_CLI)), "/cli-accounts": ok({ clis: [cli()] }), "/access": ACCESS, ...JOBS });
    let drawn = true;
    await renderPage("/access", async (host) => {
      await eventually(() => host.textContent?.includes("Pending") === true, 3_000, "the page");
      drawn = host.querySelector("[data-shared-plan]") !== null;
    });
    expect(drawn).toBe(false);
  });

  test("Models, over the coding CLIs, where the account is; without the list of CLIs it names the CLI and links nothing", async () => {
    answer({ "/status": ok(statusOf("nourider", ON_CLI)), "/cli-accounts": ok({ clis: [cli()] }), "/providers": ok({ providers: [] }), ...JOBS });
    let said = "";
    // And what a coding app takes to run, over the list of them.
    let memory = "";
    await renderPage("/models?tab=clis", async (host) => {
      await eventually(() => host.querySelector("[data-shared-plan] a") !== null, 3_000, "the line");
      said = text(host.querySelector("[data-shared-plan]"));
      memory = host.querySelector("[data-cli-memory-hint]")?.textContent ?? "";
    });
    expect(said).toBe(SAID);
    expect(memory).toBe("A coding app runs as a program of its own on this server and needs memory of its own, on top of Nouride's. Not recommended where the server has little to spare, for example a box with 512 MB of RAM.");
    answer({ "/status": ok(statusOf("nourider", ON_CLI)), "/cli-accounts": { status: 403, body: { error: "admin only" } }, "/providers": ok({ providers: [] }), ...JOBS });
    let bare = "";
    let links = -1;
    await renderPage("/models?tab=clis", async (host) => {
      await eventually(() => host.querySelector("[data-shared-plan]") !== null, 3_000, "the line");
      bare = text(host.querySelector("[data-shared-plan]"));
      links = host.querySelectorAll("[data-shared-plan] a").length;
    });
    expect(bare).toEndWith("is answered from that subscription and counts against its limits.");
    expect(links).toBe(0);
  });
});

describe("the Models page with no model provider", () => {
  const WORDS = "Your agents answer through their coding app, signed in with your own account. The rest of what Nouride does for them runs through it too, on the same plan: filing what they remember each night, learning a skill from their work, a helper's errand. With one subscription, nothing answers while the coding app is signed out or at its plan's limit.";

  test("says what running on a subscription means, where an agent answers through a coding CLI", async () => {
    answer({ "/status": ok(statusOf("nourider", ON_CLI)), "/cli-accounts": ok({ clis: [cli()] }), "/providers": ok({ providers: [] }), ...JOBS });
    let page = "";
    await renderPage("/models", async (host) => {
      await eventually(() => host.textContent?.includes("Running on your subscription") === true, 3_000, "the empty list's words");
      page = text(host);
    });
    expect(page).toContain(WORDS);
    expect(page).not.toContain("No providers yet");
  });

  test("and only that there are none yet, where every agent is on a model", async () => {
    answer({ "/status": ok(statusOf("nouva", nouva)), "/cli-accounts": ok({ clis: [] }), "/providers": ok({ providers: [] }) });
    let page = "";
    await renderPage("/models", async (host) => {
      await eventually(() => host.textContent?.includes("No providers yet") === true, 3_000, "the empty list");
      page = text(host);
    });
    expect(page).not.toContain("Running on your subscription");
  });
});
