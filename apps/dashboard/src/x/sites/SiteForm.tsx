// SPDX-License-Identifier: MIT
/**
 * A SITE'S FORM, FOR A VISITOR: the form element's fields drawn as real
 * controls in the site's own look (`site-form-*`), sent through the site
 * door (`./api.ts`), which writes one row through the app's own `forms`
 * entry. As the forms page does: every field labelled, a required one marked
 * and checked before anything is sent, the human check solved at Send (its
 * solver loaded then, off the page's first load) with one silent retry, a
 * trap no person sees, each refusal said by its field and the first wrong
 * field focused, and one live line saying what happens. Sent, the form gives
 * way to the site's own "done" words.
 *
 * A choice offers the values the door says its column takes; while the door
 * has not said, or says nothing, the form is not drawn. In the `tiles` look
 * the values lie side by side as a group of radio buttons; every other look
 * draws a select, whose empty choice in a `sentence` is an ellipsis, so the
 * gap can be seen.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useT } from '@adminium/i18n/react';
import type { FormElement, SiteFormField } from '@adminium/site';

import { waitWords } from '../parts.js';
import { fetchSiteForm, fetchSiteFormChallenge, postSiteForm, type SiteFormReply } from './api.js';

type SiteFormElement = Extract<FormElement, { entry: string }>;
type Value = string | boolean;

/** The control a field kind is drawn as. */
const INPUT_TYPES: Partial<Record<SiteFormField['kind'], string>> = { text: 'text', email: 'email', tel: 'tel', number: 'number', date: 'date', time: 'time' };

/** What the door is sent for a field: a number for a number, yes or no for a tick, text for the rest; an empty field is left out. */
function sentValue(field: SiteFormField, value: Value | undefined): string | number | boolean | null {
  if (field.kind === 'yes-no') return value === true;
  if (typeof value !== 'string' || value.trim() === '') return null;
  if (field.kind === 'number') {
    const n = Number(value);
    return Number.isFinite(n) ? n : value;
  }
  return value.trim();
}

export function SiteForm({ app, element, words, rowWords, language }: { app: string; element: SiteFormElement; words: (key: string) => string; rowWords: (value: string) => string; language: string }): ReactNode {
  const t = useT();
  const [choices, setChoices] = useState<Record<string, readonly (string | number | boolean)[]> | null>(null);
  const [values, setValues] = useState<Record<string, Value>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [trap, setTrap] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [status, setStatus] = useState('');
  const focusNext = useRef<string | null>(null);
  const scope = `site-${element.id}`;
  const idOf = (column: string): string => `${scope}-${column}`;

  useEffect(() => {
    let live = true;
    fetchSiteForm(app, element.id)
      .then((found) => {
        if (live) setChoices(found?.choices ?? null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [app, element.id]);

  useEffect(() => {
    if (focusNext.current === null) return;
    document.getElementById(focusNext.current === '*' ? `${scope}-send` : idOf(focusNext.current))?.focus();
    focusNext.current = null;
  });

  /** What a refusal says, by its code. */
  function said(code: string): string {
    switch (code) {
      case 'required':
        return t('x:error.required', 'Answer this question.');
      case 'number':
        return t('x:error.number', 'Enter a number.');
      case 'choice':
        return t('x:error.choice', 'Pick one of the choices.');
      case 'email':
        return t('x:error.email', 'Enter an e-mail address like name@company.com');
      case 'phone':
        return t('x:error.phone', 'Enter a phone number with 6 to 15 digits.');
      default:
        return t('x:error.answer', 'Something in the answers was not taken. Check them and send again.');
    }
  }

  function refused(found: Record<string, string>): void {
    setErrors(found);
    const first = element.fields.find((field) => found[field.column] !== undefined)?.column ?? '*';
    focusNext.current = first;
    setStatus(t('x:summary', 'Check the answers marked below.'));
  }

  async function send(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (sending) return;
    const missing: Record<string, string> = {};
    for (const field of element.fields) if (field.required === true && sentValue(field, values[field.column]) === null) missing[field.column] = 'required';
    if (Object.keys(missing).length > 0) {
      refused(missing);
      return;
    }
    setErrors({});
    setSending(true);
    setStatus(t('x:sending', 'Sending…'));
    try {
      const payload = { values: Object.fromEntries(element.fields.map((field) => [field.column, sentValue(field, values[field.column])])), website: trap };
      const { solve } = await import('../../pay/proof.js');
      let reply: SiteFormReply = { state: 'proof' };
      // One silent retry: a challenge can expire while a slow phone solves it.
      for (let round = 0; round < 2 && reply.state === 'proof'; round += 1) {
        const challenge = await fetchSiteFormChallenge(app, element.id);
        reply = await postSiteForm(app, element.id, payload, `${challenge.id}.${solve(challenge.salt, challenge.difficulty)}`);
      }
      if (reply.state === 'sent') {
        setSent(true);
        setStatus(words(element.done));
      } else if (reply.state === 'refused') {
        refused(reply.errors);
      } else if (reply.state === 'proof') {
        setStatus(t('x:proofFailed', 'The check that you are a person did not pass. Try again.'));
      } else if (reply.state === 'too-many' || reply.state === 'busy') {
        setStatus(t('x:ending.tooManyPlain', 'Too many sends from here. Please try again {when}.', { when: waitWords(null, language) }));
      } else {
        setStatus(t('x:ending.unavailable', 'This page isn’t available.'));
      }
    } catch {
      setStatus(t('x:ending.offline', 'This page could not be reached.'));
    } finally {
      setSending(false);
    }
  }

  // A choice the door offers nothing for cannot be answered: the form waits, and is not drawn without them.
  if (choices === null || element.fields.some((field) => field.kind === 'choice' && (choices[field.column]?.length ?? 0) === 0)) return null;

  if (sent)
    return (
      <p className="site-form-done" role="status">
        {words(element.done)}
      </p>
    );

  return (
    <form className="site-form-body" noValidate onSubmit={(event) => void send(event)}>
      {element.fields.map((field) => {
        const id = idOf(field.column);
        const error = errors[field.column];
        const help = field.help === undefined ? '' : words(field.help);
        const described = [help === '' ? null : `${id}-help`, error === undefined ? null : `${id}-error`].filter((one) => one !== null).join(' ') || undefined;
        const value = values[field.column];
        const set = (next: Value) => setValues((held) => ({ ...held, [field.column]: next }));
        const common = { id, name: field.column, 'aria-invalid': error === undefined ? undefined : true, 'aria-describedby': described, required: field.required === true };
        const tiles = field.kind === 'choice' && element.look === 'tiles';
        let control: ReactNode;
        if (field.kind === 'long') control = <textarea {...common} className="site-form-input site-form-input-long" value={typeof value === 'string' ? value : ''} onChange={(e) => set(e.target.value)} />;
        else if (tiles)
          control = (
            <div role="radiogroup" className="site-form-choices" aria-labelledby={`${id}-label`} aria-describedby={described} aria-invalid={error === undefined ? undefined : true} aria-required={field.required === true || undefined}>
              {(choices[field.column] ?? []).map((choice, at) => (
                <label key={String(choice)} className="site-form-choice">
                  <input type="radio" id={at === 0 ? id : `${id}-${at}`} name={field.column} value={String(choice)} checked={value === String(choice)} onChange={() => set(String(choice))} />
                  <span>{rowWords(String(choice))}</span>
                </label>
              ))}
            </div>
          );
        else if (field.kind === 'choice')
          control = (
            <select {...common} className="site-form-input" value={typeof value === 'string' ? value : ''} onChange={(e) => set(e.target.value)}>
              <option value="">{element.look === 'sentence' ? '…' : ''}</option>
              {(choices[field.column] ?? []).map((choice) => (
                <option key={String(choice)} value={String(choice)}>
                  {rowWords(String(choice))}
                </option>
              ))}
            </select>
          );
        else if (field.kind === 'yes-no') control = <input {...common} type="checkbox" className="site-form-tick" checked={value === true} onChange={(e) => set(e.target.checked)} />;
        else control = <input {...common} type={INPUT_TYPES[field.kind] ?? 'text'} className="site-form-input" value={typeof value === 'string' ? value : ''} onChange={(e) => set(e.target.value)} />;
        const label = (
          <>
            {words(field.label)}
            {field.required === true ? null : <span className="site-form-optional"> ({t('x:optional', 'Optional')})</span>}
          </>
        );
        return (
          <div key={field.column} className={field.kind === 'yes-no' ? 'site-form-field site-form-field-tick' : 'site-form-field'}>
            {tiles ? (
              <span className="site-form-label" id={`${id}-label`}>
                {label}
              </span>
            ) : (
              <label className="site-form-label" htmlFor={id}>
                {label}
              </label>
            )}
            {help === '' ? null : (
              <span id={`${id}-help`} className="site-form-help">
                {help}
              </span>
            )}
            {control}
            {error === undefined ? null : (
              <span id={`${id}-error`} className="site-form-error">
                {said(error)}
              </span>
            )}
          </div>
        );
      })}
      {/* A trap for scripts that fill every field: no person sees it, and no screen reader reads it. */}
      <div className="x-trap" aria-hidden="true">
        <label htmlFor={`${scope}-website`}>{t('x:honeypot', 'Leave this field empty')}</label>
        <input id={`${scope}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
      </div>
      <p className="site-form-status" role="status" aria-live="polite">
        {errors['*'] !== undefined && status === '' ? said(errors['*']) : status}
      </p>
      <button id={`${scope}-send`} type="submit" className="site-button site-button-primary" aria-busy={sending || undefined} disabled={sending}>
        {sending ? t('x:sending', 'Sending…') : words(element.submit)}
      </button>
    </form>
  );
}
