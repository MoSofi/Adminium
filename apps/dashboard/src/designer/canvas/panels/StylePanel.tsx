// SPDX-License-Identifier: MIT
/**
 * STYLE, for the selected element: its name and, for a button or a link,
 * where it goes, for a menu or a form, how it looks; then Size, Layout and Box (what holds others), Text (what
 * has words), Position (where it sits in its stack; the site's header can
 * stand at a side or at the foot, or stick to the top), Visibility per frame, Motion, and a picture's
 * Accessibility.
 *
 * Every value is a token or a word from a closed list. On Tablet or Phone a
 * change is that frame's own: the panel says "Editing: Phone · override",
 * marks each property that differs from Desktop, and "Reset to Desktop"
 * takes the frame's own value off.
 */
import { useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Image as ImageIcon, Info, Link as LinkIcon, Play, Monitor, Smartphone, Square, Tablet } from 'lucide-react';
import { CLICK_NAME_MAX, PROFILE_RULES, SITE_SPACES, SITE_SPLITS, wordText, type SiteColorToken, type SiteFrame, type SiteLink, type SiteLogo, type SiteNode, type SiteOp, type SiteProfile, type SiteStyle, type SiteStyleKey } from '@adminium/site';

import { t } from '../../../i18n/t.js';
import { frameName, nodeChip } from '../names.js';
import type { CanvasDoc } from '../model.js';
import type { CanvasView } from '../useCanvasView.js';
import { Check, FIELD, Pick, Prop, ResetButton, SEC_BUTTON, Section, Seg, Switch } from './controls.js';
import { LinkPicker, linkSummary, type LinkSettings } from './LinkPicker.js';
import { inheritedValue, isContainer, overridden, resetOps, SECTION_KEYS, sectionsFor, shownOn, shownOps, styleKeyOps, TEXT_COLOURS, TEXT_STYLES, valueOn, type StyleSection } from './styleModel.js';

/** A colour token's name, as the Theme panel and Style both say it. */
export function tokenName(token: SiteColorToken): string {
  switch (token) {
    case 'bg':
      return t('designer:canvas.token.bg', 'Page');
    case 'surface':
      return t('designer:canvas.token.surface', 'Surface');
    case 'surface-2':
      return t('designer:canvas.token.surface2', 'Surface 2');
    case 'fg':
      return t('designer:canvas.token.fg', 'Text');
    case 'fg-muted':
      return t('designer:canvas.token.fgMuted', 'Muted');
    case 'border':
      return t('designer:canvas.token.border', 'Line');
    case 'accent':
      return t('designer:canvas.token.accent', 'Accent');
    case 'accent-fg':
      return t('designer:canvas.token.accentFg', 'Text on accent');
    case 'accent-2':
      return t('designer:canvas.token.accent2', 'Accent 2');
    case 'accent-2-fg':
      return t('designer:canvas.token.accent2Fg', 'Text on accent 2');
  }
}

function sectionTitle(section: StyleSection): string {
  switch (section) {
    case 'size':
      return t('designer:canvas.style.size', 'Size');
    case 'layout':
      return t('designer:canvas.style.layout', 'Layout');
    case 'box':
      return t('designer:canvas.style.box', 'Box');
    case 'text':
      return t('designer:canvas.style.text', 'Text');
    case 'position':
      return t('designer:canvas.style.position', 'Position');
    case 'vis':
      return t('designer:canvas.style.visibility', 'Visibility');
    case 'motion':
      return t('designer:canvas.style.motion', 'Motion');
    case 'a11y':
      return t('designer:canvas.style.a11y', 'Accessibility');
  }
}

const none = () => t('designer:canvas.style.none', 'None');
const start = () => t('designer:canvas.style.start', 'Start');
const centre = () => t('designer:canvas.style.centre', 'Centre');
const end = () => t('designer:canvas.style.end', 'End');
const SPACES = () => SITE_SPACES.map((space) => ({ value: space, text: space === 'none' ? none() : space.toUpperCase() }));
const FRAME_ICON = { desktop: Monitor, tablet: Tablet, phone: Smartphone } as const;

export interface StylePanelProps {
  doc: CanvasDoc;
  view: CanvasView;
  node: SiteNode;
  language: string;
  profile: SiteProfile;
  readOnly?: boolean;
  /** The sections closed by hand, kept while the selection changes. */
  closed: ReadonlySet<string>;
  onToggle: (section: string) => void;
  /** The site's settings a link may take an e-mail address or a phone number from. */
  settings?: LinkSettings;
  /** "Swap the picture": Assets opens to choose another file for this picture. */
  onSwapPicture?: (id: string) => void;
  /** The site's pictures, for a link's logo. */
  pictures?: readonly { id: string; label: string }[];
}

export function StylePanel(props: StylePanelProps): ReactNode {
  const { doc, view, node } = props;
  const document = doc.document;
  const frame = view.edited;
  const dis = props.readOnly === true;
  const uid = useId();
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const linkButton = useRef<HTMLButtonElement>(null);

  const run = (ops: SiteOp[], group?: string) => {
    if (ops.length === 0) return;
    const outcome = doc.apply(ops, group);
    if (!outcome.ok) view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
  };
  const set = <K extends SiteStyleKey>(key: K, value: SiteStyle[K] | undefined) => run(styleKeyOps(node, frame, key, value));
  const over = (key: SiteStyleKey) => overridden(node, frame, key);
  const reset = (...keys: SiteStyleKey[]) => () => run(resetOps(node, frame, keys));
  const nodeSet = (key: string, value: unknown, group?: string) => run([value === undefined ? { op: 'set', target: { node: node.id }, key } : { op: 'set', target: { node: node.id }, key, value }], group);
  const bare: SiteNode = { ...node };
  delete bare.name;
  const kindTitle = nodeChip(bare);
  const sameEverywhere = frame === 'desktop' ? undefined : t('designer:canvas.style.sameEverywhere', 'Same on every frame');

  const appearShown = frame === 'desktop' ? (node.motion?.appear ?? 'none') : (valueOn(node, frame, 'appear') ?? node.motion?.appear ?? 'none');

  const headerPlace = valueOn(node, frame, 'place') ?? 'top';

  const sections: Record<StyleSection, () => ReactNode> = {
    size: () => (
      <>
        <Prop label={t('designer:canvas.style.width', 'Width')} over={over('width')} onReset={reset('width')} disabled={dis}>
          <Seg
            label={t('designer:canvas.style.width', 'Width')}
            disabled={dis}
            value={valueOn(node, frame, 'width')}
            onChange={(value) => set('width', value)}
            options={[
              { value: 'auto', text: t('designer:canvas.style.fit', 'Fit') },
              { value: 'full', text: t('designer:canvas.style.fill', 'Fill') },
              { value: 'narrow', text: t('designer:canvas.style.narrow', 'Narrow') },
              { value: 'medium', text: t('designer:canvas.style.medium', 'Medium') },
              { value: 'wide', text: t('designer:canvas.style.wide', 'Wide') },
            ]}
          />
        </Prop>
        {node.kind === 'section' || isContainer(node) || node.kind === 'picture' ? (
          <Prop label={t('designer:canvas.style.height', 'Height')} over={over('height')} onReset={reset('height')} disabled={dis}>
            <Seg
              label={t('designer:canvas.style.height', 'Height')}
              disabled={dis}
              value={valueOn(node, frame, 'height')}
              onChange={(value) => set('height', value)}
              options={[
                { value: 'auto', text: t('designer:canvas.style.fit', 'Fit') },
                { value: 'half', text: t('designer:canvas.style.half', 'Half the screen') },
                { value: 'screen', text: t('designer:canvas.style.screen', 'The whole screen') },
              ]}
            />
          </Prop>
        ) : null}
        {node.kind === 'section' ? (
          <Prop label={t('designer:canvas.style.content', 'Content')} over={over('content')} onReset={reset('content')} disabled={dis}>
            <Seg
              label={t('designer:canvas.style.content', 'Content')}
              disabled={dis}
              value={valueOn(node, frame, 'content')}
              onChange={(value) => set('content', value)}
              options={[
                { value: 'page', text: t('designer:canvas.style.contentPage', 'The page’s width') },
                { value: 'wide', text: t('designer:canvas.style.wide', 'Wide') },
                { value: 'full', text: t('designer:canvas.style.contentFull', 'Edge to edge') },
              ]}
            />
          </Prop>
        ) : null}
        {node.kind === 'picture' ? (
          <>
            {props.onSwapPicture === undefined ? null : (
              <button type="button" disabled={dis} onClick={() => props.onSwapPicture?.(node.id)} className={SEC_BUTTON}>
                <ImageIcon aria-hidden="true" className="size-3.5" />
                {t('designer:canvas.style.swapPicture', 'Swap the picture')}
              </button>
            )}
            <Prop label={t('designer:canvas.style.ratio', 'Shape')} over={over('ratio')} onReset={reset('ratio')} disabled={dis}>
              <Pick
                label={t('designer:canvas.style.ratio', 'Shape')}
                disabled={dis}
                none={t('designer:canvas.style.themes', 'Theme’s')}
                value={valueOn(node, frame, 'ratio')}
                onChange={(value) => set('ratio', value as SiteStyle['ratio'])}
                options={[
                  { value: 'auto', text: t('designer:canvas.style.ratioOwn', 'Its own') },
                  { value: 'square', text: t('designer:canvas.style.square', 'Square') },
                  { value: 'photo', text: t('designer:canvas.style.ratioPhoto', 'Photograph (3:2)') },
                  { value: 'wide', text: t('designer:canvas.style.ratioWide', 'Wide (16:9)') },
                  { value: 'panorama', text: t('designer:canvas.style.ratioPanorama', 'Panorama (21:9)') },
                  { value: 'portrait', text: t('designer:canvas.style.ratioPortrait', 'Portrait (4:5)') },
                  { value: 'tall', text: t('designer:canvas.style.ratioTall', 'Tall (3:4)') },
                  { value: 'fill', text: t('designer:canvas.style.ratioFill', 'The height of its row') },
                ]}
              />
            </Prop>
            <Prop label={t('designer:canvas.style.fitPicture', 'In its box')} over={over('fit')} onReset={reset('fit')} disabled={dis}>
              <Seg
                label={t('designer:canvas.style.fitPicture', 'In its box')}
                disabled={dis}
                value={valueOn(node, frame, 'fit')}
                onChange={(value) => set('fit', value)}
                options={[
                  { value: 'cover', text: t('designer:canvas.style.cover', 'Fill the box') },
                  { value: 'contain', text: t('designer:canvas.style.contain', 'Show it all') },
                ]}
              />
            </Prop>
            <Prop label={t('designer:canvas.style.focus', 'Keep in view')} over={over('focus')} onReset={reset('focus')} disabled={dis}>
              <Pick
                label={t('designer:canvas.style.focus', 'Keep in view')}
                disabled={dis}
                none={t('designer:canvas.style.themes', 'Theme’s')}
                value={valueOn(node, frame, 'focus')}
                onChange={(value) => set('focus', value as SiteStyle['focus'])}
                options={[
                  { value: 'center', text: centre() },
                  { value: 'top', text: t('designer:canvas.style.top', 'Top') },
                  { value: 'bottom', text: t('designer:canvas.style.bottom', 'Bottom') },
                  { value: 'start', text: start() },
                  { value: 'end', text: end() },
                ]}
              />
            </Prop>
            <Prop label={t('designer:canvas.style.layer', 'Place')} over={over('layer')} onReset={reset('layer')} disabled={dis}>
              <Seg
                label={t('designer:canvas.style.layer', 'Place')}
                disabled={dis}
                value={valueOn(node, frame, 'layer')}
                onChange={(value) => set('layer', value)}
                options={[
                  { value: 'flow', text: t('designer:canvas.style.layerFlow', 'In the page') },
                  { value: 'behind', text: t('designer:canvas.style.layerBehind', 'Behind the rest') },
                  { value: 'front', text: t('designer:canvas.style.layerFront', 'Before the rest') },
                ]}
              />
            </Prop>
            <Switch label={t('designer:canvas.style.mirror', 'Turn over in languages written from the right')} disabled={dis} on={valueOn(node, frame, 'mirror') === true} onChange={(on) => set('mirror', frame === 'desktop' && !on ? undefined : on)} over={over('mirror')} onReset={reset('mirror')} />
          </>
        ) : null}
      </>
    ),
    layout: () => (
      <>
        {node.kind === 'grid' || node.kind === 'rows' ? (
          <Prop label={t('designer:canvas.style.columns', 'Columns')} over={over('columns')} onReset={reset('columns')} disabled={dis}>
            <Seg label={t('designer:canvas.style.columns', 'Columns')} mono disabled={dis} value={valueOn(node, frame, 'columns')} onChange={(value) => set('columns', value)} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, text: String(n) }))} />
          </Prop>
        ) : (
          <Prop label={t('designer:canvas.style.direction', 'Direction')} over={over('direction')} onReset={reset('direction')} disabled={dis}>
            <Seg
              label={t('designer:canvas.style.direction', 'Direction')}
              disabled={dis}
              value={valueOn(node, frame, 'direction')}
              onChange={(value) => set('direction', value)}
              options={[
                { value: 'column', text: t('designer:canvas.style.down', 'Down') },
                { value: 'row', text: t('designer:canvas.style.across', 'Across') },
              ]}
            />
          </Prop>
        )}
        {node.kind === 'grid' ? (
          <Prop label={t('designer:canvas.style.split', 'Two columns')} over={over('split')} onReset={reset('split')} disabled={dis}>
            <Pick label={t('designer:canvas.style.split', 'Two columns')} mono disabled={dis} none={t('designer:canvas.style.splitNone', 'Equal')} value={valueOn(node, frame, 'split')} onChange={(value) => set('split', value as SiteStyle['split'])} options={SITE_SPLITS.map((split) => ({ value: split, text: split.replace('-', ' : ') }))} />
          </Prop>
        ) : null}
        <div className="grid grid-cols-2 gap-2.5">
          <Prop label={t('designer:canvas.style.gap', 'Gap')} over={over('gap')} onReset={reset('gap')} disabled={dis}>
            <Pick label={t('designer:canvas.style.gap', 'Gap')} mono disabled={dis} none={t('designer:canvas.style.themes', 'Theme’s')} value={valueOn(node, frame, 'gap')} onChange={(value) => set('gap', value as SiteStyle['gap'])} options={SPACES()} />
          </Prop>
          <Prop label={t('designer:canvas.style.padding', 'Padding')} over={over('padding')} onReset={reset('padding')} disabled={dis}>
            <Pick label={t('designer:canvas.style.padding', 'Padding')} mono disabled={dis} none={t('designer:canvas.style.themes', 'Theme’s')} value={valueOn(node, frame, 'padding')} onChange={(value) => set('padding', value as SiteStyle['padding'])} options={SPACES()} />
          </Prop>
        </div>
        <Prop label={t('designer:canvas.style.align', 'Alignment')} over={over('align')} onReset={reset('align')} disabled={dis}>
          <Seg
            label={t('designer:canvas.style.align', 'Alignment')}
            disabled={dis}
            value={valueOn(node, frame, 'align')}
            onChange={(value) => set('align', value)}
            options={[
              { value: 'start', text: start() },
              { value: 'center', text: centre() },
              { value: 'end', text: end() },
              { value: 'stretch', text: t('designer:canvas.style.stretch', 'Stretch') },
            ]}
          />
        </Prop>
        {frame === 'desktop' ? (
          <Switch label={t('designer:canvas.style.keepPlaces', 'Keep the places in languages written from the right')} disabled={dis} on={node.style?.mirror === false} onChange={(on) => set('mirror', on ? false : undefined)} />
        ) : null}
      </>
    ),
    box: () => (
      <>
        <Prop label={t('designer:canvas.style.background', 'Background')} over={over('background')} onReset={reset('background')} disabled={dis}>
          <Pick
            label={t('designer:canvas.style.background', 'Background')}
            disabled={dis}
            none={t('designer:canvas.style.themes', 'Theme’s')}
            value={valueOn(node, frame, 'background')}
            onChange={(value) => set('background', value as SiteStyle['background'])}
            options={[{ value: 'none', text: none() }, ...(['bg', 'surface', 'surface-2', 'accent', 'accent-2'] as const).map((token) => ({ value: token, text: tokenName(token) }))]}
          />
        </Prop>
        {node.kind === 'section' || node.kind === 'stack' ? (
          <Prop label={t('designer:canvas.style.shade', 'Darken the picture behind')} over={over('shade')} onReset={reset('shade')} disabled={dis}>
            <Pick
              label={t('designer:canvas.style.shade', 'Darken the picture behind')}
              disabled={dis}
              none={none()}
              value={valueOn(node, frame, 'shade')}
              onChange={(value) => set('shade', value as SiteStyle['shade'])}
              options={[
                { value: 'soft', text: t('designer:canvas.style.soft', 'Soft') },
                { value: 'medium', text: t('designer:canvas.style.medium', 'Medium') },
                { value: 'strong', text: t('designer:canvas.style.strong', 'Strong') },
                { value: 'start', text: t('designer:canvas.style.shadeStart', 'From the start') },
                { value: 'end', text: t('designer:canvas.style.shadeEnd', 'From the end') },
                { value: 'bottom', text: t('designer:canvas.style.shadeBottom', 'From below') },
              ]}
            />
          </Prop>
        ) : null}
        <Prop label={t('designer:canvas.style.corners', 'Corners')} over={over('radius')} onReset={reset('radius')} disabled={dis}>
          <Seg
            label={t('designer:canvas.style.corners', 'Corners')}
            disabled={dis}
            value={valueOn(node, frame, 'radius')}
            onChange={(value) => set('radius', value)}
            options={[
              { value: 'none', text: none() },
              { value: 's', text: 'S' },
              { value: 'm', text: 'M' },
              { value: 'l', text: 'L' },
              { value: 'full', text: t('designer:canvas.style.round', 'Round') },
            ]}
          />
        </Prop>
        <Prop label={t('designer:canvas.style.shadow', 'Shadow')} over={over('shadow')} onReset={reset('shadow')} disabled={dis}>
          <Seg
            label={t('designer:canvas.style.shadow', 'Shadow')}
            disabled={dis}
            value={valueOn(node, frame, 'shadow')}
            onChange={(value) => set('shadow', value)}
            options={[
              { value: 'none', text: none() },
              { value: 'soft', text: t('designer:canvas.style.soft', 'Soft') },
              { value: 'lifted', text: t('designer:canvas.style.lifted', 'Lifted') },
            ]}
          />
        </Prop>
        <Switch label={t('designer:canvas.style.border', 'Border')} disabled={dis} on={valueOn(node, frame, 'border') === true} onChange={(on) => set('border', on ? true : undefined)} over={over('border')} onReset={reset('border')} />
      </>
    ),
    text: () => (
      <>
        <Prop label={t('designer:canvas.style.textStyle', 'Text style')} over={over('textSize')} onReset={reset('textSize')} disabled={dis}>
          <Pick
            label={t('designer:canvas.style.textStyle', 'Text style')}
            disabled={dis}
            none={t('designer:canvas.style.themes', 'Theme’s')}
            value={valueOn(node, frame, 'textSize')}
            onChange={(value) => set('textSize', value as SiteStyle['textSize'])}
            options={TEXT_STYLES.map(([name, size]) => ({ value: size, text: textStyleName(name) }))}
          />
        </Prop>
        <Prop label={t('designer:canvas.style.colour', 'Colour')} over={over('color')} onReset={reset('color')} disabled={dis}>
          <Seg label={t('designer:canvas.style.colour', 'Colour')} disabled={dis} value={valueOn(node, frame, 'color')} onChange={(value) => set('color', value)} options={TEXT_COLOURS.map((token) => ({ value: token, text: tokenName(token) }))} />
        </Prop>
        <Prop label={t('designer:canvas.style.textAlign', 'Align the text')} over={over('textAlign')} onReset={reset('textAlign')} disabled={dis}>
          <Seg
            label={t('designer:canvas.style.textAlign', 'Align the text')}
            disabled={dis}
            value={valueOn(node, frame, 'textAlign')}
            onChange={(value) => set('textAlign', value)}
            options={[
              { value: 'start', text: start() },
              { value: 'center', text: centre() },
              { value: 'end', text: end() },
            ]}
          />
        </Prop>
        {node.kind === 'text' && node.as === 'heading' ? (
          <Prop label={t('designer:canvas.style.level', 'Level')} note={sameEverywhere}>
            <Seg label={t('designer:canvas.style.level', 'Level')} mono disabled={dis} value={node.level} onChange={(value) => nodeSet('level', value)} options={([1, 2, 3, 4, 5, 6] as const).map((n) => ({ value: n, text: `H${String(n)}` }))} />
          </Prop>
        ) : null}
      </>
    ),
    position: () => (
      <>
        {node.kind === 'section' ? null : (
          <Prop label={t('designer:canvas.style.alignStack', 'Align in its stack')} over={over('self')} onReset={reset('self')} disabled={dis}>
            <Seg
              label={t('designer:canvas.style.alignStack', 'Align in its stack')}
              disabled={dis}
              value={valueOn(node, frame, 'self')}
              onChange={(value) => set('self', value)}
              options={[
                { value: 'start', text: start() },
                { value: 'center', text: centre() },
                { value: 'end', text: end() },
                { value: 'stretch', text: t('designer:canvas.style.stretch', 'Stretch') },
              ]}
            />
          </Prop>
        )}
        {node.kind === 'section' ? null : (
          <Prop label={t('designer:canvas.style.order', 'Order')} over={over('order')} onReset={reset('order')} disabled={dis}>
            <Seg
              label={t('designer:canvas.style.order', 'Order')}
              disabled={dis}
              value={valueOn(node, frame, 'order')}
              onChange={(value) => set('order', value)}
              options={[
                { value: 'first', text: t('designer:canvas.style.orderFirst', 'First') },
                { value: 'auto', text: t('designer:canvas.style.orderAuto', 'As written') },
                { value: 'last', text: t('designer:canvas.style.orderLast', 'Last') },
              ]}
            />
          </Prop>
        )}
        {document.header?.id === node.id ? (
          <>
          <Prop label={t('designer:canvas.style.place', 'Where it stands')} over={over('place')} onReset={reset('place')} disabled={dis}>
            <Seg
              label={t('designer:canvas.style.place', 'Where it stands')}
              disabled={dis}
              value={headerPlace}
              onChange={(value) => set('place', frame === 'desktop' && value === 'top' ? undefined : value)}
              options={[
                { value: 'top', text: t('designer:canvas.style.top', 'Top') },
                { value: 'start', text: start() },
                { value: 'end', text: end() },
                { value: 'bottom', text: t('designer:canvas.style.bottom', 'Bottom') },
              ]}
            />
          </Prop>
          {headerPlace === 'top' ? <Switch label={t('designer:canvas.style.stick', 'Stick to the top')} disabled={dis} on={valueOn(node, frame, 'sticky') === true} onChange={(on) => set('sticky', frame === 'desktop' && !on ? undefined : on)} over={over('sticky')} onReset={reset('sticky')} /> : null}
          <Switch label={t('designer:canvas.style.overFirst', 'Lie over the first section')} disabled={dis} on={valueOn(node, frame, 'layer') === 'front'} onChange={(on) => set('layer', on ? 'front' : frame === 'desktop' ? undefined : 'flow')} over={over('layer')} onReset={reset('layer')} />
          </>
        ) : node.kind === 'stack' || node.kind === 'picture' ? (
          <Switch label={t('designer:canvas.style.stay', 'Stay in view while the page scrolls')} disabled={dis} on={valueOn(node, frame, 'sticky') === true} onChange={(on) => set('sticky', frame === 'desktop' && !on ? undefined : on)} over={over('sticky')} onReset={reset('sticky')} />
        ) : null}
      </>
    ),
    vis: () => (
      <>
        {over('visible') ? (
          <div className="flex min-h-5 items-center gap-1.5">
            <span role="img" aria-label={t('designer:canvas.style.differs', 'Differs from Desktop')} className="size-[7px] shrink-0 rounded-full bg-accent" />
            <span className="text-[12px] font-bold text-fg-muted">{t('designer:canvas.style.visibility', 'Visibility')}</span>
            <ResetButton label={t('designer:canvas.style.visibility', 'Visibility')} onReset={reset('visible')} disabled={dis} />
          </div>
        ) : null}
        <div role="group" aria-label={t('designer:canvas.style.shownOn', 'Shown on')} className="flex flex-wrap gap-1.5">
          {(['desktop', 'tablet', 'phone'] as const).map((one: SiteFrame) => {
            const Icon = FRAME_ICON[one];
            const shown = shownOn(node, one);
            return (
              <button
                key={one}
                type="button"
                aria-pressed={shown}
                disabled={dis}
                onClick={() => run(shownOps(node, one, !shown))}
                className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-bold disabled:cursor-not-allowed disabled:opacity-55 ${shown ? 'border-accent bg-accent-soft text-fg' : 'border-border-strong bg-surface text-fg-muted line-through'}`}
              >
                <Icon aria-hidden="true" className="size-[13px]" />
                {frameName(one)}
              </button>
            );
          })}
        </div>
      </>
    ),
    motion: () => (
      <>
        <Prop label={t('designer:canvas.style.appear', 'Appear')} over={over('appear')} onReset={reset('appear')} disabled={dis}>
          <Pick
            label={t('designer:canvas.style.appear', 'Appear')}
            disabled={dis}
            none={none()}
            value={appearShown === 'none' ? undefined : appearShown}
            onChange={(picked) => {
              const value = picked ?? 'none';
              if (frame === 'desktop') nodeSet('motion', motionWith(node, { appear: value === 'none' ? undefined : value }));
              else {
                const below = inheritedValue(node, frame, 'appear') ?? node.motion?.appear ?? 'none';
                run(styleKeyOps(node, frame, 'appear', value === below ? undefined : (value as SiteStyle['appear'])));
              }
            }}
            options={[
              { value: 'fade', text: t('designer:canvas.style.fade', 'Fade') },
              { value: 'slide-up', text: t('designer:canvas.style.slideUp', 'Slide up') },
              { value: 'scale-in', text: t('designer:canvas.style.scaleIn', 'Scale in') },
              { value: 'unveil', text: t('designer:canvas.style.unveil', 'Uncover') },
              { value: 'drop', text: t('designer:canvas.style.drop', 'Drop in') },
              ...(node.kind === 'text' && node.as === 'heading' ? [{ value: 'words', text: t('designer:canvas.style.byWord', 'Word by word') }] : []),
            ]}
          />
        </Prop>
        {node.kind === 'stack' ? <Check label={t('designer:canvas.style.ticker', 'Run past in one line, without end')} disabled={dis} checked={node.motion?.ticker === true} onChange={(on) => nodeSet('motion', motionWith(node, { ticker: on ? true : undefined }))} /> : null}
        {isContainer(node) ? <Check label={t('designer:canvas.style.stagger', 'Stagger the items')} disabled={dis} checked={node.motion?.stagger === true} onChange={(on) => nodeSet('motion', motionWith(node, { stagger: on ? true : undefined }))} /> : null}
        <Prop label={t('designer:canvas.style.hover', 'Hover')} note={sameEverywhere}>
          <Pick
            label={t('designer:canvas.style.hover', 'Hover')}
            disabled={dis}
            none={none()}
            value={node.motion?.hover}
            onChange={(value) => nodeSet('motion', motionWith(node, { hover: value }))}
            options={[
              { value: 'lift', text: t('designer:canvas.style.lift', 'Lift') },
              { value: 'tint', text: t('designer:canvas.style.tint', 'Tint') },
              { value: 'grow', text: t('designer:canvas.style.grow', 'Grow') },
              { value: 'zoom', text: t('designer:canvas.style.zoom', 'Zoom the picture') },
              { value: 'pull', text: t('designer:canvas.style.pull', 'Pull out') },
              { value: 'play', text: t('designer:canvas.style.film', 'Run its film') },
            ]}
          />
        </Prop>
        <Prop label={t('designer:canvas.style.idle', 'At rest')} note={sameEverywhere}>
          <Pick
            label={t('designer:canvas.style.idle', 'At rest')}
            disabled={dis}
            none={none()}
            value={node.motion?.idle}
            onChange={(value) => nodeSet('motion', motionWith(node, { idle: value }))}
            options={[
              { value: 'float', text: t('designer:canvas.style.float', 'Float') },
              { value: 'breathe', text: t('designer:canvas.style.breathe', 'Breathe') },
              { value: 'sway', text: t('designer:canvas.style.sway', 'Sway') },
              { value: 'spin', text: t('designer:canvas.style.spin', 'Turn slowly') },
              { value: 'play', text: t('designer:canvas.style.film', 'Run its film') },
            ]}
          />
        </Prop>
        <Prop label={t('designer:canvas.style.pointer', 'With the pointer')} note={sameEverywhere}>
          <Pick
            label={t('designer:canvas.style.pointer', 'With the pointer')}
            disabled={dis}
            none={none()}
            value={node.motion?.pointer}
            onChange={(value) => nodeSet('motion', motionWith(node, { pointer: value }))}
            options={[
              { value: 'far', text: t('designer:canvas.style.far', 'A little, as if far away') },
              { value: 'near', text: t('designer:canvas.style.near', 'More, as if near') },
              { value: 'tilt', text: t('designer:canvas.style.tilt', 'Lean towards it') },
              { value: 'play', text: t('designer:canvas.style.film', 'Run its film') },
            ]}
          />
        </Prop>
        <Prop label={t('designer:canvas.style.scroll', 'With the scroll')} note={sameEverywhere}>
          <Pick
            label={t('designer:canvas.style.scroll', 'With the scroll')}
            disabled={dis}
            none={none()}
            value={node.motion?.scroll}
            onChange={(value) => nodeSet('motion', motionWith(node, { scroll: value }))}
            options={[
              { value: 'drift', text: t('designer:canvas.style.drift', 'The picture drifts in its frame') },
              { value: 'grow', text: t('designer:canvas.style.widen', 'Grow to full size') },
              { value: 'turn', text: t('designer:canvas.style.turn', 'Turn') },
              { value: 'aside', text: t('designer:canvas.style.aside', 'Move aside') },
              { value: 'play', text: t('designer:canvas.style.film', 'Run its film') },
              { value: 'hold', text: t('designer:canvas.style.hold', 'Hold the section still for a while') },
              { value: 'steps', text: t('designer:canvas.style.steps', 'Show its parts one after another') },
              { value: 'across', text: t('designer:canvas.style.past', 'Move its parts past sideways') },
            ]}
          />
        </Prop>
        <Prop label={t('designer:canvas.style.press', 'Press')}>
          <Seg
            label={t('designer:canvas.style.press', 'Press')}
            disabled={dis}
            value={node.motion?.press ?? 'none'}
            onChange={(value) => nodeSet('motion', motionWith(node, { press: value === 'none' ? undefined : value }))}
            options={[
              { value: 'none', text: none() },
              { value: 'shrink', text: t('designer:canvas.style.pressIn', 'Press in') },
            ]}
          />
        </Prop>
        <Prop label={t('designer:canvas.style.smooth', 'Smooth changes')}>
          <Seg
            label={t('designer:canvas.style.smooth', 'Smooth changes')}
            disabled={dis}
            value={node.motion?.transition ?? 'none'}
            onChange={(value) => nodeSet('motion', motionWith(node, { transition: value === 'none' ? undefined : value }))}
            options={[
              { value: 'none', text: none() },
              { value: 'colour', text: t('designer:canvas.style.colour', 'Colour') },
              { value: 'size', text: t('designer:canvas.style.size', 'Size') },
            ]}
          />
        </Prop>
        <button
          type="button"
          aria-pressed={view.playing}
          disabled={dis}
          onClick={() => {
            view.play();
            view.say(t('designer:canvas.style.playing', 'Playing the motion once.'));
          }}
          className={`${SEC_BUTTON} self-start ${view.playing ? 'border-accent bg-accent text-accent-fg hover:bg-accent' : ''}`}
        >
          <Play aria-hidden="true" className="size-[13px] rtl:-scale-x-100" />
          {t('designer:canvas.style.play', 'Play')}
        </button>
        <p className="m-0 flex items-start gap-1.5 text-[11.5px] leading-[1.45] text-fg-muted">
          <Info aria-hidden="true" className="mt-px size-[13px] shrink-0" />
          {t('designer:canvas.style.lessMotion', 'Visitors who ask for less motion see none.')}
        </p>
      </>
    ),
    a11y: () => (node.kind === 'picture' ? <PictureWords doc={doc} view={view} node={node} language={props.language} disabled={dis} /> : null),
  };

  const link = node.kind === 'button' || node.kind === 'link' ? node.link : undefined;
  const allowed = PROFILE_RULES[props.profile].links;

  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-border px-3.5 py-3">
        {frame === 'desktop' ? null : (
          <div role="status" className="flex items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 py-1.5 text-[12px] font-bold text-fg">
            {frame === 'phone' ? <Smartphone aria-hidden="true" className="size-3.5" /> : <Tablet aria-hidden="true" className="size-3.5" />}
            {t('designer:canvas.style.editingOverride', 'Editing: {frame} · override', { frame: frameName(frame) })}
          </div>
        )}
        <div className="flex items-center gap-2">
          <Square aria-hidden="true" className="size-[15px] text-fg-muted" />
          <h2 className="m-0 text-[14px] font-extrabold">{kindTitle}</h2>
        </div>
        <Prop label={t('designer:canvas.style.name', 'Name')}>
          <input
            id={`${uid}-name`}
            aria-label={t('designer:canvas.style.name', 'Name')}
            className={FIELD}
            readOnly={dis}
            value={nameDraft ?? node.name ?? ''}
            placeholder={kindTitle}
            onChange={(event) => {
              setNameDraft(event.target.value);
              const name = event.target.value.trim();
              nodeSet('name', name === '' ? undefined : event.target.value.slice(0, 80), `name-${node.id}`);
            }}
            onBlur={() => setNameDraft(null)}
          />
        </Prop>
        {link === undefined ? null : (
          <Prop label={t('designer:canvas.style.link', 'Link')}>
            <div className="relative">
              <button
                ref={linkButton}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={linkOpen}
                disabled={dis}
                onClick={() => setLinkOpen((open) => !open)}
                className="flex h-8 w-full items-center gap-2 rounded-[9px] border border-fg-subtle bg-surface-2 px-2.5 text-start text-[12.5px] font-semibold disabled:cursor-not-allowed disabled:opacity-55"
              >
                <LinkIcon aria-hidden="true" className="size-3.5 shrink-0 text-fg-muted" />
                <span className="min-w-0 flex-1 truncate">{linkSummary(document, link, props.language)}</span>
                <ChevronDown aria-hidden="true" className="size-[13px] shrink-0 text-fg-muted" />
              </button>
              {linkOpen ? (
                <LinkPicker
                  document={document}
                  nodeId={node.id}
                  link={link}
                  language={props.language}
                  allowed={allowed}
                  settings={props.settings ?? { mail: [], tel: [] }}
                  onChange={(next: SiteLink) => nodeSet('link', next, `link-${node.id}`)}
                  onClose={() => {
                    setLinkOpen(false);
                    linkButton.current?.focus();
                  }}
                />
              ) : null}
            </div>
          </Prop>
        )}
        {props.profile === 'site' ? <Look node={node} disabled={dis} onChange={(look) => nodeSet('look', look)} /> : null}
        {node.kind === 'link' && props.profile === 'site' ? <LinkLogo logo={node.logo} pictures={props.pictures ?? []} disabled={dis} onChange={(logo) => nodeSet('logo', logo)} /> : null}
        {node.kind === 'button' || node.kind === 'link' ? <CountClicks node={node} document={document} language={props.language} disabled={dis} onChange={(name) => nodeSet('measure', name, `measure-${node.id}`)} /> : null}
      </div>
      {sectionsFor(document, node).map((section) => {
        const body = sections[section]();
        if (body === null) return null;
        return (
          <Section key={section} id={`${uid}-${section}`} title={sectionTitle(section)} open={!props.closed.has(section)} onToggle={() => props.onToggle(section)}>
            {frame !== 'desktop' && SECTION_KEYS[section].some(over) && SECTION_KEYS[section].length > 1 ? (
              <div className="-mt-1 flex">
                <button type="button" disabled={dis} onClick={reset(...SECTION_KEYS[section])} className="ms-auto text-[11.5px] font-bold text-accent underline-offset-2 hover:underline">
                  {t('designer:canvas.style.resetSection', 'Reset {section} to Desktop', { section: sectionTitle(section) })}
                </button>
              </div>
            ) : null}
            {body}
          </Section>
        );
      })}
    </div>
  );
}

/** How a menu or one of the site's own forms looks, from the format's closed lists. */
function Look({ node, disabled, onChange }: { node: SiteNode; disabled: boolean; onChange: (look: string | undefined) => void }): ReactNode {
  const label = t('designer:canvas.style.look', 'Look');
  if (node.kind === 'nav')
    return (
      <Prop label={label}>
        <Pick
          label={label}
          disabled={disabled}
          none={t('designer:canvas.style.usual', 'What suits its place')}
          value={node.look}
          onChange={onChange}
          options={[
            { value: 'line', text: t('designer:canvas.style.navLine', 'In one line') },
            { value: 'list', text: t('designer:canvas.style.navList', 'One under another') },
            { value: 'keys', text: t('designer:canvas.style.navKeys', 'Keys') },
            { value: 'pads', text: t('designer:canvas.style.navPads', 'Soft pads') },
          ]}
        />
      </Prop>
    );
  if (node.kind === 'form' && 'entry' in node)
    return (
      <Prop label={label}>
        <Pick
          label={label}
          disabled={disabled}
          value={node.look ?? 'boxes'}
          onChange={(look) => onChange(look === 'boxes' ? undefined : look)}
          options={[
            { value: 'boxes', text: t('designer:canvas.style.formBoxes', 'Boxes') },
            { value: 'lines', text: t('designer:canvas.style.formLines', 'Lines to write on') },
            { value: 'sentence', text: t('designer:canvas.style.formSentence', 'A sentence with gaps') },
            { value: 'tiles', text: t('designer:canvas.style.formTiles', 'Choices as tiles') },
          ]}
        />
      </Prop>
    );
  return null;
}

/** A link's logo: one of the site's pictures in place of its words, and another for a dark page. */
function LinkLogo(props: { logo: SiteLogo | undefined; pictures: readonly { id: string; label: string }[]; disabled: boolean; onChange: (logo: SiteLogo | undefined) => void }): ReactNode {
  const { logo } = props;
  if (logo === undefined && props.pictures.length === 0) return null;
  const options = props.pictures.map((one) => ({ value: one.id, text: one.label }));
  const label = t('designer:canvas.style.logo', 'Logo');
  const dark = t('designer:canvas.style.logoDark', 'Logo on a dark page');
  return (
    <>
      <Prop label={label}>
        <Pick label={label} disabled={props.disabled} none={t('designer:canvas.style.logoNone', 'None: the link’s words')} value={logo?.src} options={options} onChange={(src) => props.onChange(src === undefined ? undefined : { ...logo, src })} />
      </Prop>
      {logo === undefined ? null : (
        <Prop label={dark}>
          <Pick label={dark} disabled={props.disabled} none={t('designer:canvas.style.logoSame', 'The same one')} value={logo.dark} options={options} onChange={(src) => props.onChange(src === undefined ? { src: logo.src } : { src: logo.src, dark: src })} />
        </Prop>
      )}
    </>
  );
}

/** A name a click may be counted under: one line, its ends trimmed, at most {@link CLICK_NAME_MAX} characters. */
export function clickNameOf(text: string): string {
  // Control characters and direction overrides become spaces.
  const odd = (code: number): boolean => code < 0x20 || (code >= 0x7f && code <= 0x9f) || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
  const plain = Array.from(text, (char) => (odd(char.codePointAt(0) ?? 0) ? ' ' : char)).join('');
  return plain.trim().slice(0, CLICK_NAME_MAX).trim();
}

/**
 * "Count clicks" on a button or a link: on, its clicks are counted under the
 * name written here (its words to start with), and show in Analytics ›
 * Visitors. The name is the page's own: a click is never counted under one a
 * browser sends.
 */
function CountClicks({ node, document, language, disabled, onChange }: { node: Extract<SiteNode, { kind: 'button' | 'link' }>; document: CanvasDoc['document']; language: string; disabled: boolean; onChange: (name: string | undefined) => void }): ReactNode {
  const [draft, setDraft] = useState<string | null>(null);
  const on = node.measure !== undefined;
  const label = t('designer:canvas.style.countClicks', 'Count clicks');
  const fallback = (): string => clickNameOf(wordText(document, node.label, language)) || clickNameOf(node.name ?? '') || node.id;
  return (
    <div className="flex flex-col gap-2">
      <Switch label={label} disabled={disabled} on={on} onChange={(next) => onChange(next ? fallback() : undefined)} />
      {on ? (
        <>
          <Prop label={t('designer:canvas.style.countedAs', 'Counted as')}>
            <input
              aria-label={t('designer:canvas.style.countedAs', 'Counted as')}
              className={FIELD}
              readOnly={disabled}
              maxLength={CLICK_NAME_MAX}
              value={draft ?? node.measure ?? ''}
              onChange={(event) => {
                setDraft(event.target.value);
                const name = clickNameOf(event.target.value);
                if (name !== '') onChange(name);
              }}
              onBlur={() => setDraft(null)}
            />
          </Prop>
          <p className="m-0 flex items-start gap-1.5 text-[11.5px] leading-[1.45] text-fg-muted">
            <Info aria-hidden="true" className="mt-px size-[13px] shrink-0" />
            {t('designer:canvas.style.countClicksHint', 'Counted under this name once the page is published, only for visitors who said yes to measuring. See them in Analytics › Visitors.')}
          </p>
        </>
      ) : null}
    </div>
  );
}

function textStyleName(name: (typeof TEXT_STYLES)[number][0]): string {
  switch (name) {
    case 'poster':
      return t('designer:canvas.style.poster', 'Poster, largest');
    case 'banner':
      return t('designer:canvas.style.banner', 'Poster, large');
    case 'title':
      return t('designer:canvas.style.posterSmall', 'Poster');
    case 'display':
      return t('designer:canvas.style.display', 'Display');
    case 'h1':
      return t('designer:canvas.style.h1', 'Heading 1');
    case 'h2':
      return t('designer:canvas.style.h2', 'Heading 2');
    case 'body':
      return t('designer:canvas.style.body', 'Body');
    case 'small':
      return t('designer:canvas.style.small', 'Small');
  }
}

/** A node's motion with some of it changed; an empty motion is taken off. */
function motionWith(node: SiteNode, change: Partial<Record<keyof NonNullable<SiteNode['motion']>, unknown>>): SiteNode['motion'] {
  const next: Record<string, unknown> = { ...node.motion };
  for (const [key, value] of Object.entries(change)) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  return Object.keys(next).length === 0 ? undefined : (next as SiteNode['motion']);
}

/** A picture's words for people who can't see it, in the language being edited, or "Decorative". */
function PictureWords(props: { doc: CanvasDoc; view: CanvasView; node: Extract<SiteNode, { kind: 'picture' }>; language: string; disabled: boolean }): ReactNode {
  const { doc, node } = props;
  const picture = node.picture;
  const decorative = 'decorative' in picture;
  const [describing, setDescribing] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  const key = 'alt' in picture ? picture.alt : null;
  const own = key === null ? undefined : doc.document.words[props.language]?.[key];
  const run = (ops: SiteOp[], group?: string) => {
    const outcome = doc.apply(ops, group);
    if (!outcome.ok) props.view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
  };
  const credit = picture.credit === undefined ? {} : { credit: picture.credit };
  return (
    <>
      {decorative && !describing ? null : (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id} className="text-[12px] font-bold text-fg-muted">
            {t('designer:canvas.style.alt', 'Alt text')}
          </label>
          <textarea
            id={id}
            rows={2}
            readOnly={props.disabled}
            maxLength={300}
            value={draft ?? (typeof own === 'string' ? own : '')}
            placeholder={key === null ? '' : wordText(doc.document, key, props.language)}
            onChange={(event) => {
              const text = event.target.value;
              setDraft(text);
              if (text.trim() === '' && props.language === doc.document.defaultLanguage) return;
              if (key === null) {
                // The first words make the picture a described one.
                const words = doc.document.words[doc.document.defaultLanguage] ?? {};
                let fresh = `${node.id}.alt`;
                for (let n = 2; Object.hasOwn(words, fresh); n += 1) fresh = `${node.id}.alt-${String(n)}`;
                // The first language holds every word: a description begun in another starts there too.
                const first: SiteOp[] = props.language === doc.document.defaultLanguage ? [] : [{ op: 'word', language: doc.document.defaultLanguage, key: fresh, value: text }];
                run([...first, { op: 'word', language: props.language, key: fresh, value: text }, { op: 'set', target: { node: node.id }, key: 'picture', value: { src: picture.src, alt: fresh, ...credit } }], `alt-${node.id}`);
                setDescribing(false);
              } else run([{ op: 'word', language: props.language, key, value: text.trim() === '' ? null : text }], `alt-${node.id}`);
            }}
            onBlur={() => setDraft(null)}
            className="min-h-14 w-full rounded-[9px] border border-fg-subtle bg-surface-2 px-2.5 py-2 text-[12.5px] leading-[1.45] text-fg"
          />
        </div>
      )}
      <Check
        label={t('designer:canvas.style.decorative', 'Decorative')}
        disabled={props.disabled}
        checked={decorative && !describing}
        onChange={(on) => {
          if (on) {
            setDescribing(false);
            if (!decorative) run([{ op: 'set', target: { node: node.id }, key: 'picture', value: { src: picture.src, decorative: true, ...credit } }]);
          } else setDescribing(true);
        }}
      />
    </>
  );
}
