// SPDX-License-Identifier: MIT
/**
 * A SITE DOCUMENT: the pages a visitor sees, as data.
 *
 * One grammar, version 2 of the page vocabulary (version 1 is the Landing
 * pages' block list, which `convert-v1.ts` turns into this one). Four
 * PROFILES read the same grammar, each allowing a part of it
 * (`profiles.ts`): a whole `site`, one `landing` page of the Pages add-on,
 * one `served` page an app draws in its shop, and one page a `skin` carries.
 *
 *     { v: 2, rev, name, defaultLanguage, languages, home, notFound?,
 *       header?, footer?, icon?, logo?, pages[], theme?, words,
 *       templateWords? }
 *
 * - A PAGE is `{ id, address, title, description, picture?, language?,
 *   hideHeader?, hideFooter?, sections[] }`.
 * - A SECTION is a tree of ELEMENTS: containers (`stack`, `grid`,
 *   `disclosure`), content (`text`, `picture`, `button`, `link`, `icon`,
 *   `divider`, `spacer`, `quote`, `nav`), data (`rows`, `row`, `groups`,
 *   `board`, and `field` inside them), a `form`, and a `part` (one of the
 *   code parts only Adminium writes).
 * - Every TEXT is a word key: the words themselves live in
 *   `words[language][key]`, so one tree serves every language. A word is a
 *   plain string, or runs of text with `strong`, `em` and typed links.
 * - Every LINK is typed (`links.ts`), never a loose address; every PICTURE is
 *   a reference the profile names (a picture spot, a file id, an address on
 *   this site, a package file), never a `data:` URL.
 * - Every node carries an `id` (unique in the document), and may carry a
 *   `name` (what Layers shows), `ai: true` (written by an assistant and not
 *   yet looked at), `origin: "template"` (came with a template and not yet
 *   edited), a `motion`, and a `style` with `tablet` and `phone` overrides.
 *
 * Nothing here is HTML, CSS or script: every value has a typed shape, and
 * the renderer draws text as text.
 *
 * Pure: no I/O, no dependencies.
 */

/** The grammar's major version. Only a change of structure moves it; new kinds arrive under the lenient read. */
export const SITE_VOCABULARY_VERSION = 2;

/** The caps a document is held to. They hold the worst valid version-1 page once converted. */
export const SITE_CAPS = {
  /** Pages in one site. */
  pages: 40,
  /** Nodes in one page (its sections and every element under them). */
  nodesPerPage: 4000,
  /** Nodes in the site-wide header or footer. */
  nodesPerChrome: 400,
  /** How deep a tree goes, a section being depth 1. */
  depth: 8,
  /** Children of one container. */
  children: 200,
  /** Languages one site carries. */
  languages: 16,
  /** Word keys in one language. */
  wordsPerLanguage: 8000,
  /** Runs in one rich word. */
  runs: 200,
  /** Fields of one form. */
  formFields: 24,
  /** Settings of one code part. */
  partSettings: 24,
  /** Faces in a theme. */
  faces: 8,
} as const;

/** The longest a word may be, by what it is used for (the Landing editor's limits, kept). */
export const SITE_TEXT_MAX = {
  /** A site's name, a page's title. */
  title: 70,
  /** A page's description: a shared link's line. */
  description: 200,
  /** A heading, a name, a person. */
  heading: 120,
  /** A disclosure's summary: a question. */
  question: 200,
  /** A quote, a list item. */
  short: 600,
  /** A paragraph. */
  long: 5000,
  /** A button's or a link's words, a form field's label. */
  label: 60,
  /** A picture's description, read aloud. */
  alt: 300,
  /** An address a link goes to. */
  href: 2048,
} as const;
export type SiteTextUse = keyof typeof SITE_TEXT_MAX;

/** The element kinds, grouped as the canvas's insert menu lists them. */
export const SITE_CONTAINER_KINDS = ['stack', 'grid', 'disclosure'] as const;
export const SITE_CONTENT_KINDS = ['text', 'picture', 'button', 'link', 'icon', 'divider', 'spacer', 'quote', 'nav'] as const;
export const SITE_DATA_KINDS = ['rows', 'row', 'groups', 'board'] as const;
export const SITE_ELEMENT_KINDS = [...SITE_CONTAINER_KINDS, ...SITE_CONTENT_KINDS, ...SITE_DATA_KINDS, 'field', 'form', 'part'] as const;
export type SiteElementKind = (typeof SITE_ELEMENT_KINDS)[number];

/** The icons an element may show: a closed list, drawn by the host. The Landing pages' twenty, then the site's own. */
export const SITE_ICONS = [
  'check',
  'star',
  'heart',
  'shield-check',
  'clock',
  'calendar',
  'map-pin',
  'phone',
  'mail',
  'truck',
  'leaf',
  'sparkles',
  'zap',
  'wind',
  'volume-x',
  'move',
  'users',
  'wrench',
  'thumbs-up',
  'lock',
  'arrow-right',
  'arrow-left',
  'chevron-right',
  'menu',
  'search',
  'shopping-bag',
  'utensils',
  'coffee',
  'scissors',
  'camera',
  'music',
  'gift',
  'home',
  'info',
] as const;
export type SiteIcon = (typeof SITE_ICONS)[number];

/** The code parts only Adminium writes (placed by name with typed settings; `parts.ts` holds each one's settings). */
export const SITE_PART_NAMES = ['opening-hours', 'price-list', 'where-we-are', 'booking-request'] as const;
export type SitePartName = (typeof SITE_PART_NAMES)[number];

/** The sizes of a spacer. */
export const SITE_SPACER_SIZES = ['s', 'm', 'l', 'xl'] as const;

/** What a text element is. */
export const SITE_TEXT_AS = ['heading', 'paragraph', 'list'] as const;

/** How a field shows its column's value. */
export const SITE_FIELD_AS = ['text', 'number', 'money', 'date', 'picture'] as const;

/** What a form field asks for. */
export const SITE_FORM_FIELD_KINDS = ['text', 'long', 'email', 'tel', 'number', 'date', 'time', 'choice', 'yes-no'] as const;

/** How a menu looks: a line of words, a list under one another, or keys to press. */
export const SITE_NAV_LOOKS = ['line', 'list', 'keys', 'pads'] as const;
/** How a form looks: boxes, lines to write on, a sentence with gaps, or choices laid out as tiles. */
export const SITE_FORM_LOOKS = ['boxes', 'lines', 'sentence', 'tiles'] as const;

/** How a button looks. */
export const SITE_BUTTON_LOOKS = ['primary', 'secondary', 'plain'] as const;

// ── words ────────────────────────────────────────────────────────────────────

/** A word key: what a text names its words by. */
export type WordKey = string;

/** A run of a rich word: text, maybe strong or emphasised, maybe a link. */
export interface Run {
  text: string;
  strong?: true;
  em?: true;
  link?: SiteLink;
}

/** A word: plain text, or runs of text with inline marks. */
export type Word = string | Run[];

/** Words by language tag, then by key. */
export type SiteWords = Record<string, Record<WordKey, Word>>;

// ── links and pictures ───────────────────────────────────────────────────────

/**
 * Where a link goes. Which kinds a document may hold, and what `page` names,
 * is its profile's (`profiles.ts`):
 * - `url`: an absolute `https:` address with a host and no user or password;
 * - `page`: another page (a page id of the site; a Pages row key; a served or skin page's address);
 * - `row`: the page showing one row, for the row this link sits in (site, inside a data element);
 * - `form`: the form on this page (by its element id in a site);
 * - `route`: one of the app's routes (skin);
 * - `mail`, `tel`: the address or number a site setting holds.
 */
export type SiteLink =
  | { kind: 'url'; href: string }
  | { kind: 'page'; page: string }
  | { kind: 'row'; page: string }
  | { kind: 'form'; form?: string }
  | { kind: 'route'; route: string }
  | { kind: 'mail'; setting: string }
  | { kind: 'tel'; setting: string };
export type SiteLinkKind = SiteLink['kind'];

/**
 * A picture: described for people who can't see it (a word key), or only
 * decoration. `src` is what the profile names: a picture spot of the site, a
 * Landing file id, an address on the serving site, or a package file.
 */
/**
 * A picture that holds a film: its frames on one sheet, row by row, one of
 * them in view (something turning round, a box folding). `motion` says what
 * plays it (`play`); without one the first frame stands still. `spill` lets
 * it stand tall and reach over its neighbours, for a thing that shows its
 * narrow side at rest.
 */
export interface SiteFilm {
  /** Frames side by side on the sheet. */
  columns: number;
  /** Frames in all, on every sheet together. */
  count: number;
  /**
   * The sheets after the first (`picture.src`), in order, for a long film: every sheet holds the same number of
   * frames in a sheet of the same size, the last one what is left. Only a visitor's page plays it; elsewhere its first frame stands.
   */
  sheets?: string[];
  /**
   * How the things in the film travel from each frame to the next, so the page can draw what lies between two frames
   * and the film turns without a step: a picture for every sheet, in order (`render/film-between.ts` says how it is
   * laid out), and the furthest any point goes, in widths of a frame.
   */
  moves?: { pictures: string[]; reach: number };
  /** How tall it stands: hundredths of the page's width. */
  spill?: number;
}
/** Bounds of a film: a sheet stays a size a phone can hold, a film one a page can. */
export const SITE_FILM_COLUMNS_MAX = 12;
export const SITE_FILM_COUNT_MAX = 72;
export const SITE_FILM_SHEETS_MAX = 12;
export const SITE_FILM_LONG_MAX = 144;
export const SITE_FILM_SPILL_MIN = 10;
export const SITE_FILM_SPILL_MAX = 60;
/** The frames on each sheet of a film but its last. */
export const filmPerSheet = (film: SiteFilm): number => Math.ceil(film.count / (1 + (film.sheets?.length ?? 0)));

export type SitePicture = { src: string; alt: WordKey; credit?: WordKey } | { src: string; decorative: true; credit?: WordKey };

// ── look ─────────────────────────────────────────────────────────────────────

/** Spacing, by token. */
export const SITE_SPACES = ['none', 'xs', 's', 'm', 'l', 'xl', '2xl'] as const;
export type SiteSpace = (typeof SITE_SPACES)[number];
/** Text sizes, by token. */
export const SITE_TEXT_SIZES = ['xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl'] as const;
/** Where the site's header stands: over the page, at one of its sides as a rail, or as a bar at the foot of the window. */
export const SITE_PLACES = ['top', 'start', 'end', 'bottom'] as const;
/** A picture's shapes: `fill` takes the height of the row it stands in. */
export const SITE_RATIOS = ['auto', 'square', 'wide', 'tall', 'photo', 'portrait', 'panorama', 'fill'] as const;
/** Two columns of unequal width, by their shares. */
export const SITE_SPLITS = ['1-2', '2-1', '2-3', '3-2', '1-3', '3-1'] as const;
/** How a photograph behind words is darkened, so the words stay readable: all over, or from one side. */
export const SITE_SHADES = ['none', 'soft', 'medium', 'strong', 'start', 'end', 'bottom'] as const;
/** The part of a picture that stays in view when its box cuts it. */
export const SITE_FOCUSES = ['center', 'top', 'bottom', 'start', 'end'] as const;
/** Corners, by token. */
export const SITE_RADII = ['none', 's', 'm', 'l', 'full'] as const;
/** Shadows, from presets. */
export const SITE_SHADOWS = ['none', 'soft', 'lifted'] as const;
/** A colour, by the theme's token name (never a literal). */
export const SITE_COLOR_TOKENS = ['bg', 'surface', 'surface-2', 'fg', 'fg-muted', 'border', 'accent', 'accent-fg', 'accent-2', 'accent-2-fg'] as const;
export type SiteColorToken = (typeof SITE_COLOR_TOKENS)[number];

/**
 * What the Style panel sets on a node, Desktop first; Tablet and Phone
 * override key by key. Every value is a token or a word from a closed list.
 */
export interface SiteStyle {
  direction?: 'row' | 'column';
  wrap?: boolean;
  columns?: number;
  /** A grid of two unequal columns ("1-2": the second twice as wide). */
  split?: (typeof SITE_SPLITS)[number];
  gap?: SiteSpace;
  padding?: SiteSpace;
  paddingBlock?: SiteSpace;
  /** How children sit across the stack. */
  align?: 'start' | 'center' | 'end' | 'stretch';
  /** How children sit along the stack. */
  justify?: 'start' | 'center' | 'end' | 'between';
  /** This node comes first or last in its stack or grid, whatever its place in the page. */
  order?: 'auto' | 'first' | 'last';
  /** Where this node sits in its stack (Position). */
  self?: 'auto' | 'start' | 'center' | 'end' | 'stretch';
  width?: 'auto' | 'full' | 'narrow' | 'medium' | 'wide';
  /** How wide a section's content runs: the page's measure, a wider one, or from edge to edge. */
  content?: 'page' | 'wide' | 'full';
  height?: 'auto' | 'screen' | 'half';
  textSize?: (typeof SITE_TEXT_SIZES)[number];
  textAlign?: 'start' | 'center' | 'end';
  weight?: 'regular' | 'medium' | 'bold';
  font?: 'heading' | 'body';
  color?: SiteColorToken;
  background?: SiteColorToken | 'none';
  radius?: (typeof SITE_RADII)[number];
  shadow?: (typeof SITE_SHADOWS)[number];
  border?: boolean;
  /** Shown on this frame (false hides it there). */
  visible?: boolean;
  /** A header section, or a part beside a longer one, that stays at the top while the page scrolls. */
  sticky?: boolean;
  /** Where the header stands (the header section only). At a side or at the foot it always stays in view. */
  place?: (typeof SITE_PLACES)[number];
  /** A picture's shape. */
  ratio?: (typeof SITE_RATIOS)[number];
  /** How a picture fills its box. */
  fit?: 'cover' | 'contain';
  /** The part of a picture that stays in view when its box cuts it. */
  focus?: (typeof SITE_FOCUSES)[number];
  /**
   * In a language written from the right: `true` turns a picture over, so its empty side stays under
   * the words; `false` on a section, stack or grid keeps its boxes where they are drawn, for words
   * beside a picture that can't turn over (letters in it). The Desktop value alone counts for a box.
   */
  mirror?: boolean;
  /** A picture behind or before the rest of its section or stack, filling it (one before it is a cut-out: clicks pass through). */
  layer?: 'flow' | 'behind' | 'front';
  /** A section or stack over a picture: how the picture is darkened. Its words are then light. */
  shade?: (typeof SITE_SHADES)[number];
  /** The node's `appear` motion on this frame (`none` turns it off there). */
  appear?: SiteAppear | 'none';
}
export type SiteStyleKey = keyof SiteStyle;

/**
 * MOTION, from closed lists: drawn as classes, all of it by the stylesheet but
 * the pointer's place (`render/pointer.ts`), and none under "reduce motion".
 */
/** How a node comes in: `words` is a heading's or a paragraph's, word by word; `unveil` uncovers from below; `drop` falls into its place from above. */
export const SITE_APPEARS = ['fade', 'slide-up', 'scale-in', 'words', 'unveil', 'drop'] as const;
export type SiteAppear = (typeof SITE_APPEARS)[number];
/** Under the pointer: `zoom` is the pictures inside, `pull` takes a thing up out of its row, `play` runs the films inside. */
export const SITE_HOVERS = ['lift', 'tint', 'grow', 'zoom', 'pull', 'play'] as const;
/** Slow movement at rest. */
export const SITE_IDLES = ['float', 'breathe', 'sway', 'spin', 'play'] as const;
/** With the pointer, a little: a thing far away, one near, or one that turns towards it. */
export const SITE_POINTERS = ['far', 'near', 'tilt', 'play'] as const;
/**
 * With the page's scroll: a picture drifts in its frame, grows to its full size, turns, plays its film, or a line moves
 * aside. `hold` keeps a section in the window for a while, the films in it playing meanwhile; `steps` shows a held
 * stack's children one after another in the same place; `across` lays them side by side and moves them past sideways.
 */
export const SITE_SCROLLS = ['drift', 'grow', 'turn', 'aside', 'play', 'hold', 'steps', 'across'] as const;
export interface SiteMotion {
  appear?: SiteAppear;
  /** Children appear one after another (a row of cards). */
  stagger?: true;
  hover?: (typeof SITE_HOVERS)[number];
  press?: 'shrink';
  /** A smooth change of colour or size. */
  transition?: 'colour' | 'size';
  idle?: (typeof SITE_IDLES)[number];
  pointer?: (typeof SITE_POINTERS)[number];
  scroll?: (typeof SITE_SCROLLS)[number];
  /** A stack whose children run past in one line, without end. */
  ticker?: true;
}

// ── nodes ────────────────────────────────────────────────────────────────────

/** What every node carries. */
export interface SiteNodeBase {
  id: string;
  /** What Layers shows. */
  name?: string;
  /** Written by an assistant and not yet looked at. */
  ai?: true;
  /** Came with a template and not yet edited. */
  origin?: 'template';
  motion?: SiteMotion;
  style?: SiteStyle;
  tablet?: SiteStyle;
  phone?: SiteStyle;
}

export interface SiteSection extends SiteNodeBase {
  kind: 'section';
  children: SiteElement[];
}

export interface StackElement extends SiteNodeBase {
  kind: 'stack';
  children: SiteElement[];
}
export interface GridElement extends SiteNodeBase {
  kind: 'grid';
  children: SiteElement[];
}
/** A summary that opens to show its body (a question and its answer). */
export interface DisclosureElement extends SiteNodeBase {
  kind: 'disclosure';
  summary: WordKey;
  children: SiteElement[];
}
/** A heading (its level written, never guessed), a paragraph, or a list. */
export type TextElement = SiteNodeBase & { kind: 'text' } & (
    | { as: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; text: WordKey }
    | { as: 'paragraph'; text: WordKey }
    | { as: 'list'; items: WordKey[]; ordered?: true }
  );
/** A logo's picture spots: `src`, and `dark` where the page is dark (`src` there too when left out). */
export interface SiteLogo {
  src: string;
  dark?: string;
}
export interface PictureElement extends SiteNodeBase {
  kind: 'picture';
  picture: SitePicture;
  film?: SiteFilm;
}
export interface ButtonElement extends SiteNodeBase {
  kind: 'button';
  label: WordKey;
  link: SiteLink;
  look?: (typeof SITE_BUTTON_LOOKS)[number];
  icon?: SiteIcon;
  /** Count its clicks, under this name (see {@link CLICK_NAME_MAX}). */
  measure?: string;
}
export interface LinkElement extends SiteNodeBase {
  kind: 'link';
  /** Its words. Under a logo they are its name, for people who can't see it. */
  label: WordKey;
  link: SiteLink;
  /** A logo drawn in place of the words, as high as two lines of their size. A site's only. */
  logo?: SiteLogo;
  /** Count its clicks, under this name (see {@link CLICK_NAME_MAX}). */
  measure?: string;
}

/**
 * The longest name a counted button or link carries. The name is the
 * person's own, written on the page: a click is counted under it, and under
 * nothing a browser says, so the names in the breakdown are only ever the
 * page's.
 */
export const CLICK_NAME_MAX = 40;
export interface IconElement extends SiteNodeBase {
  kind: 'icon';
  icon: SiteIcon;
  /** Read aloud; without one the icon is decoration. */
  label?: WordKey;
}
export interface DividerElement extends SiteNodeBase {
  kind: 'divider';
}
export interface SpacerElement extends SiteNodeBase {
  kind: 'spacer';
  size: (typeof SITE_SPACER_SIZES)[number];
}
/** A quotation and who said it. */
export interface QuoteElement extends SiteNodeBase {
  kind: 'quote';
  text: WordKey;
  who?: WordKey;
}
/** The site's pages, in order (a menu): all of them, or the ones named. */
export interface NavElement extends SiteNodeBase {
  kind: 'nav';
  pages?: string[];
  look?: (typeof SITE_NAV_LOOKS)[number];
}

/** The rows a site entry reaches, each drawn with the children as its item. */
export interface RowsElement extends SiteNodeBase {
  kind: 'rows';
  entry: string;
  children: SiteElement[];
  /** At most this many (the entry's own limit is the ceiling). */
  limit?: number;
  /** Shown when there are none. */
  empty?: WordKey;
}
/** One row, by the id at the end of the page's address. */
export interface RowElement extends SiteNodeBase {
  kind: 'row';
  entry: string;
  children: SiteElement[];
}
/** The rows grouped by a selected column, each group's rows drawn with the children. */
export interface GroupsElement extends SiteNodeBase {
  kind: 'groups';
  entry: string;
  by: string;
  children: SiteElement[];
  empty?: WordKey;
}
/** The rows in columns by a selected column's stages, read-only. */
export interface BoardElement extends SiteNodeBase {
  kind: 'board';
  entry: string;
  by: string;
  children: SiteElement[];
  empty?: WordKey;
}
/** A column's value of the row it sits in (only inside a data element). */
export interface FieldElement extends SiteNodeBase {
  kind: 'field';
  column: string;
  as?: (typeof SITE_FIELD_AS)[number];
}

export interface SiteFormField {
  column: string;
  label: WordKey;
  kind: (typeof SITE_FORM_FIELD_KINDS)[number];
  required?: true;
  help?: WordKey;
}
/**
 * A form. In a site it writes a row through one of the app's `forms`
 * entries; on a Landing page it is one of the forms add-on's forms.
 */
export type FormElement = SiteNodeBase & { kind: 'form' } & (
    | { entry: string; fields: SiteFormField[]; submit: WordKey; done: WordKey; look?: (typeof SITE_FORM_LOOKS)[number] }
    | { addOn: string; form: string }
  );

/** A part only Adminium writes, placed by name with typed settings. */
export interface PartElement extends SiteNodeBase {
  kind: 'part';
  part: SitePartName;
  settings: Record<string, string | number | boolean>;
}

export type SiteElement =
  | StackElement
  | GridElement
  | DisclosureElement
  | TextElement
  | PictureElement
  | ButtonElement
  | LinkElement
  | IconElement
  | DividerElement
  | SpacerElement
  | QuoteElement
  | NavElement
  | RowsElement
  | RowElement
  | GroupsElement
  | BoardElement
  | FieldElement
  | FormElement
  | PartElement;
export type SiteElementOf<K extends SiteElementKind> = Extract<SiteElement, { kind: K }>;
export type SiteNode = SiteSection | SiteElement;

// ── pages, theme, document ───────────────────────────────────────────────────

export interface SitePage {
  id: string;
  /** Where the page is shown, after the site's root (the home page is also at the root). */
  address: string;
  title: WordKey;
  description: WordKey;
  /** The picture a shared link shows. */
  picture?: SitePicture;
  /** A page in one language only: its words are that language's. */
  language?: string;
  hideHeader?: true;
  hideFooter?: true;
  sections: SiteSection[];
}

/** A face the site uses: an OFL family carried with the site, or one of the system stacks. */
export interface SiteFace {
  family: string;
  weights: number[];
  italic?: true;
}
export const SITE_SYSTEM_FACES = ['system-sans', 'system-serif', 'system-mono'] as const;

/** A site's look: typed values only (`theme.ts` checks each). */
export interface SiteTheme {
  colors: { light: Record<SiteColorToken, string>; dark?: Record<SiteColorToken, string> };
  fonts: { faces: SiteFace[]; heading: string; body: string };
  radius: (typeof SITE_RADII)[number];
  shadow: (typeof SITE_SHADOWS)[number];
  /** How roomy the site is. */
  density: 's' | 'm' | 'l';
  /** How large its text runs. */
  scale: 's' | 'm' | 'l';
}

export interface SiteDocument {
  v: 2;
  /** The document's revision: every saved change moves it up by one. */
  rev: number;
  /** The site's name: a word key. */
  name?: WordKey;
  defaultLanguage: string;
  languages: string[];
  /** The page shown at the site's root. */
  home?: string;
  /** The page shown for an address no page has. */
  notFound?: string;
  header?: SiteSection;
  footer?: SiteSection;
  icon?: SitePicture;
  logo?: SitePicture;
  pages: SitePage[];
  theme?: SiteTheme;
  words: SiteWords;
  /** Word keys whose words came with a template and are not yet edited. */
  templateWords?: WordKey[];
}
