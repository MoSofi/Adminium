// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Designer Home: what do you want to build?
 *
 * One prompt box with the model it will use and what to build for; four of
 * twelve examples that fill the box; "Start with an app" (built, and shown
 * once the sheet it opens exists); and the apps of this project, to continue one.
 *
 * Enter sends, Shift+Enter makes a line, here and on the build page. With no model the box is off and
 * says how to add one (frame A); with a model that cannot build, sending is
 * off and the line under the box says why (frame B).
 */
import { attachHandlers, AttachTray, useAttach, useReadsImages } from '../parts/attach.js';
import { HomeTemplates } from './homeTemplates.js';
import { AttachControl } from '../parts/FromFigma.js';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowUp, ChevronDown, Globe, LayoutDashboard, RefreshCw, Smartphone, Sparkles, type LucideIcon } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { systemInfoQuery } from '../../app/capabilities.js';
import { useOwnCodeOff } from '../../app/ownCode.js';
import { useAppToasts } from '../../pages/toasts.js';
import { t } from '../../i18n/t.js';
import { designerApi, yourAppsQuery, type DesignerTarget, type CatalogApp } from '../api.js';
import { useDesignerModel } from '../models/useModel.js';
import { useModelControl } from '../models/useModelControl.js';
import { TurnVersionsOn, useDesktopVersions, VersionsCard } from '../parts/DesktopVersions.js';
import { TopBar } from '../parts/TopBar.js';
import { IgnoredEnv } from './IgnoredEnv.js';
import { StartSheet } from './StartSheet.js';
import { StartWithAnApp } from './StartWithAnApp.js';
import { StartASite } from '../remix/StartASite.js';
import { YourApps } from './YourApps.js';
import { YourSkins } from './YourSkins.js';
import { examplesAt, nameFromRequest } from './examples.js';
import { StylePicker } from '../parts/styles.js';
import { seesPage } from '../build/sight.js';

/** "Start with an app" shows once the sheet it opens exists: a card that opens nothing is worse than no card. */
export const SHOW_START_WITH_AN_APP = true;

const MAX_LINES_PX = 216;

/** A phone app is built where an app is designed on a person's own computer: a live server offers none. */
function targets(live: boolean): { id: DesignerTarget; label: string; line: string; icon: LucideIcon }[] {
  const all: { id: DesignerTarget; label: string; line: string; icon: LucideIcon }[] = [
    { id: 'auto', label: t('designer:target.auto', 'Auto'), line: t('designer:target.autoLine', 'Adminium decides'), icon: Sparkles },
    { id: 'dashboard', label: t('designer:target.dashboard', 'Dashboard only'), line: t('designer:target.dashboardLine', 'tables and admin pages'), icon: LayoutDashboard },
    { id: 'web', label: t('designer:target.web', 'Web'), line: t('designer:target.webLine', 'a staff or customer side'), icon: Globe },
    { id: 'mobile', label: t('designer:target.mobile', 'Mobile'), line: t('designer:target.mobileLine', 'a phone app'), icon: Smartphone },
  ];
  return live ? all.filter((entry) => entry.id !== 'mobile') : all;
}

export function DesignerHome(): ReactNode {
  const navigate = useNavigate();
  const toasts = useAppToasts();
  const model = useDesignerModel();
  const control = useModelControl(model);
  const yourApps = useQuery(yourAppsQuery());
  const info = useQuery(systemInfoQuery());
  const [text, setText] = useState('');
  const [target, setTarget] = useState<DesignerTarget>('auto');
  // The style of the app's own screens: null leaves it to the Designer.
  const [style, setStyle] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  /** The app whose sheet is open. */
  const [starting, setStarting] = useState<CatalogApp | null>(null);
  // Inside the desktop app on a computer with no git: the offer to keep versions.
  const desktopVersions = useDesktopVersions(() => toasts.push({ variant: 'success', title: t('designer:versionsOffer.nowOn', 'Versions are on'), description: t('designer:versionsOffer.nowOnNext', 'Your next change is kept as a version.') }));
  /** "Turn versions on" was pressed after an earlier "Not now": the card is back for this visit. */
  const [versionsReopened, setVersionsReopened] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  // An HTML site is an upload: refused here, and said why, while the operator keeps those off.
  const siteOff = useOwnCodeOff('designerUploads');
  const attach = useAttach({ notify: (title) => toasts.push({ variant: 'info', title }), siteOff });
  /** The project's template the person started from: in the box now. */
  const [startedTemplate, setStartedTemplate] = useState<string | null>(null);
  /** The session a first message with files made, kept until that message is sent. */
  const made = useRef<{ key: string; reply: Awaited<ReturnType<typeof designerApi.createSession>> } | null>(null);
  const readsImages = useReadsImages(model.picked, attach.hasImage);
  const drop = attachHandlers(attach, false);

  const noModel = !model.loading && model.picked === null && !model.hasModels;
  const cannotBuild = model.canBuild === false;
  const canSend = text.trim() !== '' && model.picked !== null && !cannotBuild;

  // The box grows with what is written, from two lines to eight, then scrolls.
  useEffect(() => {
    const el = box.current;
    if (el === null) return;
    // Empty, it is two lines: measuring then would count a placeholder wrapped before layout settled.
    if (text === '') {
      el.style.height = '';
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${String(Math.min(el.scrollHeight, MAX_LINES_PX))}px`;
  }, [text]);

  const options = targets(info.data?.designer?.mode === 'live');
  const chosen = options.find((entry) => entry.id === target) ?? (options[0] as (typeof options)[number]);

  const start = useMutation({
    mutationFn: async () => {
      if (model.picked === null) throw new Error('no model');
      // What is sent is what the menu shows: a choice this server does not offer (Mobile, picked before the server said it is a live one) is not sent.
      const target = chosen.id;
      const base = { title: nameFromRequest(text), ...(style === null || target === 'dashboard' || target === 'mobile' ? {} : { style }), target, connectionId: model.picked.connectionId, model: model.picked.model, ...(model.effort === null ? {} : { effort: model.effort }) };
      // With nothing to attach (no file, no HTML site), the session starts with its message at once.
      if (attach.files.length === 0 && attach.site.current === null && made.current === null) return designerApi.createSession({ ...base, text: text.trim(), ...(seesPage() ? { sees: true } : {}) });
      // With files: the session first (they are kept in it), then the files, then the message that names them.
      // A file the server refuses, or a turn that does not start, stops here with its words: the message and the files stay
      // in the box, and the next send goes to the session already made instead of making another.
      // …unless the model or what to build was changed since: that session was made for the other, so a new one is.
      const key = JSON.stringify([base.connectionId, base.model, base.target, base.effort ?? null]);
      if (made.current === null || made.current.key !== key) made.current = { key, reply: await designerApi.createSession(base) };
      const { reply } = made.current;
      await designerApi.startTurn(reply.session.id, text.trim(), await attach.upload(reply.session.id), seesPage());
      return reply;
    },
    onSuccess: async ({ session }) => {
      await navigate({ to: '/design/$sessionId', params: { sessionId: session.id } });
    },
    onError: (error) => {
      toasts.push({
        variant: 'error',
        title: made.current === null ? t('designer:home.failed', 'The Designer could not start') : t('designer:attach.notSent', 'The message was not sent'),
        description: error instanceof ApiError ? error.message : String(error),
      });
    },
  });

  const send = (event?: FormEvent): void => {
    event?.preventDefault();
    if (canSend && !start.isPending) start.mutate();
  };
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };
  const noteId = 'designer-home-note';

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <TopBar dashboardLink />
      <main className="flex flex-col items-center px-[clamp(16px,4.5vw,48px)] pb-[clamp(56px,7vw,112px)] pt-[clamp(44px,7.5vw,112px)]">
        <div className="flex w-full max-w-[1040px] flex-col items-center">
          <IgnoredEnv />
          <VersionsCard versions={desktopVersions} reopened={versionsReopened} />
          <h1 className="m-0 text-balance text-center text-[clamp(28px,2.9vw,42px)] font-extrabold leading-tight tracking-tight">
            {t('designer:home.title', 'What do you want to build?')}
          </h1>
          <p className="mt-3 max-w-[560px] text-pretty text-center text-[clamp(14px,1.15vw,16px)] leading-normal text-fg-muted">
            {t('designer:home.lead', 'Describe it. Adminium brings the database, the dashboard, sign-in and the API.')}
          </p>
          <TurnVersionsOn versions={desktopVersions} reopened={versionsReopened} onReopen={() => setVersionsReopened(true)} />

          <form onSubmit={send} className="relative z-20 mt-[clamp(26px,2.6vw,36px)] w-full max-w-[700px]">
            <HomeTemplates
              started={startedTemplate}
              onStart={(name) => {
                attach.site.addProject(name);
                setStartedTemplate(name);
                setText(t('designer:template.boxText', 'Make an app from {name}.', { name }));
                box.current?.focus();
              }}
            />
            <div
              className={`rounded-[20px] border bg-surface shadow-sm transition-colors focus-within:border-accent ${cannotBuild ? 'border-warn/40' : 'border-border-strong'}`}
              onDragOver={drop.onDragOver}
              onDrop={drop.onDrop}
            >
              <AttachTray state={attach} modelName={model.picked?.model ?? null} readsImages={readsImages} />
              <textarea
                ref={box}
                rows={2}
                value={text}
                disabled={noModel}
                onPaste={drop.onPaste}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={onKey}
                aria-label={t('designer:home.promptLabel', 'Describe your app')}
                aria-describedby={noModel || cannotBuild ? noteId : undefined}
                placeholder={noModel ? (model.canAdd ? t('designer:home.placeholderNoModel', 'Add a model to start') : t('designer:model.none', 'No model')) : t('designer:home.placeholder', 'Describe your app…')}
                className="block max-h-[216px] min-h-[72px] w-full resize-none rounded-t-[20px] bg-transparent px-[18px] pt-4 text-[15px] leading-normal text-fg outline-none placeholder:text-fg-subtle disabled:cursor-not-allowed"
              />
              <div className="flex items-center gap-1.5 px-2.5 pb-2.5 pt-2">
                {control.element}
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger
                    disabled={noModel}
                    aria-label={t('designer:target.label', 'What to build: {target}', { target: chosen.label })}
                    className="flex h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] px-2.5 text-[12.5px] font-bold text-fg-muted hover:bg-surface-2 hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <chosen.icon aria-hidden="true" className="size-3.5 text-fg-subtle" />
                    <span className="whitespace-nowrap">{chosen.label}</span>
                    <ChevronDown aria-hidden="true" className="size-3.5 text-fg-subtle" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-[268px]" aria-label={t('designer:target.menu', 'What to build')}>
                    <DropdownMenuRadioGroup value={target} onValueChange={(value) => setTarget(value as DesignerTarget)}>
                      {options.map((entry) => (
                        <DropdownMenuRadioItem key={entry.id} value={entry.id} icon={<entry.icon />} description={entry.line}>
                          {entry.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
                <AttachControl state={attach} disabled={noModel} place="home" focusBox={() => box.current?.focus()} />
                {/* A style is the look of the app's web screens: a dashboard-only app and a phone app have none to pick. */}
                {target === 'dashboard' || target === 'mobile' ? null : <StylePicker value={style} disabled={noModel} onChange={setStyle} />}
                <button
                  type="submit"
                  disabled={!canSend || start.isPending}
                  aria-label={t('designer:home.send', 'Send')}
                  title={t('designer:home.send', 'Send')}
                  className="ms-auto flex size-[38px] shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg shadow-sm transition-[filter] hover:brightness-105 disabled:cursor-not-allowed disabled:bg-surface-3 disabled:text-fg-subtle disabled:shadow-none"
                >
                  <ArrowUp aria-hidden="true" className="size-[18px]" />
                </button>
              </div>
            </div>
            {noModel ? (
              <p id={noteId} className="mt-3 flex items-start justify-center gap-2 px-2 text-center text-[13px] leading-normal text-fg-muted">
                <Sparkles aria-hidden="true" className="mt-0.5 size-[15px] shrink-0" />
                {model.canAdd ? (
                  <span>
                    {t('designer:home.noModel', 'Adminium Designer uses your own AI model. Add one to begin.')}{' '}
                    <button type="button" onClick={control.openAdd} className="whitespace-nowrap font-bold text-accent hover:underline">
                      {t('designer:model.add', 'Add a model')}
                    </button>
                  </span>
                ) : (
                  <span>{t('designer:home.noModelSet', 'No model is set for the Designer on this server. One is added in Settings → AI.')}</span>
                )}
              </p>
            ) : null}
            {cannotBuild ? (
              <p id={noteId} role="alert" className="mt-3 flex items-start justify-center gap-2 px-2 text-center text-[13px] font-semibold leading-normal text-warn">
                <AlertTriangle aria-hidden="true" className="mt-0.5 size-[15px] shrink-0" />
                <span>{t('designer:home.cannotBuild', 'This model cannot build apps: it does not support tools. Pick another model.')}</span>
              </p>
            ) : null}
          </form>

          <div role="group" aria-label={t('designer:examples.label', 'Examples')} className="mt-5 flex max-w-[700px] flex-wrap items-center justify-center gap-2">
            {examplesAt(turn).map((example) => (
              <button
                key={example.key}
                type="button"
                disabled={noModel}
                onClick={() => {
                  setText(example.text());
                  box.current?.focus();
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 py-1.5 text-[12.5px] font-bold text-fg-muted hover:border-accent/40 hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
              >
                <example.icon aria-hidden="true" className="size-3.5 text-fg-subtle" />
                {example.label()}
              </button>
            ))}
            <button
              type="button"
              disabled={noModel}
              onClick={() => setTurn((value) => value + 1)}
              aria-label={t('designer:examples.refresh', 'Show other examples')}
              title={t('designer:examples.refresh', 'Show other examples')}
              className="flex size-[30px] items-center justify-center rounded-full border border-border bg-surface text-fg-muted hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw aria-hidden="true" className="size-3.5" />
            </button>
          </div>

          {SHOW_START_WITH_AN_APP ? <StartWithAnApp onStart={setStarting} /> : null}
          <StartASite model={model.picked === null ? null : { connectionId: model.picked.connectionId, model: model.picked.model }} />
          {(yourApps.data?.apps.length ?? 0) > 0 ? <YourApps apps={yourApps.data?.apps ?? []} model={model.picked} target={target} /> : null}
          <YourSkins model={model.picked} />
        </div>
      </main>
      <StartSheet app={starting} model={model.picked} onClose={() => setStarting(null)} />
    </div>
  );
}
