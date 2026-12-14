// SPDX-License-Identifier: MIT
/**
 * The same-origin session transport, against canned wire responses.
 *
 * THE FIXTURES BELOW ARE COPIED FROM A LIVE SERVER, not written from the route
 * handlers. An earlier version inferred them and got three of four envelopes
 * wrong — `connections` is not under `data`, the schema is under `model`, and
 * `csrfToken` is under `data` — and every test still passed, because the port
 * and the fixture shared one wrong assumption. Change a fixture only against a
 * real response.
 *
 * These assert the CONTRACT with `apps/server`, so every URL, header and
 * envelope shape below is copied from the server rather than invented:
 * `/api/v1/bootstrap` (csrfToken), `/api/v1/connections`,
 * `/api/v1/connections/:id/schema`, `/api/v1/data/:conn/:table`, and
 * `x-adminium-csrf` from the server.
 */
import { describe, expect, it, vi } from "vitest";

import {
  createSessionTransport,
  INSTALL_HEADER,
  isSameOriginPath,
  NoAnswerError,
  rateLimitWait,
  retryAfterMs,
  SessionPortError,
  sessionPort,
} from "../../src/staff/index.js";

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
  credentials: string | undefined;
}

function harness(routes: Record<string, unknown>, opts: { conns?: unknown[]; bootstrap?: () => unknown } = {}) {
  const calls: Call[] = [];
  const fetchImpl = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push({
      url,
      method: (init?.method ?? "GET").toUpperCase(),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body as string | undefined,
      credentials: init?.credentials,
    });

    const path = url.split("?")[0] ?? url;
    let payload: unknown;
    if (path === "/api/v1/bootstrap") payload = opts.bootstrap?.() ?? { data: { csrfToken: "csrf-abc" } };
    else if (path === "/api/v1/connections")
      payload = { connections: opts.conns ?? [{ id: "conn-1", name: "Studio DB", timezone: "Europe/Lisbon", currency: "EUR" }] };
    else if (path in routes) payload = routes[path];
    else return new Response(JSON.stringify({ error: { code: "NOT_FOUND" } }), { status: 404 });

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  return { calls, fetchImpl: fetchImpl as unknown as typeof fetch };
}

/* `invoices` is mapped but ABSENT from SCHEMA_OK on purpose: the two failures
   assertRefs must distinguish are "this ref has no table mapping" and "the
   mapped table is not in the database", and only a mapped-but-missing table
   exercises the second. */
const MAP = {
  clients: "clients",
  proposalItems: "proposal_items",
  payments: "payments",
  invoices: "invoices",
} as const;

const SCHEMA_OK = {
  "/api/v1/connections/conn-1/schema": {
    model: {
      tables: [
        { name: "clients", columns: [{ name: "id" }, { name: "company" }] },
        { name: "proposal_items", columns: [{ name: "id" }, { name: "proposal_id" }] },
      ],
    },
  },
};

describe("discovery", () => {
  it("reads bootstrap then connections, and reports itself as staff", async () => {
    const { calls, fetchImpl } = harness({});
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    const config = await port.config();

    expect(config).toMatchObject({ side: "staff", timezone: "Europe/Lisbon", currency: "EUR" });
    expect(calls.map((c) => c.url)).toEqual(["/api/v1/bootstrap", "/api/v1/connections"]);
    // Cookies are the whole point — a request without them is anonymous.
    expect(calls.every((c) => c.credentials === "same-origin")).toBe(true);
  });

  it("takes the tenant timezone from the CONNECTION, never the reader's clock", async () => {
    const { fetchImpl } = harness({});
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    expect((await port.config()).timezone).toBe("Europe/Lisbon");
  });

  it("falls back to UTC, and says so, when the connection has no timezone", async () => {
    // Refusing turned out worse than a default the app can SEE: the fleet now
    // renders in the server's zone (or UTC from an older server) and flags it,
    // never in the reader's.
    const { fetchImpl } = harness({}, { conns: [{ id: "conn-1" }] });
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    await expect(port.config()).resolves.toMatchObject({ timezone: "UTC", timezoneSource: "fallback" });
  });

  it("an explicit option overrides the connection", async () => {
    const { fetchImpl } = harness({});
    const port = sessionPort({ tableOfRef: MAP, timezone: "Asia/Tokyo", fetchImpl });
    expect((await port.config()).timezone).toBe("Asia/Tokyo");
  });

  it("refuses rather than guesses when several connections exist", async () => {
    const { fetchImpl } = harness({}, { conns: [{ id: "a" }, { id: "b" }] });
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    await expect(port.config()).rejects.toMatchObject({ code: "AMBIGUOUS_CONNECTION" });
  });

  it("names the fix when no connection is configured", async () => {
    const { fetchImpl } = harness({}, { conns: [] });
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    await expect(port.config()).rejects.toMatchObject({ code: "NO_CONNECTION" });
  });

  it("honours an explicit connectionId but still reads its tenant config", async () => {
    // It used to skip the connection lookup entirely on a pinned id, which
    // also skipped the timezone — a port that worked until it had to render a
    // date. The list is cheap and carries both facts.
    const { calls, fetchImpl } = harness(
      {},
      { conns: [{ id: "conn-9", timezone: "Asia/Tokyo" }] },
    );
    const port = sessionPort({ tableOfRef: MAP, connectionId: "conn-9", fetchImpl });
    expect((await port.config()).timezone).toBe("Asia/Tokyo");
    expect(calls.map((c) => c.url)).toEqual(["/api/v1/bootstrap", "/api/v1/connections"]);
  });
});

describe("reads", () => {
  it("maps a camelCase ref to its real table and caps limit at the route's 200", async () => {
    const { calls, fetchImpl } = harness({
      "/api/v1/data/conn-1/proposal_items": { data: [{ id: 1 }] },
    });
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    const res = await port.list("proposalItems", { limit: 500, offset: 40 });

    expect(res.data).toEqual([{ id: 1 }]);
    const read = calls.at(-1)!;
    expect(read.url).toBe("/api/v1/data/conn-1/proposal_items?limit=200&offset=40");
    // A read must never carry the CSRF token; the server does not check GET.
    expect(read.headers["x-adminium-csrf"]).toBeUndefined();
  });

  it("refuses an unknown ref instead of building a nonsense URL", async () => {
    const { fetchImpl } = harness({});
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    await expect(port.list("nope", { limit: 10, offset: 0 })).rejects.toMatchObject({
      code: "UNKNOWN_REF",
    });
  });

  it("surfaces the server's own error code, not a generic failure", async () => {
    const { fetchImpl } = harness({});
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    // `clients` is not in `routes`, so the harness 404s it.
    await expect(port.list("clients", { limit: 10, offset: 0 })).rejects.toBeInstanceOf(
      SessionPortError,
    );
  });
});

describe("assertRefs", () => {
  it("passes when the schema carries every column", async () => {
    const { fetchImpl } = harness(SCHEMA_OK);
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    await expect(port.assertRefs({ clients: ["id", "company"] })).resolves.toBeUndefined();
  });

  it("reports EVERY problem at once, not the first", async () => {
    const { fetchImpl } = harness(SCHEMA_OK);
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    const err = await port
      .assertRefs({ clients: ["id", "vat_number"], invoices: ["id"] })
      .catch((e: unknown) => e as SessionPortError);

    expect(err).toBeInstanceOf(SessionPortError);
    expect((err as SessionPortError).code).toBe("SCHEMA_MISMATCH");
    expect((err as SessionPortError).message).toContain("vat_number");
    expect((err as SessionPortError).message).toContain('table "invoices" is absent');
  });
});

describe("writes", () => {
  it("carries the session-bound CSRF token captured during config()", async () => {
    const { calls, fetchImpl } = harness({ "/api/v1/data/conn-1/payments": { data: { id: 7 } } });
    const t = createSessionTransport({ tableOfRef: MAP, fetchImpl });
    await t.port.config();
    await t.mutate("/api/v1/data/conn-1/payments", "POST", { values: { amount: 100 } });

    const write = calls.at(-1)!;
    expect(write.method).toBe("POST");
    expect(write.headers["x-adminium-csrf"]).toBe("csrf-abc");
    expect(write.credentials).toBe("same-origin");
    expect(write.body).toBe(JSON.stringify({ values: { amount: 100 } }));
  });

  it("refuses a write before config(), rather than sending a tokenless one", async () => {
    const { fetchImpl } = harness({});
    const t = createSessionTransport({ tableOfRef: MAP, fetchImpl });
    await expect(t.mutate("/api/v1/data/conn-1/payments", "POST", {})).rejects.toMatchObject({
      code: "CSRF_TOKEN_MISSING",
    });
  });

  it("names the connection a write goes to", async () => {
    const { fetchImpl } = harness({});
    const t = createSessionTransport({ tableOfRef: MAP, fetchImpl });
    await expect(t.connection()).resolves.toBe("conn-1");
  });

  it("finds the link a child row is written through, by its table and column", async () => {
    const { calls, fetchImpl } = harness({
      "/api/v1/connections/conn-1/schema": {
        model: {
          tables: [
            { id: "public.invoices", name: "invoices" },
            { id: "public.payments", name: "payments" },
          ],
          relations: [
            { id: "rel-pay", through: null, from: { tableId: "public.payments", columns: ["invoice_id"] }, to: { tableId: "public.invoices" } },
          ],
        },
      },
    });
    const t = createSessionTransport({ tableOfRef: MAP, fetchImpl });
    await expect(t.relation("payments", "invoice_id")).resolves.toBe("rel-pay");
    // The schema is read once, however many links are asked about.
    await expect(t.relation("payments", "note_id")).rejects.toMatchObject({ code: "SCHEMA_MISMATCH" });
    await expect(t.tableId("payments")).resolves.toBe("public.payments");
    expect(calls.filter((c) => c.url.endsWith("/schema"))).toHaveLength(1);
  });

  it("boots from the staff config, reading neither the bootstrap nor the connections list", async () => {
    const { calls, fetchImpl } = harness({ "/api/v1/data/conn-1/payments": { data: [] } });
    const t = createSessionTransport({
      tableOfRef: MAP,
      connectionId: "conn-1",
      staff: { csrfToken: "staff-token", timezone: "Europe/Lisbon", timezoneSource: "operator", currency: "EUR" },
      refreshToken: async () => "staff-token-2",
      fetchImpl,
    });
    await expect(t.port.config()).resolves.toMatchObject({ timezone: "Europe/Lisbon", timezoneSource: "operator", currency: "EUR" });
    await t.mutate("/api/v1/data/conn-1/payments", "POST", { values: {} });
    expect(calls.at(-1)!.headers["x-adminium-csrf"]).toBe("staff-token");
    await t.refresh();
    await t.mutate("/api/v1/data/conn-1/payments", "POST", { values: {} });
    expect(calls.at(-1)!.headers["x-adminium-csrf"]).toBe("staff-token-2");
    expect(calls.some((c) => c.url.startsWith("/api/v1/bootstrap") || c.url.startsWith("/api/v1/connections"))).toBe(false);
  });

  it("says which install it is on every call, reads and writes alike, when the config names one", async () => {
    const { calls, fetchImpl } = harness({
      "/api/v1/data/conn-2/payments": { data: [] },
      "/api/v1/add-ons/offers/look-up": { data: [] },
    });
    const t = createSessionTransport({
      tableOfRef: MAP,
      connectionId: "conn-2",
      installId: "install-2",
      staff: { csrfToken: "staff-token", timezone: "Europe/Lisbon" },
      fetchImpl,
    });
    await t.port.config();
    await t.port.list("payments", { limit: 10, offset: 0 });
    await t.get("/api/v1/add-ons/offers/look-up");
    await t.mutate("/api/v1/data/conn-2/payments", "POST", { values: {} });
    expect(calls).toHaveLength(3);
    for (const call of calls) expect(call.headers[INSTALL_HEADER]).toBe("install-2");
  });

  it("sends no install header when the config names none (an older Adminium)", async () => {
    for (const installId of [undefined, null, ""]) {
      const { calls, fetchImpl } = harness({ "/api/v1/data/conn-1/payments": { data: [] } });
      const t = createSessionTransport({
        tableOfRef: MAP,
        connectionId: "conn-1",
        installId,
        staff: { csrfToken: "staff-token" },
        fetchImpl,
      });
      await t.port.list("payments", { limit: 10, offset: 0 });
      await t.mutate("/api/v1/data/conn-1/payments", "POST", { values: {} });
      for (const call of calls) expect(INSTALL_HEADER in call.headers).toBe(false);
    }
  });

  it("reads only the rows asked for, in the order asked", async () => {
    const { calls, fetchImpl } = harness({ "/api/v1/data/conn-1/payments": { data: [] } });
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    await port.list("payments", {
      limit: 50,
      offset: 0,
      where: { and: [{ column: "status", op: "in", value: ["open", "sent"] }, { column: "ended_at", op: "is_null" }] },
      order: "opened_at.desc",
    });
    const url = new URL(calls.at(-1)!.url, "http://x");
    expect(JSON.parse(url.searchParams.get("where")!)).toEqual({
      and: [{ column: "status", op: "in", value: ["open", "sent"] }, { column: "ended_at", op: "is_null" }],
    });
    expect(url.searchParams.get("order")).toBe("opened_at.desc");
  });

  it("counts every matching row only when asked, and reports an absent count as null", async () => {
    const { calls, fetchImpl } = harness({
      "/api/v1/data/conn-1/payments": { data: [{ id: 1 }], page: { limit: 20, offset: 0, total: 31 } },
    });
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    const counted = await port.list("payments", {
      limit: 20,
      offset: 0,
      where: { column: "name", op: "ilike", value: "%ann%" },
      count: true,
    });
    expect(counted).toEqual({ data: [{ id: 1 }], total: 31 });
    expect(new URL(calls.at(-1)!.url, "http://x").searchParams.get("count")).toBe("exact");

    const plain = await port.list("payments", { limit: 20, offset: 0 });
    // Not asked: no count on the wire and none in the answer (never a guessed 0).
    expect(plain).toEqual({ data: [{ id: 1 }] });
    expect(new URL(calls.at(-1)!.url, "http://x").searchParams.has("count")).toBe(false);
  });

  it("reads a route the port has no method for through the same session, without the write token", async () => {
    const { calls, fetchImpl } = harness({
      "/api/v1/data/conn-1/payments/booking-slots": { data: [{ time: "09:00", state: "free" }] },
    });
    const t = createSessionTransport({ tableOfRef: MAP, fetchImpl });
    const reply = await t.get<{ data: unknown[] }>("/api/v1/data/conn-1/payments/booking-slots?date=2026-07-28");
    expect(reply.data).toEqual([{ time: "09:00", state: "free" }]);
    const read = calls.at(-1)!;
    expect(read.method).toBe("GET");
    expect(read.headers["x-adminium-csrf"]).toBeUndefined();
    await expect(t.get("/api/v1/nowhere")).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("takes a fresh token after a write was refused for an old one", async () => {
    let token = "csrf-abc";
    const { calls, fetchImpl } = harness({ "/api/v1/data/conn-1/payments": { data: { id: 7 } } }, {
      bootstrap: () => ({ data: { csrfToken: token } }),
    });
    const t = createSessionTransport({ tableOfRef: MAP, fetchImpl });
    await t.port.config();
    token = "csrf-new";
    await t.refresh();
    await t.mutate("/api/v1/data/conn-1/payments", "POST", { values: {} });
    expect(calls.at(-1)!.headers["x-adminium-csrf"]).toBe("csrf-new");
  });
});

describe("a request refused for rate (429)", () => {
  /** The harness, with the first `times` requests to `path` refused for rate. */
  function limited(path: string, times: number, retryAfter: string | null = "3") {
    const inner = harness({ "/api/v1/data/conn-1/payments": { data: { id: 7 } } });
    let refused = 0;
    const fetchImpl = (async (input: unknown, init?: RequestInit) => {
      const url = String(input).split("?")[0];
      if (url === path && refused < times) {
        refused += 1;
        inner.calls.push({ url, method: (init?.method ?? "GET").toUpperCase(), headers: {}, body: undefined, credentials: undefined });
        return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Too many requests. Try again in 3 seconds." } }), {
          status: 429,
          headers: retryAfter === null ? {} : { "retry-after": retryAfter },
        });
      }
      return inner.fetchImpl(input as RequestInfo, init);
    }) as typeof fetch;
    const waits: number[] = [];
    const sleep = async (ms: number) => {
      waits.push(ms);
    };
    return { calls: inner.calls, fetchImpl, sleep, waits };
  }

  it("reads again after what Retry-After asks, and the desk opens", async () => {
    const { fetchImpl, sleep, waits, calls } = limited("/api/v1/connections", 1);
    const port = sessionPort({ tableOfRef: MAP, fetchImpl, sleep });
    await expect(port.config()).resolves.toMatchObject({ timezone: "Europe/Lisbon" });
    expect(waits).toEqual([3000]);
    expect(calls.filter((c) => c.url === "/api/v1/connections")).toHaveLength(2);
  });

  it("gives up after two more tries, with the server's own refusal", async () => {
    const { fetchImpl, sleep, waits } = limited("/api/v1/connections", 5, null);
    const port = sessionPort({ tableOfRef: MAP, fetchImpl, sleep });
    await expect(port.config()).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });
    // No usable Retry-After: the default wait, twice.
    expect(waits).toEqual([5000, 5000]);
  });

  it("never repeats a write: the person sees it refused and decides", async () => {
    const { fetchImpl, sleep, waits, calls } = limited("/api/v1/data/conn-1/payments", 1);
    const t = createSessionTransport({ tableOfRef: MAP, fetchImpl, sleep });
    await t.port.config();
    await expect(t.mutate("/api/v1/data/conn-1/payments", "POST", { values: {} })).rejects.toMatchObject({ status: 429 });
    expect(waits).toEqual([]);
    expect(calls.filter((c) => c.url === "/api/v1/data/conn-1/payments")).toHaveLength(1);
  });

  it("caps a long Retry-After, and reads a bad one as the default", () => {
    expect(rateLimitWait("15")).toBe(15_000);
    expect(rateLimitWait("3600")).toBe(30_000);
    expect(rateLimitWait("soon")).toBe(5_000);
    expect(rateLimitWait(null)).toBe(5_000);
  });
});

describe("an empty Retry-After", () => {
  it("is the default wait, not none", () => {
    expect(rateLimitWait("")).toBe(5_000);
    expect(rateLimitWait("  ")).toBe(5_000);
    expect(retryAfterMs("")).toBeNull();
    expect(retryAfterMs("-1")).toBeNull();
    expect(retryAfterMs("120")).toBe(120_000);
  });

  it("is told on the refusal, uncapped, so a caller can wait it out itself", async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ error: { code: "RATE_LIMITED" } }), { status: 429, headers: { "retry-after": "90" } })) as unknown as typeof fetch;
    const t = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "c" }, fetchImpl, sleep: async () => undefined });
    await t.connection();
    const err = await t.mutate("/api/v1/data/conn-1/payments", "POST", {}).catch((e: unknown) => e as SessionPortError);
    expect(err).toMatchObject({ status: 429, retryAfterMs: 90_000 });
    const other = await t.get("/api/v1/nowhere").catch((e: unknown) => e as SessionPortError);
    expect((other as SessionPortError).retryAfterMs).toBe(90_000);
  });
});

describe("the install header, the app's own routes and add-ons' alike", () => {
  const routes = {
    "/api/v1/data/conn-2/payments": { data: [] },
    "/api/v1/add-ons/offers/look-up": { data: { found: false } },
    "/api/v1/add-ons/offers/documents/render": { printUrl: "/p/1" },
    "/api/v1/words/inventory/stock": { data: [] },
    "/api/v1/apps/pos/documents/render": { contentUrl: "/d/1" },
  };

  it("is carried on every call, reads and writes", async () => {
    const { calls, fetchImpl } = harness(routes);
    const t = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-2", installId: "ins_kiln", staff: { csrfToken: "tok" }, fetchImpl });
    await t.port.list("payments", { limit: 10, offset: 0 });
    await t.mutate("/api/v1/data/conn-2/payments", "POST", { values: {} });
    await t.mutate("/api/v1/add-ons/offers/look-up", "POST", { value: "GIFT-1" });
    await t.mutate("/api/v1/add-ons/offers/documents/render", "POST", { kind: "gift-card" });
    await t.get("/api/v1/words/inventory/stock?table=pos%3Amenu_items&ids=1");
    await t.mutate("/api/v1/apps/pos/documents/render", "POST", { kind: "label-sheet" });
    expect(calls.length).toBe(6);
    for (const call of calls) expect([call.url, call.headers["x-adminium-install"]]).toEqual([call.url, "ins_kiln"]);
  });
});

describe("a write with headers of its own", () => {
  it("sends them beside the session's, and the body as before", async () => {
    const { calls, fetchImpl } = harness({ "/api/v1/data/conn-1/orders/7": { data: { id: 7 } } });
    const t = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "tok" }, fetchImpl });
    await t.connection();
    await t.mutate("/api/v1/data/conn-1/orders/7", "PATCH", { values: { label: "x" } }, { headers: { "x-adminium-keep": "label_url" } });
    const write = calls.at(-1)!;
    expect(write.headers).toMatchObject({ "x-adminium-keep": "label_url", "x-adminium-csrf": "tok", "content-type": "application/json" });
    expect(write.body).toBe(JSON.stringify({ values: { label: "x" } }));
  });

  it("sends a PUT, and a write with no body carries no content type", async () => {
    const { calls, fetchImpl } = harness({ "/api/v1/apps/shop/shipping/ship-from": { data: {} }, "/api/v1/data/conn-1/orders/7": { data: null } });
    const t = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "tok" }, fetchImpl });
    await t.connection();
    await t.mutate("/api/v1/apps/shop/shipping/ship-from", "PUT", { city: "Porto" });
    expect(calls.at(-1)!.method).toBe("PUT");
    await t.mutate("/api/v1/data/conn-1/orders/7", "DELETE");
    expect(calls.at(-1)!.headers["content-type"]).toBeUndefined();
    expect(calls.at(-1)!.body).toBeUndefined();
  });
});

describe("only this origin", () => {
  it("refuses a path that would leave it, before anything is sent", async () => {
    const { calls, fetchImpl } = harness({});
    const t = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "tok" }, fetchImpl });
    for (const path of ["https://elsewhere.example/api", "//elsewhere.example/api", "/\\elsewhere.example/api", "api/v1/x"]) {
      await expect(t.get(path), path).rejects.toMatchObject({ code: "NOT_SAME_ORIGIN" });
      await expect(t.mutate(path, "POST", {}), path).rejects.toMatchObject({ code: "NOT_SAME_ORIGIN" });
    }
    expect(calls).toEqual([]);
    expect(isSameOriginPath("/api/v1/data")).toBe(true);
    expect(isSameOriginPath("/")).toBe(true);
    expect(isSameOriginPath("/files/a%2F%2Fb")).toBe(true);
    // A browser drops tabs and line breaks before it reads a URL: each of these is another host.
    for (const path of ["//evil.example/x", "/\\evil.example/x", "/\t/evil.example/x", "/\n/evil.example/x", "/\r/evil.example/x", "/a\u0000b", "https://evil.example/", "api/v1"]) {
      expect(isSameOriginPath(path), JSON.stringify(path)).toBe(false);
    }
  });
});

describe("a request given a deadline (the door's)", () => {
  const STAFF = { tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "csrf-abc" } };

  it("is given up when nothing answers in time, as no answer, not as Adminium's refusal", async () => {
    let signal: AbortSignal | undefined;
    const fetchImpl = ((_: unknown, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>(() => undefined);
    }) as unknown as typeof fetch;
    const t = createSessionTransport({ ...STAFF, fetchImpl });
    const started = Date.now();
    await expect(t.get("/api/v1/data/conn-1/check_ins", { deadlineMs: 40 })).rejects.toBeInstanceOf(NoAnswerError);
    await expect(t.mutate("/api/v1/data/conn-1/check_ins", "POST", { values: {} }, { deadlineMs: 40 })).rejects.toBeInstanceOf(NoAnswerError);
    expect(Date.now() - started).toBeLessThan(2_000);
    // The request itself is cancelled, not left to hang.
    expect(signal?.aborted).toBe(true);
  });

  it("reads a fetch that gives up on the abort as no answer too", async () => {
    const fetchImpl = ((_: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })) as unknown as typeof fetch;
    const t = createSessionTransport({ ...STAFF, fetchImpl });
    await expect(t.get("/api/v1/data/conn-1/check_ins", { deadlineMs: 20 })).rejects.toBeInstanceOf(NoAnswerError);
  });

  it("keeps a failure that is not the deadline's as it was", async () => {
    const fetchImpl = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    const t = createSessionTransport({ ...STAFF, fetchImpl });
    await expect(t.get("/api/v1/data/conn-1/check_ins", { deadlineMs: 1_000 })).rejects.toThrow("offline");
  });

  it("never waits out a rate limit: the refusal comes back at once, and the caller keeps the work", async () => {
    const waits: number[] = [];
    let asked = 0;
    const fetchImpl = (async () => {
      asked += 1;
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED" } }), { status: 429, headers: { "retry-after": "20" } });
    }) as unknown as typeof fetch;
    const t = createSessionTransport({ ...STAFF, fetchImpl, sleep: async (ms) => void waits.push(ms) });
    await expect(t.get("/api/v1/data/conn-1/tickets", { deadlineMs: 6_000 })).rejects.toMatchObject({ status: 429, retryAfterMs: 20_000 });
    expect([asked, waits]).toEqual([1, []]);
  });

  it("answers as before when it comes in time", async () => {
    const { fetchImpl } = harness({ "/api/v1/data/conn-1/devices": { data: [{ id: 1 }] } });
    const t = createSessionTransport({ ...STAFF, fetchImpl });
    await expect(t.get("/api/v1/data/conn-1/devices", { deadlineMs: 1_000 })).resolves.toEqual({ data: [{ id: 1 }] });
  });
});

describe("a session that ended", () => {
  const ended = (status: number, body: unknown) =>
    (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it("is told to whoever listens, on a read or a write, with Adminium's own code", async () => {
    const t = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "csrf-abc" }, fetchImpl: ended(401, { error: { code: "SESSION_EXPIRED", message: "no" } }) });
    const heard: string[] = [];
    t.onSessionEnded((code) => heard.push(code));
    await expect(t.get("/api/v1/data/conn-1/orders")).rejects.toMatchObject({ status: 401, code: "SESSION_EXPIRED" });
    await expect(t.mutate("/api/v1/data/conn-1/orders", "POST", { values: {} })).rejects.toMatchObject({ status: 401 });
    expect(heard).toEqual(["SESSION_EXPIRED", "SESSION_EXPIRED"]);
  });

  it("is told as UNAUTHENTICATED when the 401 names no code", async () => {
    const t = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "csrf-abc" }, fetchImpl: ended(401, {}) });
    const heard: string[] = [];
    t.onSessionEnded((code) => heard.push(code));
    await expect(t.get("/api/v1/data/conn-1/orders")).rejects.toMatchObject({ status: 401, code: "INTERNAL" });
    expect(heard).toEqual(["UNAUTHENTICATED"]);
  });

  it("is not a role's refusal: a 403, or a 401 for something else, says nothing of the session", async () => {
    for (const [status, code] of [[403, "TABLE_FORBIDDEN"], [401, "TOTP_REQUIRED"]] as const) {
      const t = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "csrf-abc" }, fetchImpl: ended(status, { error: { code } }) });
      const heard: string[] = [];
      t.onSessionEnded((said) => heard.push(said));
      await expect(t.get("/api/v1/data/conn-1/waitlist")).rejects.toMatchObject({ status });
      expect(heard).toEqual([]);
    }
  });
});

describe("the Studio actions and the token, for requests made round the transport", () => {
  it("says the actions the bootstrap holds, read with discovery, and none where the bootstrap is refused", async () => {
    const { calls, fetchImpl } = harness({}, { bootstrap: () => ({ data: { csrfToken: "c", systemActions: ["manifests.manage", 7, "settings.manage"] } }) });
    const t = createSessionTransport({ tableOfRef: MAP, fetchImpl });
    await t.port.config();
    await expect(t.systemActions()).resolves.toEqual(["manifests.manage", "settings.manage"]);
    expect(calls.filter((c) => c.url === "/api/v1/bootstrap")).toHaveLength(1);

    // Booted from the staff config, the bootstrap is read only when asked, and a screens-only session it refuses holds none.
    const refused = vi.fn(async () => new Response(JSON.stringify({ error: { code: "FORBIDDEN" } }), { status: 403 })) as unknown as typeof fetch;
    const staff = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "s" }, fetchImpl: refused });
    await expect(staff.systemActions()).resolves.toEqual([]);
    // An older Adminium that says nothing: none, and asked once.
    const older = harness({}, { bootstrap: () => ({ data: { csrfToken: "c" } }) });
    const quiet = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "s" }, fetchImpl: older.fetchImpl });
    await expect(quiet.systemActions()).resolves.toEqual([]);
    await expect(quiet.systemActions()).resolves.toEqual([]);
    expect(older.calls).toHaveLength(1);
  });

  it("reads the actions again with a fresh token", async () => {
    let actions: unknown = ["a"];
    const { fetchImpl } = harness({}, { bootstrap: () => ({ data: { csrfToken: "c", systemActions: actions } }) });
    const t = createSessionTransport({ tableOfRef: MAP, fetchImpl });
    await t.port.config();
    actions = "not a list";
    await t.refresh();
    await expect(t.systemActions()).resolves.toEqual([]);
  });

  it("hands out the token the session holds now", async () => {
    const t = createSessionTransport({ tableOfRef: MAP, connectionId: "conn-1", staff: { csrfToken: "s1" }, refreshToken: async () => null, fetchImpl: harness({}).fetchImpl });
    expect(t.csrf()).toBeNull();
    await t.connection();
    expect(t.csrf()).toBe("s1");
    // A refresh that finds none keeps the one it had.
    await t.refresh();
    expect(t.csrf()).toBe("s1");
  });
});

describe("the venue's zone and money", () => {
  it("names the server's zone, as unconfirmed, when the connection has none", async () => {
    const info = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { fetchImpl } = harness({}, { conns: [{ id: "conn-1", serverTimezone: "Europe/Berlin" }] });
    await expect(sessionPort({ tableOfRef: MAP, fetchImpl }).config()).resolves.toMatchObject({ timezone: "Europe/Berlin", timezoneSource: "host" });
    expect(info).toHaveBeenCalledWith(expect.stringContaining("the zone of the server running Adminium"));
    info.mockRestore();
  });

  it("says so, quietly, when the zone is one nobody confirmed", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const { fetchImpl } = harness({}, { conns: [{ id: "conn-1", timezone: "UTC", timezoneSource: "host" }] });
    await expect(sessionPort({ tableOfRef: MAP, fetchImpl }).config()).resolves.toMatchObject({ timezone: "UTC", timezoneSource: "host" });
    expect(info).toHaveBeenCalledTimes(1);
    info.mockRestore();
  });

  it("makes no claim for a source it does not know", async () => {
    const { fetchImpl } = harness({}, { conns: [{ id: "conn-1", timezone: "Asia/Tokyo", timezoneSource: "guessed" }] });
    await expect(sessionPort({ tableOfRef: MAP, fetchImpl }).config()).resolves.toMatchObject({ timezone: "Asia/Tokyo", timezoneSource: null });
  });

  it("takes the overrides over the staff config", async () => {
    const t = createSessionTransport({
      tableOfRef: MAP,
      connectionId: "conn-1",
      timezone: "Asia/Tokyo",
      currency: "JPY",
      staff: { csrfToken: "s", timezone: "Europe/Lisbon", currency: "EUR", serverTimezone: "UTC" },
      fetchImpl: harness({}).fetchImpl,
    });
    await expect(t.port.config()).resolves.toMatchObject({ timezone: "Asia/Tokyo", timezoneSource: "operator", currency: "JPY" });
  });
});

describe("paused connections", () => {
  it("are no candidate, and a schema mismatch names the one paused", async () => {
    const { fetchImpl } = harness(SCHEMA_OK, { conns: [{ id: "conn-1", timezone: "UTC" }, { id: "conn-0", name: "Old DB", disabled: true }] });
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    await expect(port.config()).resolves.toMatchObject({ timezone: "UTC" });
    const err = (await port.assertRefs({ invoices: ["id"] }).catch((e: unknown) => e)) as SessionPortError;
    expect(err.message).toContain("Old DB is paused in Adminium");
  });

  it("are counted in the hint when there are several", async () => {
    const { fetchImpl } = harness(SCHEMA_OK, { conns: [{ id: "conn-1", timezone: "UTC" }, { id: "a", disabled: true }, { id: "b", name: "B", disabled: true }] });
    const port = sessionPort({ tableOfRef: MAP, fetchImpl });
    const err = (await port.assertRefs({ nope: ["id"] }).catch((e: unknown) => e)) as SessionPortError;
    expect(err.message).toContain("nope: no table mapping");
    expect(err.message).toContain("2 connections are paused in Adminium (a, B)");
  });

  it("say which is paused, one or all, rather than that none exists", async () => {
    for (const [conns, said] of [
      [[{ id: "a", name: "Shop DB", disabled: true }], "(Shop DB) is paused"],
      [[{ id: "a", disabled: true }], "(a) is paused"],
      [[{ id: "a", disabled: true }, { id: "b", disabled: true }], "all 2 connections are paused"],
    ] as const) {
      const { fetchImpl } = harness({}, { conns: [...conns] });
      const err = (await sessionPort({ tableOfRef: MAP, fetchImpl }).config().catch((e: unknown) => e)) as SessionPortError;
      expect(err.code).toBe("CONNECTION_PAUSED");
      expect(err.message).toContain(said);
    }
  });

  it("name the pinned connection when it is the one paused", async () => {
    const { fetchImpl } = harness({}, { conns: [{ id: "conn-9", disabled: true }] });
    await expect(sessionPort({ tableOfRef: MAP, connectionId: "conn-9", fetchImpl }).config()).rejects.toMatchObject({ code: "CONNECTION_PAUSED" });
  });

  it("keep a pinned id the list does not name", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { fetchImpl } = harness({}, { conns: [{ id: "conn-1" }] });
    await expect(createSessionTransport({ tableOfRef: MAP, connectionId: "conn-7", fetchImpl }).connection()).resolves.toBe("conn-7");
    warn.mockRestore();
  });
});

describe("a schema read that failed", () => {
  it("is read again on the next ask, and a table with no id is named by its name", async () => {
    let fail = true;
    const inner = harness({ "/api/v1/connections/conn-1/schema": { model: { tables: [{ name: "payments" }] } } });
    const fetchImpl = (async (input: unknown, init?: RequestInit) => {
      if (String(input).endsWith("/schema") && fail) {
        fail = false;
        return new Response("<html>", { status: 502 });
      }
      return inner.fetchImpl(input as RequestInfo, init);
    }) as typeof fetch;
    const t = createSessionTransport({ tableOfRef: MAP, fetchImpl });
    await expect(t.tableId("payments")).rejects.toMatchObject({ status: 502, code: "INTERNAL" });
    await expect(t.tableId("payments")).resolves.toBe("payments");
    await expect(t.tableId("ghosts")).rejects.toMatchObject({ code: "SCHEMA_MISMATCH" });
  });
});
