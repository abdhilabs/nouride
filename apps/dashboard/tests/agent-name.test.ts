/**
 * An agent's name, changed on its Settings tab: one line saved on a button, with its id said under it as what does
 * not change. And the two forms that make an agent say so of the id before it is chosen.
 */

import { describe, expect, test } from "bun:test";
import { answer, press, recordPosts, renderPage, type as typeIn, useMountHarness } from "./mount-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();

const text = (element: Element | null) => (element?.textContent ?? "").replace(/\s+/g, " ").trim();
const nameField = (host: HTMLElement) => host.querySelector<HTMLInputElement>("#name-nouva");
const save = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === "Save name")!;

describe("an agent's name on its Settings tab", () => {
  test("is the first card, saved on its button once it differs, and the id is said to stay", async () => {
    const record = recordPosts({ "/agents/nouva/name": { status: 200, body: { ok: true, name: "Nova" } } });
    try {
      await renderPage("/agents/nouva/settings", async (host) => {
        await eventually(() => nameField(host) !== null, 3_000, "the name field");
        const titles = [...host.querySelectorAll("main h2, main h3")].map((heading) => heading.textContent?.trim());
        expect(titles.indexOf("Name")).toBeGreaterThanOrEqual(0);
        expect(titles.indexOf("Name")).toBeLessThan(titles.indexOf("Headline"));
        const current = nameField(host)!.value;
        expect(current.length).toBeGreaterThan(0);
        expect(save(host).disabled).toBe(true);
        expect(text(host.querySelector("[data-agent-id-stays]"))).toBe("Its tag stays @nouva. That is its ID and it does not change.");
        // The same name with spaces around it is no change.
        typeIn(nameField(host)!, `  ${current} `);
        await eventually(() => nameField(host)!.value.startsWith("  "), 1_000, "typed");
        expect(save(host).disabled).toBe(true);
        typeIn(nameField(host)!, "   ");
        await eventually(() => nameField(host)!.value === "   ", 1_000, "emptied");
        expect(save(host).disabled).toBe(true);
        typeIn(nameField(host)!, " Nova ");
        await eventually(() => !save(host).disabled, 1_000, "the button");
        press(host, "Save name");
        await eventually(() => record.posts.some((post) => post.path === "/agents/nouva/name"), 3_000, "the name sent");
      });
      expect(record.posts.filter((post) => post.path === "/agents/nouva/name").map((post) => post.body)).toEqual([{ name: "Nova" }]);
    } finally {
      record.restore();
    }
  });
});

describe("the id, where an agent is made", () => {
  test("the setup's first agent: said under the field that it cannot be changed later", async () => {
    answer({ "/setup/state": { status: 200, body: { complete: false, hasAdmin: true, hasUser: true, hasProvider: true, hasAgent: false } } });
    await renderPage("/setup", async (host) => {
      await eventually(() => host.querySelector("[data-agent-id-hint]") !== null, 3_000, "the hint");
      const hint = host.querySelector("[data-agent-id-hint]")!;
      expect(text(hint)).toBe("It cannot be changed later. The name can.");
      expect(text(hint.closest("label"))).toContain("Agent ID");
    });
  });
});
