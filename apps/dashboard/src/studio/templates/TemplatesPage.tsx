// SPDX-License-Identifier: AGPL-3.0-only
/**
 * STUDIO › TEMPLATES: the templates adminium.dev lists, as cards.
 *
 * Each card: the template's picture, its name, "Published by <author>,
 * reviewed and approved by Adminium" (the website account's name, which
 * adminium.dev verified), its line, its live demo (a new tab), and Remix.
 * Remix is the Designer's own (`RemixTemplateAction`): it starts a site
 * session from the template, which opens on the Remix card. Where this server
 * has no Designer, or the person may not use it, the card says "Remix needs
 * Adminium Designer" with the command that makes one in a project of their
 * own (`RemixNeedsDesigner`).
 *
 * The list is read fresh when the page opens; the server keeps it for
 * showing, and a remix reads the live list again. With the list switched off
 * the page says so, and offers to turn it on unless the environment keeps
 * network features off (then nothing here could). Where the list can't be
 * read (network features off, adminium.dev out of reach), the templates that
 * came with this Adminium are listed, and the page says that is what they are.
 *
 * Only on a server with sites (`/system/info`'s `sites`); the list answers 404
 * otherwise.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ExternalLink, LayoutTemplate } from 'lucide-react';
import { Alert, Button, EmptyState } from '@adminium/ui';

import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { systemInfoQuery } from '../../app/capabilities.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import type { SiteTemplate } from '../../designer/api.js';
import { RemixNeedsDesigner, RemixTemplateAction } from '../../designer/remix/RemixTemplateAction.js';
import { localized } from '../add-ons/skinsApi.js';
import { setTemplatesCatalog, TEMPLATES_QUERY_KEY, templatesQuery, type ListedTemplate } from './templatesApi.js';

const language = (): string => getI18nInstance()?.language ?? 'en';

const BTN_SEC = 'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] border border-border-strong bg-surface px-3 text-[12.5px] font-bold text-fg hover:bg-surface-2';

/** A listed template as the Designer's remix parts take it, in the reader's language. */
export function siteTemplateOf(template: ListedTemplate, lang: string = language()): SiteTemplate {
  return { key: template.key, version: template.version, name: localized(template.name, lang), author: template.author.name, line: localized(template.tagline, lang) };
}

export interface TemplateCardProps {
  template: ListedTemplate;
  /** The Designer runs here and this person may use it: Remix (the Designer's own); otherwise where a remix is made. */
  canRemix: boolean;
}

export function TemplateCard({ template, canRemix }: TemplateCardProps): ReactNode {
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
          <div className="mt-2.5">
            {/* No link that opens the Designer yet: a published desktop doesn't handle adminium:// links. */}
            <RemixNeedsDesigner template={siteTemplateOf(template)} />
          </div>
        )}
        {/* No demo and no Remix: no row (a divider over nothing). */}
        {template.demo === undefined && !canRemix ? null : (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            {template.demo === undefined ? null : (
              <a href={template.demo} target="_blank" rel="noopener noreferrer" className={BTN_SEC}>
                {/* An "opens elsewhere" arrow points up and out in either direction: it never mirrors. */}
                <ExternalLink aria-hidden="true" className="size-3.5" />
                {t('studio:templates.demo', 'Live demo')}
                <span className="sr-only"> {t('studio:templates.newTab', '(opens in a new tab)')}</span>
              </a>
            )}
            {canRemix ? <RemixTemplateAction template={siteTemplateOf(template)} /> : null}
          </div>
        )}
      </div>
    </article>
  );
}

export function TemplatesPage(): ReactNode {
  const queryClient = useQueryClient();
  const list = useQuery(templatesQuery());
  const info = useQuery(systemInfoQuery()).data;
  const bootstrap = useQuery(bootstrapQuery()).data;
  const [said, setSaid] = useState<string | null>(null);
  const designer = info?.designer?.mode !== undefined && info.designer.mode !== 'off' && bootstrap !== undefined && holdsSystemAction(bootstrap, 'designer.use');

  const turnOn = useMutation({
    mutationFn: () => setTemplatesCatalog(true),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: TEMPLATES_QUERY_KEY }),
    onError: (error) => setSaid(error instanceof Error ? error.message : String(error)),
  });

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
  } else if (!data.enabled && data.templates.length === 0) {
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
            <TemplateCard template={template} canRemix={designer} />
          </li>
        ))}
      </ul>
    );
  }

  // The list couldn't be read, and the templates that came with this Adminium stand in for it.
  const bundled = data !== undefined && data.templates.length > 0 && data.templates.every((template) => template.bundled);

  return (
    <PageSurface width="page" className="flex flex-col gap-5">
      <PageActions title={t('studio:templates.title', 'Templates')} subtitle={data?.enabled === false ? undefined : t('studio:templates.note', 'Templates come from adminium.dev. Remixes are copies: they never get updates.')} />
      {bundled ? (
        <Alert tone="info" title={t('studio:templates.bundled', 'adminium.dev’s list can’t be read here, so these are the templates that came with Adminium.')}>
          {data.refusal}
        </Alert>
      ) : data?.refusal === null || data?.refusal === undefined || data.templates.length === 0 ? null : (
        <Alert tone="warn" title={t('studio:templates.stale', 'adminium.dev couldn’t be reached: this is the list kept from before.')}>
          {data.refusal}
        </Alert>
      )}
      {said === null ? null : (
        <Alert tone="danger" title={t('studio:templates.cantTurnOn', 'The list couldn’t be turned on')}>
          {said}
        </Alert>
      )}
      {body}
    </PageSurface>
  );
}
