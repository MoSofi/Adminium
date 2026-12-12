// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Remix" for a site template where Studio lists one: where this server runs
 * Adminium Designer, a remix opens in it on its own card; elsewhere, a card
 * that says where a remix is made, with the command that makes one in a new
 * project and, where the page is given one, the link that opens the Designer.
 */
import { Fragment, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { CopyPlus, ExternalLink, LoaderCircle } from 'lucide-react';

import { systemInfoQuery } from '../../app/capabilities.js';
import { t } from '../../i18n/t.js';
import { designerApi, type SiteTemplate } from '../api.js';

const PRIMARY = 'inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3.5 py-2 text-[13px] font-bold text-accent-fg hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';

/** The command that makes a new project as a remix of the template. */
export const remixCommand = (template: Pick<SiteTemplate, 'key' | 'version'>): string => `adminium new my-site --from ${template.key}@${template.version}`;

/** Where the Designer does not run here: where a remix is made instead. */
export function RemixNeedsDesigner({ template, openInDesigner }: { template: Pick<SiteTemplate, 'key' | 'version' | 'name'>; openInDesigner?: string | undefined }): ReactNode {
  return (
    <div role="note" className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-4">
      <p className="m-0 text-[13.5px] font-bold text-fg">{t('designer:remix.needsDesigner', 'Remix needs Adminium Designer')}</p>
      <p className="m-0 text-[12.5px] leading-normal text-fg-muted">{t('designer:remix.needsDesignerLine', 'A remix makes {name} your own site, to change in Adminium Designer. This server doesn’t run it: start one from a project on your computer.', { name: template.name })}</p>
      {/* It wraps only between words: each word stays whole (a name broken at its "-" reads as two), and one too long to fit scrolls. */}
      <code dir="ltr" className="adm-always-dark block overflow-x-auto whitespace-pre-wrap rounded-[10px] bg-bg px-3 py-2.5 text-start font-mono text-[11.5px] leading-normal text-fg">
        {remixCommand(template)
          .split(' ')
          .map((word, i) => (
            <Fragment key={i}>
              {i === 0 ? null : ' '}
              <span className="whitespace-nowrap">{word}</span>
            </Fragment>
          ))}
      </code>
      {openInDesigner === undefined ? null : (
        <a href={openInDesigner} className={`${PRIMARY} self-start`}>
          <ExternalLink aria-hidden="true" className="size-[15px]" />
          {t('designer:remix.openInDesigner', 'Open in Adminium Designer')}
        </a>
      )}
    </div>
  );
}

/** Remix, where the Designer runs on this server; else the card that says where it is made. */
export function RemixTemplateAction({ template, openInDesigner }: { template: SiteTemplate; openInDesigner?: string | undefined }): ReactNode {
  const info = useQuery(systemInfoQuery());
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const mode = info.data?.designer?.mode;
  if (info.data === undefined) return null;
  if (mode !== 'local' && mode !== 'live') return <RemixNeedsDesigner template={template} openInDesigner={openInDesigner} />;
  const remix = async (): Promise<void> => {
    setBusy(true);
    setRefused(null);
    try {
      // On the server's own model: the person changes it in the session if they like.
      const started = await designerApi.startRemix({ template: { key: template.key, version: template.version } });
      await navigate({ to: '/design/$sessionId', params: { sessionId: started.session.id } });
    } catch (error) {
      setRefused(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col gap-1.5">
      <button type="button" disabled={busy} onClick={() => void remix()} className={PRIMARY}>
        {busy ? <LoaderCircle aria-hidden="true" className="size-[15px] animate-spin motion-reduce:animate-none" /> : <CopyPlus aria-hidden="true" className="size-[15px]" />}
        {t('designer:remix.remix', 'Remix')}
      </button>
      {refused === null ? null : (
        <span role="alert" className="text-xs font-semibold text-danger">
          {refused}
        </span>
      )}
    </span>
  );
}
