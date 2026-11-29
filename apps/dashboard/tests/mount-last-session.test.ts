/**
 * The layout drawn from the last session (`commons/lib/last-session.ts`): far from its Nouride, the dashboard showed only
 * the cat until `/auth/me` and `/setup/state` answered. With a session kept in this browser the sidebar and the page are
 * drawn at once, and the daemon's answers still decide: a 401 goes to the sign-in form and takes the kept one away, and
 * signing out does too. What is kept is names and roles, never more.
 */

import { expect, test } from "bun:test";
import { answer, renderPage, useMountHarness, WIRE } from "./mount-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();

const KEY = "nouride:last-session";
const kept = () => localStorage.getItem(KEY);
const loading = (host: HTMLElement) => host.querySelector('[aria-label="loading"]') !== null;
const layout = (host: HTMLElement) => host.querySelector("main") !== null && host.querySelector('button[aria-label="Sign out"]') !== null;

test("a signed-in opening keeps the account's name and role and the setup's state, and nothing else of the account", async () => {
  await renderPage("/", async (host) => {
    await eventually(() => layout(host), 3_000, "the layout");
  });
  const stored = JSON.parse(kept() ?? "null") as { user: Record<string, unknown>; role: string; setup: { complete: boolean } };
  expect(stored.role).toBe("admin");
  expect(stored.user).toEqual({ id: "usr_1", username: "tester", displayName: "", role: "admin" });
  expect(stored.setup.complete).toBe(true);
  expect(kept()).not.toMatch(/createdAt|lastLoginAt|hasPassword|token|cookie/i);
});

test("with nothing kept, the cat until the daemon answers who is signed in", async () => {
  answer({ "/auth/me": { status: 200, body: null, hold: true } });
  await renderPage("/", async (host) => {
    expect(loading(host)).toBe(true);
    expect(host.querySelector("main")).toBeNull();
  });
});

test("with a session kept, the layout is drawn while /auth/me and /setup/state are still on their way", async () => {
  await renderPage("/", async (host) => void (await eventually(() => layout(host), 3_000, "the layout")));
  expect(kept()).not.toBeNull();
  answer({ "/auth/me": { status: 200, body: null, hold: true }, "/setup/state": { status: 200, body: null, hold: true } });
  await renderPage("/agents", async (host) => {
    expect(loading(host)).toBe(false);
    expect(layout(host)).toBe(true);
  });
});

test("a session kept here but ended at the daemon goes to the sign-in form, and is kept no more", async () => {
  await renderPage("/", async (host) => void (await eventually(() => layout(host), 3_000, "the layout")));
  answer({ "/auth/me": { status: 401, body: { error: "not signed in" } } });
  await renderPage("/agents", async (_host, app) => {
    await eventually(() => app.location() === "/login", 3_000, "the sign-in form");
  });
  expect(kept()).toBeNull();
});

test("a sign-in page is never drawn from a kept session: it waits for the daemon, as before", async () => {
  await renderPage("/", async (host) => void (await eventually(() => layout(host), 3_000, "the layout")));
  answer({ "/auth/me": { status: 200, body: null, hold: true } });
  await renderPage("/login", async (host, app) => {
    expect(loading(host)).toBe(true);
    expect(app.location()).toBe("/login");
  });
});

test("an install not finished, or an account with a password still to set, is not kept", async () => {
  const me = WIRE["/auth/me"] as { user: Record<string, unknown> } & Record<string, unknown>;
  await renderPage("/", async (host) => void (await eventually(() => layout(host), 3_000, "the layout")));
  answer({ "/auth/me": { status: 200, body: { ...me, user: { ...me.user, mustChangePassword: true } } } });
  await renderPage("/welcome", async (_host, app) => void (await eventually(() => app.location() === "/welcome", 3_000, "the welcome")));
  await eventually(() => kept() === null, 2_000, "the kept session taken away");
});

test("signing out takes the kept session away", async () => {
  await renderPage("/", async (host, app) => {
    await eventually(() => layout(host), 3_000, "the layout");
    expect(kept()).not.toBeNull();
    (host.querySelector('button[aria-label="Sign out"]') as HTMLElement).click();
    const confirm = () => [...host.ownerDocument.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Sign out");
    await eventually(() => confirm() !== undefined, 2_000, "the question");
    // Who is signed in is never answered again: only signing out itself can take the kept session away.
    answer({ "/auth/me": { status: 200, body: null, hold: true } });
    confirm()!.click();
    await eventually(() => app.location() === "/login", 3_000, "the sign-in form");
  });
  expect(kept()).toBeNull();
});
