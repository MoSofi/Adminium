// SPDX-License-Identifier: AGPL-3.0-only
/**
 * FILL F3 — what an action needs to run.
 *
 * The comp's inspector configures a step's NAME, its description, its
 * condition, its branch labels and its error behaviour — and nothing an
 * action needs to actually do anything. A rule built from the comp alone
 * would have a "Send email" step with no template and no recipient.
 *
 * So: one card per action kind, in the Condition card's own anatomy
 * (`surface-2` panel, 11.5 px/700 heading, the same inputs and gaps). The
 * fields are exactly what the runner reads (`automations/actions/*` on the
 * server) — no more, so nothing on screen is a promise the runner cannot
 * keep, and no fewer, so no step can be saved half-configured without the
 * person seeing which box is empty.
 *
 * The one table picker here (Create record's target) is a searchable
 * `Combobox` — **D25**, the same rule as the New-rule modal and the trigger
 * inspector — and it lists ONE connection's tables, for the reason
 * `connectionId` is a prop: see `RecordSettings`.
 */

import { Button, Checkbox, ChipInput, Combobox, Input, RadioCard, RadioGroup, SegmentedControl, Select, Switch, Textarea, type ComboboxOption } from '@adminium/ui';
import { AtSign, CircleAlert, Columns3, Info, Link2, Phone } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';

import { getI18nInstance, t } from '../../../i18n/t.js';
import { createCrudApi } from '../../../api/crud.js';
import type { SourceStepInput, SourceTable, Sources } from '../../api.js';
import { addOnNameOf, columnOfInput, inLanguage, inputMode, pickableRows, stepOf, type StepAction } from '../../model/addOnSteps.js';
import { companyFillSourceOf, type CompanyFillAction } from '../../model/companyFill.js';
import type { Action, DigestSection, MailClass, MailPurpose, WriteValue } from '../../model/graph.js';
import { classPatch, classUnsaid, mailClassOf, purposeOf, recipientPatch } from '../../model/mailClass.js';
import { columnOfValue, holdsAddresses, knowsColumn, linkedColumns, placeholderRows, templateOf, varsFor, type PlaceholderRow } from '../../model/placeholders.js';
import { writeValueText } from '../../model/summaries.js';
import { Card, Field } from './primitives.js';
import { composeText, placeholderNames, type TextEstimate } from '../../../studio/texts/textCounter.js';
import { HiddenHereNote } from '../../../shown-in/ShownIn.js';

export interface ActionSettingsProps {
  action: Action;
  sources: Sources | null;
  /** The record this rule is about — the source of "this record's column". */
  table: SourceTable | null;
  /**
   * The connection every write of this rule lands in — the TRIGGER's.
   * `runner.ts`'s `openSource` opens the connection of the record the run is
   * about and `record-write.ts` resolves `action.table` inside it, so a table
   * from any other connection is one this step could never write.
   */
  connectionId: string | null;
  onChange: (patch: Partial<Action>) => void;
}

export function ActionSettings(props: ActionSettingsProps): ReactNode {
  switch (props.action.kind) {
    case 'email':
      return <EmailSettings {...props} action={props.action} />;
    case 'text':
      return <TextSettings {...props} action={props.action} />;
    case 'notification':
      return <NotificationSettings {...props} action={props.action} />;
    case 'digest':
      return <DigestSettings {...props} action={props.action} />;
    case 'record.create':
      return <RecordSettings {...props} action={props.action} />;
    case 'record.update':
      return <RecordSettings {...props} action={props.action} />;
    case 'webhook':
      return <WebhookSettings {...props} action={props.action} />;
    case 'document.render':
      // Shown, never edited: the mapping owns what is drawn and who gets it.
      return (
        <Card title={t('automations:pick.document', 'Draw document')}>
          <p className="text-xs text-fg-muted">
            {t(
              'automations:insp.documentNote',
              'This step belongs to a document mapping. Change what it draws, and who it is emailed to, in Studio › Document mappings.',
            )}
          </p>
        </Card>
      );
    case 'add-on.step':
      return <AddOnStepSettings {...props} action={props.action} />;
    case 'company.fill':
      return <CompanyFillSettings {...props} action={props.action} />;
    default:
      return null;
  }
}

// --- fill in the company (comp `Lead Finder States` 7a) ----------------------

/**
 * Which free registers the rule asks, in order, until one finds the company.
 * Websites, paid sources and people sources are never offered: a rule runs
 * with nobody there, often on a row a stranger made.
 */
function CompanyFillSettings({ action, sources, connectionId, onChange }: ActionSettingsProps & { action: CompanyFillAction }): ReactNode {
  const source = companyFillSourceOf(sources, connectionId, action);
  const name = source?.addOnName ?? (action.addOnName !== undefined && action.addOnName !== '' ? action.addOnName : action.addOn);
  if (source === null) {
    return (
      <Card title={t('automations:companyFill.label', 'Fill in the company')}>
        <p role="alert" className="flex items-start gap-[7px] text-[12px] font-semibold leading-[1.5] text-danger" data-testid="company-fill-gone">
          <CircleAlert className="mt-0.5 size-[13px] shrink-0" aria-hidden="true" />
          <span>{t('automations:addOn.gone', 'The add-on {name} is no longer installed.', { name })}</span>
        </p>
      </Card>
    );
  }
  const toggle = (register: string, on: boolean): void => {
    const next = on ? [...action.sources.filter((one) => one !== register), register] : action.sources.filter((one) => one !== register);
    // In the add-on's own order: the rule asks them one after the other.
    onChange({ sources: source.registers.filter((one) => next.includes(one)) });
  };
  return (
    <Card title={t('automations:companyFill.title', 'Fill in the company · {addOn}', { addOn: name })}>
      <Field label={t('automations:companyFill.by', 'Look up by')}>
        <p className="text-xs text-fg" data-testid="company-fill-by">{t('automations:companyFill.byValue', 'Company number, else name and town')}</p>
      </Field>
      <fieldset className="flex flex-col gap-2" data-testid="company-fill-registers">
        <legend className="mb-1 text-xs font-semibold text-fg">{t('automations:companyFill.registers', 'Registers')}</legend>
        {source.registers.map((register) => (
          <label key={register} className="flex min-h-[32px] items-center gap-2 text-xs text-fg">
            <Checkbox checked={action.sources.includes(register)} onCheckedChange={(checked) => toggle(register, checked === true)} data-testid={`company-fill-register-${register}`} />
            <span>{register}</span>
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-fg-muted">{t('automations:companyFill.registersOnly', 'Rules use the free registers only. Websites, paid sources and people searches are read only when someone presses Fill in.')}</p>
      <p className="text-xs text-fg-muted">{t('automations:companyFill.emptyOnly', 'Fills only empty fields. Nothing a person typed is changed.')}</p>
      <p className="text-xs text-fg-muted">{t('automations:companyFill.budget', 'Up to 50 look-ups a day for rules, on each register.')}</p>
    </Card>
  );
}

// --- a step an add-on gives (comp `Milo Automations` 5a, 5c) ------------------

/**
 * The step's fields are the add-on's own: read from its description
 * (`Sources`), never written here. An input that takes a text, an address or
 * a number is filled from a column of the record — its own, or one a link
 * leads to — or with what is typed; a choice is one of the add-on's options;
 * a record is a row of the add-on's own table.
 */
function AddOnStepSettings({ action, sources, table, connectionId, onChange }: ActionSettingsProps & { action: StepAction }): ReactNode {
  const step = stepOf(sources, connectionId, action);
  const name = addOnNameOf(step, action);
  if (step === null) {
    return (
      <Card title={name}>
        <p role="alert" className="flex items-start gap-[7px] text-[12px] font-semibold leading-[1.5] text-danger" data-testid="add-on-step-gone">
          <CircleAlert className="mt-0.5 size-[13px] shrink-0" aria-hidden="true" />
          <span>{t('automations:addOn.gone', 'The add-on {name} is no longer installed.', { name })}</span>
        </p>
        <p className="text-xs text-fg-muted">
          {t('automations:addOn.goneNote', 'The step keeps its settings. If the add-on comes back, the step works again; until then the rule cannot be switched on.')}
        </p>
      </Card>
    );
  }
  const set = (key: string, value: string): void => {
    const next = { ...action.inputs };
    if (value === '') delete next[key];
    else next[key] = value;
    onChange({ inputs: next });
  };
  return (
    <Card title={t('automations:picker.addOnStep', '{addOn}: {step}', { addOn: name, step: inLanguage(step.name) })}>
      <p className="text-xs text-fg-muted" data-testid="add-on-step-does">{inLanguage(step.does)}</p>
      {step.canCreate ? null : (
        <p role="alert" className="text-[12px] font-semibold leading-[1.5] text-warn" data-testid="add-on-step-no-right">
          {t('automations:addOn.noRight', 'Your role may not add rows for {name}, so a rule of yours cannot use this step.', { name })}
        </p>
      )}
      {step.inputs.map((input) => (
        <StepInputField key={input.key} input={input} value={action.inputs[input.key] ?? ''} table={table} sources={sources} connectionId={connectionId} onChange={(value) => set(input.key, value)} />
      ))}
    </Card>
  );
}

/** Every column a rule can read for an input: the record's own, then the ones a link leads to. Addresses first for an address. */
function inputColumnOptions(table: SourceTable | null, kind: SourceStepInput['kind'], current: string | null): ComboboxOption[] {
  if (kind === 'email') return recipientOptions(table, current ?? '');
  if (table === null) return [];
  const here = t('automations:email.thisTable', 'This table · {table}', { table: table.label });
  const out: ComboboxOption[] = table.columns.map((column) => ({
    value: column.name,
    label: column.name,
    description: column.label === column.name ? here : `${column.label} · ${here}`,
    leading: <Columns3 className="size-[13px] text-fg-subtle" aria-hidden="true" />,
  }));
  for (const group of linkedColumns(table)) {
    for (const column of group.columns) {
      out.push({ value: column.name, label: column.name.replace('.', ' → '), description: column.label, leading: <Link2 className="size-[13px] text-fg-subtle" aria-hidden="true" /> });
    }
  }
  return out;
}

function StepInputField({
  input,
  value,
  table,
  sources,
  connectionId,
  onChange,
}: {
  input: SourceStepInput;
  value: string;
  table: SourceTable | null;
  sources: Sources | null;
  connectionId: string | null;
  onChange: (value: string) => void;
}): ReactNode {
  const label = inLanguage(input.label);
  const title = input.required ? label : t('automations:addOn.optional', '{label} (optional)', { label });
  const testId = `add-on-input-${input.key}`;
  // The add-on's own line under the field ("Only live surveys are listed.").
  const help = input.help === undefined ? null : <p className="mt-1 text-[11px] leading-[1.45] text-fg-subtle" data-testid={`${testId}-help`}>{inLanguage(input.help)}</p>;
  if (input.kind === 'choice' && (input.options ?? []).some((option) => option.help !== undefined)) {
    // Each choice with its own line under it: cards, as the comp draws "Kind of mail".
    return <ChoiceCards input={input} value={value} title={title} help={help} testId={testId} onChange={onChange} />;
  }
  if (input.kind === 'choice') {
    return (
      <Field label={title}>
        <Select value={value} onChange={(event) => onChange(event.target.value)} data-testid={testId}>
          <option value="">{t('automations:addOn.choose', 'Choose…')}</option>
          {(input.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {inLanguage(option.label)}
            </option>
          ))}
        </Select>
        {help}
      </Field>
    );
  }
  if (input.kind === 'person') {
    return (
      <Field label={title}>
        <PersonSelect value={value} table={table} sources={sources} connectionId={connectionId} label={label} testId={testId} onChange={onChange} />
        {help}
      </Field>
    );
  }
  if (input.kind === 'record') {
    return (
      <div role="group" aria-label={title} className="block">
        <span className="mb-1.5 block text-[11.5px] font-bold">{title}</span>
        <RowPicker input={input} value={value} connectionId={connectionId} label={label} onChange={onChange} testId={testId} />
        {help}
      </div>
    );
  }
  return (
    <div className="block">
      <ColumnOrTyped input={input} value={value} table={table} label={label} title={title} testId={testId} onChange={onChange} />
      {help}
    </div>
  );
}

/** A choice whose options each carry a line: one card per option, the radio dot leading, as the comp's "Kind of mail". */
function ChoiceCards({ input, value, title, help, testId, onChange }: { input: SourceStepInput; value: string; title: string; help: ReactNode; testId: string; onChange: (value: string) => void }): ReactNode {
  const id = useId();
  return (
    <div className="block">
      <span id={id} className="mb-1.5 block text-[11.5px] font-bold">
        {title}
      </span>
      <RadioGroup aria-labelledby={id} value={value} onValueChange={onChange} className="flex flex-col gap-2" data-testid={testId}>
        {(input.options ?? []).map((option) => (
          <RadioCard
            key={option.value}
            value={option.value}
            hideIndicator
            className="rounded-[10px] bg-surface-2 px-3 py-2.5 data-[state=checked]:border-[1.5px]"
            icon={<span className="mt-0.5 block size-4 rounded-full border-[1.5px] border-border-strong bg-surface group-data-[state=checked]:border-[5px] group-data-[state=checked]:border-accent" />}
            title={<span className="font-bold">{inLanguage(option.label)}</span>}
            description={option.help === undefined ? undefined : inLanguage(option.help)}
            data-testid={`${testId}-${option.value}`}
          />
        ))}
      </RadioGroup>
      {help}
    </div>
  );
}

/**
 * Whose row a step's person is: the record itself, when its table holds
 * people, or the person one link of it names ("the job's main contact").
 * Kept in the rule as `@record` or `@link:<column>`; one hop, never two.
 */
export function personOptions(table: SourceTable | null, tables: readonly SourceTable[]): { value: string; label: string }[] {
  if (table === null) return [];
  const record = table.label;
  const out: { value: string; label: string }[] = [];
  // Named by the table and the column as they are labelled, never in a possessive: a label is a plural ("Jobs") or a raw name ("orders").
  if (table.people === true) out.push({ value: '@record', label: t('automations:addOn.personRecord', 'This record ({record})', { record }) });
  // What the server says names a person (a column that copies a link counts); else the links that lead to a table of people.
  const named = table.personLinks ?? (table.links ?? []).filter((link) => tables.find((candidate) => candidate.id === link.table)?.people === true);
  for (const link of named) {
    const label = table.columns.find((column) => column.name === link.column)?.label ?? link.column;
    out.push({ value: `@link:${link.column}`, label: t('automations:addOn.personLink', '{record} → {link}', { record, link: label }) });
  }
  return out;
}

function PersonSelect({ value, table, sources, connectionId, label, testId, onChange }: { value: string; table: SourceTable | null; sources: Sources | null; connectionId: string | null; label: string; testId: string; onChange: (value: string) => void }): ReactNode {
  const tables = sources?.connections.find((connection) => connection.id === connectionId)?.tables ?? [];
  const options = personOptions(table, tables);
  // What the rule already names stays shown when this record no longer reaches it: the save says why.
  if (value !== '' && !options.some((option) => option.value === value)) options.unshift({ value, label: value });
  if (options.length === 0) {
    return (
      <p className="text-xs text-fg-muted" data-testid={`${testId}-none`}>
        {t('automations:addOn.noPerson', 'Nobody is reached from this record: its table holds no people, and none of its links leads to a table of people.')}
      </p>
    );
  }
  return (
    <Select value={value} aria-label={label} onChange={(event) => onChange(event.target.value)} data-testid={testId}>
      <option value="">{t('automations:addOn.choose', 'Choose…')}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </Select>
  );
}

/** One field, two ways to fill it: a column of the record, or what is typed. Which one is the person's choice, kept while the step is open. */
function ColumnOrTyped({ input, value, table, label, title, testId, onChange }: { input: SourceStepInput; value: string; table: SourceTable | null; label: string; title: string; testId: string; onChange: (value: string) => void }): ReactNode {
  const column = columnOfInput(value);
  const [chosen, setChosen] = useState<'column' | 'text' | null>(null);
  // What is filled in says how it was filled; the person's own choice only decides an empty field.
  const mode = value.trim() === '' ? (chosen ?? inputMode(input, value)) : inputMode(input, value);
  const notAddress = input.kind === 'email' && column !== null && holdsAddresses(table, column) === false;
  return (
    // A group, not a label: two controls share the caption, and each says itself what it is.
    <div role="group" aria-label={title} className="block">
      <span className="mb-1.5 block text-[11.5px] font-bold">{title}</span>
      <Select
        value={mode}
        aria-label={t('automations:addOn.fillWith', 'Fill {label} with', { label })}
        onChange={(event) => {
          setChosen(event.target.value === 'column' ? 'column' : 'text');
          // What was there belongs to the other way of filling it.
          onChange('');
        }}
        data-testid={`${testId}-mode`}
      >
        <option value="column">{t('automations:addOn.fromColumn', 'A column of the record')}</option>
        <option value="text">{input.kind === 'email' ? t('automations:addOn.typedAddress', 'A typed address') : input.kind === 'number' ? t('automations:addOn.typedNumber', 'A typed number') : t('automations:email.ph.text', 'A text')}</option>
      </Select>
      <div className="mt-1.5">
        {mode === 'column' ? (
          <Combobox
            options={inputColumnOptions(table, input.kind, column)}
            value={column}
            onValueChange={(next) => onChange(next === null ? '' : `{{record.${next}}}`)}
            placeholder={t('automations:email.findColumn', 'Find a column…')}
            emptyText={t('automations:email.noColumn', 'No column matches.')}
            aria-label={label}
            error={notAddress}
            mono
            data-testid={testId}
          />
        ) : (
          <Input value={value} type={input.kind === 'number' ? 'number' : input.kind === 'email' ? 'email' : 'text'} aria-label={label} onChange={(event) => onChange(event.target.value)} data-testid={testId} />
        )}
      </div>
      {notAddress ? (
        <p role="alert" className="mt-[7px] flex items-start gap-[7px] text-[12px] font-semibold leading-[1.5] text-danger">
          <CircleAlert className="mt-0.5 size-[13px] shrink-0" aria-hidden="true" />
          <span>{t('automations:email.notAddress', '{column} is not an address. Choose a column that holds one.', { column: column ?? '' })}</span>
        </p>
      ) : null}
    </div>
  );
}

/**
 * A row of the add-on's own table, found by typing: what a `record` input is
 * given is the row's key, or the column the add-on names it by (a survey's
 * slug). Only the rows the add-on lets it pick are listed (only live ones).
 */
function RowPicker({ input, value, connectionId, label, onChange, testId }: { input: SourceStepInput; value: string; connectionId: string | null; label: string; onChange: (value: string) => void; testId: string }): ReactNode {
  const table = input.table ?? null;
  const key = input.by ?? input.tableKey ?? null;
  const ready = connectionId !== null && table !== null && key !== null;
  const where = input.where ?? [];
  const rows = useQuery({
    queryKey: ['automations', 'add-on-rows', connectionId, table, key, where],
    queryFn: () =>
      where.length === 0
        ? (createCrudApi(connectionId as string, table as string).lookup?.({ table: table as string, column: key as string, ...(input.tableLabel == null ? {} : { display: input.tableLabel }) }, '') ?? Promise.resolve([]))
        : pickableRows(connectionId as string, table as string, key as string, input.tableLabel ?? null, where),
    enabled: ready,
    staleTime: 30_000,
  });
  if (!ready) return <p className="text-xs text-fg-muted">{t('automations:addOn.noRows', 'The add-on’s table is not there to choose from.')}</p>;
  const options: ComboboxOption[] = (rows.data ?? []).map((row) => ({ value: row.value, label: row.label, ...(row.detail === undefined ? {} : { description: row.detail }) }));
  // What the rule already names stays choosable when it is not among the first rows read.
  if (value !== '' && !options.some((option) => option.value === value)) options.unshift({ value, label: value });
  return (
    <Combobox
      options={options}
      value={value === '' ? null : value}
      onValueChange={(next) => onChange(next ?? '')}
      placeholder={t('automations:addOn.findRow', 'Find one…')}
      emptyText={t('automations:addOn.noRow', 'Nothing matches.')}
      aria-label={label}
      data-testid={testId}
    />
  );
}

// --- email ------------------------------------------------------------

/**
 * A template select's options: the keys listed in the tab's workspace, and
 * the one the step already names when it is not listed here (it still
 * sends; {@link HiddenTemplateNote} says so).
 */
function TemplateOptions({ sources, selected }: { sources: Sources | null; selected: string | null }): ReactNode {
  const hidden = selected === null ? undefined : sources?.hiddenTemplates?.find((row) => row.key === selected);
  return (
    <>
      {(sources?.templates ?? []).map((template) => (
        <option key={template.key} value={template.key}>
          {template.name}
        </option>
      ))}
      {hidden === undefined ? null : <option value={hidden.key}>{hidden.name}</option>}
    </>
  );
}

/** Under a template select: the chosen key is not listed in the tab's workspace, and where it is. */
function HiddenTemplateNote({ sources, selected }: { sources: Sources | null; selected: string | null }): ReactNode {
  const hidden = selected === null ? undefined : sources?.hiddenTemplates?.find((row) => row.key === selected);
  return hidden?.shownIn === undefined ? null : <HiddenHereNote shownIn={hidden.shownIn} />;
}


function EmailSettings({
  action,
  sources,
  table,
  onChange,
}: ActionSettingsProps & { action: Extract<Action, { kind: 'email' }> }): ReactNode {
  const to = action.to;
  const off = sources?.templatesOff ?? 0;
  const template = templateOf(sources, action);
  const rows = placeholderRows(action, template, table);
  const setVar = (name: string, value: string | null): void => {
    const next = { ...(action.vars ?? {}) };
    if (value === null) delete next[name];
    else next[name] = value;
    onChange({ vars: next } as Partial<Action>);
  };
  return (
    <Card title={t('automations:pick.email', 'Send email')}>
      <Field label={t('automations:email.template', 'Template')}>
        <Select
          value={action.templateKey ?? ''}
          onChange={(event) => {
            const templateKey = event.target.value === '' ? null : event.target.value;
            // What the step fills belongs to the template it was filled for.
            const picked = templateOf(sources, { ...action, templateKey });
            onChange({ templateKey, vars: varsFor(action, picked) } as Partial<Action>);
          }}
          data-testid="email-template"
        >
          <option value="">{t('automations:email.template', 'Template')}</option>
          <TemplateOptions sources={sources} selected={action.templateKey} />
        </Select>
        <HiddenTemplateNote sources={sources} selected={action.templateKey} />
        {off === 0 ? null : (
          // A template that is off in every language is not in the list: said, so nobody wonders where it went.
          <p className="mt-1 text-[11px] leading-[1.45] text-fg-subtle" data-testid="email-templates-off">
            {t('automations:email.templatesOff', '{count, plural, one {# template is} other {# templates are}} switched off and not shown.', { count: off })}{' '}
            <a href="/email-templates" className="font-bold text-accent underline-offset-2 hover:underline">
              {t('automations:email.templatesOffLink', 'Open Email templates')}
            </a>
          </p>
        )}
      </Field>

      <Field label={t('automations:email.to', 'To')}>
        <Select
          value={to === null ? '' : to.kind}
          onChange={(event) => {
            const kind = event.target.value;
            // A mail to the record's own address has a kind of mail (marketing to start with); any other has none.
            const next = kind === 'field' ? { kind: 'field' as const, column: '' } : kind === 'fixed' ? { kind: 'fixed' as const, addresses: [] } : kind === 'staff' ? { kind: 'staff' as const, column: '' } : kind === 'listed' ? { kind: 'listed' as const, table: '' } : null;
            onChange(recipientPatch(action, next) as Partial<Action>);
          }}
          data-testid="email-to-kind"
        >
          <option value="">{t('automations:email.to', 'To')}</option>
          <option value="field">{t('automations:email.toField', "This record's email")}</option>
          <option value="staff">{t('automations:email.toStaff', 'The person on this record')}</option>
          {/* Offered where the table lists people against its rows, and kept for a step that already says it. */}
          {(table?.listings?.length ?? 0) > 0 || to?.kind === 'listed' ? <option value="listed">{t('automations:listed.option', 'The people listed on this record')}</option> : null}
          <option value="fixed">{t('automations:email.toFixed', 'Addresses')}</option>
        </Select>
      </Field>

      {to?.kind === 'staff' ? (
        <StaffColumnField table={table} value={to.column} onChange={(column) => onChange({ to: { kind: 'staff', column } })} testId="email-to-staff" />
      ) : null}

      {to?.kind === 'listed' ? <ListingField table={table} value={to.table} onChange={(listed) => onChange({ to: { kind: 'listed', table: listed } })} testId="email-to-listed" /> : null}

      {to?.kind === 'field' ? (
        <Field label={t('automations:email.column', 'Column')}>
          {/* The columns that hold an address: this table's first, then the ones a link leads to
              (the order's customer's). Whatever else the table has follows, for a column the
              schema's reading got wrong; choosing one is warned of, not refused. */}
          <Combobox
            options={recipientOptions(table, to.column)}
            value={to.column === '' ? null : to.column}
            onValueChange={(column) => {
              onChange({ to: { kind: 'field', column: column ?? '' } });
            }}
            placeholder={t('automations:email.findColumn', 'Find a column…')}
            emptyText={t('automations:email.noColumn', 'No column matches.')}
            aria-label={t('automations:email.addressColumns', 'Address columns')}
            error={holdsAddresses(table, to.column) === false}
            mono
            data-testid="email-to-column"
          />
          {holdsAddresses(table, to.column) === false ? (
            <p role="alert" className="mt-[7px] flex items-start gap-[7px] text-[12px] font-semibold leading-[1.5] text-danger" data-testid="email-to-not-address">
              <CircleAlert className="mt-0.5 size-[13px] shrink-0" aria-hidden="true" />
              <span>{t('automations:email.notAddress', '{column} is not an address. Choose a column that holds one.', { column: to.column })}</span>
            </p>
          ) : null}
        </Field>
      ) : null}

      {to?.kind === 'field' ? <MailKindFields action={action} onChange={onChange} /> : null}

      {to?.kind === 'fixed' ? (
        <Field label={t('automations:email.toFixed', 'Addresses')}>
          <ChipInput
            value={to.addresses}
            placeholder={t('automations:email.addresses', 'Add an address…')}
            removeLabel={(chip) => `${t('automations:rec.remove', 'Remove this value')} ${chip}`}
            onValueChange={(addresses) => {
              onChange({ to: { kind: 'fixed', addresses } });
            }}
            data-testid="email-to-fixed"
          />
        </Field>
      ) : null}

      {rows.length > 0 ? (
        <div className="flex flex-col gap-2" data-testid="email-placeholders">
          <div className="text-[11.5px] font-bold">{t('automations:email.placeholders', 'Placeholders')}</div>
          <div className="text-[11px] text-fg-subtle">
            {template?.ownedByApp === true
              ? t(
                  'automations:email.ph.appOwned',
                  'This template belongs to an app, which fills these itself when it sends. A rule fills only what is marked here.',
                )
              : t('automations:email.ph.hint', 'What the template reads, and what fills each one.')}
          </div>
          {rows.map((row) => (
            <PlaceholderLine key={row.name} row={row} value={action.vars?.[row.name]} table={table} onChange={setVar} />
          ))}
        </div>
      ) : null}
    </Card>
  );
}

// --- send text ----------------------------------------------------------

type TextAction = Extract<Action, { kind: 'text' }>;

/** A column that looks like it holds a phone number, by its name. */
const PHONE_NAME = /phone|mobile|cell|tel|sms|handy/i;

/** The columns a number may be read from: phone-like ones first, this table's then a link's. */
function phoneOptions(table: SourceTable | null, current: string): ComboboxOption[] {
  if (table === null) return [];
  const here = t('automations:email.thisTable', 'This table · {table}', { table: table.label });
  const own = (column: SourceTable['columns'][number]): ComboboxOption => ({
    value: column.name,
    label: column.name,
    description: column.label === column.name ? here : `${column.label} · ${here}`,
    leading: PHONE_NAME.test(column.name) ? <Phone className="size-[13px] text-fg-subtle" aria-hidden="true" /> : <Columns3 className="size-[13px] text-fg-subtle" aria-hidden="true" />,
  });
  const likely = table.columns.filter((column) => PHONE_NAME.test(column.name));
  const out: ComboboxOption[] = likely.map(own);
  for (const link of table.links ?? []) {
    const through = table.columns.find((column) => column.name === link.column)?.label ?? link.column;
    for (const column of link.columns) {
      const name = `${link.column}.${column.name}`;
      if (!PHONE_NAME.test(column.name) && name !== current) continue;
      out.push({ value: name, label: `${link.column} → ${column.name}`, description: t('automations:email.fromLink', 'From {link} · {table}.{column}', { link: through, table: link.label, column: column.name }), leading: <Link2 className="size-[13px] text-fg-subtle" aria-hidden="true" /> });
    }
  }
  out.push(...table.columns.filter((column) => !PHONE_NAME.test(column.name)).map(own));
  return out;
}

/** A stand-in for a sample record: `{{record.first_name}}` reads "First name". */
function sampleOf(name: string): string {
  const last = name.slice(name.lastIndexOf('.') + 1).replace(/[_-]+/g, ' ').trim();
  return last === '' ? name : last.charAt(0).toUpperCase() + last.slice(1);
}

function TextCounter({ estimate }: { estimate: TextEstimate }): ReactNode {
  return (
    <p className="flex flex-wrap gap-x-2.5 gap-y-1 text-[11.5px]" data-testid="text-step-counter" data-segments={estimate.segments}>
      <span className="font-bold">{estimate.encoding === 'gsm-7' ? t('automations:text.standard', 'Standard') : t('automations:text.unicode', 'Unicode')}</span>
      <span>
        <bdi dir="ltr" className="font-mono font-semibold">
          {estimate.characters}
        </bdi>{' '}
        {t('automations:text.characters', 'characters')}
      </span>
      <span>
        <bdi dir="ltr" className="font-mono font-semibold">
          {estimate.segments}
        </bdi>{' '}
        {t('automations:text.segments', 'segments')}
      </span>
      <span className="text-fg-subtle">{t('automations:text.estimate', 'estimate, for a sample record')}</span>
    </p>
  );
}

/**
 * SEND TEXT (comp `Text Templates` X36): the template, the column that holds
 * the number, the moment it must not be sent after, and what fills the
 * template's placeholders. Whether it may go is decided when it sends, by the
 * same send path an app's text uses, so this card says so and decides nothing.
 */
function TextSettings({ action, sources, table, onChange }: ActionSettingsProps & { action: TextAction }): ReactNode {
  const ids = useId();
  const templates = sources?.textTemplates ?? [];
  const template = templates.find((one) => one.key === action.templateKey) ?? null;
  const names = template === null ? [] : placeholderNames(template.body);
  const fillable = names.filter((name) => !knowsColumn(table, name.startsWith('record.') ? name.slice('record.'.length) : name));
  const column = action.to?.column ?? '';
  const dateColumns = (table?.columns ?? []).filter((one) => one.dateLike);
  const setVar = (name: string, value: string): void => {
    const next = { ...(action.vars ?? {}) };
    if (value === '') delete next[name];
    else next[name] = value;
    onChange({ vars: next } as Partial<Action>);
  };
  const estimate =
    template === null
      ? null
      : composeText({
          template: template.body,
          values: Object.fromEntries(names.map((name) => [name, action.vars?.[name] ?? sampleOf(name)])),
          optOut: 'reply-stop',
          country: 'US',
          business: { name: 'Business' },
          table: 'standard',
        }).estimate;
  return (
    <Card title={t('automations:pick.text', 'Send text')}>
      {sources?.textsConnected === false ? (
        <p role="note" className="flex items-start gap-[7px] text-[12px] font-semibold leading-[1.5] text-warn" data-testid="text-step-no-provider">
          <CircleAlert className="mt-0.5 size-[13px] shrink-0" aria-hidden="true" />
          <span>
            {t('automations:text.noProvider', 'Connect a provider in Texts first.')}{' '}
            <a href="/studio/texts?tab=setup" className="font-bold text-accent underline-offset-2 hover:underline">
              {t('automations:text.openTexts', 'Open Texts')}
            </a>
          </span>
        </p>
      ) : null}
      <Field label={t('automations:text.template', 'Text template')}>
        <Select
          value={action.templateKey ?? ''}
          onChange={(event) => {
            const templateKey = event.target.value === '' ? null : event.target.value;
            const picked = templates.find((one) => one.key === templateKey);
            const reads = new Set(picked === undefined ? [] : placeholderNames(picked.body));
            onChange({ templateKey, vars: Object.fromEntries(Object.entries(action.vars ?? {}).filter(([name]) => reads.has(name))) } as Partial<Action>);
          }}
          data-testid="text-step-template"
        >
          <option value="">{t('automations:text.template', 'Text template')}</option>
          {templates.map((one) => (
            <option key={one.key} value={one.key}>
              {one.name}
            </option>
          ))}
          {action.templateKey !== null && action.templateKey !== '' && template === null ? <option value={action.templateKey}>{action.templateKey}</option> : null}
        </Select>
        {templates.length === 0 ? <p className="mt-1 text-[11px] leading-[1.45] text-fg-subtle">{t('automations:text.noTemplates', 'No app has installed a text template yet.')}</p> : null}
      </Field>
      <Field label={t('automations:text.to', 'Phone number column')} htmlFor={`${ids}-to`}>
        <Combobox
          id={`${ids}-to`}
          options={phoneOptions(table, column)}
          value={column === '' ? null : column}
          onValueChange={(next) => onChange({ to: { kind: 'field', column: next ?? '' } } as Partial<Action>)}
          placeholder={t('automations:email.findColumn', 'Find a column…')}
          emptyText={t('automations:email.noColumn', 'No column matches.')}
          mono
          data-testid="text-step-to"
        />
      </Field>
      <Field label={t('automations:text.notAfter', 'Never send after')}>
        <Select value={action.notAfter ?? ''} onChange={(event) => onChange({ notAfter: event.target.value === '' ? undefined : event.target.value } as Partial<Action>)} data-testid="text-step-not-after">
          <option value="">{t('automations:text.noMoment', 'No moment: send whenever the hours allow')}</option>
          {dateColumns.map((one) => (
            <option key={one.name} value={one.name}>
              {one.label}
            </option>
          ))}
        </Select>
      </Field>
      {fillable.length > 0 ? (
        <div className="flex flex-col gap-2" data-testid="text-step-placeholders">
          <div className="text-[11.5px] font-bold">{t('automations:email.placeholders', 'Placeholders')}</div>
          {fillable.map((name) => (
            <label key={name} className="flex flex-col gap-1">
              <code className="font-mono text-[11.5px]">{`{{${name}}}`}</code>
              <Input value={action.vars?.[name] ?? ''} placeholder={t('automations:text.fillWith', 'A text, or a column of the record')} onChange={(event) => setVar(name, event.target.value)} data-testid={`text-step-var-${name}`} />
            </label>
          ))}
        </div>
      ) : null}
      {estimate === null ? null : <TextCounter estimate={estimate} />}
      <p className="m-0 flex items-start gap-[7px] text-[11.5px] leading-normal text-fg-muted" data-testid="text-step-checked">
        <Info className="mt-0.5 size-[13px] shrink-0" aria-hidden="true" />
        <span>{t('automations:text.checked', 'Consent, the do-not-text list, the sending hours and today’s limit are checked when it sends. A text that may not go is skipped, and the run goes on.')}</span>
      </p>
    </Card>
  );
}

/**
 * "Kind of mail" and, for marketing mail, "Why you're writing": shown only
 * for a mail to the record's own address, the one mail the do-not-email list
 * and the consent log judge. A step saved before steps could say goes as
 * service mail, and says so until a kind is chosen.
 */
function MailKindFields({ action, onChange }: { action: Extract<Action, { kind: 'email' }>; onChange: (patch: Partial<Action>) => void }): ReactNode {
  const id = useId();
  const kind = mailClassOf(action) ?? 'service';
  const purpose = purposeOf(action);
  return (
    <div className="flex flex-col gap-3" data-testid="email-mail-kind">
      <div className="flex flex-col gap-[7px]">
        <span id={`${id}-kind`} className="text-[11.5px] font-bold">
          {t('automations:mailClass.label', 'Kind of mail')}
        </span>
        <SegmentedControl
          aria-labelledby={`${id}-kind`}
          aria-describedby={`${id}-help`}
          className="self-start"
          value={kind}
          onValueChange={(value) => onChange(classPatch(value as MailClass, action) as Partial<Action>)}
          options={[
            { value: 'marketing', label: t('automations:mailClass.marketing', 'Marketing mail') },
            { value: 'service', label: t('automations:mailClass.service', 'Service mail') },
          ]}
          data-testid="email-class"
        />
        <span id={`${id}-help`} className="text-[11.5px] leading-normal text-fg-muted">
          {t('automations:mailClass.help', 'Service mail (a quote, a receipt, a booking) still reaches people on the do-not-email list. Marketing mail never does.')}
        </span>
        {classUnsaid(action) ? (
          <p className="m-0 flex items-start gap-[7px] text-[11.5px] font-semibold leading-normal text-fg-muted" data-testid="email-class-unsaid">
            <Info className="mt-0.5 size-[13px] shrink-0" aria-hidden="true" />
            <span>{t('automations:mailClass.older', 'Saved before mail had kinds: it goes as service mail until you choose.')}</span>
          </p>
        ) : null}
      </div>
      {purpose === null ? null : (
        <div className="flex flex-col gap-[7px]">
          <span id={`${id}-why`} className="text-[11.5px] font-bold">
            {t('automations:mailClass.why', "Why you're writing")}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-why`}
            className="self-start"
            value={purpose}
            onValueChange={(value) => onChange({ purpose: value as MailPurpose } as Partial<Action>)}
            options={[
              { value: 'newsletter', label: t('automations:mailClass.newsletter', 'Newsletter') },
              { value: 'surveys', label: t('automations:mailClass.surveys', 'Surveys') },
            ]}
            data-testid="email-purpose"
          />
        </div>
      )}
    </div>
  );
}

/**
 * What an email step may be addressed to, in the order a person looks for
 * it: this table's address columns, the address columns of the rows its
 * links lead to, then the table's other columns. Each says where it is from
 * on its second line, as the picker has no headings of its own.
 */
function recipientOptions(table: SourceTable | null, current: string): ComboboxOption[] {
  if (table === null) return [];
  const here = t('automations:email.thisTable', 'This table · {table}', { table: table.label });
  const own = (column: SourceTable['columns'][number], address: boolean): ComboboxOption => ({
    value: column.name,
    label: column.name,
    description: column.label === column.name ? here : `${column.label} · ${here}`,
    leading: address ? <AtSign className="size-[13px] text-fg-subtle" aria-hidden="true" /> : <Columns3 className="size-[13px] text-fg-subtle" aria-hidden="true" />,
  });
  const out: ComboboxOption[] = table.columns.filter((column) => column.emailLike).map((column) => own(column, true));
  for (const link of table.links ?? []) {
    const through = table.columns.find((column) => column.name === link.column)?.label ?? link.column;
    for (const column of link.columns) {
      const name = `${link.column}.${column.name}`;
      // Of a linked row only what holds an address, and whatever the step already names.
      if (!column.emailLike && name !== current) continue;
      out.push({
        value: name,
        label: `${link.column} → ${column.name}`,
        description: t('automations:email.fromLink', 'From {link} · {table}.{column}', { link: through, table: link.label, column: column.name }),
        leading: <Link2 className="size-[13px] text-fg-subtle" aria-hidden="true" />,
      });
    }
  }
  out.push(...table.columns.filter((column) => !column.emailLike).map((column) => own(column, false)));
  return out;
}

/**
 * One placeholder: its name, what fills it, and — where the record does not —
 * the choice of a column or a text. The choice is ONE select, because "which
 * column" and "no column, this text" are the same question to the person
 * answering it; the text box appears only for the answer that needs it.
 */
function PlaceholderLine({
  row,
  value,
  table,
  onChange,
}: {
  row: PlaceholderRow;
  value: string | undefined;
  table: SourceTable | null;
  onChange: (name: string, value: string | null) => void;
}): ReactNode {
  const token = `{{${row.name}}}`;
  const filled = row.state === 'record' || row.state === 'rule';
  const column = value === undefined ? null : columnOfValue(value, table);
  const mode = value === undefined ? '' : column === null ? 'text' : `column:${column}`;
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-border bg-surface px-2.5 py-2" data-testid={`email-ph-${row.name}`}>
      <div className="flex items-center justify-between gap-2">
        <code className="min-w-0 truncate font-mono text-[11.5px]">{token}</code>
        <span
          className={`shrink-0 text-[11px] font-bold ${row.state === 'unfilled' ? 'text-warn' : 'text-fg-muted'}`}
          data-testid={`email-ph-state-${row.name}`}
        >
          {row.state === 'record'
            ? t('automations:email.ph.record', 'From this record')
            : row.state === 'rule'
              ? t('automations:email.ph.rule', 'Filled by the rule')
              : row.state === 'mapped'
                ? t('automations:email.ph.mapped', 'Filled by this step')
                : row.state === 'backup'
                  ? t('automations:email.ph.backup', 'Has its own backup text')
                  : t('automations:email.ph.unfilled', 'Not filled')}
        </span>
      </div>
      {filled ? null : (
        <>
          <Select
            value={mode}
            aria-label={t('automations:email.ph.fillWith', 'Fill {token} with', { token })}
            onChange={(event) => {
              const next = event.target.value;
              if (next === '') onChange(row.name, null);
              else if (next === 'text') onChange(row.name, column === null ? (value ?? '') : '');
              else onChange(row.name, `{{record.${next.slice('column:'.length)}}}`);
            }}
            data-testid={`email-ph-fill-${row.name}`}
          >
            <option value="">{t('automations:email.ph.unfilled', 'Not filled')}</option>
            <option value="text">{t('automations:email.ph.text', 'A text')}</option>
            {(table?.columns ?? []).map((candidate) => (
              <option key={candidate.name} value={`column:${candidate.name}`}>
                {candidate.label}
              </option>
            ))}
            {linkedColumns(table).map((group) => (
              <optgroup key={group.link} label={group.label}>
                {group.columns.map((candidate) => (
                  <option key={candidate.name} value={`column:${candidate.name}`}>
                    {candidate.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
          {mode === 'text' ? (
            <Input
              value={value ?? ''}
              aria-label={t('automations:email.ph.textFor', 'Text for {token}', { token })}
              onChange={(event) => {
                onChange(row.name, event.target.value);
              }}
              data-testid={`email-ph-text-${row.name}`}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

// --- notification -----------------------------------------------------

function NotificationSettings(props: ActionSettingsProps & { action: Extract<Action, { kind: 'notification' }> }): ReactNode {
  const { action, sources, onChange } = props;
  const to = action.to;
  const mode = to === null ? '' : 'roles' in to ? 'roles' : 'column' in to ? 'column' : 'listed' in to ? 'listed' : 'users';
  return (
    <Card title={t('automations:pick.notification', 'Send notification')}>
      <Field label={t('automations:notif.to', 'Send to')}>
        <Select
          value={mode}
          onChange={(event) => {
            const next = event.target.value;
            if (next === 'roles') onChange({ to: { roles: [] } });
            else if (next === 'users') onChange({ to: { users: [] } });
            else if (next === 'column') onChange({ to: { column: '' } });
            else if (next === 'listed') onChange({ to: { listed: '' } });
            else onChange({ to: null });
          }}
          data-testid="notif-mode"
        >
          <option value="">{t('automations:notif.to', 'Send to')}</option>
          <option value="column">{t('automations:notif.column', 'The person on this record')}</option>
          {(props.table?.listings?.length ?? 0) > 0 || mode === 'listed' ? <option value="listed">{t('automations:listed.option', 'The people listed on this record')}</option> : null}
          <option value="roles">{t('automations:notif.roles', 'Everyone with a role')}</option>
          <option value="users">{t('automations:notif.users', 'Specific people')}</option>
        </Select>
      </Field>

      {to !== null && 'column' in to ? (
        <StaffColumnField table={props.table} value={to.column} onChange={(column) => onChange({ to: { column } })} testId="notif-column" />
      ) : null}

      {to !== null && 'listed' in to ? <ListingField table={props.table} value={to.listed} onChange={(listed) => onChange({ to: { listed } })} testId="notif-listed" /> : null}

      {to !== null && 'roles' in to ? (
        <Field label={t('automations:notif.roles', 'Everyone with a role')}>
          <Select
            multiple
            value={to.roles}
            onChange={(event) => {
              onChange({
                to: { roles: [...event.target.selectedOptions].map((option) => option.value) },
              });
            }}
            data-testid="notif-roles"
          >
            {(sources?.roles ?? []).map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      {/* An app's rule tells each person in their language; words typed here are one text for everybody. */}
      {action.locales !== undefined && Object.keys(action.locales).length > 0 ? (
        <p className="text-[11px] leading-[1.45] text-fg-subtle" data-testid="notif-languages">
          {t('automations:notif.languages', 'Also written in {languages}: each person is told in theirs. Changing the title or the message here writes it in one language for everybody.', { languages: languageNames(Object.keys(action.locales)) })}
        </p>
      ) : null}
      <Field label={t('automations:notif.title', 'Title')}>
        <Input
          value={action.title}
          onChange={(event) => {
            onChange({ title: event.target.value, locales: undefined });
          }}
          data-testid="notif-title"
        />
      </Field>
      <Field label={t('automations:notif.body', 'Message')}>
        <Textarea
          rows={3}
          value={action.body ?? ''}
          onChange={(event) => {
            onChange({ body: event.target.value === '' ? null : event.target.value, locales: undefined });
          }}
          data-testid="notif-body"
        />
      </Field>
      <div className="flex items-center gap-3 rounded-[11px] border border-border bg-surface px-3.5 py-3">
        <div className="flex-1">
          <div className="text-[12.5px] font-semibold">{t('automations:notif.urgent', 'Urgent')}</div>
          <div className="mt-0.5 text-[11px] text-fg-subtle">{t('automations:notif.urgentBody', 'Told at once, also in a person’s quiet hours')}</div>
        </div>
        <Switch
          checked={action.urgent === true}
          onCheckedChange={(checked) => onChange({ urgent: checked ? true : undefined } as Partial<Action>)}
          aria-label={t('automations:notif.urgent', 'Urgent')}
          data-testid="notif-urgent"
        />
      </div>
    </Card>
  );
}

/** The staff columns a step may tell: this table's own, then the ones a link leads to. */
export function staffColumnOptions(table: SourceTable | null): { value: string; label: string }[] {
  if (table === null) return [];
  const own = table.columns.filter((column) => column.staff === true).map((column) => ({ value: column.name, label: column.label }));
  const linked = (table.links ?? []).flatMap((link) => {
    const through = table.columns.find((column) => column.name === link.column)?.label ?? link.column;
    return link.columns.filter((column) => column.staff === true).map((column) => ({ value: `${link.column}.${column.name}`, label: `${through} → ${column.label}` }));
  });
  return [...own, ...linked];
}

/** Languages by tag, named in the reader's own language (`de-DE` → German). */
function languageNames(tags: readonly string[]): string {
  const language = getI18nInstance()?.language ?? 'en-US';
  const names = tags.map((tag) => {
    try {
      return new Intl.DisplayNames([language], { type: 'language' }).of(tag) ?? tag;
    } catch {
      return tag;
    }
  });
  try {
    return new Intl.ListFormat([language], { type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}

/** Which person of the record a step tells: one of its staff columns. An empty one tells nobody, and the run says so. */
function StaffColumnField({ table, value, onChange, testId }: { table: SourceTable | null; value: string; onChange: (column: string) => void; testId: string }): ReactNode {
  const options = staffColumnOptions(table);
  return (
    <Field label={t('automations:notif.columnPick', 'Which person')}>
      <Select value={value} onChange={(event) => onChange(event.target.value)} data-testid={testId}>
        <option value="">{t('automations:notif.columnChoose', 'Choose a column…')}</option>
        {/* A column the step already names stays listed, whatever the table says of it now. */}
        {value !== '' && !options.some((option) => option.value === value) ? <option value={value}>{value}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      {options.length === 0 ? (
        <p className="mt-1 text-[11px] leading-[1.45] text-fg-subtle" data-testid={`${testId}-none`}>
          {t('automations:notif.columnNone', 'This table has no column that holds a staff member.')}
        </p>
      ) : (
        <p className="mt-1 text-[11px] leading-[1.45] text-fg-subtle">{t('automations:notif.columnEmpty', 'A record with nobody in that column tells nobody, and the run says so.')}</p>
      )}
    </Field>
  );
}

/** Which table's people: one that lists people against the record's rows. Only those who can open the record are told. */
function ListingField({ table, value, onChange, testId }: { table: SourceTable | null; value: string; onChange: (listed: string) => void; testId: string }): ReactNode {
  const options = table?.listings ?? [];
  return (
    <Field label={t('automations:listed.pick', 'Listed in')}>
      <Select value={value} onChange={(event) => onChange(event.target.value)} data-testid={testId}>
        <option value="">{t('automations:listed.choose', 'Choose a table…')}</option>
        {/* A table the step already names stays listed, whatever the table says of it now. */}
        {value !== '' && !options.some((option) => option.table === value) ? <option value={value}>{value}</option> : null}
        {options.map((option) => (
          <option key={option.table} value={option.table}>
            {option.label}
          </option>
        ))}
      </Select>
      <p className="mt-1 text-[11px] leading-[1.45] text-fg-subtle">
        {t('automations:listed.help', 'Of the people listed, only those who can sign in and open this record are told. A record that lists nobody tells nobody, and the run says so.')}
      </p>
    </Field>
  );
}

// --- a summary for each person ----------------------------------------------

function DigestSettings({ action, sources, connectionId, onChange }: ActionSettingsProps & { action: Extract<Action, { kind: 'digest' }> }): ReactNode {
  const tables = (sources?.connections.find((row) => row.id === connectionId) ?? sources?.connections[0] ?? null)?.tables ?? [];
  const setSections = (sections: DigestSection[]): void => onChange({ sections } as Partial<Action>);
  const patch = (index: number, change: Partial<DigestSection>): void => setSections(action.sections.map((section, i) => (i === index ? { ...section, ...change } : section)));
  return (
    <Card title={t('automations:pick.digest', 'Send each person a summary')}>
      <p className="text-[11px] leading-[1.5] text-fg-subtle">
        {t('automations:digest.help', 'One email for each person, listing only the rows that are theirs and that they may read. It is sent at the time each person chose for summaries, or when the rule runs.')}
      </p>
      <Field label={t('automations:email.template', 'Template')}>
        <Select value={action.templateKey ?? ''} onChange={(event) => onChange({ templateKey: event.target.value === '' ? null : event.target.value } as Partial<Action>)} data-testid="digest-template">
          <option value="">{t('automations:email.template', 'Template')}</option>
          <TemplateOptions sources={sources} selected={action.templateKey} />
        </Select>
        <HiddenTemplateNote sources={sources} selected={action.templateKey} />
      </Field>
      <Field label={t('automations:notif.roles', 'Everyone with a role')}>
        <Select
          multiple
          value={action.to?.roles ?? []}
          onChange={(event) => onChange({ to: { roles: [...event.target.selectedOptions].map((option) => option.value) } } as Partial<Action>)}
          data-testid="digest-roles"
        >
          {(sources?.roles ?? []).map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </Select>
      </Field>
      {action.sections.map((section, index) => {
        const of = tables.find((row) => row.id === section.table) ?? null;
        return (
          <div key={index} className="flex flex-col gap-2 rounded-[11px] border border-border bg-surface px-3 py-2.5" data-testid={`digest-section-${String(index)}`}>
            <Field label={t('automations:digest.sectionKey', 'Section name (the template’s rows block names it)')}>
              <Input value={section.key} onChange={(event) => patch(index, { key: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} data-testid={`digest-key-${String(index)}`} />
            </Field>
            <Field label={t('automations:rec.table', 'Table')}>
              <Select
                value={section.table}
                // Another table has other columns: what chose this one's rows goes with it.
                onChange={(event) => setSections(action.sections.map(({ within: _within, ...kept }, i) => (i === index ? { ...kept, table: event.target.value, ...(kept.reach === 'readable' ? {} : { owner: '' }), where: [], orderBy: null } : action.sections[i]!)))}
                data-testid={`digest-table-${String(index)}`}
              >
                <option value="">{t('automations:digest.chooseTable', 'Choose a table…')}</option>
                {tables
                  .filter((row) => row.canRead && (section.reach === 'readable' || row.columns.some((column) => column.staff === true)))
                  .map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.label}
                    </option>
                  ))}
              </Select>
            </Field>
            {section.reach === 'readable' ? (
              <p className="text-[11px] leading-[1.45] text-fg-subtle" data-testid={`digest-readable-${String(index)}`}>
                {t('automations:digest.readable', 'Every row the person reaches, whoever’s it is. Kept as it is.')}
              </p>
            ) : (
            <Field label={t('automations:digest.owner', 'Rows where this person is')}>
              <Select value={section.owner ?? ''} onChange={(event) => patch(index, { owner: event.target.value })} data-testid={`digest-owner-${String(index)}`}>
                <option value="">{t('automations:notif.columnChoose', 'Choose a column…')}</option>
                {(of?.columns ?? [])
                  .filter((column) => column.staff === true)
                  .map((column) => (
                    <option key={column.name} value={column.name}>
                      {column.label}
                    </option>
                  ))}
              </Select>
            </Field>
            )}
            {section.where.length === 0 ? null : (
              <p className="text-[11px] leading-[1.45] text-fg-subtle" data-testid={`digest-where-${String(index)}`}>
                {t('automations:digest.conditions', '{count, plural, one {And # more condition, kept as it is.} other {And # more conditions, kept as they are.}}', { count: section.where.length })}
              </p>
            )}
            {section.within === undefined ? null : (
              <p className="text-[11px] leading-[1.45] text-fg-subtle" data-testid={`digest-within-${String(index)}`}>
                {'this' in section.within
                  ? t('automations:digest.withinYear', 'Only the rows of this year by {column}, on the business’s calendar. Kept as it is.', { column: of?.columns.find((column) => column.name === section.within?.column)?.label ?? section.within.column })
                  : t('automations:digest.withinDays', '{count, plural, one {Only the rows of today by {column}, on the business’s calendar. Kept as it is.} other {Only the rows of the last # days by {column}, on the business’s calendar. Kept as it is.}}', {
                      count: section.within.lastDays,
                      column: of?.columns.find((column) => column.name === section.within?.column)?.label ?? section.within.column,
                    })}
              </p>
            )}
            <Field label={t('automations:digest.limit', 'At most this many rows')}>
              <Input
                type="number"
                min={1}
                max={50}
                value={String(section.limit)}
                onChange={(event) => patch(index, { limit: Math.min(50, Math.max(1, Math.trunc(Number(event.target.value) || 1))) })}
                data-testid={`digest-limit-${String(index)}`}
              />
            </Field>
            <Button variant="ghost" size="sm" onClick={() => setSections(action.sections.filter((_, i) => i !== index))} data-testid={`digest-remove-${String(index)}`}>
              {t('automations:digest.removeSection', 'Remove this section')}
            </Button>
          </div>
        );
      })}
      {action.sections.length >= 6 ? null : (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setSections([...action.sections, { key: `section-${String(action.sections.length + 1)}`, table: '', owner: '', where: [], orderBy: null, limit: 20 }])}
          data-testid="digest-add"
        >
          {t('automations:digest.addSection', 'Add a section')}
        </Button>
      )}
      <div className="flex items-center gap-3 rounded-[11px] border border-border bg-surface px-3.5 py-3">
        <div className="flex-1">
          <div className="text-[12.5px] font-semibold">{t('automations:digest.sendEmpty', 'Send when there is nothing to list')}</div>
          <div className="mt-0.5 text-[11px] text-fg-subtle">{t('automations:digest.sendEmptyBody', 'Off: a person with no row in any section gets no email')}</div>
        </div>
        <Switch checked={action.sendEmpty} onCheckedChange={(checked) => onChange({ sendEmpty: checked } as Partial<Action>)} aria-label={t('automations:digest.sendEmpty', 'Send when there is nothing to list')} data-testid="digest-send-empty" />
      </div>
    </Card>
  );
}

// --- record create / update ------------------------------------------

function RecordSettings({
  action,
  sources,
  table,
  connectionId,
  onChange,
}: ActionSettingsProps & {
  action: Extract<Action, { kind: 'record.create' } | { kind: 'record.update' }>;
}): ReactNode {
  const fieldId = useId();
  const isCreate = action.kind === 'record.create';
  // See `connectionId` on the props: the write lands in the trigger's
  // connection, so those are the tables — this used to flatten every
  // connection's and offer rows the runner could never resolve.
  const written =
    sources?.connections.find((row) => row.id === connectionId) ?? sources?.connections[0] ?? null;
  const target = isCreate ? (written?.tables.find((row) => row.id === action.table) ?? null) : table;
  const columns = (target?.columns ?? []).filter((column) => !column.pii);
  const entries = Object.entries(action.values);

  const setValue = (column: string, value: WriteValue | null): void => {
    const next: Record<string, WriteValue> = { ...action.values };
    if (value === null) delete next[column];
    else next[column] = value;
    onChange({ values: next } as Partial<Action>);
  };

  return (
    <Card
      title={
        isCreate
          ? t('automations:pick.create', 'Create record')
          : t('automations:pick.update', 'Update field')
      }
    >
      {isCreate ? (
        <Field label={t('automations:rec.table', 'Table')} htmlFor={`${fieldId}-table`}>
          <Combobox
            id={`${fieldId}-table`}
            value={action.table === null || action.table === '' ? null : action.table}
            onValueChange={(next) => {
              if (next === null || next === '') return;
              // The values are columns of the OLD table: keeping them would
              // write names the new one does not have.
              onChange({ table: next, values: {} } as Partial<Action>);
            }}
            options={(written?.tables ?? [])
              .filter((row) => row.canCreate)
              .map((row) => ({ value: row.id, label: row.label }))}
            placeholder={t('automations:modal.tablePlaceholder', 'Search tables…')}
            emptyText={t('automations:modal.tableEmpty', 'No matching table')}
          />
        </Field>
      ) : null}

      {isCreate ? (
        <Field label={t('automations:rec.name', 'Name of the new row, for later steps (optional)')}>
          <Input
            value={action.kind === 'record.create' ? (action.name ?? '') : ''}
            placeholder="deal"
            onChange={(event) => {
              const name = event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^[^a-z]+/, '').slice(0, 40);
              onChange({ name: name === '' ? undefined : name } as Partial<Action>);
            }}
            data-testid="rec-name"
          />
          {action.kind === 'record.create' && action.name !== undefined ? (
            <p className="mt-1 text-[11px] leading-[1.45] text-fg-subtle" data-testid="rec-name-hint">
              {t('automations:rec.nameHint', 'A later step reads it as {token}', { token: `{{steps.${action.name}.column}}` })}
            </p>
          ) : null}
        </Field>
      ) : null}

      <div className="text-[11px] text-fg-subtle">
        {t('automations:rec.tokenHint', 'Use {token} to copy from the record', {
          token: '{{record.column}}',
        })}
      </div>

      {entries.map(([column, value]) => (
        <div key={column} className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Field label={t('automations:rec.column', 'Column')}>
              <Select
                value={column}
                onChange={(event) => {
                  setValue(column, null);
                  setValue(event.target.value, value);
                }}
                data-testid={`rec-column-${column}`}
              >
                {columns.map((candidate) => (
                  <option key={candidate.name} value={candidate.name}>
                    {candidate.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="min-w-0 flex-1">
            <Field label={t('automations:rec.value', 'Value')}>
              {typeof value === 'string' ? (
                <Input
                  value={value}
                  onChange={(event) => {
                    setValue(column, event.target.value);
                  }}
                  data-testid={`rec-value-${column}`}
                />
              ) : (
                <div className="flex min-h-9 items-center rounded-md border border-border-strong bg-surface px-3 text-[12.5px] text-fg-muted">
                  {writeValueText(value)}
                </div>
              )}
            </Field>
          </div>
          <button
            type="button"
            aria-label={t('automations:rec.remove', 'Remove this value')}
            onClick={() => {
              setValue(column, null);
            }}
            className="mb-1 text-[11px] font-bold text-fg-subtle hover:text-danger"
            data-testid={`rec-remove-${column}`}
          >
            ×
          </button>
        </div>
      ))}

      <div className="flex gap-2">
        <Select
          value=""
          aria-label={t('automations:rec.addValue', 'Add a value')}
          onChange={(event) => {
            if (event.target.value !== '') setValue(event.target.value, '');
          }}
          data-testid="rec-add-value"
        >
          <option value="">{t('automations:rec.addValue', 'Add a value')}</option>
          {columns
            .filter((column) => !(column.name in action.values))
            .map((column) => (
              <option key={column.name} value={column.name}>
                {column.label}
              </option>
            ))}
        </Select>
        {/* `{ now: true }` is a MARKER, not a timestamp: three dialects have
            three right answers and the runner picks one. */}
        <Select
          value=""
          aria-label={t('automations:rec.now', 'Now')}
          onChange={(event) => {
            if (event.target.value !== '') setValue(event.target.value, { now: true });
          }}
          data-testid="rec-add-now"
        >
          <option value="">{t('automations:rec.now', 'Now')}</option>
          {columns
            .filter((column) => column.dateLike && !(column.name in action.values))
            .map((column) => (
              <option key={column.name} value={column.name}>
                {column.label}
              </option>
            ))}
        </Select>
      </div>
    </Card>
  );
}

// --- webhook and its Slack preset ------------------------------------

function WebhookSettings({
  action,
  onChange,
}: ActionSettingsProps & { action: Extract<Action, { kind: 'webhook' }> }): ReactNode {
  const slack = action.bodyKind === 'slack';
  return (
    <Card
      title={
        slack ? t('automations:pick.slack', 'Slack message') : t('automations:pick.webhook', 'Call webhook')
      }
    >
      <Field
        label={slack ? t('automations:hook.slackUrl', 'Slack webhook URL') : t('automations:hook.url', 'URL')}
      >
        <Input
          value={action.url ?? ''}
          onChange={(event) => {
            onChange({ url: event.target.value === '' ? null : event.target.value });
          }}
          data-testid="hook-url"
        />
      </Field>

      {slack ? (
        <Field label={t('automations:hook.slackText', 'Message')}>
          <Textarea
            rows={3}
            value={action.body ?? ''}
            onChange={(event) => {
              onChange({ body: event.target.value === '' ? null : event.target.value });
            }}
            data-testid="hook-slack-text"
          />
        </Field>
      ) : (
        <>
          <Field label={t('automations:hook.method', 'Method')}>
            <Select
              value={action.method}
              onChange={(event) => {
                onChange({ method: event.target.value as 'POST' | 'PUT' });
              }}
              data-testid="hook-method"
            >
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
            </Select>
          </Field>
          <Field label={t('automations:hook.body', 'Body')}>
            <Select
              value={action.bodyKind}
              onChange={(event) => {
                onChange({ bodyKind: event.target.value as 'json' | 'text' });
              }}
              data-testid="hook-body-kind"
            >
              <option value="json">{t('automations:hook.bodyJson', 'JSON (event, rule, record)')}</option>
              <option value="text">{t('automations:hook.bodyText', 'Custom text')}</option>
            </Select>
          </Field>
          {action.bodyKind === 'text' ? (
            <Textarea
              rows={3}
              value={action.body ?? ''}
              aria-label={t('automations:hook.body', 'Body')}
              onChange={(event) => {
                onChange({ body: event.target.value === '' ? null : event.target.value });
              }}
              data-testid="hook-body"
            />
          ) : null}
          <Field label={t('automations:hook.headerName', 'Name')}>
            <Input
              value={action.headerName ?? ''}
              onChange={(event) => {
                onChange({ headerName: event.target.value === '' ? null : event.target.value });
              }}
              data-testid="hook-header-name"
            />
          </Field>
          <Field label={t('automations:hook.headerValue', 'Value')}>
            {/*
             * Write-only. A saved value never comes back from the server, so the
             * dots say one is there and typing replaces it; left empty, the
             * saved one stays. Clearing the header name drops it.
             */}
            <Input
              type="password"
              autoComplete="new-password"
              value={action.headerValue ?? ''}
              {...(action.headerValueSet === true ? { placeholder: '••••••••' } : {})}
              disabled={action.headerName === null}
              onChange={(event) => {
                onChange({ headerValue: event.target.value === '' ? undefined : event.target.value });
              }}
              data-testid="hook-header-value"
            />
          </Field>
        </>
      )}
    </Card>
  );
}
