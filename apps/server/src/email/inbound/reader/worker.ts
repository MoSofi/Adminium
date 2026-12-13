// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE PARSE, IN A WORKER THREAD OF ITS OWN: the one place a raw mail's MIME
 * structure is walked. This file is both sides of it:
 *   - on the server's thread, {@link parseInWorker} starts a worker on this
 *     same file, hands it the bytes and waits, at most
 *     {@link WorkerLimits.timeoutMs};
 *   - in the worker, the code at the bottom parses with postal-mime under the
 *     parser's own limits, turns an HTML-only body into text, and posts back a
 *     plain {@link ParsedMail}. Nothing in it is rendered, and no HTML leaves.
 *
 * WHY A THREAD. The job worker runs inside the API process. A mail that makes
 * the parser loop or run out of memory would otherwise take every app on the
 * server down with it, on every retry. In a worker with `resourceLimits` and a
 * timer, that same mail costs one thread, and ends on the failed list.
 *
 * WHY ONE FILE, IMPORTING ONLY PACKAGES. The worker loads this file itself:
 * built JavaScript in a release, the TypeScript source (types stripped by
 * Node) in the test suite. A relative import would name a `.js` file that is
 * not there in the source tree, so nothing here imports one; the limits come
 * in with the bytes. The thread gets no environment (no server secret) and
 * none of the server's Node flags.
 *
 * What comes back is facts, not decisions: the headers, the addresses, the
 * text, the parts (each addressable by its index for whoever stores
 * attachments) and a delivery report's status part. The server's thread reads
 * trust, trims and scrubs (`read.ts`).
 */
import { createHash } from 'node:crypto';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

import { parse as parseHtml } from 'parse5';
import PostalMime from 'postal-mime';
import type { Address, Attachment, Email, Mailbox } from 'postal-mime';

/** The limits the worker runs under, sent with the bytes. */
export interface WorkerLimits {
  partsMax: number;
  depthMax: number;
  headersMax: number;
  forwardDepthMax: number;
  forwardedAddressesMax: number;
  headerCountMax: number;
  headerValueMax: number;
  addressListMax: number;
  htmlMax: number;
  reportPartMax: number;
  heapMb: number;
  youngMb: number;
  stackMb: number;
  timeoutMs: number;
}

/** One mailbox of an address header, as the parser read it. */
export interface ParsedMailbox {
  name: string;
  address: string;
}

/** One part that is not the text of the mail: an attachment, an inline image, a report's evidence. */
export interface ParsedPart {
  /** Its place among the parts, the same on every parse of the same bytes. */
  index: number;
  filename: string | null;
  mimeType: string;
  disposition: string | null;
  contentId: string | null;
  /** Referenced from the HTML by its Content-ID (an inline image). */
  related: boolean;
  /** Decoded bytes. */
  size: number;
  sha256: string;
}

export interface ParsedMail {
  /** The mail's own header lines, in order, names lower case, values unfolded and not decoded. */
  headers: { name: string; value: string }[];
  /** Header lines past {@link WorkerLimits.headerCountMax}, not kept. */
  headersDropped: number;
  subject: string | null;
  messageId: string | null;
  inReplyTo: string | null;
  references: string | null;
  date: string | null;
  /** The From as the parser read it, flattened: zero, one or more. */
  from: ParsedMailbox[];
  replyTo: ParsedMailbox[];
  to: ParsedMailbox[];
  cc: ParsedMailbox[];
  /** Addresses past {@link WorkerLimits.addressListMax} in any list, not kept. */
  addressesDropped: number;
  /** The text parts' words. Null when the mail has only HTML, or no text at all. */
  text: string | null;
  /** The HTML parts' words, read from the HTML when there was no text part. */
  htmlText: string | null;
  /** The HTML was longer than {@link WorkerLimits.htmlMax} and its text stops. */
  htmlCut: boolean;
  parts: ParsedPart[];
  /** A delivery or feedback report's status part, and the headers of the mail it returned, as text. */
  report: { status: string | null; returned: string | null };
}

export type WorkerAnswer = { ok: true; mail: ParsedMail; contents?: Uint8Array[] | undefined } | { ok: false; reason: string };

const WORKER_KIND = 'adminium-mail-parse';

interface WorkerInput {
  kind: typeof WORKER_KIND;
  raw: ArrayBuffer;
  limits: WorkerLimits;
  withContents: boolean;
}

// ─── The server's side ────────────────────────────────────────────────────

/**
 * Parses one raw mail in a fresh worker thread. Never throws: a limit, a
 * timeout, a crash or a thread that cannot start is an answer with a reason.
 * `withContents` also hands back each part's bytes, by index.
 */
export function parseInWorker(raw: Uint8Array, limits: WorkerLimits, options: { withContents?: boolean } = {}): Promise<WorkerAnswer> {
  // A copy the worker owns: a Buffer may be a window on a pool shared with other data.
  const bytes = new Uint8Array(raw.byteLength);
  bytes.set(raw);
  const input: WorkerInput = { kind: WORKER_KIND, raw: bytes.buffer, limits, withContents: options.withContents === true };
  return new Promise<WorkerAnswer>((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL(import.meta.url), {
        workerData: input,
        transferList: [bytes.buffer],
        resourceLimits: { maxOldGenerationSizeMb: limits.heapMb, maxYoungGenerationSizeMb: limits.youngMb, stackSizeMb: limits.stackMb },
        // Nothing of the server's reaches the parse: no secret, no flags, no console.
        env: {},
        execArgv: [],
        stdout: true,
        stderr: true,
      });
    } catch {
      resolve({ ok: false, reason: 'reader-unavailable' });
      return;
    }
    let settled = false;
    const settle = (answer: WorkerAnswer): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(answer);
      void worker.terminate().catch(() => undefined);
    };
    const timer = setTimeout(() => settle({ ok: false, reason: 'mail-parse-timeout' }), limits.timeoutMs);
    worker.stdout.resume();
    worker.stderr.resume();
    worker.once('message', (answer: WorkerAnswer) => settle(answer));
    worker.once('error', (error: Error & { code?: string }) => settle({ ok: false, reason: error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'mail-parse-memory' : 'mail-parse-crashed' }));
    worker.once('exit', () => settle({ ok: false, reason: 'mail-parse-crashed' }));
  });
}

// ─── HTML to text, with nothing rendered ──────────────────────────────────

interface HtmlNode {
  nodeName: string;
  tagName?: string;
  value?: string;
  attrs?: { name: string; value: string }[];
  childNodes?: HtmlNode[];
}

const SKIPPED = new Set(['head', 'script', 'style', 'template', 'noscript', 'title', 'svg', 'math', 'iframe', 'object', 'embed', 'select', 'button']);
const BLOCKS = new Set([
  'address', 'article', 'aside', 'blockquote', 'center', 'dd', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'tbody', 'thead', 'tfoot', 'tr', 'ul',
]);

/**
 * The words of an HTML body, as plain text: blocks on lines of their own,
 * `<blockquote>` lines marked `> ` (so a reply's quote reads as one), a link's
 * address after its words when they differ. Scripts, styles, forms and
 * embedded objects give nothing. Walked with a stack of its own, so a page
 * nested a hundred thousand deep is no deeper for this code than a flat one.
 */
export function htmlToText(html: string): string {
  const lines: string[] = [];
  let line = '';
  let lineDepth = 0;
  let quote = 0;
  let pre = 0;
  const flush = (): void => {
    const trimmed = line.replace(/[ \t]+$/u, '');
    lines.push(lineDepth > 0 ? `${'> '.repeat(lineDepth)}${trimmed}`.trimEnd() : trimmed);
    line = '';
    lineDepth = quote;
  };
  const write = (text: string): void => {
    if (text === '') return;
    if (line === '') lineDepth = quote;
    line += text;
  };
  const breakLine = (): void => {
    if (line !== '') flush();
  };

  type Step = { node: HtmlNode; leave: false } | { node: HtmlNode; leave: true; href: string | null; words: number };
  const document = parseHtml(html) as unknown as HtmlNode;
  const stack: Step[] = [{ node: document, leave: false }];
  while (stack.length > 0) {
    const step = stack.pop()!;
    const tag = step.node.tagName;
    if (step.leave) {
      if (tag === 'a' && step.href !== null) {
        const said = line.slice(step.words).trim();
        const bare = step.href.replace(/^mailto:/iu, '');
        if (said !== bare && said !== step.href) write(` <${step.href}>`);
      }
      if (tag === 'blockquote') {
        breakLine();
        quote -= 1;
        lineDepth = quote;
      } else if (tag === 'pre') {
        pre -= 1;
        breakLine();
      } else if (tag === 'td' || tag === 'th') {
        write('\t');
      } else if (tag !== undefined && BLOCKS.has(tag)) {
        breakLine();
      }
      continue;
    }
    const node = step.node;
    if (node.nodeName === '#text') {
      const value = node.value ?? '';
      const text = pre > 0 ? value : value.replace(/[\s\u00a0]+/gu, ' ');
      if (pre > 0) {
        const parts = text.split(/\r?\n/u);
        parts.forEach((part, at) => {
          if (at > 0) flush();
          write(part);
        });
      } else if (!(line === '' && text === ' ')) {
        write(line.endsWith(' ') && text.startsWith(' ') ? text.slice(1) : text);
      }
      continue;
    }
    if (tag !== undefined && SKIPPED.has(tag)) continue;
    if (tag === 'br') {
      flush();
      continue;
    }
    if (tag === 'hr') {
      breakLine();
      write('---');
      flush();
      continue;
    }
    if (tag === 'img') {
      const alt = node.attrs?.find((one) => one.name === 'alt')?.value.trim() ?? '';
      if (alt !== '') write(`[${alt}]`);
      continue;
    }
    let href: string | null = null;
    if (tag === 'a') {
      const raw = node.attrs?.find((one) => one.name === 'href')?.value.trim() ?? '';
      if (/^(https?:|mailto:)/iu.test(raw) && raw.length <= 2048) href = raw;
    }
    if (tag === 'blockquote') {
      breakLine();
      quote += 1;
      lineDepth = quote;
    } else if (tag === 'pre') {
      breakLine();
      pre += 1;
    } else if (tag === 'li') {
      breakLine();
      write('- ');
    } else if (tag !== undefined && BLOCKS.has(tag)) {
      breakLine();
    }
    if (tag !== undefined) stack.push({ node, leave: true, href, words: line.length });
    const children = node.childNodes ?? [];
    for (let at = children.length - 1; at >= 0; at -= 1) stack.push({ node: children[at]!, leave: false });
  }
  breakLine();
  // At most one empty line in a row, none at either end.
  const out: string[] = [];
  for (const one of lines) {
    if (one === '' && (out.length === 0 || out.at(-1) === '')) continue;
    out.push(one);
  }
  while (out.at(-1) === '') out.pop();
  return out.join('\n');
}

// ─── The worker's side ────────────────────────────────────────────────────

const LIMIT_REASONS: Record<string, string> = {
  EMAXNESTINGDEPTH: 'mail-too-deep',
  EMAXPARTCOUNT: 'mail-too-many-parts',
  EMAXHEADERSIZE: 'mail-headers-too-large',
  EMAXFORWARDEDADDRESSES: 'mail-too-many-addresses',
};

const REPORT_STATUS = new Set(['message/delivery-status', 'message/global-delivery-status', 'message/feedback-report']);
const REPORT_RETURNED = new Set(['text/rfc822-headers', 'message/rfc822', 'message/global', 'message/global-headers']);

function mailboxes(list: readonly Address[] | Address | undefined): ParsedMailbox[] {
  if (list === undefined) return [];
  const out: ParsedMailbox[] = [];
  for (const one of Array.isArray(list) ? list : [list]) {
    if (one.group !== undefined) for (const member of one.group as Mailbox[]) out.push({ name: member.name, address: member.address });
    else out.push({ name: one.name, address: one.address ?? '' });
  }
  return out;
}

function bytesOf(content: Attachment['content']): Uint8Array {
  if (typeof content === 'string') return new TextEncoder().encode(content);
  return content instanceof Uint8Array ? content : new Uint8Array(content);
}

/** Reads one mail in this thread, under the parser's limits. Exported for the tests, which run it without a thread. */
export async function parseHere(raw: ArrayBuffer, limits: WorkerLimits, withContents: boolean): Promise<WorkerAnswer> {
  let email: Email;
  try {
    email = await PostalMime.parse(raw, {
      attachmentEncoding: 'arraybuffer',
      maxNestingDepth: limits.depthMax,
      maxHeadersSize: limits.headersMax,
      maxPartCount: limits.partsMax,
      maxRfc822NestingDepth: limits.forwardDepthMax,
      maxForwardedAddresses: limits.forwardedAddressesMax,
    });
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    return { ok: false, reason: typeof code === 'string' && code in LIMIT_REASONS ? LIMIT_REASONS[code]! : 'mail-unreadable' };
  }

  let addressesDropped = 0;
  const capped = (list: ParsedMailbox[]): ParsedMailbox[] => {
    if (list.length <= limits.addressListMax) return list;
    addressesDropped += list.length - limits.addressListMax;
    return list.slice(0, limits.addressListMax);
  };

  const headers = email.headers.slice(0, limits.headerCountMax).map((one) => ({ name: one.key, value: one.value.slice(0, limits.headerValueMax) }));
  let htmlText: string | null = null;
  let htmlCut = false;
  if ((email.text === undefined || email.text.trim() === '') && email.html !== undefined) {
    htmlCut = email.html.length > limits.htmlMax;
    htmlText = htmlToText(htmlCut ? email.html.slice(0, limits.htmlMax) : email.html);
  }

  const parts: ParsedPart[] = [];
  const contents: Uint8Array[] = [];
  let status: string | null = null;
  let returned: string | null = null;
  const decoder = new TextDecoder('utf-8');
  email.attachments.forEach((attachment, index) => {
    const bytes = bytesOf(attachment.content);
    parts.push({
      index,
      filename: attachment.filename,
      mimeType: attachment.mimeType,
      disposition: attachment.disposition,
      contentId: attachment.contentId ?? null,
      related: attachment.related === true,
      size: bytes.byteLength,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    });
    // Each in a buffer of its own, so each can be handed over alone.
    if (withContents) contents.push(bytes.slice());
    if (status === null && REPORT_STATUS.has(attachment.mimeType)) status = decoder.decode(bytes.subarray(0, limits.reportPartMax));
    else if (returned === null && REPORT_RETURNED.has(attachment.mimeType)) returned = decoder.decode(bytes.subarray(0, limits.reportPartMax));
  });

  const mail: ParsedMail = {
    headers,
    headersDropped: Math.max(0, email.headers.length - limits.headerCountMax),
    subject: email.subject ?? null,
    messageId: email.messageId ?? null,
    inReplyTo: email.inReplyTo ?? null,
    references: email.references ?? null,
    date: email.date ?? null,
    from: mailboxes(email.from),
    replyTo: capped(mailboxes(email.replyTo)),
    to: capped(mailboxes(email.to)),
    cc: capped(mailboxes(email.cc)),
    addressesDropped,
    text: email.text === undefined || email.text.trim() === '' ? null : email.text,
    htmlText,
    htmlCut,
    parts,
    report: { status, returned },
  };
  return withContents ? { ok: true, mail, contents } : { ok: true, mail };
}

if (!isMainThread && parentPort !== null && (workerData as Partial<WorkerInput> | null)?.kind === WORKER_KIND) {
  const input = workerData as WorkerInput;
  const port = parentPort;
  void parseHere(input.raw, input.limits, input.withContents).then(
    (answer) => port.postMessage(answer, answer.ok && answer.contents !== undefined ? answer.contents.map((one) => one.buffer as ArrayBuffer) : []),
    () => port.postMessage({ ok: false, reason: 'mail-unreadable' } satisfies WorkerAnswer),
  );
}
