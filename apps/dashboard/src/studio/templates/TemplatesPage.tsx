// SPDX-License-Identifier: AGPL-3.0-only
/**
 * STUDIO › TEMPLATES: the templates adminium.dev lists, as cards.
 *
 * Each card: the template's picture, its name, "Published by <author>,
 * reviewed and approved by Adminium" (the website account's name, which
 * adminium.dev verified), its line, its live demo (a new tab), and Remix.
 * Remix starts a site session in the Designer from the template, which opens
 * on the Remix card; where this server has no Designer, or the person may not
 * use it, the card says "Remix needs Adminium Designer" with the command that
 * remixes it on this server instead.
 *
 * The list is read fresh when the page opens; the server keeps it for
 * showing, and a remix reads the live list again. With the list switched off
 * the page says so, and offers to turn it on unless the environment keeps
 * network features off (then nothing here could).
 *
 * Only on a server with sites (`/system/info`'s `sites`); the list answers 404
 * otherwise.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { CopyPlus, ExternalLink, Info, LayoutTemplate } from 'lucide-react';
import { Alert, Button, EmptyState } from '@adminium/ui';

import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { systemInfoQuery } from '../../app/capabilities.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { localized } from '../add-ons/skinsApi.js';
import { remixCommand, remixTemplate, setTemplatesCatalog, TEMPLATES_QUERY_KEY, templatesQuery, type ListedTemplate, type RemixOutcome } from './templatesApi.js';

const language = (): string => getI18nInstance()?.language ?? 'en';

const BTN = 'inline-flex h-8 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 text-[12.5px] font-bold disabled:cursor-not-allowed disabled:opacity-45';
const BTN_SEC = `${BTN} border border-border-strong bg-surface text-fg hover:bg-surface-2`;
const BTN_PRI = `${BTN} bg-accent text-accent-fg hover:brightness-105`;

export interface TemplateCardProps {
  template: ListedTemplate;
  /** The Designer runs here and this person may use it: Remix; otherwise the note. */
  canRemix: boolean;
  busy: boolean;
  onRemix: () => void;
}

export function TemplateCard({ template, canRemix, busy, onRemix }: TemplateCardProps): ReactNode {
  const name = localized(template.name, language());
  const id = `template-${template.key}`;
  const shot = template.shots[0];
  return (
    <article aria-labelledby={id} className="flex min-w-0 flex-col overflow-hidden rounded-[15px] border border-border bg-surface shadow-card">
      <div className="px-2.5 pt-2.5">
        {shot === undefined ? (
          <div aria-hidden="true" className="flex aspect-[16/10] w-full items-center justify-center rounded-[9px] border border-border bg-surface-2 text-fg-subtle">
            <LayoutTemplate className="size-8" />
          </div>
        ) : (
          <img src={shot.thumb ?? shot.src} alt={shot.label === undefined ? '' : localized(shot.label, language())} loading="lazy" className="aspect-[16/10] w-full rounded-[9px] border border-border object-cover" />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-4 pb-4 pt-3.5">
        <h3 id={id} className="m-0 text-[15px] font-extrabold tracking-[-0.01em] text-fg">
          <bdi>{name}</bdi>
        </h3>
        <p className="m-0 text-xs leading-normal text-fg-muted">{t('studio:addOns.skins.publishedBy', 'Published by {author}, reviewed and approved by Adminium', { author: template.author.name })}</p>
        <p className="m-0 text-[12.5px] leading-normal text-fg">{localized(template.tagline, language())}</p>
        {canRemix ? null : (
          <div className="mt-2.5 flex flex-col gap-2 rounded-[11px] border border-[color-mix(in_srgb,var(--info)_26%,transparent)] bg-info-soft px-3 py-2.5 text-xs leading-normal text-fg">
            <p className="m-0 flex items-start gap-[7px] font-bold">
              <Info aria-hidden="true" className="mt-px size-[15px] shrink-0 text-info" />
              {t('studio:templates.needsDesigner', 'Remix needs Adminium Designer')}
            </p>
            <details open>
              <summary className="min-h-6 cursor-pointer font-bold">{t('studio:templates.runHere', 'On this server, run:')}</summary>
              <code dir="ltr" className="mt-1.5 block truncate rounded-lg border border-border-strong bg-surface px-2.5 py-2 font-mono text-[11.5px] font-medium text-fg">
                {remixCommand(template.key)}
              </code>
            </details>
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          {template.demo === undefined ? null : (
            <a href={template.demo} target="_blank" rel="noopener noreferrer" className={BTN_SEC}>
              <ExternalLink aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
              {t('studio:templates.demo', 'Live demo')}
              <span className="sr-only"> {t('studio:templates.newTab', '(opens in a new tab)')}</span>
            </a>
          )}
          {canRemix ? (
            <button type="button" disabled={busy} onClick={onRemix} className={BTN_PRI}>
              <CopyPlus aria-hidden="true" className="size-3.5" />
              {t('studio:templates.remix', 'Remix')}
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function remixWords(outcome: Exclude<RemixOutcome, { ok: true }>): string {
  return outcome.kind === 'missing' ? t('studio:templates.remixMissing', 'Remixing isn’t on this server yet.') : outcome.message;
}

export function TemplatesPage(): ReactNode {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const list = useQuery(templatesQuery());
  const info = useQuery(systemInfoQuery()).data;
  const bootstrap = useQuery(bootstrapQuery()).data;
  const [said, setSaid] = useState<string | null>(null);
  const [remixing, setRemixing] = useState<string | null>(null);
  const designer = info?.designer?.mode !== undefined && info.designer.mode !== 'off' && bootstrap !== undefined && holdsSystemAction(bootstrap, 'designer.use');

  const turnOn = useMutation({
    mutationFn: () => setTemplatesCatalog(true),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: TEMPLATES_QUERY_KEY }),
    onError: (error) => setSaid(error instanceof Error ? error.message : String(error)),
  });

  const remix = async (template: ListedTemplate) => {
    setRemixing(template.key);
    setSaid(null);
    const outcome = await remixTemplate(template.key, template.version);
    setRemixing(null);
    if (outcome.ok) await navigate({ to: '/design/$sessionId', params: { sessionId: outcome.sessionId } });
    else setSaid(remixWords(outcome));
  };

  const data = list.data;
  let body: ReactNode;
  if (list.isError) {
    body = (
      <Alert tone="danger" title={t('studio:templates.cantRead', 'The templates couldn’t be read')}>
        {list.error instanceof Error ? list.error.message : String(list.error)}
      </Alert>
    );
  } else if (data === undefined) {
    body = (
      <p role="status" className="m-0 text-sm text-fg-muted">
        {t('studio:templates.loading', 'Reading the templates…')}
      </p>
    );
  } else if (!data.enabled) {
    body = (
      <div role="status" className="flex flex-col items-center gap-3.5 rounded-2xl border border-border bg-surface px-5 py-14 text-center shadow-card">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-surface-3 text-fg-muted">
          <LayoutTemplate aria-hidden="true" className="size-6" />
        </span>
        <p className="m-0 text-base font-extrabold tracking-[-0.01em]">{t('studio:templates.off', 'The templates catalog is off on this server.')}</p>
        {data.vetoed ? (
          <p className="m-0 max-w-md text-sm text-fg-muted">{t('studio:templates.vetoed', 'This server makes no calls to the internet, so it can’t list adminium.dev’s templates.')}</p>
        ) : (
          <Button variant="primary" disabled={turnOn.isPending} onClick={() => turnOn.mutate()}>
            {t('studio:templates.turnOn', 'Turn it on')}
          </Button>
        )}
      </div>
    );
  } else if (data.templates.length === 0 && data.refusal !== null) {
    body = (
      <Alert tone="danger" title={t('studio:templates.unreachable', 'adminium.dev couldn’t be reached, and no list is kept here yet.')}>
        {data.refusal}
      </Alert>
    );
  } else if (data.templates.length === 0) {
    body = <EmptyState icon={<LayoutTemplate aria-hidden />} title={t('studio:templates.empty', 'No templates on adminium.dev yet')} body={t('studio:templates.emptyBody', 'Templates reviewed and approved by Adminium will show here.')} />;
  } else {
    body = (
      <ul aria-label={t('studio:templates.listLabel', 'Templates')} className="m-0 grid list-none items-start gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3">
        {data.templates.map((template) => (
          <li key={template.key} className="min-w-0">
            <TemplateCard template={template} canRemix={designer} busy={remixing !== null} onRemix={() => void remix(template)} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <PageSurface width="page" className="flex flex-col gap-5">
      <PageActions title={t('studio:templates.title', 'Templates')} subtitle={data?.enabled === false ? undefined : t('studio:templates.note', 'Templates come from adminium.dev. Remixes are copies: they never get updates.')} />
      {data?.refusal === null || data?.refusal === undefined || data.templates.length === 0 ? null : (
        <Alert tone="warn" title={t('studio:templates.stale', 'adminium.dev couldn’t be reached: this is the list kept from before.')}>
          {data.refusal}
        </Alert>
      )}
      {said === null ? null : (
        <Alert tone="danger" title={t('studio:templates.remixFailed', 'The remix didn’t start')}>
          {said}
        </Alert>
      )}
      {body}
    </PageSurface>
  );
}
