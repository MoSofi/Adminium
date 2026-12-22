// SPDX-License-Identifier: MIT
/**
 * What a public demo does with a message: every email and text a visitor's
 * work would send is kept for them to read (`demo/pages.ts`), as its recipient
 * would have seen it, and none leaves the server.
 *
 * One file for each message, in the visitor's own folder (`demo/files.ts`), so
 * it goes with their copy and counts towards its size. The newest
 * {@link KEPT_MESSAGES} stay. A message of nobody's is dropped.
 */
import { randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { EmailTransport, OutboundEmail } from '../email/types.js';
import type { SmsAccountView, SmsService } from '../sms/service.js';
import { currentVisitor } from './context.js';
import { demoFolder } from './files.js';

export const KEPT_MESSAGES = 100;
/** A picture inside a mail is kept with it up to this size. */
const PICTURE_MAX_BYTES = 512 * 1024;
const NAME = /^msg_\d{13}_[0-9a-f]{8}\.json$/;

/** Who a demo's mail and texts come from, where the app names nobody itself. Neither can exist. */
export const DEMO_MAIL_FROM = 'Demo <demo@demo.invalid>';
export const DEMO_TEXT_FROM = '+12025550100';

export interface KeptMessage {
  id: string;
  at: number;
  kind: 'email' | 'text';
  from: string;
  to: string;
  subject: string;
  /** Empty for a text. */
  html: string;
  text: string;
  /** What came with it, by name: listed, not kept. */
  files: string[];
}

export interface DemoOutbox {
  /** Newest first. */
  list(): Promise<KeptMessage[]>;
  one(id: string): Promise<KeptMessage | null>;
  /** How many there are, and the id of the newest; no message is opened. */
  latest(): Promise<{ count: number; newest: string | null }>;
  transport: EmailTransport;
  /** `service`, with a sender of the demo's and every text kept. */
  texts(service: SmsService): SmsService;
}

/** The mail's HTML with the pictures that came inside it put where it names them. */
function withPictures(mail: OutboundEmail): string {
  let html = mail.html;
  for (const { cid, content, contentType } of mail.attachments ?? []) {
    if (cid === undefined || content.length > PICTURE_MAX_BYTES) continue;
    html = html.replaceAll(`cid:${cid}`, `data:${contentType ?? 'application/octet-stream'};base64,${content.toString('base64')}`);
  }
  return html;
}

export function createDemoOutbox(dataDir: string, now: () => number = Date.now): DemoOutbox {
  const folder = (): string | null => {
    const who = currentVisitor();
    return who === undefined || who === null ? null : demoFolder(dataDir, who.id);
  };
  /** Newest first. */
  const names = async (dir: string): Promise<string[]> => (await readdir(dir).catch(() => [])).filter((name) => NAME.test(name)).sort().reverse();
  const read = async (dir: string, name: string): Promise<KeptMessage | null> => {
    try {
      return JSON.parse(await readFile(join(dir, name), 'utf8')) as KeptMessage;
    } catch {
      // Dropped since it was listed.
      return null;
    }
  };

  async function keep(message: Omit<KeptMessage, 'id' | 'at'>): Promise<string> {
    const at = now();
    const id = `msg_${String(at).padStart(13, '0')}_${randomBytes(4).toString('hex')}`;
    const dir = folder();
    if (dir === null) return id;
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, `${id}.json`), JSON.stringify({ id, at, ...message } satisfies KeptMessage));
    for (const old of (await names(dir)).slice(KEPT_MESSAGES)) await rm(join(dir, old), { force: true });
    return id;
  }

  return {
    async list() {
      const dir = folder();
      if (dir === null) return [];
      const all = await Promise.all((await names(dir)).map((name) => read(dir, name)));
      return all.filter((message) => message !== null);
    },

    async one(id) {
      const dir = folder();
      return dir === null || !NAME.test(`${id}.json`) ? null : read(dir, `${id}.json`);
    },

    async latest() {
      const dir = folder();
      const all = dir === null ? [] : await names(dir);
      return { count: all.length, newest: all[0]?.slice(0, -'.json'.length) ?? null };
    },

    transport: {
      async send(mail) {
        const files = (mail.attachments ?? []).filter((file) => file.cid === undefined).map((file) => file.filename);
        if (mail.calendar !== undefined) files.push('invite.ics');
        await keep({ kind: 'email', from: mail.from ?? DEMO_MAIL_FROM, to: mail.to, subject: mail.subject, html: withPictures(mail), text: mail.text, files });
      },
    },

    texts(service) {
      return {
        ...service,
        async view(): Promise<SmsAccountView> {
          const stored = await service.view().catch(() => null);
          return {
            provider: 'twilio',
            accountName: null,
            accountHint: '',
            accountType: 'full',
            keyReadable: true,
            sender: { kind: 'number', value: DEMO_TEXT_FROM },
            senderTakesReplies: 'no',
            defaultCountry: stored?.defaultCountry ?? null,
            check: { ok: true, reason: null, at: 0 },
            savedAt: 0,
            timeoutRetry: 'same-key',
          };
        },
        // Never the keys a template was built with.
        credentials: () => Promise.resolve(null),
        async send({ to, body, sender }) {
          const number = String(to);
          const messageId = await keep({ kind: 'text', from: sender?.value ?? DEMO_TEXT_FROM, to: number, subject: '', html: '', text: body, files: [] });
          return { outcome: 'accepted', provider: 'twilio', messageId, status: 'delivered', segments: null, price: null, replayed: false, to: number, account: null };
        },
      };
    },
  };
}
