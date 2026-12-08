// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a Designer session says while it works, in order.
 *
 * Every event carries a sequence number that starts at 1 for the session and
 * never repeats. It is written to the session's `events.jsonl` BEFORE it is
 * published: the file is the truth, and the live channel is only the fast
 * way to it. A page that missed an event (a dropped socket, a reload) asks
 * for everything after the last number it saw, and gets it.
 *
 * Text arrives from a model a few characters at a time. It is gathered and
 * sent ten times a second, or sooner when it grows, and always before any
 * other event, so the order on the page is the order it happened in.
 */
import type { DesignerCard } from './cards.js';
import type { Picked } from './picked.js';
import type { SitePrimitive } from '@adminium/site';

import type { PolicyReason } from '../trial/policy.js';

export type TurnOutcome = 'done' | 'stopped' | 'limit' | 'failed' | 'not-applied';
/** `turn-tokens` and `session-tokens` end no turn since D92; a session written before it may still hold them. */
export type LimitKind = 'steps' | 'turn-tokens' | 'session-tokens';
/** A spending mark: passing one warns the person and ends nothing. */
export type SpendMark = 'turn-tokens' | 'session-tokens';

/** What the person selected on a site's canvas: a page, and on it a node (null: the page itself). */
export interface SiteSelected {
  page: string;
  node: string | null;
}

export type DesignerEventBody =
  | { kind: 'turn-started'; text: string; /** What the person attached to the message. */ attachments?: { id: string; label: string; kind: 'image' | 'csv' | 'font' | 'doc' | 'html' | 'css' | 'site'; rows?: number; pages?: number; files?: number }[]; /** The element of the preview the message is about. */ picked?: Picked; /** What on a site's canvas the message is about. */ selected?: SiteSelected }
  | { kind: 'text'; delta: string }
  | {
      kind: 'step';
      id: string;
      tool: string;
      /** The step's line in English, for logs and a page that does not know the tool. The page words it from the facts below. */
      label: string;
      state: 'running' | 'done' | 'failed';
      ms?: number;
      detail?: string;
      /** The file or name the step is about. */
      subject?: string;
      /** A count the line names: a check's errors, the screens built. */
      count?: number;
      /** What came of a package asked for. */
      outcome?: 'added' | 'declined' | 'refused' | 'failed';
      /** The look a step changed to. */
      look?: string;
      /** How a failed step ended: stopped by the person, an error in the tool, or a miss (a file or reference that is not there, which the model is told how to find). */
      ended?: 'stopped' | 'error' | 'miss';
      /** A read of Figma that did not happen: the person's reads are paused until then (epoch ms), dated when Figma said when. */
      until?: number;
      dated?: boolean;
      /** The server's operator turned this tool or this file off: why, as `trial/policy.ts` names it. */
      operator?: PolicyReason;
    }
  | { kind: 'usage'; step: number; tokensIn: number; tokensOut: number; estimated: boolean; turnTokens: number }
  | { kind: 'spend'; which: SpendMark; mark: number; used: number }
  | { kind: 'card'; card: DesignerCard }
  | { kind: 'card-answered'; id: string; value: unknown }
  | { kind: 'check'; ok: boolean; findings: { file: string; path: string; message: string; level: string }[] }
  | { kind: 'build'; ok: boolean; problems: string[] }
  | { kind: 'apply'; ok: boolean; state: string; stage?: string; message?: string }
  | { kind: 'version'; n: number; name: string }
  /** The look was changed from the page ("Change the look"), with no model behind it. */
  | { kind: 'look'; direction: string }
  /** The style was changed from the page ("Change the style"), with no model behind it. `fonts`: families it names that the project does not carry yet; they are asked for when the next message is sent. */
  | { kind: 'style'; skill: string; title: string; fonts?: string[] }
  | { kind: 'limit'; which: LimitKind; value: number }
  | { kind: 'stopped' }
  /**
   * A turn failed. `provider` and `status` are a model call's; a failure with a `status` and no `provider` was on a
   * connection the operator set, where the provider is not named (see {@link withoutProviderName}).
   */
  | { kind: 'error'; code: string; message: string; provider?: string; status?: number }
  | { kind: 'turn-finished'; outcome: TurnOutcome }
  /** The Designer looked at the page it built, and what it saw went to the model: which side, and the page's own path. */
  | { kind: 'sight'; side: 'staff' | 'customer'; path: string }
  /** The app's folder is being written with no turn behind it (a hand save, a style change, going back), and then no longer. */
  | { kind: 'hold'; what: HoldKind }
  | { kind: 'released'; what: HoldKind }
  /** Pictures put in their spots from the picture dialog, with no turn: their names, and the version they were saved as. */
  | { kind: 'pictures'; names: string[]; version: { n: number; name: string } | null }
  /** The pictures' Undo: the app's files are as they were in this version again. */
  | { kind: 'pictures-undone'; to: number }
  /**
   * The server's word on the app's pictures as a turn ends: the spots it added are placeholders (the person chose
   * nothing yet), or some are still empty. Said in the page's language, from the counts.
   */
  | { kind: 'pictures-note'; note: 'placeholders' | 'still-empty'; count: number }
  /** A make of pictures with AI, as it goes: the job's whole state, each line's, and what is left today. */
  | { kind: 'picture-make'; job: import('./picture-job-view.js').JobView }
  /**
   * The fixed card a turn on the operator's AI ends with, never the model's words: `scope`, the request needs
   * customer-facing screens, which that connection does not build; `used-up`, the AI included with the instance is
   * spent. The page words it, with "Add an AI key" and (where the operator set one) "Upgrade".
   */
  | { kind: 'operator-ai'; card: 'scope' | 'used-up' }
  /**
   * What the person can do next, as the buttons under the turn's reply (`next-steps.ts`): the last one of a turn
   * stands, and an empty one takes the buttons away.
   */
  | { kind: 'next-steps'; steps: NextStep[] }
  /**
   * A site's working copy changed (`site/save.ts`): the primitives as applied, marks included, and what undoes them,
   * so a canvas replays them and keeps them on that writer's undo stack. `rev` is the document's revision after them.
   * `ai`: the Designer's tools wrote them, in a turn; set by the server from the writer, never by what it was sent.
   * Without it, `by: 'person'`: the person's own canvas, with the version that burst was saved as.
   */
  | { kind: 'site-ops'; rev: number; ops: SitePrimitive[]; inverse: SitePrimitive[]; ai?: true; version?: { n: number; name: string } }
  /** A site's working copy at revision `rev` became what visitors get (Publish, `by: 'person'`). */
  | { kind: 'site-published'; rev: number };

/**
 * A button under a reply, as `next-steps.ts` lets it stand: a request the person sends with a press; an add-on by the
 * server's own name; a table the person fills, with its page in the dashboard.
 */
export type NextStep =
  | { kind: 'ask'; text: string }
  | { kind: 'add-on'; key: string; name: string; /** What it would do for this app, in the model's words: said beside the button, and sent with the press. */ text: string; /** Installed here already: the press only builds on it. */ installed: boolean }
  | { kind: 'rows'; table: string; /** The table as the person reads it ("Products"). */ name: string; /** The dashboard page that lists it, as the dashboard addresses it: `/p/<page>`. */ path: string };

/** What writes the app's folder outside a turn: a hand save, a style change, going back, a copy of a published app, pictures from the dialog, a site's canvas. */
export type HoldKind = 'save' | 'style' | 'restore' | 'start' | 'pictures' | 'site';

/**
 * `turn` is the turn an event belongs to. An event with `by: 'person'` belongs to none: a person did it from the page
 * (a save, a style change, going back), and `turn` is then only the number of the session's last turn, 0 before the first.
 */
export type DesignerEvent = DesignerEventBody & { seq: number; turn: number; at: number; by?: 'person' };

/**
 * A model call's failure words without the provider's name they open with (`ollama: HTTP 402 — …` → `HTTP 402 — …`),
 * for a failure on a connection the operator set. The words after the name stay: what they say is the service's own.
 */
export function withoutProviderName(message: string, provider: string): string {
  return message.startsWith(`${provider}: `) ? message.slice(provider.length + 2) : message;
}

export interface EventLog {
  /** `by: 'person'` marks an event of no turn: what a person did from the page. */
  emit(turn: number, body: DesignerEventBody, opts?: { by: 'person' }): DesignerEvent;
  /** A piece of the model's text: gathered, and sent soon. */
  text(turn: number, delta: string): void;
  /** Send any gathered text now. */
  flush(): void;
}

/** How often gathered text is sent, and how much is gathered before it is sent anyway. */
export const TEXT_FLUSH_MS = 100;
export const TEXT_FLUSH_CHARS = 400;

export function createEventLog(opts: {
  /** The next number to use is one more than this. */
  lastSeq: number;
  append: (event: DesignerEvent) => void;
  publish: (event: DesignerEvent) => void;
  now?: () => number;
}): EventLog {
  const now = opts.now ?? Date.now;
  let seq = opts.lastSeq;
  let pending: { turn: number; text: string } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function write(turn: number, body: DesignerEventBody, by?: 'person'): DesignerEvent {
    seq += 1;
    const event = { ...body, seq, turn, at: now(), ...(by === undefined ? {} : { by }) } as DesignerEvent;
    opts.append(event);
    opts.publish(event);
    return event;
  }

  function flush(): void {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (pending === null || pending.text.length === 0) {
      pending = null;
      return;
    }
    const { turn, text } = pending;
    pending = null;
    write(turn, { kind: 'text', delta: text });
  }

  return {
    emit(turn, body, opts) {
      flush();
      return write(turn, body, opts?.by);
    },
    text(turn, delta) {
      if (delta.length === 0) return;
      if (pending !== null && pending.turn !== turn) flush();
      pending = { turn, text: (pending?.text ?? '') + delta };
      if (pending.text.length >= TEXT_FLUSH_CHARS) {
        flush();
        return;
      }
      timer ??= setTimeout(flush, TEXT_FLUSH_MS);
    },
    flush,
  };
}

/** A session's log as a person's own action writes to it: every event is marked as belonging to no turn. */
export function personLog(log: EventLog): EventLog {
  return { emit: (turn, body) => log.emit(turn, body, { by: 'person' }), text: (turn, delta) => log.text(turn, delta), flush: () => log.flush() };
}
