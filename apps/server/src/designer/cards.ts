// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Something the Designer needs a person to decide before it goes on.
 *
 * A card pauses the turn; it does not end it. The tool that raised it waits
 * for the answer, and Stop ends the wait. A data-loss card is the stored
 * removal question of a folder app (it is answered the same way Studio
 * answers it); the Designer only shows it where the person is looking.
 */
import type { NeedItem } from './needs.js';
import { planAnswerFor, type HtmlPlanAnswer, type HtmlPlanRequest } from './html-import/plan.js';

/** A change to who may do what, as the "Check this before it goes live" card words it. */
/**
 * What a role could newly do, for the card to say: each table with the actions on it (as the grant names them: read,
 * read_pii, create, update, delete…), how many pages open to it, whether what its changes may write was changed,
 * a few other grants as they are written, and how many more there are.
 */
export interface RoleRights {
  tables: { table: string; actions: string[] }[];
  pages: number;
  limits: boolean;
  other: string[];
  more: number;
}

export type ChangeView =
  | { kind: 'access'; verb: 'read' | 'add' | 'change' | 'read-columns' | 'write-columns' | 'read-all' | 'no-check' | 'hidden-rows'; table: string; columns?: string[] }
  | { kind: 'role'; role: string; isNew: boolean; rights?: RoleRights }
  | { kind: 'call'; screen: string };

/** A skin on the card: every word the server's. */
export interface OfferedSkin {
  key: string;
  version: string;
  name: string;
  author: string;
  /** Installed here (can be previewed and started from), or the catalog's (installed from Studio first). */
  source: 'installed' | 'catalog';
  line?: string;
  own?: true;
}

export type DesignerCard =
  | {
      id: string;
      /**
       * Everything a step needs from outside the project, on one card: npm
       * packages, fonts, sites pictures are shown from. Each has a checkbox.
       * What each thing is, the page says in its own words from the item's
       * kind and role; a model's reason rides along as data.
       */
      type: 'needs';
      items: NeedItem[];
      /**
       * Asked once per app, in its own section under the ticks, while the app has made no choice: what a design does
       * with the page's pictures. `preselect` is what the card starts on (placeholders, unless the person said otherwise).
       */
      pictures?: { preselect: 'placeholders' | 'choose' };
    }
  | {
      id: string;
      /**
       * Free pictures the Designer found, to tick the ones to use. A picture
       * is named by an id of this server's; its small copy is served by this
       * server (`shelf` and the id), so the page calls no other site. The
       * maker's name and the licence are the source's words, cut and cleaned.
       */
      type: 'pictures';
      shelf: string;
      /** A site some of these pictures are shown from, never copied: a tick lets the app's pages load pictures from it. */
      site?: string;
      groups: { id: string; label: string; shape: 'wide' | 'tall' | 'square'; pictures: { id: string; title: string; creator: string; licence: string; source: string }[] }[];
    }
  | {
      id: string;
      type: 'question';
      question: string;
      choices: string[];
      /** The look of the app's screens: the choices are directions (and `surprise`), which the page words in the person's language and shows a swatch for. */
      look?: true;
      /** The style of the app's screens: the choices are styles' keys (and `surprise`), drawn with their previews. `more` are the rest, behind "Show all". */
      style?: { key: string; title: string; description: string; swatch?: { bg: string; text: string; accent: string }; origin: 'built-in' | 'project' }[];
      more?: string[];
    }
  | {
      id: string;
      type: 'package';
      name: string;
      version: string;
      why: string;
      /** More packages asked for on the same card, and added with the same yes. */
      also?: { name: string; version: string }[];
    }
  | {
      id: string;
      /** An add-on the app needs and this server does not have. Every word of it is the server's, from its own store or the list adminium.dev gave. */
      type: 'add-on';
      key: string;
      name: string;
      /** Null while the list is off: what it holds is not known yet. */
      version: string | null;
      line: string;
      /** The list of adminium.dev is off here: a yes switches it on (which asks adminium.dev for the list), then gets the add-on. */
      listOff?: true;
      /** Already in this server's store: a yes installs it and nothing is fetched. */
      here?: true;
      /** The tables it adds to the database, by its own manifest. Absent while only the list names it. */
      tables?: number;
    }
  | {
      id: string;
      /**
       * A published app that already does what the person asked for, offered before anything is named or written. Every
       * word of it is the server's, from the list adminium.dev gave: the model gave a key. A yes builds nothing here: the
       * page takes the person to the Apps page, where the app is installed as any app is.
       */
      type: 'app';
      key: string;
      name: string;
      version: string;
      line: string;
      /** This server may also copy the app into the project to be changed ("Start with an app"): absent where an app's own build is off. */
      copy?: true;
    }
  | {
      id: string;
      /**
       * A site template the list publishes, offered before an app is named or written (`offer-template.ts`). Every word
       * is the server's, from the list: the model gave a key. A yes writes nothing here: the page starts a remix of it,
       * whose own card says what it does before anything is written.
       */
      type: 'template';
      key: string;
      version: string;
      name: string;
      author: string;
      line: string;
    }
  | {
      id: string;
      /**
       * Skins that already fit the shop, offered before a new look is made. Every word is the server's: the
       * model asked with no key. A pick installs nothing here: the page takes the person to Studio › Add-ons › Skins, or
       * opens a skin session copying an installed one.
       */
      type: 'skins';
      app: string;
      skins: OfferedSkin[];
    }
  | {
      id: string;
      /** Rows of a CSV the person attached, into a table of the app. Every word is the server's: the file's label, the table, the counts. */
      type: 'rows';
      attachment: string;
      file: string;
      table: string;
      rows: number;
      /** Rows the check already refuses; they are left out. */
      left: number;
      reasons: string[];
      mapping: { from: string; to: string }[];
    }
  | {
      id: string;
      /**
       * The spots a design made, waiting for their pictures: shown as a turn ends when the person chose to pick
       * pictures after each design. It waits for no answer (the turn is over): the picture dialog's Apply is its answer.
       */
      type: 'spots';
      spots: { id: string; label: string; shape: 'wide' | 'tall' | 'square' }[];
      /** A table's sample rows that wait for a picture too: the table as the person reads it, and how many. */
      rows?: { table: string; count: number };
    }
  | {
      id: string;
      /** A turn took a picture the person placed off the screen it was on: keep it there, or let it go. Every word is the server's. */
      type: 'keep-spot';
      spot: string;
      label: string;
      screen: string;
    }
  | {
      id: string;
      /**
       * In a session that holds words from outside (an HTML site, a Figma frame): what the app would
       * let strangers do, or its pages reach, that the person did not approve. Every word is the server's.
       */
      type: 'access-change';
      changes: ChangeView[];
      /** How many more changes the same answer is for, past those listed. */
      more?: number;
      /** The person approved a template plan: what is asked is what was not on it. */
      planned: boolean;
    }
  | {
      id: string;
      /**
       * A site's change that shows more to anyone (`site/tools.ts`, `set_access_entry`): a table opened to the site, more
       * of its columns, or rows its filters no longer keep back. Every word is the server's: the table and its columns
       * by their refs, with the labels the app gives them. Asked whatever the model was told; no is the safe answer.
       */
      type: 'site-reach';
      table: { ref: string; label: string };
      /** The columns anyone would newly see: all the entry shows when it opens the table. */
      columns: { ref: string; label: string }[];
      /** The table was shown to nobody before. */
      opens: boolean;
      /** Rows that were kept back may be shown. */
      rows: boolean;
    }
  /** The plan for building from an HTML site, asked before anything is written (see `html-import/plan.ts`). */
  | ({ id: string } & HtmlPlanRequest)
  | {
      id: string;
      type: 'removal';
      appKey: string;
      changes: { kind: 'table' | 'column' | 'narrow'; table: string; tableName: string; column?: string; rows: number; detail?: string }[];
    };

/** A card before it has an id: what a tool asks with. */
export type CardRequest = DesignerCard extends infer Card ? (Card extends DesignerCard ? Omit<Card, 'id'> : never) : never;

/** What each kind of card is answered with. */
export type CardAnswer =
  | { type: 'question'; text: string }
  | { type: 'package'; accept: boolean }
  /** The ids of the items ticked; none is "do without all of it". With the pictures section, what the person chose there. */
  | { type: 'needs'; accept: string[]; pictures?: 'placeholders' | 'choose' }
  /** The ids of the pictures ticked. */
  | { type: 'pictures'; accept: string[] }
  | { type: 'add-on'; accept: boolean }
  /** Yes: the published app, in place of one built here. */
  | { type: 'app'; accept: boolean }
  /** Yes: a remix of the site template, in place of an app built here. */
  | { type: 'template'; accept: boolean }
  | { type: 'rows'; accept: boolean }
  /** A skin the person took ("use": in Studio; "start": a skin session copying it), or null: make a new one. */
  | { type: 'skins'; pick: { key: string; action: 'use' | 'start' } | null }
  /** Yes: keep the picture on its screen. */
  | { type: 'keep-spot'; accept: boolean }
  | { type: 'access-change'; accept: boolean }
  /** Yes: the site shows it to anyone. */
  | { type: 'site-reach'; accept: boolean }
  | HtmlPlanAnswer
  | { type: 'removal'; accept: boolean };

/** A card's answer, checked against the card it is for; null when it does not fit. */
export function answerFor(card: DesignerCard, value: unknown): CardAnswer | null {
  const given = (value ?? {}) as Record<string, unknown>;
  if (card.type === 'question') {
    const text = typeof given['text'] === 'string' ? given['text'].trim() : '';
    return text.length > 0 && text.length <= 4000 ? { type: 'question', text } : null;
  }
  if (card.type === 'needs') {
    if (!Array.isArray(given['accept'])) return null;
    // Only what the card offered: an id it does not have is nobody's yes.
    const offered = new Set(card.items.map((item) => item.id));
    const accept = [...new Set(given['accept'].filter((id): id is string => typeof id === 'string' && offered.has(id)))];
    // The pictures choice only on a card that asked it; one that is not a choice there is the card's own start.
    if (card.pictures === undefined) return { type: 'needs', accept };
    return { type: 'needs', accept, pictures: given['pictures'] === 'choose' || given['pictures'] === 'placeholders' ? given['pictures'] : card.pictures.preselect };
  }
  if (card.type === 'pictures') {
    if (!Array.isArray(given['accept'])) return null;
    const offered = new Set(card.groups.flatMap((group) => group.pictures.map((picture) => picture.id)));
    return { type: 'pictures', accept: [...new Set(given['accept'].filter((id): id is string => typeof id === 'string' && offered.has(id)))] };
  }
  // The spots card is answered by an Apply of the picture dialog, never on the card.
  if (card.type === 'spots') return null;
  if (card.type === 'html-plan') return planAnswerFor(card, value);
  if (card.type === 'skins') {
    const pick = given['pick'] as { key?: unknown; action?: unknown } | null | undefined;
    if (pick === null || pick === undefined) return { type: 'skins', pick: null };
    // Only a skin the card offered; "start" only from one installed here.
    const offered = card.skins.find((skin) => skin.key === pick.key);
    if (offered === undefined || (pick.action !== 'use' && pick.action !== 'start') || (pick.action === 'start' && offered.source !== 'installed')) return null;
    return { type: 'skins', pick: { key: offered.key, action: pick.action } };
  }
  return typeof given['accept'] === 'boolean' ? { type: card.type, accept: given['accept'] } : null;
}

/**
 * "No" to a card, as a run nobody watches gives it (the start prompt's): every yes left unsaid. Null for a card that
 * waits for no answer.
 */
export function noAnswer(card: DesignerCard): CardAnswer | null {
  switch (card.type) {
    case 'question':
      return { type: 'question', text: 'No.' };
    case 'needs':
      return card.pictures === undefined ? { type: 'needs', accept: [] } : { type: 'needs', accept: [], pictures: 'placeholders' };
    case 'pictures':
      return { type: 'pictures', accept: [] };
    case 'spots':
      return null;
    case 'html-plan':
      return planAnswerFor(card, {});
    case 'skins':
      return { type: 'skins', pick: null };
    default:
      return { type: card.type, accept: false };
  }
}
