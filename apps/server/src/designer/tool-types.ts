// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a Designer tool is, and what it is given when it runs.
 *
 * The list of tools is closed: the model can do what these do and nothing
 * else. No shell, no network, no web.
 */
import type { CardAnswer, CardRequest } from './cards.js';
import type { EventLog } from './events.js';
import type { DesignerSession } from './session-store.js';
import type { PolicyReason } from '../trial/policy.js';

/** The person behind a turn. */
export interface Actor {
  id: string | null;
  label: string;
  /** The person's display name, when they gave one: what a skin's AUTHORS.txt says (the label is their e-mail). */
  name?: string;
}

/** What the pipeline and the tools see of a running turn. */
export interface TurnHandle {
  turn: number;
  /** Who started the turn: a card's answer acts as them. */
  by: Actor;
  events: EventLog;
  signal: AbortSignal;
  ask(card: CardRequest): Promise<CardAnswer>;
}

export interface ToolOutcome {
  /** What the model is told. */
  content: string;
  isError?: boolean;
  /** With `isError`: what was asked for is not there, and the answer says where to look. The page draws it plainly, not as a failure. */
  miss?: boolean;
  /** The step's line on the page: "Wrote tables/jobs.json". */
  label: string;
  /** More for the page, never for the model: a check's findings, the first error. */
  detail?: string;
  /** What the page words the line from, in its own language. `until`/`dated`: reads of an outside source are paused until then (Figma's limit). */
  facts?: { count?: number; outcome?: 'added' | 'declined' | 'refused' | 'failed'; look?: string; until?: number; dated?: boolean; /** The server's operator turned this off (`designer/declarative.ts`): the page says so in fixed words. */ operator?: PolicyReason };
  /** What the step is about, when the tool knows better than its input says (a Figma node's name, where the input names its id). */
  subject?: string;
  /** A picture the step read, joined to the turn after the results, named in words first (a part of a Figma frame). */
  picture?: { ref: string; mediaType: string; name: string };
  /**
   * From a step that built or applied the app: a mark of what the server now
   * serves for it (its manifest and its screens). The same mark as the build
   * before means nothing new is served, and no page will open itself again.
   */
  built?: string;
}

export interface ToolContext {
  session: DesignerSession;
  turn: number;
  /** The turn's stop. A tool that waits on something passes it on. */
  signal: AbortSignal;
  /** Show a card and wait for its answer. Rejects when the turn is stopped. */
  ask(card: CardRequest): Promise<CardAnswer>;
  /** The turn itself, for a tool that runs the engine's steps mid-turn. */
  handle: TurnHandle;
}

export interface DesignerTool {
  name: string;
  description: string;
  /** A JSON Schema of type `object`. */
  inputSchema: Record<string, unknown>;
  /** What the step says while it runs: "Writing tables/jobs.json". The turn is there for a name only it can find. */
  running(input: Record<string, unknown>, ctx?: ToolContext): string;
  /** What the step is about, for its line, when the input does not say it in a path or a name. */
  subject?(input: Record<string, unknown>, ctx: ToolContext): string | undefined;
  run(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutcome>;
}

/** The turn was stopped while something waited. */
export class TurnStoppedError extends Error {
  override readonly name = 'TurnStoppedError';
  constructor() {
    super('The turn was stopped.');
  }
}

/** The server's picture sites, as the Designer meets them. */
export interface PictureSites {
  /** Whether a picture on this host, over https, is let through. */
  covers(host: string): boolean;
  /** Null where a person's yes can add a site; otherwise why it cannot, in a sentence for the model. */
  closed(): string | null;
  /** Keep the site (the project's `.env`) and let it through from the next reply. `by` is who said yes. */
  add(host: string, by: { id: string | null; label: string }): void;
}

/** The names of the tools, in the order the model is told them. */
export const DESIGNER_TOOL_NAMES = [
  'list_files',
  'read_file',
  'write_file',
  'edit_file',
  'delete_file',
  'check_app',
  'build_sides',
  'apply_app',
  'run_tests',
  'read_reference',
  'list_add_ons',
  'get_add_on',
  'offer_app',
  'offer_template',
  'name_app',
  'add_side',
  'add_ui_part',
  'set_style',
  'use_font',
  'list_styles',
  'build_on_shape',
  'post_to_ledger',
  'read_attachment',
  'load_rows',
  'add_spots',
  'remove_spots',
  'fill_spot',
  'use_pictures',
  'ask_person',
  'suggest_next',
  'request_package',
  'make_pictures',
  'read_figma',
  'use_html_site',
  'allow_picture_site',
] as const;
