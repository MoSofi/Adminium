// SPDX-License-Identifier: MIT
/**
 * A staff screen's files through the session transport (plan 92 LA33): a
 * file sent as the request's body to Adminium's files route, with the
 * session, the CSRF token and the install, under the person's own grants;
 * and a file's bytes read back with the name the server gave. The envelopes
 * are the files route's own (`apps/server/src/routes/files/index.ts`: 201
 * `{ data, ref? }`; content with `content-disposition` built by
 * `contentDisposition`).
 */
import { describe, expect, it, vi } from "vitest";

import { createSessionTransport, SessionPortError } from "../../src/staff/index.js";

interface Seen {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
  credentials: string | undefined;
}

const FILE = { id: "fil_1", filename: "B1 evening.mp4", mime: "video/mp4", sizeBytes: 4, sha256: "ab", kind: "video", destinationId: null, uploadedBy: "usr_1", createdAt: 1, attachedAt: null, deletedAt: null };

function harness(answer: (seen: Seen) => Response) {
  const seen: Seen[] = [];
  const fetchImpl = vi.fn(async (input: unknown, init?: RequestInit) => {
    const one = { url: String(input), method: (init?.method ?? "GET").toUpperCase(), headers: (init?.headers ?? {}) as Record<string, string>, body: init?.body, credentials: init?.credentials };
    seen.push(one);
    return answer(one);
  });
  const t = createSessionTransport({ tableOfRef: { recordings: "recordings" }, connectionId: "conn-1", installId: "ins_9", staff: { csrfToken: "csrf-abc" }, fetchImpl: fetchImpl as unknown as typeof fetch });
  return { t, seen };
}

describe("a staff screen sends a file", () => {
  it("as the body, with its type, the session, the token and the install; answering the file and the column's ref", async () => {
    const { t, seen } = harness(() => new Response(JSON.stringify({ data: FILE, ref: "fil_1" }), { status: 201, headers: { "content-type": "application/json" } }));
    const video = new Blob(["abcd"], { type: "video/mp4" });
    const sent = await t.upload(video, { filename: "B1 evening.mp4", table: "public.recordings", recordId: "7", column: "file" });
    expect(sent).toEqual({ file: FILE, ref: "fil_1" });
    const call = seen[0]!;
    expect(call.method).toBe("POST");
    expect(call.credentials).toBe("same-origin");
    const url = new URL(call.url, "https://staff.example");
    expect(url.pathname).toBe("/api/v1/files");
    expect(Object.fromEntries(url.searchParams)).toEqual({ filename: "B1 evening.mp4", connectionId: "conn-1", table: "public.recordings", recordId: "7", column: "file" });
    expect(call.body).toBe(video);
    expect(call.headers["content-type"]).toBe("video/mp4");
    expect(call.headers["x-adminium-csrf"]).toBe("csrf-abc");
    expect(call.headers["x-adminium-install"]).toBe("ins_9");
  });

  it("names an untyped file as bytes, and takes a file with no column for a form whose row is not made yet", async () => {
    const { t, seen } = harness(() => new Response(JSON.stringify({ data: FILE }), { status: 201 }));
    const sent = await t.upload(new Blob(["x"]), { filename: "notes.txt", table: "public.recordings" });
    expect(sent).toEqual({ file: FILE });
    expect(seen[0]!.headers["content-type"]).toBe("application/octet-stream");
    expect(new URL(seen[0]!.url, "https://staff.example").searchParams.has("recordId")).toBe(false);
  });

  it("tells a refusal as the server said it (the person's grants are the server's)", async () => {
    const { t } = harness(() => new Response(JSON.stringify({ error: { code: "TABLE_FORBIDDEN", message: "Not allowed." } }), { status: 403 }));
    const refused = t.upload(new Blob(["x"], { type: "video/mp4" }), { filename: "a.mp4", table: "public.recordings" });
    await expect(refused).rejects.toBeInstanceOf(SessionPortError);
    await expect(refused).rejects.toMatchObject({ status: 403, code: "TABLE_FORBIDDEN" });
  });
});

describe("a staff screen reads a file's bytes", () => {
  it("with the name and the inline-or-attachment the server sent, and no token on a read", async () => {
    const { t, seen } = harness(
      () =>
        new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="Handout _.pdf"; filename*=UTF-8''${encodeURIComponent("Handout é.pdf")}` },
        }),
    );
    const got = await t.bytes("/api/v1/files/fil_1/content");
    expect(got.filename).toBe("Handout é.pdf");
    expect(got.inline).toBe(false);
    expect(new Uint8Array(await got.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(seen[0]!.method).toBe("GET");
    expect(seen[0]!.headers["accept"]).toBe("*/*");
    expect(seen[0]!.headers["x-adminium-csrf"]).toBeUndefined();
  });

  it("tells a missing file as the server's 404, and refuses another origin", async () => {
    const { t } = harness(() => new Response(JSON.stringify({ error: { code: "NOT_FOUND" } }), { status: 404 }));
    await expect(t.bytes("/api/v1/files/fil_2/content")).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    await expect(t.bytes("https://elsewhere.example/x")).rejects.toMatchObject({ code: "NOT_SAME_ORIGIN" });
  });
});
