/**
 * A session that ends under an open page: signed out elsewhere, expired, or its cookie taken by another Nouride on the
 * same host name. Who is signed in was asked once and kept, so the page went on believing it: every list answered 401
 * and it sat on its loading picture. Seen after a first-run setup on `localhost`, beside another Nouride on `localhost`.
 * The client says so, once a request that is not the sign-in's own is answered 401, and the page asks again.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { ApiError, control, endsSession, request, whenSignedOut } from "@/commons/lib/api.client";

const realFetch = globalThis.fetch;
let told = 0;

afterEach(() => {
  globalThis.fetch = realFetch;
  told = 0;
  whenSignedOut(() => {});
});

const answers = (status: number) => (async () => new Response(JSON.stringify(status === 200 ? { ok: true } : { error: "no" }), { status, headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
const ask = async (path: string, status: number) => {
  globalThis.fetch = answers(status);
  whenSignedOut(() => void (told += 1));
  return request(path).then(() => null, (err: unknown) => err);
};

describe("a request answered 401", () => {
  test("on a page's own route, says the session ended, and still fails as it did", async () => {
    const err = await ask(`${control}/status`, 401);
    expect(told).toBe(1);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
  });

  test("on the routes that ask who is signed in or sign somebody in, says nothing: that 401 is the answer itself", async () => {
    await ask(`${control}/auth/me`, 401);
    await ask(`${control}/auth/login`, 401);
    expect(told).toBe(0);
  });

  test("nothing is said for an answer that is not a 401: a refusal by role, a daemon starting, a success", async () => {
    for (const status of [403, 503, 404, 200]) await ask(`${control}/status`, status);
    expect(told).toBe(0);
    expect([endsSession(`${control}/status`, 401), endsSession(`${control}/status`, 403), endsSession(`${control}/auth/me`, 401)]).toEqual([true, false, false]);
  });
});
