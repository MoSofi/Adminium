// SPDX-License-Identifier: MIT
/**
 * A WORD, DRAWN as text nodes: a line break a `<br>`, a rich word's runs
 * `<strong>`, `<em>` and links made by `hrefOf`. No markup is made from a
 * word. On the canvas a word that fell back to another language is marked.
 */
import { Fragment, type ReactNode } from 'react';

import type { Run, Word } from '../document.js';
import { resolveWord } from '../words.js';
import type { Ctx } from './context.js';
import { hrefOf, isExternal } from './href.js';

/** A word's runs, drawn. */
function Runs({ runs, ctx }: { runs: Run[]; ctx: Ctx }) {
  return (
    <>
      {runs.map((run, i) => {
        let out: ReactNode = <Lines text={run.text} />;
        if (run.em === true) out = <em>{out}</em>;
        if (run.strong === true) out = <strong>{out}</strong>;
        if (run.link !== undefined) {
          const href = hrefOf(run.link, ctx);
          if (href !== undefined || ctx.canvas) out = <a href={href} {...(isExternal(run.link) ? { rel: 'noopener noreferrer' } : {})}>{out}</a>;
        }
        return <Fragment key={i}>{out}</Fragment>;
      })}
    </>
  );
}

/** A text with its single line breaks as `<br>`. */
function Lines({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 ? <br /> : null}
          {line}
        </Fragment>
      ))}
    </>
  );
}

/** A word, drawn in the tree's language (marked on the canvas when it fell back). */
export function Words({ id, ctx }: { id: string | undefined; ctx: Ctx }) {
  if (id === undefined) return null;
  const found = resolveWord(ctx.doc, id, ctx.language);
  if (found === null) return null;
  const word: Word = found.word;
  const body = typeof word === 'string' ? <Lines text={word} /> : <Runs runs={word} ctx={ctx} />;
  if (ctx.canvas && found.language !== ctx.language) return <span data-fallback={found.language}>{body}</span>;
  return body;
}
