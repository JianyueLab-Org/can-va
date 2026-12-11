import { afterEach, expect, test } from "bun:test";
import { resolveMe } from "./session";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

function answer(status: number, body: unknown): void {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })) as unknown as typeof fetch;
}

const context = {
  request: new Request("http://localhost:4330/", {
    headers: { cookie: "can_session=x" },
  }),
};

test("member_inactive is an inactive account, not an outage", async () => {
  answer(403, { error: "member_inactive", message: "Member is inactive." });
  expect(await resolveMe(context)).toEqual({ kind: "inactive" });
});

test("other 403 answers stay unavailable", async () => {
  answer(403, { error: "forbidden", message: "Forbidden." });
  expect(await resolveMe(context)).toEqual({ kind: "unavailable" });
});

test("a 403 without a JSON body stays unavailable", async () => {
  globalThis.fetch = (async () =>
    new Response("nope", { status: 403 })) as unknown as typeof fetch;
  expect(await resolveMe(context)).toEqual({ kind: "unavailable" });
});

test("401 is signed out", async () => {
  answer(401, { error: "unauthenticated", message: "Sign in." });
  expect(await resolveMe(context)).toEqual({ kind: "signed-out" });
});
