// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Start: what the app opens on. Four things a person can do, and under them
 * the projects they were last in.
 */
import { useLocale, useT } from '@adminium/i18n/react';
import { tagForLocale } from '@adminium/i18n';
import { Database, Folder, FolderOpen, Hammer, MonitorSmartphone, RadioTower, Sparkles, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import type { DesktopOpenStep, DesktopRecentProject, DesktopStartState } from '../../../preload/api.js';
import { desktopApi, startApi } from '../bridge.js';
import { ImportExportScreen } from './ImportExport.js';
import { OpeningScreen, type AppUpdate, type OpeningActions, type OpeningStep } from './Opening.js';
import { PackagesDialog, type PackagesQuestion } from './PackagesDialog.js';
import { TrustDialog, type TrustQuestion } from './TrustDialog.js';

type Say = (title: string, variant?: 'success' | 'error' | 'info') => void;

/** "yesterday", "3 days ago", "today": the system's own words for how long ago, never ours. */
export function openedWhen(iso: string, now: Date, tag: string): string {
  const then = new Date(iso);
  const day = 24 * 60 * 60 * 1000;
  const startOf = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOf(then) - startOf(now)) / day);
  const format = new Intl.RelativeTimeFormat(tag, { numeric: 'auto' });
  if (days > -31) return format.format(Math.min(days, 0), 'day');
  if (days > -365) return format.format(Math.round(days / 30), 'month');
  return format.format(Math.round(days / 365), 'year');
}

interface Choice {
  key: 'build' | 'open' | 'connect' | 'db';
  icon: LucideIcon;
}

// All four look alike: each card IS the button, so none is drawn as chosen before it is clicked.
const CHOICES: readonly Choice[] = [
  { key: 'build', icon: Sparkles },
  { key: 'open', icon: FolderOpen },
  { key: 'connect', icon: MonitorSmartphone },
  { key: 'db', icon: Database },
];

function ChoiceCard({ choice, title, line, disabled, onChoose }: { choice: Choice; title: string; line: string; disabled?: boolean; onChoose: () => void }): ReactNode {
  const Icon = choice.icon;
  return (
    <button
      type="button"
      data-choice={choice.key}
      disabled={disabled}
      onClick={onChoose}
      className={[
        // The tile, then the title on its row. Narrower than 720 inside the shell's padding (a zoomed window): one row,
        // the line under the title. Wider: two cards a row, the line under the tile and title, across the card.
        'grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] content-start items-center gap-x-3.5 gap-y-[3px] rounded-[14px] border border-border bg-surface px-4 py-3 text-start text-fg shadow-card transition-[border-color,background-color,box-shadow] duration-150',
        '@[720px]:gap-y-2.5 @[720px]:px-5 @[720px]:py-[18px]',
        'hover:border-accent hover:bg-surface-2 focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        'disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-border disabled:hover:bg-surface',
      ].join(' ')}
    >
      <span aria-hidden="true" className="row-span-2 flex size-[34px] shrink-0 items-center justify-center self-start rounded-[11px] bg-surface-3 text-fg-muted @[720px]:row-span-1 @[720px]:size-10 @[720px]:self-center">
        <Icon className="size-[19px]" />
      </span>
      <span className="text-[15px] font-extrabold tracking-[-0.015em] @[720px]:text-[18px] @[720px]:tracking-[-0.02em]">{title}</span>
      <span className="col-start-2 text-[13px] font-medium leading-[1.5] text-fg-muted [text-wrap:pretty] @[720px]:col-span-2 @[720px]:col-start-1 @[720px]:text-[13.5px]">{line}</span>
    </button>
  );
}

function RecentRow({
  project,
  first,
  when,
  onOpen,
  onDashboard,
  onLocate,
  onRemove,
}: {
  project: DesktopRecentProject;
  first: boolean;
  when: string;
  onOpen: () => void;
  onDashboard: () => void;
  onLocate: () => void;
  onRemove: () => void;
}): ReactNode {
  const t = useT();
  const shared = project.state === 'shared';
  const ChipIcon = shared ? RadioTower : Hammer;
  return (
    <div
      data-recent={project.path}
      // The whole row opens the project, for a pointer: the name is the same thing for a keyboard, and the two buttons
      // at its end say where it opens. A row whose folder is gone opens nothing.
      onClick={project.missing ? undefined : onOpen}
      className={`flex flex-wrap items-center gap-x-3.5 gap-y-2.5 px-[18px] py-3.5 ${first ? '' : 'border-t border-border'} ${project.missing ? '' : 'cursor-pointer hover:bg-surface-2'}`}
    >
      <span
        aria-hidden="true"
        className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] ${project.missing ? 'bg-surface-3 text-fg-subtle' : 'bg-accent-soft text-accent'}`}
      >
        <Folder className="size-[17px]" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        {project.missing ? (
          <span className="text-[14px] font-bold text-fg-muted">{project.name}</span>
        ) : (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpen();
            }}
            aria-label={t('desktop:start.recent.open', 'Open {name}', { name: project.name })}
            className="cursor-pointer self-start border-0 bg-transparent p-0 text-start text-[14px] font-bold text-fg hover:text-accent"
          >
            {project.name}
          </button>
        )}
        {/* One line, always: a long path gives way (it is cut at its end), the day it was opened does not drop under a dot. */}
        <div className="flex min-w-0 items-center gap-2 whitespace-nowrap text-[12px] text-fg-subtle">
          <span
            dir="ltr"
            title={project.displayPath}
            className={`min-w-0 truncate font-mono text-[11.5px] font-medium [unicode-bidi:isolate] ${project.missing ? 'line-through' : 'text-fg-muted'}`}
          >
            {project.displayPath}
          </span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{project.missing ? t('desktop:start.recent.gone', 'This folder was moved or deleted') : when}</span>
        </div>
      </div>
      {project.missing ? (
        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={onLocate}
            className="cursor-pointer rounded-[9px] border border-border bg-surface px-[11px] py-[7px] text-[12.5px] font-bold text-fg hover:border-border-strong"
          >
            {t('desktop:start.recent.locate', 'Locate…')}
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="cursor-pointer rounded-[9px] border border-transparent bg-transparent px-[11px] py-[7px] text-[12.5px] font-bold text-fg-muted hover:border-border-strong"
          >
            {t('desktop:start.recent.remove', 'Remove')}
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex shrink-0 items-center gap-[5px] whitespace-nowrap rounded-[20px] px-2.5 py-1 text-[11px] font-bold ${shared ? 'bg-pos-soft text-pos' : 'bg-accent-soft text-accent'}`}
          >
            <ChipIcon className="size-3" aria-hidden="true" />
            {shared ? t('desktop:start.recent.shared', 'Shared') : t('desktop:start.recent.building', 'Building')}
          </span>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpen();
            }}
            aria-label={t('desktop:start.recent.openDesignerOf', 'Open {name} in the Designer', { name: project.name })}
            className="ms-1.5 cursor-pointer whitespace-nowrap rounded-[9px] border-0 bg-accent px-[11px] py-[7px] text-[12.5px] font-bold text-accent-fg hover:brightness-105"
          >
            {t('desktop:start.recent.openDesigner', 'Open in Designer')}
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onDashboard();
            }}
            aria-label={t('desktop:start.recent.openDashboardOf', 'Open the dashboard of {name}', { name: project.name })}
            className="cursor-pointer whitespace-nowrap rounded-[9px] border border-border bg-surface px-[11px] py-[7px] text-[12.5px] font-bold text-fg hover:border-border-strong"
          >
            {t('desktop:start.recent.openDashboard', 'Open dashboard')}
          </button>
        </div>
      )}
    </div>
  );
}

/** The system the app runs on, for the words that differ by it. */
const platformName = (): string => desktopApi().platform;

export function StartScreen({ initial, onBuild, onConnect, onMakeIn, say }: { initial: DesktopStartState; onBuild: () => void; /** "Connect to another Adminium": its screen. Absent: the card cannot be chosen. */ onConnect?: (() => void) | undefined; /** "Make a new project here": New app, with that folder as where to keep it. */ onMakeIn?: ((parent: string) => void) | undefined; say: Say }): ReactNode {
  const t = useT();
  const tag = tagForLocale(useLocale());
  const recentHead = useId();
  const [recent, setRecent] = useState<readonly DesktopRecentProject[]>(initial.recent);
  const [question, setQuestion] = useState<TrustQuestion | null>(null);
  const [opening, setOpening] = useState(false);
  // An "Export everything" file to make a new project from: picked with File → "Open a project…".
  const [exportFile, setExportFile] = useState<{ readonly path: string; readonly displayPath: string } | null>(initial.pendingExport ?? null);
  const now = new Date();

  // Where the project asked about is to land, kept across the question about its code.
  const landing = useRef<'designer' | 'dashboard'>('designer');
  // A screen on the way into a folder (what was found, a notice, the missing key), and the ones already continued from.
  const [step, setStep] = useState<OpeningStep | null>(null);
  const [stepBusy, setStepBusy] = useState(false);
  const [stepProblem, setStepProblem] = useState<string | null>(null);
  const seen = useRef<DesktopOpenStep[]>([]);
  // The app's own update, as its events tell it: "Update Adminium" asks in a dialog, and a download it starts is
  // followed here, from the first percent to "Restart now" (or a download that failed).
  const [appUpdate, setAppUpdate] = useState<AppUpdate | null>(null);
  useEffect(
    () =>
      desktopApi().onUpdateEvent((event) => {
        // `downloading` comes at the click, before the first byte: the line says so at once rather than after a pause.
        if (event.type === 'downloading') setAppUpdate({ kind: 'downloading', percent: 0 });
        else if (event.type === 'progress') setAppUpdate({ kind: 'downloading', percent: Math.floor(event.percent ?? 0) });
        else if (event.type === 'downloaded') setAppUpdate({ kind: 'ready' });
        else if (event.type === 'error') setAppUpdate({ kind: 'failed' });
      }),
    [],
  );
  const open = async (path: string, agreed: boolean, land: 'designer' | 'dashboard' = agreed ? landing.current : 'designer', fresh = true): Promise<void> => {
    landing.current = land;
    // A new opening starts with nothing read; "Continue" on one of its screens keeps what was.
    if (fresh && !agreed) seen.current = [];
    setOpening(true);
    setStepProblem(null);
    try {
      const result = await startApi().openProject({ path, ...(agreed ? { agreed: true } : {}), ...(land === 'dashboard' ? { land } : {}), ...(seen.current.length === 0 ? {} : { seen: seen.current }) });
      if (result.status === 'trust-needed') {
        setQuestion({ path: result.path, displayPath: result.displayPath, changed: result.changed });
        return;
      }
      setQuestion(null);
      if (result.status === 'missing') {
        setStep(null);
        say(t('desktop:start.recent.gone', 'This folder was moved or deleted'), 'error');
      } else if (result.status === 'not-a-project') setStep({ status: 'not-a-project', path, displayPath: shownPaths.current.get(path) ?? path, ...(result.template === true ? { template: true } : {}) });
      else if (result.status === 'needs-packages') {
        setStep(null);
        setPackages({ path: result.path, displayPath: result.displayPath, land, since: null, failure: null });
      } else if (result.status !== 'opened') setStep(result);
      // 'opened': main is already taking the window to the project; the screen stays as it is until this page is gone.
    } catch (error) {
      setQuestion(null);
      say(error instanceof Error ? error.message : String(error), 'error');
    } finally {
      setOpening(false);
    }
  };
  /** A folder's path as a person reads it, kept from the picker for the one answer that does not bring it back. */
  const shownPaths = useRef(new Map<string, string>());

  // The packages of a project that is there without them: asked for, fetched with a clock on the wait, then it opens.
  const [packages, setPackages] = useState<PackagesQuestion | null>(null);
  const [tick, setTick] = useState(() => Date.now());
  const fetching = packages !== null && packages.since !== null;
  useEffect(() => {
    if (!fetching) return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [fetching]);
  const getPackages = async (): Promise<void> => {
    if (packages === null) return;
    const asked = packages;
    setTick(Date.now());
    setPackages({ ...asked, since: Date.now(), failure: null });
    try {
      const result = await startApi().getPackages({ path: asked.path, ...(asked.land === 'dashboard' ? { land: asked.land } : {}) });
      if (result.status === 'failed') {
        setPackages({ ...asked, since: null, failure: result.detail });
        return;
      }
      // The packages are in: the opening goes on from where it stopped (a missing key, what was made, the accounts),
      // with the wait still shown. Anything else: the folder changed under the question, and it is asked again from
      // the start, which says what is wrong with it now.
      setPackages(null);
      await open(asked.path, false, asked.land, result.status !== 'ready');
    } catch (error) {
      setPackages(null);
      say(error instanceof Error ? error.message : String(error), 'error');
    }
  };

  const choose = async (key: Choice['key']): Promise<void> => {
    if (key === 'build') {
      onBuild();
      return;
    }
    if (key === 'connect') {
      onConnect?.();
      return;
    }
    if (key === 'db') {
      await startApi().useClassic();
      return;
    }
    if (key === 'open') {
      const picked = await startApi().chooseFolder({ title: t('desktop:start.choice.open.title', 'Open a folder') });
      if (picked !== null) {
        shownPaths.current.set(picked.path, picked.displayPath);
        await open(picked.path, false);
      }
    }
  };

  const locate = async (project: DesktopRecentProject): Promise<void> => {
    const result = await startApi().locateProject({ path: project.path, title: t('desktop:start.recent.locateTitle', 'Where is {name} now?', { name: project.name }) });
    if (result.status === 'located') setRecent(result.recent);
    else if (result.status === 'not-a-project') say(t('desktop:start.recent.notThatProject', 'That folder is not an Adminium project.'), 'error');
    else if (result.status === 'already-listed') say(t('desktop:start.recent.alreadyListed', 'That folder is already in the list.'), 'info');
  };

  const remove = async (project: DesktopRecentProject): Promise<void> => {
    setRecent(await startApi().forgetProject(project.path));
    say(t('desktop:start.recent.removed', 'Removed from the recent projects'), 'success');
  };

  const stepPath = step?.path ?? null;
  const stepActions: OpeningActions = {
    onContinue: () => {
      if (step === null) return;
      const read: Partial<Record<OpeningStep['status'], DesktopOpenStep>> = { 'other-manager': 'manager', 'older-engine': 'engine', found: 'found', accounts: 'accounts' };
      const name = read[step.status];
      if (name !== undefined && !seen.current.includes(name)) seen.current = [...seen.current, name];
      void open(step.path, false, landing.current, false);
    },
    onClose: () => {
      setStep(null);
      setStepProblem(null);
    },
    onLookAgain: () => {
      if (stepPath !== null) void open(stepPath, false, landing.current);
    },
    onUpdateProject: () => {
      if (stepPath === null) return;
      setStepBusy(true);
      setStepProblem(null);
      void startApi()
        .updateProject({ path: stepPath })
        .then((result) => {
          if (result.status === 'failed') {
            setStepProblem(t('desktop:notice.older.failed', 'This project could not be updated. It still opens as it is.'));
            return;
          }
          // Updated (or the folder changed under the question): asked again from the start.
          void open(stepPath, false, landing.current);
        })
        .catch((error: unknown) => say(error instanceof Error ? error.message : String(error), 'error'))
        .finally(() => setStepBusy(false));
    },
    onUpdateApp: () => {
      setAppUpdate(null);
      void startApi()
        .updateApp()
        .then((looking) => setStepProblem(looking ? t('desktop:notice.newer.checking', 'Looking for a newer Adminium. The answer opens in a window of its own.') : t('desktop:notice.newer.cannot', 'This copy of Adminium does not update itself. Get the newest one from adminium.dev.')))
        .catch((error: unknown) => say(error instanceof Error ? error.message : String(error), 'error'));
    },
    onRestartApp: () => {
      void desktopApi()
        .quitAndInstall()
        .catch((error: unknown) => say(error instanceof Error ? error.message : String(error), 'error'));
    },
    onKeyAnswer: (answer) => {
      if (stepPath === null) return;
      setStepBusy(true);
      setStepProblem(null);
      void startApi()
        .resolveKey({ path: stepPath, answer, ...(answer === 'env' ? { title: t('desktop:key.env.pick', 'Choose the .env file of this project') } : {}) })
        .then((result) => {
          if (result.status === 'cancelled') return;
          if (result.status === 'not-a-key-file') {
            setStepProblem(t('desktop:key.env.notAKey', 'That file holds no key. Choose the .env file that came with this project’s data.'));
            return;
          }
          if (result.status === 'failed') {
            setStepProblem(result.detail === '' ? t('desktop:key.failed', 'That could not be done.') : result.detail);
            return;
          }
          void open(stepPath, false, landing.current, false);
        })
        .catch((error: unknown) => say(error instanceof Error ? error.message : String(error), 'error'))
        .finally(() => setStepBusy(false));
    },
    onChooseAnother: () => {
      setStep(null);
      void choose('open');
    },
    onMakeHere: () => {
      if (stepPath !== null) onMakeIn?.(stepPath);
    },
  };

  const words: Record<Choice['key'], [string, string]> = {
    build: [t('desktop:start.choice.build.title', 'Build an app'), t('desktop:start.choice.build.line', 'Describe it, and the Designer builds it on this computer.')],
    open: [t('desktop:start.choice.open.title', 'Open a folder'), t('desktop:start.choice.open.line', 'Go on with an app that is already in a folder, or one someone sent you.')],
    connect: [t('desktop:start.choice.connect.title', 'Connect to another Adminium'), t('desktop:start.choice.connect.line', 'Use an Adminium that runs on another computer.')],
    db: [t('desktop:start.choice.db.title', 'Use my own database'), t('desktop:start.choice.db.line', 'Make screens for a database you already have.')],
  };

  const chooseExport = async (): Promise<void> => {
    const picked = await startApi().chooseExport({ title: t('desktop:export.pick', 'Open a project') });
    if (picked !== null) setExportFile(picked);
  };

  // An export, before anything of it is made: its own screen, then the opening of the project made from it.
  if (exportFile !== null && step === null) {
    return (
      <ImportExportScreen
        key={exportFile.path}
        file={exportFile}
        proposedParent={initial.proposedParent}
        proposedParentDisplay={initial.proposedParentDisplay}
        onBack={() => {
          setExportFile(null);
        }}
        onChooseAnother={() => {
          void chooseExport();
        }}
        onImported={(made) => {
          setExportFile(null);
          say(
            made.connections === 0
              ? t('desktop:export.made', '{name} was made. {owner} signs in with the new password.', { name: made.name, owner: made.owner })
              : t('desktop:export.madeConnections', '{name} was made. {owner} signs in with the new password. Enter the connection string again for: {connections}.', {
                  name: made.name,
                  owner: made.owner,
                  connections: made.drafts.length === 0 ? String(made.connections) : new Intl.ListFormat(tag, { type: 'conjunction' }).format(made.drafts),
                }),
            'success',
          );
          void open(made.path, false);
        }}
      />
    );
  }

  // One screen at a time: a step on the way into a folder stands in Start's place, with the questions still over it.
  if (step !== null) {
    return (
      <>
        <OpeningScreen step={step} platform={platformName()} busy={stepBusy || opening} problem={stepProblem} actions={stepActions} appUpdate={appUpdate} />
        <TrustDialog
          question={question}
          busy={opening}
          onCancel={() => {
            setQuestion(null);
          }}
          onOpen={() => {
            if (question !== null) void open(question.path, true);
          }}
        />
      </>
    );
  }

  return (
    <div className="flex w-full flex-col pt-1 @[720px]:pt-8">
      {initial.firstLaunch ? <p className="m-0 mb-2.5 text-[15px] font-bold text-accent">{t('desktop:start.welcome', 'Welcome to Adminium.')}</p> : null}
      <h1 className="m-0 text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em]">{t('desktop:start.heading', 'What would you like to do?')}</h1>
      <div className="mt-5 grid grid-cols-1 gap-2 @[720px]:mt-7 @[720px]:grid-cols-2 @[720px]:gap-3.5">
        {CHOICES.map((choice) => (
          <ChoiceCard
            key={choice.key}
            choice={choice}
            title={words[choice.key][0]}
            line={words[choice.key][1]}
            disabled={choice.key === 'connect' && onConnect === undefined}
            onChoose={() => {
              void choose(choice.key);
            }}
          />
        ))}
      </div>

      {recent.length === 0 ? null : (
        <section aria-labelledby={recentHead} className="mt-9">
          <h2 id={recentHead} className="m-0 mb-3 text-[15px] font-extrabold tracking-[-0.015em]">
            {t('desktop:start.recent.heading', 'Recent projects')}
          </h2>
          <div className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-card">
            {recent.map((project, index) => (
              <RecentRow
                key={project.path}
                project={project}
                first={index === 0}
                when={t('desktop:start.recent.opened', 'Opened {when}', { when: openedWhen(project.lastOpened, now, tag) })}
                onOpen={() => {
                  void open(project.path, false);
                }}
                onDashboard={() => {
                  void open(project.path, false, 'dashboard');
                }}
                onLocate={() => {
                  void locate(project);
                }}
                onRemove={() => {
                  void remove(project);
                }}
              />
            ))}
          </div>
        </section>
      )}

      <PackagesDialog
        question={packages}
        now={tick}
        onCancel={() => {
          setPackages(null);
        }}
        onGet={() => {
          void getPackages();
        }}
      />

      <TrustDialog
        question={question}
        busy={opening}
        onCancel={() => {
          setQuestion(null);
        }}
        onOpen={() => {
          if (question !== null) void open(question.path, true);
        }}
      />
    </div>
  );
}
