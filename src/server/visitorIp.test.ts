import { afterEach, expect, test } from "bun:test";
import type { APIContext } from "astro";
import { origin } from "@/lib/config";
import { GET, POST } from "@/pages/api/[...path]";
import { fetchVa } from "./canVa";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

/** 记下发给上游的请求头。 */
function capture(): { headers: Headers | null } {
  const seen: { headers: Headers | null } = { headers: null };
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    seen.headers = new Headers(init?.headers);
    return Response.json({});
  }) as unknown as typeof fetch;
  return seen;
}

function request(method: string, headers: Record<string, string>): Request {
  return new Request("http://localhost:4330/", { method, headers });
}

function proxyContext(path: string, req: Request): APIContext {
  return {
    params: { path },
    request: req,
    url: new URL(req.url),
  } as unknown as APIContext;
}

const VISITOR = { "cf-connecting-ip": "203.0.113.7" };

test("server-side reads carry the visitor IP", async () => {
  const seen = capture();
  await fetchVa({ request: request("GET", VISITOR) }, "/api/v1/va/me");
  expect(seen.headers?.get("cf-connecting-ip")).toBe("203.0.113.7");
});

test("the proxy carries the visitor IP to can-va-api", async () => {
  const seen = capture();
  await GET(proxyContext("v1/va/airlines", request("GET", VISITOR)));
  expect(seen.headers?.get("cf-connecting-ip")).toBe("203.0.113.7");
});

test("sign-out to can-api does not carry it", async () => {
  const seen = capture();
  await POST(
    proxyContext(
      "v1/auth/signout",
      request("POST", { ...VISITOR, origin: origin() }),
    ),
  );
  expect(seen.headers).not.toBeNull();
  expect(seen.headers?.has("cf-connecting-ip")).toBe(false);
});

test("nothing is sent when the visitor IP is absent", async () => {
  const seen = capture();
  await fetchVa({ request: request("GET", {}) }, "/api/v1/va/me");
  await GET(proxyContext("v1/va/airlines", request("GET", {})));
  expect(seen.headers?.has("cf-connecting-ip")).toBe(false);
});
