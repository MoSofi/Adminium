// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A Designer session, kept as files in the project folder.
 *
 *   .adminium/designer/sessions/<id>/session.json      what the session is
 *   .adminium/designer/sessions/<id>/transcript.jsonl  every message, one per line
 *   .adminium/designer/sessions/<id>/events.jsonl      every event, in order
 *
 * Files, not meta rows: a session belongs to one app in one folder, and goes
 * with the folder. Each message and event is appended as it happens, so a
 * server that stops loses nothing but the turn that was running. Nothing
 * here ever holds a key: the transcript is messages, not requests.
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

import type { RunEffort, RunMessage } from '@adminium/llm';

import { NotFoundError } from '../errors.js';
import type { DesignerEvent } from './events.js';

/** Where the Designer keeps what it keeps, under the project folder. */
export const DESIGNER_DIR = join('.adminium', 'designer');

/** What a person can ask the Designer to build for. `mobile` is a phone app for customers (the app's phone side). */
export const DESIGNER_TARGETS = ['auto', 'dashboard', 'web', 'mobile'] as const;
export type DesignerTarget = (typeof DESIGNER_TARGETS)[number];

/**
 * What a skin session makes (`kind: 'skin'`): a skin for one install of a marketplace app this server runs, as data in
 * `skins/<folder>/` of the project. The app is never written; its served `skin-contract.json` is what the skin is
 * held to.
 */
export interface SkinSessionTarget {
  /** The skin's folder: `skins/<folder>/`. */
  folder: string;
  /** The app the skin is for (the session's `appKey` too). */
  app: string;
  /** The contract version the skin was started against: `skin.json`'s `of.contract`. */
  contract: string;
  /** The install whose shop the preview wears it on: its address; null on a server with one install. */
  address: string | null;
  /** What the skin was started from: a blank, or a copy . */
  from: { kind: 'blank' } | BuiltInLookFrom | { kind: 'installed'; key: string; version: string } | { kind: 'catalog'; key: string; version: string } | { kind: 'own'; key: string; version: string };
}

/**
 * A skin started as a copy of one of the app's built-in looks: a blank until the person's preview has read the look
 * off the shop wearing it (`designer/skin/copy-look.ts`), then the copy, with what it could not take.
 */
export type BuiltInLookFrom = {
  kind: 'built-in';
  /** The look's id, one of the contract's `looks`. */
  look: string;
  /** Its name and who made it, as the contract says. */
  name?: string;
  author?: string;
  /** Whether the copy was written; until then the preview wears the look itself. */
  copied?: boolean;
  /** What the copy could not take, in plain words. */
  losses?: string[];
};

/**
 * What a site session edits (`kind: 'site'`): an app of the project whose customer side is a site document,
 * `apps/<appKey>/site/` (`designer/site/session.ts`).
 */
export interface SiteSessionTarget {
  /** The site's app (the session's `appKey` too). */
  appKey: string;
  /**
   * A remix of a site template (`templates/remix.ts`): `asking` while the Remix card waits for the person's answer
   * (nothing is written yet, and `appKey` is the key it suggests), `done` once the remix is written.
   */
  remix?: SiteRemix;
}

/** The template a site session remixes, and whether the person has said yes yet. */
export interface SiteRemix {
  state: 'asking' | 'done';
  /** The catalog template, by key and version. */
  key: string;
  version: string;
}

export interface DesignerSession {
  id: string;
  /**
   * What the session makes: an app (absent, the first kind there was), a skin or a site. A skin session has its own
   * prompt and tools, and writes only its skin's folder; a site session is an app session that writes only through
   * typed tools. An app session pays nothing for either.
   */
  kind?: 'skin' | 'site';
  /** A skin session's skin. */
  skin?: SkinSessionTarget;
  /** A site session's site. */
  site?: SiteSessionTarget;
  /** The app this session builds: `apps/<appKey>/`. A skin session's app: the marketplace app the skin is for. */
  appKey: string;
  title: string;
  target: DesignerTarget;
  /** The model connection and model a turn calls. */
  connectionId: string;
  model: string;
  /** How hard the model is asked to work, when the person chose; absent at the model's own default. */
  effort?: RunEffort | undefined;
  createdAt: number;
  updatedAt: number;
  /** How many turns were started. */
  turns: number;
  /** The newest version, or null before the first. */
  version: number | null;
  /** Whether this session made the app's folder (then "put the files back" in its first turn empties it). */
  createdApp: boolean;
  /** A person gave the session its title: it no longer follows the app's name. */
  titled?: boolean;
  /** The Designer gave the app its name (and its key was made from it): asked once, before anything is written. */
  named?: boolean;
  /** The style the person picked when they started, a design skill's key; absent when they left it to the Designer. */
  style?: string;
  /** Tokens spent across the session, for its ceiling. */
  tokens: { in: number; out: number };
  /**
   * The files a person saved by hand since the Designer last finished a turn, project-relative: its next turn is told
   * of them, and reads each again before it writes it. Absent in a session kept before hand saves.
   */
  handEdits?: string[];
}

/** A session id: `ds_` and 24 characters that sort by time. */
const SESSION_ID = /^ds_[0-9a-z]{24}$/;

export function newSessionId(now: number = Date.now()): string {
  return `ds_${now.toString(36).padStart(10, '0')}${randomBytes(7).toString('hex')}`;
}

export interface SessionStore {
  list(): DesignerSession[];
  create(input: Omit<DesignerSession, 'id' | 'createdAt' | 'updatedAt' | 'turns' | 'version' | 'tokens'>): DesignerSession;
  /** The session, or a 404 for an id that is not one or not there. */
  read(id: string): DesignerSession;
  update(id: string, patch: Partial<Omit<DesignerSession, 'id' | 'createdAt'>>): DesignerSession;
  appendMessage(id: string, turn: number, message: RunMessage): void;
  /** Every message, in order, with the turn each belongs to. */
  messages(id: string): { turn: number; message: RunMessage }[];
  appendEvent(id: string, event: DesignerEvent): void;
  /** Events after `after`, at most `limit`. */
  eventsSince(id: string, after: number, limit: number): { events: DesignerEvent[]; more: boolean };
  /** The newest event's sequence number, or 0. */
  lastSeq(id: string): number;
  /** Take a session away, its files with it: only one nothing was ever written for (a remix the person said no to). */
  remove(id: string): void;
}

/** Each line of a JSON-lines file, skipping one a crash cut short. */
function readLines<T>(file: string): T[] {
  if (!existsSync(file)) return [];
  const out: T[] = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (line.trim() === '') continue;
    try {
      out.push(JSON.parse(line) as T);
    } catch {
      // A line half-written when the process stopped: the rest is still good.
    }
  }
  return out;
}

/**
 * Names an older server wrote that are called otherwise now. A session written before holds them in its transcript and
 * its events; they are read as today's names, and the files are never rewritten.
 */
const RENAMED_TOOLS: Readonly<Record<string, string>> = { use_site: 'use_html_site' };
const RENAMED_CARDS: Readonly<Record<string, string>> = { 'template-plan': 'html-plan' };

/** A message as it reads today: a tool call by an old name is a call by the new one. */
export function messageOfNow(entry: { turn: number; message: RunMessage }): { turn: number; message: RunMessage } {
  const { message } = entry;
  if (!message.content.some((block) => block.type === 'tool_call' && RENAMED_TOOLS[block.name] !== undefined)) return entry;
  const content = message.content.map((block) => (block.type === 'tool_call' && RENAMED_TOOLS[block.name] !== undefined ? { ...block, name: RENAMED_TOOLS[block.name] as string } : block));
  return { turn: entry.turn, message: { ...message, content } as RunMessage };
}

/** An event as it reads today: a step of a renamed tool, a card of a renamed type and its answer, by the new names. */
export function eventOfNow(event: DesignerEvent): DesignerEvent {
  if (event.kind === 'step') {
    const tool = RENAMED_TOOLS[event.tool];
    return tool === undefined ? event : { ...event, tool };
  }
  if (event.kind === 'card') {
    const type = RENAMED_CARDS[event.card.type];
    return type === undefined ? event : ({ ...event, card: { ...event.card, type } } as DesignerEvent);
  }
  if (event.kind === 'card-answered' && typeof event.value === 'object' && event.value !== null) {
    const said = (event.value as { type?: unknown }).type;
    const type = typeof said === 'string' ? RENAMED_CARDS[said] : undefined;
    return type === undefined ? event : { ...event, value: { ...event.value, type } };
  }
  return event;
}

export function createSessionStore(root: string, opts: { now?: () => number } = {}): SessionStore {
  const now = opts.now ?? Date.now;
  const sessionsDir = join(root, DESIGNER_DIR, 'sessions');
  const dirOf = (id: string): string => {
    if (!SESSION_ID.test(id)) throw new NotFoundError('There is no such Designer session.', { sessionId: id });
    return join(sessionsDir, id);
  };
  const fileOf = (id: string): string => join(dirOf(id), 'session.json');
  /** Last sequence numbers already read, so appending stays cheap. */
  const seqs = new Map<string, number>();

  function write(session: DesignerSession): void {
    const file = fileOf(session.id);
    const temp = `${file}.tmp`;
    writeFileSync(temp, `${JSON.stringify(session, null, 2)}\n`, { mode: 0o600 });
    renameSync(temp, file);
  }

  function read(id: string): DesignerSession {
    const file = fileOf(id);
    if (!existsSync(file)) throw new NotFoundError('There is no such Designer session.', { sessionId: id });
    return JSON.parse(readFileSync(file, 'utf8')) as DesignerSession;
  }

  return {
    list() {
      if (!existsSync(sessionsDir)) return [];
      return readdirSync(sessionsDir)
        .filter((name) => SESSION_ID.test(name) && existsSync(join(sessionsDir, name, 'session.json')))
        .map((name) => read(name))
        .sort((a, b) => b.updatedAt - a.updatedAt);
    },
    create(input) {
      const at = now();
      const session: DesignerSession = { ...input, id: newSessionId(at), createdAt: at, updatedAt: at, turns: 0, version: null, tokens: { in: 0, out: 0 } };
      mkdirSync(dirOf(session.id), { recursive: true, mode: 0o700 });
      write(session);
      return session;
    },
    read,
    update(id, patch) {
      const next = { ...read(id), ...patch, updatedAt: now() };
      write(next);
      return next;
    },
    appendMessage(id, turn, message) {
      appendFileSync(join(dirOf(id), 'transcript.jsonl'), `${JSON.stringify({ turn, message })}\n`, { mode: 0o600 });
    },
    messages(id) {
      return readLines<{ turn: number; message: RunMessage }>(join(dirOf(id), 'transcript.jsonl')).map(messageOfNow);
    },
    appendEvent(id, event) {
      appendFileSync(join(dirOf(id), 'events.jsonl'), `${JSON.stringify(event)}\n`, { mode: 0o600 });
      seqs.set(id, event.seq);
    },
    eventsSince(id, after, limit) {
      const all = readLines<DesignerEvent>(join(dirOf(id), 'events.jsonl'))
        .filter((event) => event.seq > after)
        .map(eventOfNow);
      return { events: all.slice(0, limit), more: all.length > limit };
    },
    lastSeq(id) {
      const known = seqs.get(id);
      if (known !== undefined) return known;
      const events = readLines<DesignerEvent>(join(dirOf(id), 'events.jsonl'));
      const last = events.reduce((max, event) => Math.max(max, event.seq), 0);
      seqs.set(id, last);
      return last;
    },
    remove(id) {
      const dir = dirOf(id);
      seqs.delete(id);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
