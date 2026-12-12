// SPDX-License-Identifier: MIT
/**
 * Visit counting on an app's customer side, as a shop draws it: the band at the foot (wide, a phone, Arabic), the
 * Choose sheet, the panel from the footer's "Visit counting", and the line where a measure only tells the visitor.
 * A sample shop page around it, in the workspace tokens (a skin's tokens have the same names). The words are the
 * server's own (`@adminium/legal-kit`); a fake public client answers as the server would; nothing asks a server.
 * Dark and right-to-left page chrome come from the Storybook globals and the VRT matrix.
 */
import { useEffect, useMemo, useRef, type ReactNode } from 'react';

import { visitBannerWords } from '../../legal-kit/src/visit-notice.js';
import { VisitBanner, VisitCountingLink, type VisitChoiceClient, type VisitChoiceHere } from '../src/visits.js';

type Sample = Omit<VisitChoiceHere, 'words'>;

const ASKED: Sample = { state: 'ok', ask: ['measure', 'remember', 'link'], groups: ['measure', 'remember', 'link'], said: {}, optOut: false, footer: true, notice: false, held: false, since: {}, privacyNotice: 'https://marrowlane.example/privacy' };
const ANSWERED: Sample = { ...ASKED, ask: [], said: { measure: 'no', remember: 'yes', link: 'no' }, held: true, since: { remember: Date.UTC(2026, 11, 8) } };
const TOLD: Sample = { ...ASKED, ask: [], groups: ['measure'], notice: true };

/** A public client whose server holds `sample`, in `language`'s words, and takes answers as the server would. */
function sampleClient(sample: Sample, language: string): VisitChoiceClient {
  let read: VisitChoiceHere = { ...sample, words: visitBannerWords(language) };
  return {
    visitChoice: async () => read,
    answerVisitChoice: async (groups) => {
      read = { ...read, said: { ...read.said, ...groups }, ask: read.ask.filter((group) => groups[group] === undefined), held: true };
      return read;
    },
    dontMeasureMyVisits: async (optOut = true) => {
      read = { ...read, optOut, held: true };
      return read;
    },
    deleteMyHistory: async () => true,
  };
}

const WIDTH = { wide: 'w-[976px]', phone: 'w-[375px]' } as const;

/** A shop's page, its footer holding the legal links and "Visit counting", and the banner mounted in its layout. */
function Shop({ sample, language = 'en-US', width = 'wide', open }: { sample: Sample; language?: string; width?: keyof typeof WIDTH; open?: 'sheet' | 'panel' }): ReactNode {
  const client = useMemo(() => sampleClient(sample, language), [sample, language]);
  const frame = useRef<HTMLDivElement | null>(null);
  // Opens the sheet or the panel once drawn, as a visitor's press would.
  useEffect(() => {
    if (open === undefined) return undefined;
    const timer = setInterval(() => {
      const which = open === 'sheet' ? frame.current?.querySelector<HTMLButtonElement>('[data-kit-visits="band"] [aria-haspopup="dialog"]') : frame.current?.querySelector<HTMLButtonElement>('[data-kit-visits-link]');
      if (which === null || which === undefined) return;
      clearInterval(timer);
      which.click();
    }, 20);
    return () => clearInterval(timer);
  }, [open]);
  const rtl = language.startsWith('ar');
  return (
    <div ref={frame} lang={language} dir={rtl ? 'rtl' : 'ltr'} className={`${WIDTH[width]} bg-bg text-fg leading-[normal]`}>
      <header className="flex justify-between border-b border-border px-6 py-4">
        <strong>Marrow Lane</strong>
        <span className="text-fg-muted">{rtl ? 'السلة' : 'Basket'}</span>
      </header>
      <main className={`grid min-h-[360px] gap-4 p-6 ${width === 'phone' ? 'grid-cols-2' : 'grid-cols-4'}`}>
        {['Linen apron', 'Oak board', 'Stoneware mug', 'Beeswax wrap'].map((name) => (
          <div key={name} className="flex flex-col gap-1.5">
            <div className="h-24 rounded-xl bg-surface-3" />
            <span className="font-bold">{name}</span>
          </div>
        ))}
      </main>
      <footer className="flex flex-wrap items-center gap-x-[18px] gap-y-2 border-t border-border px-6 py-[18px] text-[13px] text-fg-muted">
        <span>© 2026 Marrow Lane</span>
        <a href="#privacy" className="text-inherit underline">
          {rtl ? 'إشعار الخصوصية' : 'Privacy notice'}
        </a>
        <VisitCountingLink client={client} language={language} />
      </footer>
      <VisitBanner client={client} language={language} />
    </div>
  );
}

// Plain CSF objects: Storybook needs no types, and the kit does not depend on Storybook.
const meta = { title: 'Skin kit/Visit counting' };
export default meta;

export const Banner = { tags: ['vrt'], render: () => <Shop sample={ASKED} /> };
export const BannerPhone = { tags: ['vrt'], render: () => <Shop sample={ASKED} width="phone" /> };
export const BannerArabic = { tags: ['vrt'], render: () => <Shop sample={ASKED} language="ar-EG" /> };
export const ChooseSheet = { tags: ['vrt'], render: () => <Shop sample={ASKED} width="phone" open="sheet" /> };
export const Panel = { tags: ['vrt'], render: () => <Shop sample={ANSWERED} open="panel" /> };
export const PanelArabic = { tags: ['vrt'], render: () => <Shop sample={ANSWERED} language="ar-EG" open="panel" /> };
export const TellsAndLetsThemSayNo = { tags: ['vrt'], render: () => <Shop sample={TOLD} width="phone" /> };
