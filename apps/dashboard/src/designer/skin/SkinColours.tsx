// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The skin's colours in the panel (D1 C2): every colour token of one theme
 * in its group, and, for the one picked, an editor with the pairs it is
 * measured in. Each pair says its contrast and what it needs, recomputed as
 * the person types; a pair that misses has "Fix it" (the nearest value that
 * reads, worked out by the kit on the server). Saving goes through the same
 * check as the Designer's own `set_skin_tokens`; while a turn changes the
 * skin, the editor waits.
 */
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { designerApi, type DesignerSession, type SkinPair, type SkinState } from '../api.js';

/** The colour tokens, in the comp's groups. */
const GROUPS: { key: string; tokens: string[] }[] = [
  { key: 'grounds', tokens: ['--bg', '--surface', '--surface-2', '--surface-3'] },
  { key: 'text', tokens: ['--fg', '--fg-muted', '--fg-subtle'] },
  { key: 'accent', tokens: ['--accent', '--accent-fg', '--accent-2', '--accent-2-fg'] },
  { key: 'lines', tokens: ['--border', '--border-strong', '--border-control'] },
  { key: 'status', tokens: ['--pos', '--warn', '--danger', '--info'] },
];

const HEX = /^#[0-9a-f]{6}$/;

/** WCAG contrast of two `#rrggbb` colours. */
export function contrastOf(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((at) => {
      const c = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)];
  return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100;
}

function tokenName(token: string): string {
  switch (token) {
    case '--bg':
      return t('designer:skin.tok.page', 'Page');
    case '--surface':
      return t('designer:skin.tok.surface', 'Surface');
    case '--surface-2':
      return t('designer:skin.tok.surface2', 'Surface 2');
    case '--surface-3':
      return t('designer:skin.tok.surface3', 'Surface 3');
    case '--fg':
      return t('designer:skin.tok.text', 'Text');
    case '--fg-muted':
      return t('designer:skin.tok.muted', 'Muted');
    case '--fg-subtle':
      return t('designer:skin.tok.subtle', 'Subtle');
    case '--accent':
      return t('designer:skin.tok.accent', 'Accent');
    case '--accent-fg':
      return t('designer:skin.tok.onAccent', 'Text on accent');
    case '--accent-2':
      return t('designer:skin.tok.accent2', 'Second accent');
    case '--accent-2-fg':
      return t('designer:skin.tok.onAccent2', 'Text on second accent');
    case '--border':
      return t('designer:skin.tok.line', 'Line');
    case '--border-strong':
      return t('designer:skin.tok.lineStrong', 'Strong line');
    case '--border-control':
      return t('designer:skin.tok.control', 'Control edge');
    case '--pos':
      return t('designer:skin.tok.pos', 'Positive');
    case '--warn':
      return t('designer:skin.tok.warn', 'Warning');
    case '--danger':
      return t('designer:skin.tok.danger', 'Danger');
    case '--info':
      return t('designer:skin.tok.info', 'Info');
    default:
      return token;
  }
}

function groupName(key: string): string {
  switch (key) {
    case 'grounds':
      return t('designer:skin.group.grounds', 'Grounds');
    case 'text':
      return t('designer:skin.group.text', 'Text');
    case 'accent':
      return t('designer:skin.group.accent', 'Accent');
    case 'lines':
      return t('designer:skin.group.lines', 'Lines');
    default:
      return t('designer:skin.group.status', 'Status');
  }
}

export function SkinColours({ session, state, waiting }: { session: DesignerSession; state: SkinState; waiting: boolean }) {
  const queries = useQueryClient();
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const values = state.skin?.tokens?.[theme] ?? {};
  const pairs = useMemo(() => state.pairs.filter((pair) => pair.theme === theme), [state.pairs, theme]);
  const missing = (token: string) => pairs.some((pair) => pair.ratio < pair.need && (pair.fg === token || pair.on === token || pair.fix?.token === token));

  const pick = (token: string) => {
    setPicked(token === picked ? null : token);
    setTyped(values[token] ?? '');
    setSaid(null);
  };
  const save = async (changes: Record<string, string>) => {
    setBusy(true);
    setSaid(null);
    try {
      const { left } = await designerApi.setSkinTokens(session.id, { [theme]: changes });
      await queries.invalidateQueries({ queryKey: ['designer', 'session', session.id, 'skin'] });
      setSaid({ ok: true, text: left.length === 0 ? t('designer:skin.coloursSaved', 'Saved. Every pair reads.') : t('designer:skin.coloursSavedLeft', 'Saved. {count, plural, one {# pair still misses} other {# pairs still miss}} its contrast.', { count: left.length }) });
      const first = Object.entries(changes)[0];
      if (first !== undefined && first[0] === picked) setTyped(first[1]);
    } catch (error) {
      setSaid({ ok: false, text: error instanceof ApiError || error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  const draft = typed.trim().toLowerCase();
  const valid = HEX.test(draft);
  /** A pair as it would be with the value being typed: measured again where both sides are plain colours. */
  const measured = (pair: SkinPair): number => {
    if (picked === null || !valid) return pair.ratio;
    const fg = pair.fg === picked ? draft : values[pair.fg];
    const on = pair.on === picked ? draft : values[pair.on];
    if ((pair.fg !== picked && pair.on !== picked) || fg === undefined || on === undefined || !HEX.test(fg) || !HEX.test(on)) return pair.ratio;
    return contrastOf(fg, on);
  };
  const shown = picked === null ? [] : pairs.filter((pair) => pair.fg === picked || pair.on === picked || pair.fix?.token === picked).sort((a, b) => measured(a) / a.need - measured(b) / b.need);

  return (
    <div className="flex flex-col gap-2.5">
      <div role="group" aria-label={t('designer:skin.editTheme', 'Colours of the light or dark theme')} className="flex self-start rounded-[9px] border border-border">
        {(['light', 'dark'] as const).map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={theme === one}
            onClick={() => {
              setTheme(one);
              setPicked(null);
              setSaid(null);
            }}
            className={`inline-flex h-[28px] items-center px-2.5 text-[12px] font-bold focus-visible:outline-2 focus-visible:outline-accent ${theme === one ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:text-fg'}`}
          >
            {one === 'light' ? t('designer:skin.light', 'Light') : t('designer:skin.dark', 'Dark')}
          </button>
        ))}
      </div>
      {GROUPS.map((group) => (
        <div key={group.key} className="flex items-center gap-2">
          <span className="w-[64px] shrink-0 text-[12px] font-semibold text-fg-muted">{groupName(group.key)}</span>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {group.tokens.map((token) => {
              const value = values[token];
              const misses = missing(token);
              return (
                <li key={token}>
                  <button
                    type="button"
                    aria-pressed={picked === token}
                    aria-label={`${tokenName(token)} ${value ?? ''}${misses ? `, ${t('designer:skin.misses', 'a pair misses its contrast')}` : ''}`}
                    title={`${tokenName(token)} ${value ?? ''}`}
                    onClick={() => pick(token)}
                    className={`relative size-[24px] rounded-[6px] border bg-[var(--skin-swatch)] focus-visible:outline-2 focus-visible:outline-accent ${picked === token ? 'border-fg ring-2 ring-accent' : 'border-border-strong'}`}
                    style={{ '--skin-swatch': value ?? 'transparent' }}
                  >
                    {misses ? <span aria-hidden="true" className="absolute -end-1 -top-1 size-[9px] rounded-full border border-surface bg-danger" /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {picked === null ? null : (
        <div className="flex flex-col gap-2 rounded-[10px] border border-border bg-surface-2 px-2.5 py-2.5">
          <p className="m-0 text-[12.5px] font-bold text-fg">
            {t('designer:skin.editing', 'Editing {token}', { token: tokenName(picked) })} <span className="font-mono text-[11.5px] font-semibold text-fg-muted">{picked}</span>
          </p>
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (valid) void save({ [picked]: draft });
            }}
          >
            <input type="color" aria-label={t('designer:skin.colourAria', 'Colour')} value={valid ? draft : '#000000'} onChange={(event) => setTyped(event.target.value)} disabled={waiting || busy} className="h-[30px] w-[38px] cursor-pointer rounded-[7px] border border-border bg-surface p-0.5" />
            <input
              dir="ltr"
              aria-label={t('designer:skin.hexAria', 'Hex value')}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              disabled={waiting || busy}
              aria-invalid={typed !== '' && !valid}
              className="h-[30px] w-[96px] rounded-[8px] border border-border bg-surface px-2 font-mono text-[12.5px] text-fg focus-visible:outline-2 focus-visible:outline-accent"
            />
            <button type="submit" disabled={waiting || busy || !valid || draft === values[picked]} className="inline-flex h-[30px] items-center rounded-[9px] bg-accent px-3 text-[12.5px] font-bold text-accent-fg focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45">
              {t('designer:skin.saveColour', 'Save')}
            </button>
          </form>
          {waiting ? <p className="m-0 text-[12px] text-fg-muted">{t('designer:skin.coloursWait', 'The Designer is changing the skin: edit when it is done.')}</p> : null}
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {shown.map((pair) => {
              const fix = pair.fix;
              const ratio = measured(pair);
              const reads = ratio >= pair.need;
              return (
                <li key={`${pair.fg}|${pair.on}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                  <span className={`font-bold ${reads ? 'text-fg' : 'text-danger'}`}>{reads ? '✓' : '✗'}</span>
                  <span className="text-fg">
                    {t('designer:skin.pairLine', '{fg} on {on}', { fg: tokenName(pair.fg), on: tokenName(pair.on) })}
                  </span>
                  <span className="font-mono text-fg-muted">{t('designer:skin.pairRatio', '{ratio}:1, needs {need}:1', { ratio: ratio.toFixed(2), need: String(pair.need) })}</span>
                  {!reads && fix !== null && !waiting ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void save({ [fix.token]: fix.value })}
                      className="rounded-[7px] border border-border-strong bg-surface px-2 py-0.5 text-[11.5px] font-bold text-fg hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      {t('designer:skin.fixPair', 'Fix it: {token} {value}', { token: tokenName(fix.token), value: fix.value })}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {said === null ? null : (
        <p role={said.ok ? 'status' : 'alert'} className={`m-0 text-[12.5px] ${said.ok ? 'text-fg' : 'text-danger'}`}>
          {said.text}
        </p>
      )}
    </div>
  );
}
