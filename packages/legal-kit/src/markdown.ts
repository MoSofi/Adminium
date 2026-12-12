// SPDX-License-Identifier: MIT
/**
 * The small Markdown the legal texts are written in: headings (`#`, `##`,
 * `###`), paragraphs (a blank line between them), lists (`- ` or `* `, and
 * `1. `) and links (`[words](https://…)`). Everything else is the text as
 * typed. Read into plain blocks that a page draws as text nodes, never as
 * HTML: a `<` typed in a text is a `<` on the page.
 *
 * A link goes out only to a web or e-mail address (`http:`, `https:`,
 * `mailto:`, `tel:`); any other is drawn as its words followed by what was in
 * the brackets.
 *
 * Shared by an app's legal pages and its staff preview, so the two never draw
 * a text differently. The drawing itself stays with each app.
 */

export type Inline = { kind: "text"; text: string } | { kind: "link"; text: string; href: string };

export type Block =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "para"; text: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] };

/** A part of a text under one heading: the heading's words and number (null for what comes before the first). */
export interface Section {
  /** The page's own id for the heading, for the "On this page" links. */
  id: string;
  n: number | null;
  heading: string | null;
  blocks: Block[];
}

const HEADING = /^(#{1,3})\s+(.+?)\s*#*\s*$/;
const BULLET = /^\s*[-*]\s+(.*)$/;
const NUMBERED = /^\s*\d{1,3}[.)]\s+(.*)$/;
// Neither part holds a bracket (an address encodes them), so a try that starts at one `[` stops at the next: linear on any line.
const LINK = /\[([^[\]\n]+)\]\(([^()[\]\s]+)\)/g;
const SAFE = /^(https?:\/\/|mailto:|tel:)/i;

/** Whether an address is one a link may go to: a web, e-mail or phone address. */
export const linkable = (href: string): boolean => SAFE.test(href);

/** A line's words, its links taken out where they are safe to follow. */
export function inline(line: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  const push = (text: string) => {
    if (text === "") return;
    const last = out[out.length - 1];
    if (last !== undefined && last.kind === "text") last.text += text;
    else out.push({ kind: "text", text });
  };
  for (const match of line.matchAll(LINK)) {
    push(line.slice(at, match.index));
    const [, words, href] = match as unknown as [string, string, string];
    if (linkable(href)) out.push({ kind: "link", text: words, href });
    else push(`${words} (${href})`);
    at = (match.index ?? 0) + match[0].length;
  }
  push(line.slice(at));
  return out;
}

/** The text as blocks. Line breaks inside a paragraph are kept (the page draws them as they were typed). */
export function parse(source: string | null | undefined): Block[] {
  const lines = (source ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (para.length > 0) blocks.push({ kind: "para", text: inline(para.join("\n")) });
    para = [];
    if (list !== null) blocks.push({ kind: "list", ordered: list.ordered, items: list.items.map(inline) });
    list = null;
  };
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (line.trim() === "") {
      flush();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading !== null) {
      flush();
      blocks.push({ kind: "heading", level: heading[1]!.length as 1 | 2 | 3, text: heading[2]! });
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet === null ? NUMBERED.exec(line) : null;
    const item = bullet ?? numbered;
    if (item !== null) {
      const ordered = numbered !== null;
      if (para.length > 0) flush();
      if (list !== null && list.ordered !== ordered) flush();
      list ??= { ordered, items: [] };
      list.items.push(item[1]!.trim());
      continue;
    }
    // A line under a list item that is not an item carries the item on.
    if (list !== null && /^\s+\S/.test(raw)) {
      list.items[list.items.length - 1] += ` ${line.trim()}`;
      continue;
    }
    if (list !== null) flush();
    para.push(line.trim());
  }
  flush();
  return blocks;
}

/**
 * The text cut at its headings of the first two levels, each part numbered (a third-level heading stays inside its
 * part). What comes before the first heading is a part with no heading and no number.
 */
export function sectionsOf(blocks: readonly Block[], idPrefix: string): Section[] {
  const out: Section[] = [];
  let n = 0;
  for (const block of blocks) {
    if (block.kind === "heading" && block.level <= 2) {
      n += 1;
      out.push({ id: `${idPrefix}-${String(n)}`, n, heading: block.text, blocks: [] });
      continue;
    }
    if (out.length === 0) out.push({ id: `${idPrefix}-0`, n: null, heading: null, blocks: [] });
    out[out.length - 1]!.blocks.push(block);
  }
  return out;
}

/** From this many headed parts, a page lists them under "On this page". */
export const TOC_FROM = 5;

/** Whether a text holds anything a page would draw. */
export const written = (source: string | null | undefined): boolean => (source ?? "").trim() !== "";
