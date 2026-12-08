// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE OVERLAY TEXT EDITOR: an element's words, edited in a box drawn over it.
 *
 * Plain text, in the language being edited and its direction; a heading's,
 * a paragraph's, a quote's, a button's or a link's words. Enter keeps them,
 * Shift+Enter breaks the line where the words may hold one (a paragraph, a
 * quote), Escape puts them back. Nothing is kept while an input method is
 * composing. A paragraph, a quote and a heading may mark words strong or
 * emphasised and link them (the small bar); pasting brings text only.
 *
 * What it keeps is a word: plain text, or runs when something is marked.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Bold, Italic, Link as LinkIcon, Unlink } from 'lucide-react';
import { directionOf, PROFILE_RULES, wordText, type Run, type SiteDocument, type SiteLink, type SiteNode, type SiteProfile, type Word } from '@adminium/site';

import { t } from '../../i18n/t.js';
import { nodeChip } from './Frames.js';
import { LinkPicker } from './panels/LinkPicker.js';
import { nativeName } from './panels/SiteTab.js';

export interface EditableWord {
  key: string;
  /** Strong, emphasis and links may be set. */
  marks: boolean;
  /** Shift+Enter breaks the line. */
  lines: boolean;
}

/** The word a node's text editor edits, or null (a list, a picture, a container). */
export function editableWord(node: SiteNode): EditableWord | null {
  switch (node.kind) {
    case 'text':
      if (node.as === 'heading') return { key: node.text, marks: true, lines: false };
      if (node.as === 'paragraph') return { key: node.text, marks: true, lines: true };
      return null;
    case 'quote':
      return { key: node.text, marks: true, lines: true };
    case 'button':
    case 'link':
      return { key: node.label, marks: false, lines: false };
    default:
      return null;
  }
}

/** A word drawn as the editor's own nodes: text, line breaks, and `strong`, `em` and `a` around runs. */
export function wordNodes(owner: Document, word: Word): Node[] {
  const runs: Run[] = typeof word === 'string' ? [{ text: word }] : word;
  return runs.map((run) => {
    let node: Node = owner.createTextNode(run.text);
    if (run.em === true) {
      const em = owner.createElement('em');
      em.append(node);
      node = em;
    }
    if (run.strong === true) {
      const strong = owner.createElement('strong');
      strong.append(node);
      node = strong;
    }
    if (run.link !== undefined) {
      const a = owner.createElement('a');
      a.dataset['link'] = JSON.stringify(run.link);
      a.append(node);
      node = a;
    }
    return node;
  });
}

/** The editor's nodes read back as a word: plain text when nothing is marked, else runs (neighbours with the same marks joined). */
export function nodesWord(root: Node): Word {
  const runs: Run[] = [];
  const walk = (node: Node, marks: { strong?: true; em?: true; link?: SiteLink }) => {
    if (node.nodeType === 3) {
      const text = node.textContent ?? '';
      if (text !== '') runs.push({ text, ...marks });
      return;
    }
    if (!(node instanceof Element)) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') {
      runs.push({ text: '\n', ...marks });
      return;
    }
    const next = { ...marks };
    if (tag === 'strong' || tag === 'b') next.strong = true;
    if (tag === 'em' || tag === 'i') next.em = true;
    if (tag === 'a' && node instanceof HTMLElement && node.dataset['link'] !== undefined) {
      try {
        next.link = JSON.parse(node.dataset['link']) as SiteLink;
      } catch {
        // A link the editor didn't write is dropped, its words kept.
      }
    }
    // A block the browser inserted is a line of its own.
    if ((tag === 'div' || tag === 'p') && runs.length > 0) runs.push({ text: '\n', ...marks });
    for (const kid of node.childNodes) walk(kid, next);
  };
  for (const kid of root.childNodes) walk(kid, {});
  const joined: Run[] = [];
  for (const run of runs) {
    const last = joined.at(-1);
    if (last !== undefined && last.strong === run.strong && last.em === run.em && JSON.stringify(last.link) === JSON.stringify(run.link)) last.text += run.text;
    else joined.push({ ...run });
  }
  if (joined.every((run) => run.strong === undefined && run.em === undefined && run.link === undefined)) return joined.map((run) => run.text).join('');
  return joined;
}

/** Whether a word holds visible text. */
export function wordBlank(word: Word): boolean {
  return (typeof word === 'string' ? word : word.map((run) => run.text).join('')).trim() === '';
}

function selectionIn(root: HTMLElement): Range | null {
  const selection = root.ownerDocument.getSelection();
  if (selection === null || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  return root.contains(range.commonAncestorContainer) ? range : null;
}

function closestIn(root: HTMLElement, node: Node, tags: readonly string[]): HTMLElement | null {
  let at: Node | null = node;
  while (at !== null && at !== root) {
    if (at instanceof HTMLElement && tags.includes(at.tagName.toLowerCase())) return at;
    at = at.parentNode;
  }
  return null;
}

function unwrap(element: HTMLElement): void {
  element.replaceWith(...element.childNodes);
}

export interface TextEditorProps {
  document: SiteDocument;
  node: SiteNode;
  word: EditableWord;
  language: string;
  profile: SiteProfile;
  /** Keeps the words (null: this language takes the first language's again). */
  onCommit: (word: Word | null) => void;
  onCancel: () => void;
}

export function TextEditor(props: TextEditorProps): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const composing = useRef(false);
  const [link, setLink] = useState<{ element: HTMLElement; value: SiteLink } | null>(null);
  const [inLink, setInLink] = useState(false);
  const own = props.document.words[props.language]?.[props.word.key];
  const first = props.language === props.document.defaultLanguage;

  useEffect(() => {
    const root = box.current;
    if (root === null) return;
    // The words this language has, else the ones visitors see now.
    const start: Word = own ?? wordText(props.document, props.word.key, props.language);
    root.replaceChildren(...wordNodes(root.ownerDocument, start));
    root.focus();
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(root);
    root.ownerDocument.getSelection()?.removeAllRanges();
    root.ownerDocument.getSelection()?.addRange(range);
    // Drawn once: what is typed is the editor's own until it is kept.
  }, []);

  const commit = () => {
    const root = box.current;
    if (root === null) return;
    const word = nodesWord(root);
    if (wordBlank(word)) {
      if (first) props.onCancel();
      else props.onCommit(null);
      return;
    }
    props.onCommit(word);
  };
  const mark = (tag: 'strong' | 'em') => {
    const root = box.current;
    if (root === null) return;
    const range = selectionIn(root);
    if (range === null) return;
    const inside = closestIn(root, range.commonAncestorContainer, tag === 'strong' ? ['strong', 'b'] : ['em', 'i']);
    if (inside !== null) unwrap(inside);
    else if (!range.collapsed) {
      const wrap = root.ownerDocument.createElement(tag);
      wrap.append(range.extractContents());
      range.insertNode(wrap);
    }
    root.focus();
  };
  const addLink = () => {
    const root = box.current;
    if (root === null) return;
    const range = selectionIn(root);
    if (range === null) return;
    const inside = closestIn(root, range.commonAncestorContainer, ['a']);
    if (inside !== null) {
      setLink({ element: inside, value: JSON.parse(inside.dataset['link'] ?? 'null') as SiteLink });
      return;
    }
    if (range.collapsed) return;
    const page = props.document.pages[0]?.id;
    const start: SiteLink = page === undefined ? { kind: 'url', href: 'https://example.com' } : { kind: 'page', page };
    const a = root.ownerDocument.createElement('a');
    a.dataset['link'] = JSON.stringify(start);
    a.append(range.extractContents());
    range.insertNode(a);
    setLink({ element: a, value: start });
  };
  const removeLink = () => {
    const root = box.current;
    if (root === null) return;
    const range = selectionIn(root);
    const inside = range === null ? null : closestIn(root, range.commonAncestorContainer, ['a']);
    if (inside !== null) unwrap(inside);
    setInLink(false);
    root.focus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // An input method's Enter chooses its candidate: nothing is kept while it composes.
    if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      props.onCancel();
    } else if (event.key === 'Enter' && event.shiftKey && props.word.lines) {
      event.preventDefault();
      const root = box.current;
      const range = root === null ? null : selectionIn(root);
      if (root === null || range === null) return;
      range.deleteContents();
      const br = root.ownerDocument.createElement('br');
      range.insertNode(br);
      range.setStartAfter(br);
      range.collapse(true);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      commit();
    } else if ((event.metaKey || event.ctrlKey) && props.word.marks && (event.key === 'b' || event.key === 'i')) {
      event.preventDefault();
      mark(event.key === 'b' ? 'strong' : 'em');
    }
  };
  const label = t('designer:canvas.text.aria', 'The words of {what}', { what: nodeChip(props.node) });
  const hint = `${id}-hint`;

  return (
    <div className="flex w-full flex-col gap-1 rounded-[10px] border border-accent bg-surface p-1.5 shadow-[0_14px_34px_-12px_rgba(10,10,20,.4)]">
      {props.word.marks ? (
        <div role="toolbar" aria-label={t('designer:canvas.text.bar', 'Text')} className="flex items-center gap-0.5">
          <MarkButton label={t('designer:canvas.text.strong', 'Strong')} onPress={() => mark('strong')}>
            <Bold aria-hidden="true" className="size-3.5" />
          </MarkButton>
          <MarkButton label={t('designer:canvas.text.em', 'Emphasis')} onPress={() => mark('em')}>
            <Italic aria-hidden="true" className="size-3.5" />
          </MarkButton>
          <MarkButton label={t('designer:canvas.text.link', 'Link')} onPress={addLink}>
            <LinkIcon aria-hidden="true" className="size-3.5" />
          </MarkButton>
          {inLink ? (
            <MarkButton label={t('designer:canvas.text.unlink', 'Take the link off')} onPress={removeLink}>
              <Unlink aria-hidden="true" className="size-3.5" />
            </MarkButton>
          ) : null}
        </div>
      ) : null}
      <div
        ref={box}
        role="textbox"
        aria-label={label}
        aria-multiline={props.word.lines}
        aria-describedby={hint}
        contentEditable="true"
        suppressContentEditableWarning
        dir={directionOf(props.language)}
        lang={props.language}
        spellCheck
        onKeyDown={onKeyDown}
        onKeyUp={() => setInLink(box.current !== null && selectionIn(box.current) !== null && closestIn(box.current, selectionIn(box.current)!.commonAncestorContainer, ['a']) !== null)}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
        onPaste={(event) => {
          // Pasted words come as text only.
          event.preventDefault();
          const root = box.current;
          const range = root === null ? null : selectionIn(root);
          if (root === null || range === null) return;
          const text = event.clipboardData.getData('text/plain');
          range.deleteContents();
          const node = root.ownerDocument.createTextNode(props.word.lines ? text : text.replace(/\s*[\r\n]+\s*/g, ' '));
          range.insertNode(node);
          range.setStartAfter(node);
          range.collapse(true);
        }}
        className="min-h-9 whitespace-pre-wrap break-words rounded-md bg-surface-2 px-2 py-1.5 text-[14px] leading-[1.45] text-fg outline-none focus-visible:ring-2 focus-visible:ring-accent [&_a]:text-accent [&_a]:underline"
      />
      <p id={hint} className="m-0 px-1 text-[11px] leading-[1.4] text-fg-muted">
        {first ? null : `${t('designer:canvas.text.writes', 'Typing here writes {language}.', { language: nativeName(props.language) })} `}
        {props.word.lines ? t('designer:canvas.text.keysLines', 'Enter keeps, Shift+Enter breaks the line, Esc puts back.') : t('designer:canvas.text.keys', 'Enter keeps, Esc puts back.')}
      </p>
      {link === null ? null : (
        <div className="relative">
          <LinkPicker
            document={props.document}
            nodeId={props.node.id}
            link={link.value}
            language={props.language}
            allowed={PROFILE_RULES[props.profile].links.filter((kind) => kind !== 'row')}
            settings={{ mail: [], tel: [] }}
            onChange={(next) => {
              link.element.dataset['link'] = JSON.stringify(next);
              setLink({ element: link.element, value: next });
            }}
            onClose={() => {
              setLink(null);
              box.current?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}

function MarkButton(props: { label: string; onPress: () => void; children: ReactNode }): ReactNode {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.label}
      // The words' selection stays where it is.
      onMouseDown={(event) => event.preventDefault()}
      onClick={props.onPress}
      className="flex size-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg"
    >
      {props.children}
    </button>
  );
}
