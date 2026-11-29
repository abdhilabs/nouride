/**
 * What scrolls goes back to its top when the place changes: another page, another tab of one, another step of the
 * setup. A page opened from a list scrolled down was drawn at that depth, its heading above the window, and in the
 * setup the card at the foot of the key form led to a step shown from its foot.
 */

import { describe, expect, test } from "bun:test";
import type { CliAccountsView } from "@nouride/wire";
import { answer, dom, press, renderPage, useMountHarness } from "./mount-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();

const scrollerOf = (host: HTMLElement) => host.querySelector("main")!.parentElement as HTMLElement;
const link = (host: HTMLElement, href: string) => [...host.querySelectorAll<HTMLAnchorElement>("a")].find((one) => one.getAttribute("href") === href)!;

const ok = (body: unknown) => ({ status: 200, body });
const claude: CliAccountsView = { id: "claude-code", name: "Claude Code", installed: true, install: "nouride agents install claude-code", shared: false, canLogin: true, installs: true, accounts: [{ name: "default", signedIn: true, agents: [] }] } as CliAccountsView;

describe("the page's scroll, as the place changes", () => {
  test("another page is shown from its top", async () => {
    await renderPage("/skills", async (host, app) => {
      const scroller = scrollerOf(host);
      scroller.scrollTop = 640;
      link(host, "/dashboard/agents").click();
      await eventually(() => app.location() === "/agents" && scrollerOf(host).scrollTop === 0, 3_000, "the Agents page, from its top");
    });
  });

  test("another tab of a page too, and a row opened on the same tab stays where the person is", async () => {
    answer({ "/cli-accounts": ok({ clis: [claude] }), "/external-clis/claude-code/job": ok({ job: null }) });
    await renderPage("/models", async (host, app) => {
      const scroller = scrollerOf(host);
      scroller.scrollTop = 420;
      [...host.querySelectorAll<HTMLElement>('[role="tab"], a, button')].find((one) => one.textContent?.trim() === "Coding CLIs")!.click();
      await eventually(() => app.search().tab === "clis" && scrollerOf(host).scrollTop === 0, 3_000, "the Coding CLIs tab, from its top");
      // A row opened puts its name in the address: the same tab of the same page.
      await eventually(() => host.querySelector("[data-cli-row] > button") !== null, 3_000, "the list of CLIs");
      scrollerOf(host).scrollTop = 300;
      host.querySelector<HTMLElement>("[data-cli-row] > button")!.click();
      await eventually(() => typeof app.search().cli === "string", 3_000, "the row in the address");
      expect(scrollerOf(host).scrollTop).toBe(300);
    });
  });
});

describe("the setup's scroll, as its step changes", () => {

  test("the subscription step, and the agent step after it, are each shown from the top", async () => {
    answer({ "/setup/state": ok({ complete: false, hasAdmin: true, hasUser: true, hasProvider: false, hasAgent: false }), "/cli-accounts": ok({ clis: [claude] }), "/external-clis/claude-code/job": ok({ job: null }) });
    const tops: number[] = [];
    const real = dom.scrollTo;
    (dom as unknown as { scrollTo: (x: number, y: number) => void }).scrollTo = (_x, y) => void tops.push(y);
    try {
      await renderPage("/setup", async (host) => {
        await eventually(() => host.querySelector("[data-subscription-offer] button") !== null, 3_000, "the card under the key form");
        // Drawn where the browser put it: nothing is scrolled on arrival.
        expect(tops).toEqual([]);
        host.querySelector<HTMLButtonElement>("[data-subscription-offer] button")!.click();
        await eventually(() => host.querySelector("[data-cli-step]") !== null, 3_000, "the subscription step");
        expect(tops).toEqual([0]);
        await eventually(() => [...host.querySelectorAll("button")].some((button) => button.textContent?.trim() === "Continue" && !button.disabled), 3_000, "Continue");
        press(host, "Continue");
        await eventually(() => host.querySelector("[data-setup-cli-model]") !== null, 3_000, "the agent step");
        expect(tops).toEqual([0, 0]);
      });
    } finally {
      (dom as unknown as { scrollTo: typeof real }).scrollTo = real;
    }
  });
});
