// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE THEME: the site's own look, never the Designer's. Its colours by token
 * in Light and Dark (each token opens its editor: a hex value, a colour
 * picker and the contrast of every pair it is drawn in), the faces of
 * headings and of text (OFL families the site carries, or the system's),
 * its text size and room, its corners and its shadows. Dark starts as a copy
 * of Light the first time one of its colours changes.
 */
import { useId, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check as CheckIcon, CircleX, Palette, Search } from 'lucide-react';
import { contrast, SITE_COLOR_TOKENS, SITE_SYSTEM_FACES, THEME_PAIRS, type SiteColorToken, type SiteOp, type SiteTheme } from '@adminium/site';

import { t } from '../../../i18n/t.js';
import type { CanvasDoc } from '../model.js';
import type { CanvasView } from '../useCanvasView.js';
import { FIELD, MONO, Prop, QUIET, Section, Seg, SEC_BUTTON } from './controls.js';
import { tokenName } from './StylePanel.js';
import { normalHex, themeColourOps, themeFaceOps, themeOps } from './styleModel.js';

/** The OFL families the Designer offers (Fontsource's packages carry their files and licence). */
export const THEME_FACES: readonly { family: string; kind: 'serif' | 'sans' | 'arabic' }[] = [
  { family: 'Bitter', kind: 'serif' },
  { family: 'Fraunces', kind: 'serif' },
  { family: 'Literata', kind: 'serif' },
  { family: 'Lora', kind: 'serif' },
  { family: 'Merriweather', kind: 'serif' },
  { family: 'Playfair Display', kind: 'serif' },
  { family: 'Source Serif 4', kind: 'serif' },
  { family: 'Inter', kind: 'sans' },
  { family: 'Work Sans', kind: 'sans' },
  { family: 'Libre Franklin', kind: 'sans' },
  { family: 'IBM Plex Sans', kind: 'sans' },
  { family: 'Noto Sans', kind: 'sans' },
  { family: 'Markazi Text', kind: 'arabic' },
  { family: 'Noto Naskh Arabic', kind: 'arabic' },
];

function faceLine(family: string): string {
  if ((SITE_SYSTEM_FACES as readonly string[]).includes(family)) return t('designer:canvas.theme.system', 'The visitor’s own');
  const kind = THEME_FACES.find((face) => face.family === family)?.kind;
  const what = kind === 'serif' ? t('designer:canvas.theme.serif', 'Serif') : kind === 'arabic' ? t('designer:canvas.theme.arabic', 'Arabic and Latin') : t('designer:canvas.theme.sans', 'Sans');
  return `${what} · SIL OFL 1.1`;
}

function faceName(family: string): string {
  switch (family) {
    case 'system-sans':
      return t('designer:canvas.theme.systemSans', 'System sans');
    case 'system-serif':
      return t('designer:canvas.theme.systemSerif', 'System serif');
    case 'system-mono':
      return t('designer:canvas.theme.systemMono', 'System mono');
    default:
      return family;
  }
}

export interface ThemePanelProps {
  doc: CanvasDoc;
  view: CanvasView;
  readOnly?: boolean;
  /** Back to what was inspected before. */
  onClose: () => void;
  /** The sections closed by hand. */
  closed: ReadonlySet<string>;
  onToggle: (section: string) => void;
}

export function ThemePanel(props: ThemePanelProps): ReactNode {
  const { doc, view } = props;
  const theme = doc.document.theme;
  const uid = useId();
  const [scheme, setScheme] = useState<'light' | 'dark'>('light');
  const [token, setToken] = useState<SiteColorToken | null>(null);
  const [faceList, setFaceList] = useState<'heading' | 'body' | null>(null);
  if (theme === undefined) return null;
  const dis = props.readOnly === true;
  const run = (ops: SiteOp[], group?: string) => {
    const outcome = doc.apply(ops, group);
    if (!outcome.ok) view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
  };
  const light = theme.colors.light;
  const dark = theme.colors.dark ?? theme.colors.light;
  const schemes = [
    { value: 'light' as const, text: t('designer:canvas.theme.light', 'Light') },
    { value: 'dark' as const, text: t('designer:canvas.theme.dark', 'Dark') },
  ];
  const section = (id: string, title: string, body: ReactNode) => (
    <Section id={`${uid}-${id}`} title={title} open={!props.closed.has(`theme-${id}`)} onToggle={() => props.onToggle(`theme-${id}`)}>
      {body}
    </Section>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3.5 py-3">
        <button type="button" aria-label={t('designer:canvas.theme.back', 'Close the theme')} onClick={props.onClose} className="inline-flex size-7 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-2">
          <ArrowLeft aria-hidden="true" className="size-4 rtl:-scale-x-100" />
        </button>
        <Palette aria-hidden="true" className="size-[15px] text-fg-muted" />
        <h2 className="m-0 me-auto text-[14px] font-extrabold">{t('designer:canvas.site.theme', 'Theme')}</h2>
        <Seg label={t('designer:canvas.theme.scheme', 'Light or dark')} value={scheme} onChange={setScheme} options={schemes} />
      </div>

      {section(
        'colours',
        t('designer:canvas.theme.colours', 'Colours'),
        <>
          <div className="grid grid-cols-2 gap-1.5">
            {SITE_COLOR_TOKENS.map((one) => {
              const on = token === one;
              return (
                <button
                  key={one}
                  type="button"
                  aria-expanded={on}
                  aria-label={t('designer:canvas.theme.tokenAria', '{token}: Light {light}, Dark {dark}', { token: tokenName(one), light: light[one], dark: dark[one] })}
                  onClick={() => setToken(on ? null : one)}
                  className={`flex items-center gap-2 rounded-[10px] border p-1.5 text-start ${on ? 'border-accent bg-accent-soft' : 'border-border hover:bg-surface-2'}`}
                >
                  <span aria-hidden="true" className="flex h-7 w-9 shrink-0 overflow-hidden rounded-md border border-border-strong">
                    <span className="flex-1 bg-[var(--adm-l)]" style={{ '--adm-l': light[one] }} />
                    <span className="flex-1 bg-[var(--adm-d)]" style={{ '--adm-d': dark[one] }} />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[12px] font-bold">{tokenName(one)}</span>
                    <span dir="ltr" className={`text-[10px] text-fg-muted ${MONO}`}>
                      {scheme === 'light' ? light[one] : dark[one]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {token === null ? null : <TokenEditor key={`${token}-${scheme}`} theme={theme} token={token} scheme={scheme} schemes={schemes} onScheme={setScheme} disabled={dis} onChange={(hex) => run(themeColourOps(theme, scheme, token, hex), `theme-${token}-${scheme}`)} />}
        </>,
      )}

      {section(
        'faces',
        t('designer:canvas.theme.faces', 'Faces'),
        (['heading', 'body'] as const).map((role) => {
          const family = theme.fonts[role];
          const label = role === 'heading' ? t('designer:canvas.theme.headings', 'Headings') : t('designer:canvas.theme.textFace', 'Text');
          return (
            <div key={role} className="relative flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[11.5px] font-bold text-fg-muted">{label}</span>
                  <span className="truncate font-[family-name:var(--adm-font)] text-[15px] font-semibold" style={{ '--adm-font': `"${family}", system-ui` }}>
                    {faceName(family)}
                  </span>
                  <span className="text-[11px] text-fg-muted">{faceLine(family)}</span>
                </div>
                <button type="button" disabled={dis} aria-expanded={faceList === role} aria-label={t('designer:canvas.theme.change', 'Change: {what}', { what: label })} onClick={() => setFaceList(faceList === role ? null : role)} className={SEC_BUTTON}>
                  {t('designer:canvas.site.changeShort', 'Change')}
                </button>
              </div>
              {faceList === role ? (
                <FaceList
                  label={t('designer:canvas.theme.change', 'Change: {what}', { what: label })}
                  current={family}
                  onChoose={(next) => {
                    run(themeFaceOps(theme, role, next, SITE_SYSTEM_FACES));
                    view.say(t('designer:canvas.theme.faceChosen', '{face} for {what}.', { face: faceName(next), what: label }));
                    setFaceList(null);
                  }}
                  onClose={() => setFaceList(null)}
                />
              ) : null}
            </div>
          );
        }),
      )}

      {section(
        'sizes',
        t('designer:canvas.theme.sizes', 'Text sizes'),
        <>
          <Prop label={t('designer:canvas.theme.scale', 'Text size')}>
            <Seg
              label={t('designer:canvas.theme.scale', 'Text size')}
              disabled={dis}
              value={theme.scale}
              onChange={(value) => run(themeOps(theme, { scale: value }))}
              options={[
                { value: 's', text: t('designer:canvas.theme.smaller', 'Smaller') },
                { value: 'm', text: t('designer:canvas.theme.asDesigned', 'As designed') },
                { value: 'l', text: t('designer:canvas.theme.larger', 'Larger') },
              ]}
            />
          </Prop>
          <Prop label={t('designer:canvas.theme.density', 'Room')}>
            <Seg
              label={t('designer:canvas.theme.density', 'Room')}
              disabled={dis}
              value={theme.density}
              onChange={(value) => run(themeOps(theme, { density: value }))}
              options={[
                { value: 's', text: t('designer:canvas.theme.snug', 'Snug') },
                { value: 'm', text: t('designer:canvas.theme.asDesigned', 'As designed') },
                { value: 'l', text: t('designer:canvas.theme.roomy', 'Roomy') },
              ]}
            />
          </Prop>
        </>,
      )}

      {section(
        'corners',
        t('designer:canvas.style.corners', 'Corners'),
        <Seg
          label={t('designer:canvas.style.corners', 'Corners')}
          disabled={dis}
          value={theme.radius}
          onChange={(value) => run(themeOps(theme, { radius: value }))}
          options={[
            { value: 'none', text: t('designer:canvas.style.none', 'None') },
            { value: 's', text: 'S' },
            { value: 'm', text: 'M' },
            { value: 'l', text: 'L' },
            { value: 'full', text: t('designer:canvas.style.round', 'Round') },
          ]}
        />,
      )}

      {section(
        'shadows',
        t('designer:canvas.theme.shadows', 'Shadows'),
        <Seg
          label={t('designer:canvas.theme.shadows', 'Shadows')}
          disabled={dis}
          value={theme.shadow}
          onChange={(value) => run(themeOps(theme, { shadow: value }))}
          options={[
            { value: 'none', text: t('designer:canvas.style.none', 'None') },
            { value: 'soft', text: t('designer:canvas.style.soft', 'Soft') },
            { value: 'lifted', text: t('designer:canvas.style.lifted', 'Lifted') },
          ]}
        />,
      )}
    </div>
  );
}

/** One token's editor: its hex, a picker, and the contrast of each pair it is drawn in. */
function TokenEditor(props: {
  theme: SiteTheme;
  token: SiteColorToken;
  scheme: 'light' | 'dark';
  schemes: { value: 'light' | 'dark'; text: string }[];
  onScheme: (scheme: 'light' | 'dark') => void;
  disabled: boolean;
  onChange: (hex: string) => void;
}): ReactNode {
  const colors = props.scheme === 'dark' ? (props.theme.colors.dark ?? props.theme.colors.light) : props.theme.colors.light;
  const value = colors[props.token];
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  const bad = draft !== null && normalHex(draft) === null;
  const pairs = THEME_PAIRS.filter((pair) => pair.fg === props.token || pair.bg === props.token).map((pair) => {
    const ratio = contrast(colors[pair.fg], colors[pair.bg]);
    return { ...pair, ratio, ok: ratio >= pair.need };
  });
  const name = tokenName(props.token);
  return (
    <div role="group" aria-label={name} className="flex flex-col gap-2.5 rounded-[10px] border border-border bg-surface-2 p-2.5">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="size-4 rounded border border-border-strong bg-[var(--adm-swatch)]" style={{ '--adm-swatch': value }} />
        <span className="me-auto text-[12.5px] font-extrabold">{name}</span>
        <Seg label={name} value={props.scheme} onChange={props.onScheme} options={props.schemes} />
      </div>
      <div className="flex items-center gap-2">
        <input
          id={`${id}-hex`}
          aria-label={t('designer:canvas.theme.hex', 'Hex value')}
          aria-invalid={bad}
          dir="ltr"
          spellCheck={false}
          readOnly={props.disabled}
          className={`${FIELD} ${MONO} ${bad ? 'border-danger' : ''}`}
          value={draft ?? value}
          onChange={(event) => {
            setDraft(event.target.value);
            const hex = normalHex(event.target.value);
            if (hex !== null && hex !== value) props.onChange(hex);
          }}
          onBlur={() => setDraft(null)}
        />
        <input type="color" aria-label={t('designer:canvas.theme.picker', 'Colour')} disabled={props.disabled} value={value} onChange={(event) => props.onChange(event.target.value)} className="h-8 w-10 shrink-0 cursor-pointer rounded-md border border-border-strong bg-surface" />
      </div>
      {pairs.length === 0 ? null : (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {pairs.map((pair) => (
            <li key={`${pair.fg}-${pair.bg}`} className="flex items-start gap-1.5 text-[11.5px] leading-[1.45]">
              {pair.ok ? <CheckIcon aria-hidden="true" className="mt-px size-3.5 shrink-0 text-pos" /> : <CircleX aria-hidden="true" className="mt-px size-3.5 shrink-0 text-danger" />}
              <span>
                {t('designer:canvas.theme.pair', '{fg} on {bg}: {ratio}:1 (needs {need})', { fg: tokenName(pair.fg), bg: tokenName(pair.bg), ratio: (Math.round(pair.ratio * 10) / 10).toFixed(1), need: String(pair.need) })}
                {pair.ok ? null : <span className="sr-only"> {t('designer:canvas.theme.pairLow', 'Too low.')}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The faces to choose from: a search, then a list box. */
function FaceList(props: { label: string; current: string; onChoose: (family: string) => void; onClose: () => void }): ReactNode {
  const [query, setQuery] = useState('');
  const list = useRef<HTMLUListElement>(null);
  const all = [...THEME_FACES.map((face) => face.family), ...SITE_SYSTEM_FACES];
  const shown = all.filter((family) => faceName(family).toLowerCase().includes(query.trim().toLowerCase()));
  const options = () => Array.from(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
  return (
    <div
      role="dialog"
      aria-label={props.label}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        props.onClose();
      }}
      className="flex flex-col gap-1.5 rounded-[10px] border border-border-strong bg-surface p-1.5 shadow-[0_10px_26px_-8px_rgba(10,10,20,.35)]"
    >
      <div className="flex items-center gap-1.5 rounded-lg border border-fg-subtle bg-surface-2 px-2">
        <Search aria-hidden="true" className="size-3.5 text-fg-muted" />
        <input
          ref={(element) => {
            // The list opened on "Change": its search takes the focus.
            if (element !== null && !element.contains(globalThis.document.activeElement) && globalThis.document.activeElement?.closest('[role="dialog"]') === null) element.focus();
          }}
          aria-label={t('designer:canvas.theme.search', 'Search the faces')}
          placeholder={t('designer:canvas.theme.search', 'Search the faces')}
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown') return;
            event.preventDefault();
            options()[0]?.focus();
          }}
          className="h-8 min-w-0 flex-1 bg-transparent text-[12.5px] outline-none"
        />
      </div>
      <ul
        ref={list}
        role="listbox"
        aria-label={props.label}
        onKeyDown={(event) => {
          const items = options();
          const at = items.indexOf(globalThis.document.activeElement as HTMLElement);
          if (event.key === 'ArrowDown') items[Math.min(at + 1, items.length - 1)]?.focus();
          else if (event.key === 'ArrowUp') items[Math.max(at - 1, 0)]?.focus();
          else if (event.key === 'Enter' || event.key === ' ') {
            const family = items[at]?.dataset['family'];
            if (family !== undefined) props.onChoose(family);
          } else return;
          event.preventDefault();
        }}
        className="m-0 flex max-h-56 list-none flex-col overflow-y-auto p-0"
      >
        {shown.map((family) => (
          <li
            key={family}
            role="option"
            data-family={family}
            aria-selected={family === props.current}
            tabIndex={-1}
            onClick={() => props.onChoose(family)}
            className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-surface-2 focus-visible:bg-surface-2"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-[family-name:var(--adm-font)] text-[13.5px] font-semibold" style={{ '--adm-font': `"${family}", system-ui` }}>
                {faceName(family)}
              </span>
              <span className="text-[10.5px] text-fg-muted">{faceLine(family)}</span>
            </span>
            {family === props.current ? <CheckIcon aria-hidden="true" className="size-[15px] text-accent" /> : null}
          </li>
        ))}
      </ul>
      {shown.length === 0 ? <p className="m-0 px-2 py-1.5 text-[12px] text-fg-muted">{t('designer:canvas.theme.noFace', 'No face has that name.')}</p> : null}
      <button type="button" onClick={props.onClose} className={`self-end ${QUIET}`}>
        {t('designer:canvas.theme.closeList', 'Close')}
      </button>
    </div>
  );
}
