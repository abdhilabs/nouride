/**
 * Two agents on one account of a CLI whose sign-in is files: one's CLI renewed the token, and the other, still on the
 * older one its maker had replaced, was refused as signed out. A person was asked to sign in again for an account
 * that already held what answers. The turn is started again on the account's newer sign-in and its message sent
 * again, once (`runner.ts`); how the account keeps the newer one is `account-sign-in.test.ts`.
 */

import { describe, expect, test } from "bun:test";
import { NourideError, type LoadedAgent } from "@nouride/shared";
import type { ExecutorDeps, TurnRequest } from "@/modules/llm/executor/types.ts";

describe("a turn refused as signed out", () => {
  test("signed out on a sign-in its account has renewed since: started again on the newer one and the message sent again, once; never otherwise", async () => {
    const { ExternalTurnRunner } = await import("@/modules/external-agents/runner.ts");
    const { AcpError, AUTH_REQUIRED } = await import("@nouride/acp");
    const coder = { config: { id: "coder", displayName: "Coder", external: { cli: "fake", profile: "work" } }, persona: { identity: "" } } as unknown as LoadedAgent;
    const turn = { agent: coder, toolset: { definitions: [], get: () => undefined }, history: [], userMessage: { role: "user", content: "hello" }, gateway: "telegram", gatewayId: "telegram:coder", chatId: "555" } as unknown as TurnRequest;
    const signedOutError = () => new NourideError("external_agent", "Fake CLI is not signed in", "Fake CLI is not signed in", { cause: new AcpError(AUTH_REQUIRED, "Authentication required") });
    const run = async (options: { renewed: boolean; then?: () => Error; stopped?: boolean; failure?: () => Error }) => {
      let starts = 0;
      const host = {
        connection: async () => {
          starts += 1;
          throw starts === 1 ? (options.failure ?? signedOutError)() : (options.then ?? signedOutError)();
        },
        row: () => ({ id: "fake", name: "Fake CLI" }),
        signInRenewed: () => options.renewed,
        setUnavailable: () => {},
      } as never;
      const stop = new AbortController();
      if (options.stopped) stop.abort();
      const thrown = await new ExternalTurnRunner(coder, {} as ExecutorDeps, host).run({ ...turn, signal: stop.signal } as TurnRequest).then(() => "answered", (err: unknown) => (err instanceof Error ? err.message : String(err)));
      return { starts, thrown };
    };
    // The account has a newer sign-in: its CLI is started again and the message sent again.
    expect(await run({ renewed: true, then: () => new Error("the second start said this") })).toEqual({ starts: 2, thrown: "the second start said this" });
    // Once: signed out again on the newer one is the account's own state, and is said.
    expect(await run({ renewed: true })).toEqual({ starts: 2, thrown: "Fake CLI is not signed in" });
    // The account holds nothing newer: nothing to start again on.
    expect(await run({ renewed: false })).toEqual({ starts: 1, thrown: "Fake CLI is not signed in" });
    // Another failure is not a sign-in's, whatever the account holds; and a turn the person stopped is not sent again.
    expect(await run({ renewed: true, failure: () => new Error("refused") })).toEqual({ starts: 1, thrown: "refused" });
    expect(await run({ renewed: true, stopped: true })).toEqual({ starts: 1, thrown: "Fake CLI is not signed in" });
  });
});
