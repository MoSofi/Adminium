// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Connecting a mailbox, or changing how one is reached: choose a way, then the
 * login form, then the test the server runs (find, secure, sign in, open the
 * inbox, read the newest message), all of it before anything is saved.
 *
 * The password lives in this component's state and nowhere else, and is
 * dropped as the dialog closes: never in a query cache, never in a reply.
 * The server's own words on a failure are shown as plain text.
 */
import { CircleCheck, CircleDashed, Info, LoaderCircle, Server, TriangleAlert, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Alert, Button, ChoiceChips, FormField, Input, Modal, ModalBody, ModalFooter, ModalHeader, RadioCard, RadioGroup, Select } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { changeMailbox, connectMailbox, MAILBOX_STEPS, type Mailbox, type MailboxConnectResult, type MailboxStep, type MailboxWayView } from './mailboxesApi.js';
import {
  failureAdvice,
  failureTitle,
  guessProvider,
  passwordLabel,
  PROVIDER_HOSTS,
  PROVIDERS,
  providerHelp,
  providerLabel,
  stepLabel,
  wayName,
  wayReason,
  wayWho,
  type Provider,
} from './mailboxWords.js';

type Phase = 'choose' | 'form' | 'testing' | 'done';

/** The incoming server to suggest for an address on a domain of its own. */
const ownHost = (address: string): string => {
  const domain = (address.split('@')[1] ?? '').trim().toLowerCase();
  return domain === '' ? '' : `imap.${domain}`;
};

function providerOf(host: string, address: string): Provider {
  const named = (Object.entries(PROVIDER_HOSTS) as [Exclude<Provider, 'own'>, string][]).find(([, known]) => known === host);
  return named?.[0] ?? guessProvider(address) ?? 'own';
}

function StepRow({ step, state, detail }: { step: MailboxStep; state: 'done' | 'run' | 'fail' | 'wait'; detail: string | null }): ReactNode {
  const icon =
    state === 'done' ? <CircleCheck className="size-4 text-pos" /> : state === 'run' ? <LoaderCircle className="size-4 animate-spin text-accent motion-reduce:animate-none" /> : state === 'fail' ? <X className="size-4 text-danger" /> : <CircleDashed className="size-4 text-fg-muted" />;
  const said = {
    done: t('studio:mailboxes.stepState.done', 'done'),
    run: t('studio:mailboxes.stepState.run', 'in progress'),
    fail: t('studio:mailboxes.stepState.fail', 'failed'),
    wait: t('studio:mailboxes.stepState.wait', 'not tried'),
  }[state];
  return (
    <li data-part={`step-${step}`} data-state={state} className={`flex items-center gap-3 px-3 py-2.5 ${state === 'fail' ? 'bg-danger-soft' : ''} ${state === 'wait' ? 'opacity-75' : ''}`}>
      <span aria-hidden className="inline-flex">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body-sm font-semibold text-fg">{stepLabel(step)}</span>
        {detail === null ? null : <span className="block text-caption text-fg-muted">{detail}</span>}
      </span>
      <span className="sr-only">{said}</span>
    </li>
  );
}

export function ConnectMailbox({
  ways,
  editing,
  onClose,
  onConnected,
  onSignIn,
  onOpenResend,
}: {
  ways: readonly MailboxWayView[];
  /** A mailbox whose connection is changed, or null to connect a new one. */
  editing: Mailbox | null;
  onClose: () => void;
  /** Saved. `fresh`: a new mailbox, whose app is chosen next. */
  onConnected: (mailbox: Mailbox, fresh: boolean) => void;
  /** Microsoft or Google was chosen: their sign-in takes over. */
  onSignIn?: ((provider: 'microsoft' | 'google') => void) | undefined;
  /** A Resend address is set up on a page of its own. */
  onOpenResend?: (() => void) | undefined;
}): ReactNode {
  const ids = useId();
  const [phase, setPhase] = useState<Phase>(editing === null ? 'choose' : 'form');
  const [way, setWay] = useState<string>('imap');
  const [address, setAddress] = useState(editing?.address ?? '');
  const [provider, setProvider] = useState<Provider>(editing === null ? 'own' : providerOf(editing.host, editing.address));
  const [host, setHost] = useState(editing?.host ?? '');
  const [hostTyped, setHostTyped] = useState(editing !== null);
  const [port, setPort] = useState(editing?.port ?? 993);
  const [username, setUsername] = useState(editing !== null && editing.username !== editing.address ? editing.username : '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ address?: string | undefined; host?: string | undefined; password?: string | undefined }>({});
  const [result, setResult] = useState<MailboxConnectResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const pickProvider = (next: Provider, typedAddress = address): void => {
    setProvider(next);
    // A host's own server, unless the person typed one; never the last host's for another domain.
    if (!hostTyped) setHost(next === 'own' ? ownHost(typedAddress) : PROVIDER_HOSTS[next]);
  };

  const onAddress = (value: string): void => {
    setAddress(value);
    setErrors((was) => ({ ...was, address: undefined }));
    pickProvider(guessProvider(value) ?? 'own', value);
  };

  const submit = async (): Promise<void> => {
    const found: typeof errors = {};
    if (editing === null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim())) found.address = t('studio:mailboxes.form.addressError', 'Enter one e-mail address, like help@example.com.');
    if (host.trim() === '') found.host = t('studio:mailboxes.form.hostError', 'Name the incoming (IMAP) server.');
    if (editing === null && password === '') found.password = t('studio:mailboxes.form.passwordError', 'Enter the password.');
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setPhase('testing');
    setResult(null);
    setProblem(null);
    try {
      const user = username.trim() === '' ? undefined : username.trim();
      const reply =
        editing === null
          ? await connectMailbox({ address: address.trim(), host: host.trim(), port, password, ...(user === undefined ? {} : { username: user }) })
          : await changeMailbox(editing.id, { revision: editing.revision, host: host.trim(), port, ...(user === undefined ? {} : { username: user }), ...(password === '' ? {} : { password }) });
      setResult(reply);
      if (reply.connected && reply.mailbox !== null) {
        setPassword('');
        setPhase('done');
      } else {
        setPhase('form');
      }
    } catch (error) {
      setPhase('form');
      setProblem(
        error instanceof ApiError && error.status === 409
          ? editing === null
            ? t('studio:mailboxes.form.taken', 'That address is already connected.')
            : t('studio:mailboxes.form.changed', 'Someone changed this mailbox meanwhile. Close this and open it again.')
          : t('studio:mailboxes.form.failed', 'This could not be checked. Try again.'),
      );
    }
  };

  const close = (): void => {
    setPassword('');
    if (phase === 'done' && result?.mailbox != null) onConnected(result.mailbox, editing === null);
    onClose();
  };

  const failure = result?.failure ?? null;
  const stateOf = (step: MailboxStep): 'done' | 'run' | 'fail' | 'wait' => {
    if (phase === 'testing') return 'run';
    if (result === null) return 'wait';
    if (result.passed.includes(step)) return 'done';
    if (failure?.step === step) return 'fail';
    return 'wait';
  };
  const help = providerHelp(provider);
  const title =
    editing !== null
      ? t('studio:mailboxes.form.changeTitle', 'Change how {address} is reached', { address: editing.address })
      : phase === 'choose'
        ? t('studio:mailboxes.choose.title', 'Connect a mailbox')
        : t('studio:mailboxes.form.title', 'Mailbox login');

  return (
    <Modal open onOpenChange={(open) => (open ? undefined : close())} size="lg">
      <ModalHeader
        icon={<Server />}
        title={title}
        subtitle={t('studio:mailboxes.form.subtitle', 'Adminium only reads. Nothing in the mailbox is changed.')}
        closeLabel={t('studio:mailboxes.close', 'Close')}
      />
      <ModalBody className="flex flex-col gap-4">
        {phase === 'choose' ? (
          <>
            <p className="text-body-sm text-fg-muted">{t('studio:mailboxes.choose.body', 'Every way reads the mailbox and leaves the mail where it is. Pick the one that fits how the mailbox is hosted.')}</p>
            <RadioGroup value={way} onValueChange={setWay} aria-label={t('studio:mailboxes.choose.label', 'Way to connect')} className="flex flex-col gap-2">
              {ways.map((one) => (
                <RadioCard
                  key={one.way}
                  value={one.way}
                  disabled={!one.available}
                  title={wayName(one.way)}
                  description={one.available || one.reason === null ? wayWho(one.way) : `${wayWho(one.way)} ${wayReason(one.reason)}`}
                />
              ))}
            </RadioGroup>
          </>
        ) : null}

        {phase === 'form' || phase === 'testing' ? (
          <fieldset disabled={phase === 'testing'} className="contents">
            {editing === null ? (
              <FormField label={t('studio:mailboxes.form.address', 'Email address')} error={errors.address}>
                <Input type="email" autoComplete="off" spellCheck={false} dir="ltr" className="font-mono" value={address} onChange={(event) => onAddress(event.target.value)} />
              </FormField>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <span id={`${ids}-who`} className="text-body-sm font-semibold text-fg">
                {t('studio:mailboxes.form.who', 'Who hosts this mailbox?')}
              </span>
              <span className="text-caption text-fg-muted">{t('studio:mailboxes.form.whoHelp', 'Guessed from the address. Change it if it is wrong.')}</span>
              <ChoiceChips
                aria-labelledby={`${ids}-who`}
                options={PROVIDERS.map((one) => ({ value: one, label: providerLabel(one) }))}
                value={provider}
                onValueChange={(value) => (value === null ? undefined : pickProvider(value as Provider))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
              <FormField label={t('studio:mailboxes.form.host', 'Incoming server (IMAP)')} error={errors.host}>
                <Input
                  dir="ltr"
                  className="font-mono"
                  spellCheck={false}
                  value={host}
                  onChange={(event) => {
                    setHost(event.target.value);
                    setHostTyped(true);
                    setErrors((was) => ({ ...was, host: undefined }));
                  }}
                />
              </FormField>
              <FormField label={t('studio:mailboxes.form.port', 'Port')}>
                <Select value={String(port)} onChange={(event) => setPort(Number(event.target.value))}>
                  <option value="993">{t('studio:mailboxes.form.port993', '993 · TLS')}</option>
                  <option value="143">{t('studio:mailboxes.form.port143', '143 · STARTTLS')}</option>
                </Select>
              </FormField>
            </div>
            {provider === 'microsoft' ? (
              <Alert tone="warn" title={t('studio:mailboxes.form.microsoft', 'Most Microsoft 365 organisations have password sign-in for mailboxes switched off. If yours does, this test is refused.')} />
            ) : null}
            <FormField label={t('studio:mailboxes.form.username', 'Sign-in name')} helper={t('studio:mailboxes.form.usernameHelp', 'Leave empty to sign in with the address.')}>
              <Input dir="ltr" className="font-mono" autoComplete="off" spellCheck={false} value={username} onChange={(event) => setUsername(event.target.value)} />
            </FormField>
            <FormField
              label={passwordLabel(provider)}
              error={errors.password}
              helper={
                editing === null
                  ? t('studio:mailboxes.form.passwordHelp', 'Stored encrypted on this server. It is never shown again after you save.')
                  : t('studio:mailboxes.form.passwordKeep', 'Saved, never shown. Leave empty to keep it.')
              }
            >
              <Input
                dir="ltr"
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setErrors((was) => ({ ...was, password: undefined }));
                }}
              />
            </FormField>
            <section aria-labelledby={`${ids}-help`} className="rounded-md bg-surface-2 p-3">
              <h3 id={`${ids}-help`} className="flex items-center gap-2 text-body-sm font-bold text-fg">
                <Info aria-hidden className="size-4 text-info" />
                {help.title}
              </h3>
              <ol className="mt-2 list-decimal ps-5 text-body-sm text-fg-muted">
                {help.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
              {help.zh === null ? null : (
                <p lang="zh-Hans" className="mt-2 text-body-sm text-fg-muted">
                  {help.zh}
                </p>
              )}
            </section>
          </fieldset>
        ) : null}

        {phase === 'testing' || result !== null ? (
          <section aria-label={t('studio:mailboxes.test.label', 'The test')} className="flex flex-col gap-3">
            <p className="text-body-sm text-fg-muted">
              {t('studio:mailboxes.test.checking', 'Checking {address} on {host}:{port}. Reading only: nothing in the mailbox changes.', {
                address: editing?.address ?? address.trim(),
                host: host.trim(),
                port,
              })}
            </p>
            <ol aria-live="polite" className="divide-y divide-border overflow-hidden rounded-md border border-border">
              {MAILBOX_STEPS.map((step) => (
                <StepRow key={step} step={step} state={stateOf(step)} detail={stateOf(step) === 'fail' ? failureTitle(failure!.code) : null} />
              ))}
            </ol>
          </section>
        ) : null}

        {phase === 'form' && failure !== null ? (
          <section data-part="refused" aria-labelledby={`${ids}-refused`} className="flex flex-col gap-3 rounded-md border border-danger/30 bg-danger-soft p-3">
            <h3 id={`${ids}-refused`} className="flex items-center gap-2 text-body-sm font-bold text-fg">
              <TriangleAlert aria-hidden className="size-4 text-danger" />
              {failureTitle(failure.code)}
            </h3>
            {failure.detail === null ? null : (
              <div>
                <p className="text-caption text-fg-muted">{t('studio:mailboxes.test.replied', '{host} replied:', { host: host.trim() })}</p>
                <pre dir="ltr" className="mt-1 whitespace-pre-wrap break-all rounded bg-surface p-2 font-mono text-caption text-fg">
                  {failure.detail}
                </pre>
              </div>
            )}
            <div>
              <h4 className="text-caption font-bold uppercase tracking-wide text-fg-muted">{t('studio:mailboxes.test.whatToDo', 'What to do')}</h4>
              <ul className="mt-1 list-disc ps-5 text-body-sm text-fg">
                {failureAdvice(failure, provider).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}

        {phase === 'done' && result?.mailbox != null ? (
          <Alert
            tone="pos"
            role="status"
            data-part="connected"
            title={t('studio:mailboxes.test.works', 'It works. {address} is saved.', { address: result.mailbox.address })}
            body={
              editing === null
                ? t('studio:mailboxes.test.fromNow', 'Mail from now on is read. What is already in the mailbox stays there, and nothing in it was changed. Next, choose which app reads it.')
                : t('studio:mailboxes.test.changed', 'The new connection is saved. Nothing in the mailbox was changed.')
            }
          />
        ) : null}
      </ModalBody>
      <ModalFooter>
        {phase === 'choose' ? (
          <>
            <Button variant="secondary" onClick={close}>
              {t('studio:mailboxes.cancel', 'Cancel')}
            </Button>
            <Button onClick={() => (way === 'resend' && onOpenResend !== undefined ? onOpenResend() : (way === 'microsoft' || way === 'google') && onSignIn !== undefined ? onSignIn(way) : setPhase('form'))} disabled={!ways.some((one) => one.way === way && one.available)}>
              {t('studio:mailboxes.choose.continue', 'Continue')}
            </Button>
          </>
        ) : phase === 'done' ? (
          <Button onClick={close}>{editing === null ? t('studio:mailboxes.test.chooseApp', 'Choose which app reads it') : t('studio:mailboxes.done', 'Done')}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>
              {t('studio:mailboxes.cancel', 'Cancel')}
            </Button>
            <Button onClick={() => void submit()} disabled={phase === 'testing'} data-part="connect">
              {phase === 'testing'
                ? t('studio:mailboxes.form.testing', 'Testing…')
                : failure !== null
                  ? t('studio:mailboxes.form.retry', 'Try again')
                  : t('studio:mailboxes.form.submit', 'Test and save')}
            </Button>
          </>
        )}
      </ModalFooter>
    </Modal>
  );
}
