// SPDX-License-Identifier: MIT
/**
 * `/studio/add-ons` — the Studio surface for the add-on
 * runtime.
 *
 * Design input: the integrations comp. What it draws is a
 * browse grid, a connected list, a consent dialog and a disconnect. What this
 * page adds is the DATA STORY behind them, and the order below is the order an
 * operator actually moves through:
 *
 *  1. **What is available**, bundled first. A fresh install browses with no
 * network at all, so the list is useful before anyone decides whether to switch
 *     the online catalog on. "Check for newer" is a separate, visible action
 *     rather than something the page does on load.
 *  2. **What installing would do** — the plan, shown BEFORE consent. The install plan is
 *     explicit that this dialog "is the security surface, not decoration: it is
 *     where a user sees what an add-on may reach before it can reach it". So it
 *     names the tables, the hosts, and the reason when the answer is no.
 *  3. **What is installed**, per host, with connect and disconnect.
 *
 * ── THE TWO CONFIRMS SAY DIFFERENT THINGS, DELIBERATELY ────────────────────
 * Disable keeps everything and is reversible in one click. Disconnect deletes
 * the keys and keeps every table. Uninstall additionally removes the package
 * from disk and still keeps the tables. Three different outcomes, so three
 * different sentences — a shared "are you sure?" would make the safest of
 * them read like the most destructive.
 *
 * ── WHAT THIS PAGE WILL NOT DO ─────────────────────────────────────────────
 * It does not offer to create the tables an add-on wants. The server refuses a
 * plan that needs schema change (`ADD_ON_DDL_REQUIRED`, unbuilt), and the
 * honest surface for that is the plan saying which tables are missing — not a
 * disabled button, and certainly not a "create them" action that would fail.
 */
import { useMutation, useQuery, useQueryClient, useSuspenseQueries } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { PageFormatNote } from './PageFormatNote.js';
import { SkinPackageState } from './SkinPackageState.js';
import { SkinsView } from './SkinsView.js';
import { ArrowRight, Blocks, Plug, ShieldCheck, TriangleAlert, Upload } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  FormField,
  IconTile,
  Input,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Select,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { OFF_LOOK, OperatorOffTip, useOwnCodeOff } from '../../app/ownCode.js';
import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { featureWords } from '../apps/addOnWords.js';
import { MapsInstallCard } from '../apps/AppPartsCard.js';
import { StatusPagesCard } from '../apps/StatusPagesCard.js';
import { SampleDataCard } from '../apps/SampleData.js';
import { PointsLine } from '../points/PointsLine.js';
import { openPointsQuery } from '../points/pointsApi.js';
import { AppsRoleTablesWiderCard } from '../apps/RoleTablesList.js';
import { PublicWiderCard, publicWiderHold } from '../apps/PublicWiderCard.js';
import { TablesClosedCard } from '../apps/TablesClosedCard.js';
import { AddOnNeededDialog, type AddOnNeeded } from './AddOnNeededDialog.js';
import { AddOnBrowser } from './AddOnBrowser.js';
import { AddOnTile } from './AddOnTile.js';
import { MakesSummary, PlanSummary, PublicAccessChoice } from './PlanSummary.js';
import { UninstallSummary, uninstallAllowed } from './UninstallSummary.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { SettingsPanelFill, settingsFillBundle } from './SettingsPanelFill.js';
import { t } from '../../i18n/t.js';
import {
  ADD_ONS_QUERY_KEY,
  ADD_ON_CATALOG_QUERY_KEY,
  addOnCatalogQuery,
  addOnsQuery,
  connectAddOn,
  disconnectAddOn,
  discardStaged,
  downloadAddOn,
  getAddOnJob,
  setCatalogEnabled,
  uploadAddOn,
  asksNewPublicAccess,
  attachAddOn,
  checkInstall,
  connectionChoices,
  installAddOn,
  refreshCatalog,
  copyOf,
  saveAddOnSettings,
  setAddOnEnabled,
  fetchUninstallPlan,
  fetchUpdatePlan,
  uninstallAddOn,
  updateAddOn,
  type AddOnDto,
  type AddOnUse,
  type CatalogEntry,
  type ConnectionChoice,
  type InstallCheck,
  type UninstallPlan,
  type UpdatePlan,
  type StagedPackage,
} from './addOnsApi.js';
import { AccountsLine } from './AccountsLine.js';
import { KeptRowsLine } from './KeptRowsLine.js';

/** What a pending confirm is about; each has its own words. */
type Pending =
  | { kind: 'disconnect'; addOn: AddOnDto }
  | { kind: 'uninstall'; addOn: AddOnDto }
  /**
   * An update that adds to the add-on's own tables: what it adds is read
   * before it runs. `copy` names the copy when the add-on has one per
   * database: each is updated, and checked, on its own.
   */
  | { kind: 'update'; entry: CatalogEntry; plan: UpdatePlan; publicAccess: boolean; publicWider: boolean; copy?: UpdateCopy | undefined }
  | { kind: 'discard'; entry: CatalogEntry };

/** One copy of an add-on being updated: its install, its database's name, and which of how many. */
interface UpdateCopy {
  installId: string;
  connectionName: string | null;
  n: number;
  total: number;
  /** The key has a copy on more than one database: every request names this one. */
  several: boolean;
}

/**
 * A request about one copy of several, its failure naming the copy: which
 * database, which of how many, and that the copies before it are updated
 * already, so Update carries on from it.
 */
async function onCopy<T>(copy: UpdateCopy | undefined, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (caught) {
    if (copy === undefined || !copy.several) throw caught;
    const message = installStoppedWords(caught) ?? (caught instanceof Error ? caught.message : String(caught));
    const where = t('studio:addOns.copyFailed', '{database}, copy {n} of {total}: {message}', {
      database: copy.connectionName ?? copy.installId,
      n: copy.n,
      total: copy.total,
      message,
    });
    throw new Error(
      copy.n === 1
        ? where
        : `${where} ${t('studio:addOns.copiesDone', '{count, plural, one {The copy before it is updated.} other {The # copies before it are updated.}} Press Update to carry on.', { count: copy.n - 1 })}`,
    );
  }
}

/**
 * Who uses an installed add-on, before anyone clicks: "Used by Client Portal
 * (Required) · Point of Sale (Needed for: Emailed receipts)".
 */
function UsedByLine({ uses }: { uses: readonly AddOnUse[] }) {
  return (
    <p className="text-xs text-fg-muted" data-part="add-on-used-by">
      {t('studio:addOnNeeded.usedByLine', 'Used by {apps}', {
        apps: uses
          .map((use) =>
            use.need === 'requires'
              ? t('studio:addOnNeeded.useRequired', '{app} (Required)', { app: use.appName })
              : use.need === 'feature'
                ? t('studio:addOnNeeded.useFeature', '{app} (Needed for: {features})', {
                    app: use.appName,
                    features: featureWords(use.features),
                  })
                : t('studio:addOnNeeded.useSuggested', '{app} (Suggested)', { app: use.appName }),
          )
          .join(' · '),
      })}
    </p>
  );
}

/** A package nobody vouches for: said at the upload, in the check before an install, and once it is installed. */
const untrustedInWords = (): string =>
  t(
    'studio:addOns.sideload.untrusted',
    'The package is stored and can be installed, but Adminium does not know who made it: the part of it that decides things while a record is saved will not run.',
  );

/** The same, for a package whose other code Adminium imports (a provider, event code). */
const untrustedCodeInWords = (): string =>
  t(
    'studio:addOns.sideload.untrustedCode',
    'The package is stored and can be installed, but Adminium does not know who made it: the code it runs inside Adminium will not run. Install it from the catalogue to use it.',
  );

/** Whether the server left an installed add-on's code out because nobody vouches for its package. */
const UNTRUSTED_LOADS = new Set(['UNTRUSTED_PROVIDER', 'UNTRUSTED_DECIDER']);

/**
 * An install that stopped part way, or a package stored but not trusted, in
 * words a person can act on. Null for any other failure: its own message stands.
 */
function installStoppedWords(caught: unknown): string | null {
  if (!(caught instanceof ApiError)) return null;
  const details = (caught.details ?? {}) as { stage?: unknown; addOn?: unknown; key?: unknown };
  if (caught.code === 'ADD_ON_INSTALL_INCOMPLETE') {
    const stage =
      details.stage === 'tables'
        ? t('studio:addOns.incomplete.tables', 'making its tables')
        : details.stage === 'seeds'
          ? t('studio:addOns.incomplete.seeds', 'adding the rows its tables start with')
          : details.stage === 'writers'
            ? t('studio:addOns.incomplete.writers', 'adding its pages, roles and rules')
            : t('studio:addOns.incomplete.finish', 'finishing');
    return t('studio:addOns.incomplete.body', 'The install stopped while {stage}. Nothing was undone, and nothing is lost: install it again to finish.', { stage });
  }
  if (caught.code === 'ADD_ON_UPDATE_INCOMPLETE') {
    return t('studio:addOns.incomplete.update', 'The update stopped part way. Nothing was undone, and until it is finished the add-on does nothing: update it again to finish.');
  }
  if (caught.code === 'ADD_ON_UNTRUSTED') return untrustedInWords();
  return null;
}

/** The consent dialog — the security surface, not decoration. */
function ConsentDialog({
  entry,
  check,
  choices,
  chosen,
  hosts,
  busy,
  onChoose,
  onCancel,
  onConfirm,
}: {
  entry: CatalogEntry;
  /** Null while it is being worked out, and until a database is chosen where there is a choice. */
  check: InstallCheck | null;
  /** The databases its tables may go in, when the server asked which. */
  choices: ConnectionChoice[] | null;
  chosen: string | null;
  hosts: string[];
  busy: boolean;
  onChoose: (connectionId: string) => void;
  onCancel: () => void;
  onConfirm: (attachTo: string[], publicAccess: boolean, maps: boolean | null) => void;
}) {
  const [attachTo, setAttachTo] = useState<string[]>(hosts);
  // Never ticked for the person: opening something to the public is said, not assumed.
  const [allowPublic, setAllowPublic] = useState(false);
  // Ticked unless they say otherwise, as an app's install asks it.
  const [showMaps, setShowMaps] = useState(true);
  const mapServer = useQueryClient().getQueryData(bootstrapQuery().queryKey)?.maps?.server;
  const plan = check?.plan ?? null;
  const blocked =
    plan === null ||
    !plan.installable ||
    plan.reuse.some((table) => table.missingColumns.length > 0);
  const asking = choices !== null && chosen === null;
  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <ModalHeader
        icon={<ShieldCheck />}
        title={t('studio:addOns.consent.title', 'Install {name}', { name: entry.name })}
        subtitle={t(
          'studio:addOns.consent.subtitle',
          'What this add-on will do, before it can do it.',
        )}
        closeLabel={t('studio:addOns.consent.close', 'Close')}
      />
      <ModalBody>
        <div className="flex flex-col gap-3">
          {choices !== null && (
            <FormField
              label={t('studio:addOns.consent.database', 'Which database?')}
              helper={t(
                'studio:addOns.consent.databaseHelp',
                'This add-on keeps tables of its own, and they all go in one database. It cannot be moved later.',
              )}
            >
              <Select value={chosen ?? ''} disabled={busy} onChange={(event) => event.target.value !== '' && onChoose(event.target.value)} data-part="add-on-database">
                <option value="" disabled>
                  {t('studio:addOns.consent.databasePick', 'Choose a database')}
                </option>
                {choices.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.name}
                  </option>
                ))}
              </Select>
            </FormField>
          )}
          {asking ? null : plan === null ? (
            <p className="text-sm text-fg-muted">
              {t('studio:addOns.consent.loading', 'Working out what this would do…')}
            </p>
          ) : (
            <>
              <PlanSummary plan={plan} />
              {plan.installable && <MakesSummary makes={check?.makes} database={check?.makes === undefined ? null : (check.connectionName ?? null)} />}
              {check?.codeWillNotRun === true && (
                <p role="note" data-part="add-on-plan-untrusted" className="flex items-start gap-2 text-sm text-fg">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
                  {untrustedInWords()}
                </p>
              )}
              {check?.providerWillNotRun === true && (
                <p role="note" data-part="add-on-plan-untrusted-code" className="flex items-start gap-2 text-sm text-fg">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
                  {untrustedCodeInWords()}
                </p>
              )}
              {check?.formsWillNotServe === true && (
                <p role="note" data-part="add-on-plan-forms-untrusted" className="flex items-start gap-2 text-sm text-fg">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
                  {t(
                    'studio:addOns.forms.notVouched',
                    'The package is stored and can be installed, but Adminium does not know who made it: its forms will not open for visitors. Install it from the catalogue to use them.',
                  )}
                </p>
              )}
              {plan.installable && <StatusPagesCard pages={plan.personalStatusPages ?? []} />}
              {plan.installable && plan.maps === true && <MapsInstallCard checked={showMaps} onChange={setShowMaps} server={mapServer} />}
              {plan.installable && <PublicAccessChoice access={check?.publicAccess} allowed={allowPublic} onAllowed={setAllowPublic} busy={busy} />}
            </>
          )}
          {hosts.length > 0 && (
            <FormField label={t('studio:addOns.consent.hosts', 'Attach to')}>
              <div className="flex flex-wrap gap-2">
                {hosts.map((host) => (
                  <Badge
                    key={host}
                    tone={attachTo.includes(host) ? 'accent' : 'neutral'}
                    onClick={() =>
                      setAttachTo((current) =>
                        current.includes(host)
                          ? current.filter((one) => one !== host)
                          : [...current, host],
                      )
                    }
                  >
                    {host}
                  </Badge>
                ))}
              </div>
            </FormField>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" onClick={onCancel}>
          {t('studio:addOns.consent.cancel', 'Cancel')}
        </Button>
        <Button disabled={busy || blocked} onClick={() => onConfirm(attachTo, allowPublic, plan?.maps === true ? showMaps : null)}>
          {t('studio:addOns.consent.confirm', 'Install')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

/**
 * The NON-SECRET settings, generated from `manifest.settings`.
 *
 * ─── Why this is a different form from Connect ─────────────────────────────
 *
 * Their destinations differ, and everything else follows from that. A secret
 * goes to the encrypted credentials table and is never read back; these go to
 * `adminium_add_on_settings` and are read back in clear on every render — by
 * this form, by the add-on's own panel, and by every document a renderer
 * draws. Two destinations, two forms, and the REPO refuses a `secret` key on
 * the settings PUT so a mistake here cannot cross them.
 *
 * ─── An add-on's own settings control is drawn first ──────────────────────
 *
 * An add-on that ships a fill of `settings.add-on.panel` (its own form for a
 * setting no generated control can draw, such as a list of closed days) has
 * it drawn at the top (`SettingsPanelFill`), and its `json` settings are left
 * to it: the raw box below is for an add-on that ships no such control. The
 * rest is generated, which is exactly why it serves an add-on nobody has seen.
 *
 * ─── `json` renders as a raw editor, and that is said rather than hidden ───
 *
 * A structured editor for an arbitrary JSON shape is a feature of its own. In
 * v1 the field is a textarea that refuses to save unparseable text, and the
 * help line says so.
 */
export function SettingsForm({ addOn, busy }: { addOn: AddOnDto; busy: boolean }) {
  const queryClient = useQueryClient();
  // Its own control, when it ships one, keeps its `json` settings: the raw box is for an add-on that ships none.
  const ownControl = settingsFillBundle(addOn) !== null;
  const editable = addOn.settings.filter((setting) => !setting.secret && !(ownControl && setting.type === 'json'));
  const [draft, setDraft] = useState<Record<string, unknown>>(addOn.settingValues);
  const [invalid, setInvalid] = useState<string | null>(null);

  const save = useMutation({
    // Only the fields drawn here: a value the add-on's own control saved is never written back from an older draft.
    mutationFn: () => saveAddOnSettings(addOn.key, Object.fromEntries(editable.filter((setting) => Object.prototype.hasOwnProperty.call(draft, setting.key)).map((setting) => [setting.key, draft[setting.key]])), ...copyOf(addOn)),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['studio', 'add-ons'] }),
  });

  if (editable.length === 0 && !ownControl) return null;

  const set = (key: string, value: unknown) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">
        {t('studio:addOns.settings.title', 'Settings')}
      </p>
      {ownControl && <SettingsPanelFill addOn={addOn} />}
      {editable.map((setting) => {
        const label =
          setting.label === null ? setting.key : t(setting.label.key, setting.label.fallback);
        const value = draft[setting.key];
        return (
          <label key={setting.key} className="flex flex-col gap-1">
            <span className="text-sm">{label}</span>
            {setting.type === 'boolean' ? (
              <input
                type="checkbox"
                className="size-4"
                checked={value === true}
                aria-label={label}
                onChange={(event) => set(setting.key, event.currentTarget.checked)}
              />
            ) : setting.type === 'enum' ? (
              <Select
                value={typeof value === 'string' ? value : ''}
                aria-label={label}
                onChange={(event) => set(setting.key, event.currentTarget.value)}
              >
                {setting.options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            ) : setting.type === 'json' ? (
              <textarea
                className="min-h-20 rounded border border-border bg-bg p-2 font-mono text-xs"
                aria-label={label}
                /*
                 * A setting nobody has filled is an EMPTY box, never the word
                 * `null`: that reads as a value somebody typed, and the first
                 * thing a person does with it is type after it. Emptying the
                 * box again takes the value back to unset.
                 */
                defaultValue={value === null || value === undefined ? '' : JSON.stringify(value, null, 2)}
                placeholder="{ }"
                onChange={(event) => {
                  const text = event.currentTarget.value;
                  if (text.trim() === '') {
                    set(setting.key, null);
                    setInvalid(null);
                    return;
                  }
                  try {
                    set(setting.key, JSON.parse(text));
                    setInvalid(null);
                  } catch {
                    // Refused rather than saved as a string: a `json` setting
                    // read back as text would break the add-on that declared
                    // it, silently, at render time.
                    setInvalid(setting.key);
                  }
                }}
              />
            ) : (
              <Input
                type={setting.type === 'number' ? 'number' : 'text'}
                value={typeof value === 'string' || typeof value === 'number' ? String(value) : ''}
                aria-label={label}
                onChange={(event) =>
                  set(
                    setting.key,
                    setting.type === 'number'
                      ? Number(event.currentTarget.value)
                      : event.currentTarget.value,
                  )
                }
              />
            )}
            {setting.help !== null && (
              <span className="text-xs text-fg-muted">
                {t(setting.help.key, setting.help.fallback)}
              </span>
            )}
            {setting.type === 'json' && invalid === setting.key && (
              <span className="text-xs text-danger">
                {t('studio:addOns.settings.badJson', 'That is not valid JSON, so it was not saved.')}
              </span>
            )}
          </label>
        );
      })}
      {editable.length > 0 && (
        <div>
          <Button
            size="sm"
            disabled={busy || save.isPending || invalid !== null}
            onClick={() => save.mutate()}
          >
            {t('studio:addOns.settings.save', 'Save settings')}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * The connect form, GENERATED from the manifest.
 *
 * ─── The defect this replaces ──────────────────────────────────────────────
 *
 * It used to be one hard-coded `api_key` input. `shipping-dhl` has declared
 * TWO secrets since wave 4, and connecting it from this page was therefore
 * impossible — not awkward, impossible: the second value had nowhere to be
 * typed. Generating the form from `manifest.settings` fixes the class rather
 * than the instance, and a third add-on with three secrets needs no change
 * here at all.
 *
 * ─── SECRETS ONLY, and the rest go somewhere else ──────────────────────────
 *
 * This form is CONNECT: it collects the values marked `secret` and posts them
 * to the encrypted credentials table. Everything else an add-on declares is
 * ordinary configuration and is edited in `SettingsForm` below, which writes
 * through `PUT /add-ons/:key/settings`. The two are separate because their
 * destinations are: one is encrypted and never read back, the other is read
 * back in clear on every render.
 *
 * Values are cleared on submit rather than kept for a retry — a secret sitting
 * in component state after the request that needed it is a secret nobody
 * decided to keep.
 */
function ConnectForm({
  addOn,
  busy,
  onConnect,
}: {
  addOn: AddOnDto;
  busy: boolean;
  onConnect: (credentials: Record<string, string>) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  if (addOn.connectKind !== 'api-key') return null;

  /*
   * The declared secrets, or `api_key` when a manifest declares none. The
   * fallback keeps every add-on that connected before this change connecting
   * after it — `connect: 'api-key'` with no `settings` entry was the shape
   * three of them shipped.
   */
  const secrets = addOn.settings.filter((setting) => setting.secret);
  const fields =
    secrets.length > 0
      ? secrets
      : [
          {
            key: 'api_key',
            type: 'string',
            required: true,
            secret: true,
            label: { key: 'studio:addOns.connect.apiKey', fallback: 'API key' },
            help: null,
            options: [],
          },
        ];

  return (
    <div className="flex flex-col gap-2">
      {fields.map((field) => (
        <label key={field.key} className="flex flex-col gap-1">
          <span className="text-xs text-fg-muted">
            {field.label === null ? field.key : t(field.label.key, field.label.fallback)}
          </span>
          <Input
            // `password`, so a shoulder and a screen recording see dots. The
            // value never reaches a settings row either way, but the field it
            // is typed into is the one place it is visible.
            type="password"
            autoComplete="off"
            value={values[field.key] ?? ''}
            onChange={(event) =>
              setValues((current) => ({ ...current, [field.key]: event.currentTarget.value }))
            }
          />
          {field.help !== null && (
            <span className="text-xs text-fg-muted">{t(field.help.key, field.help.fallback)}</span>
          )}
        </label>
      ))}
      <Button
        size="sm"
        disabled={busy}
        onClick={() => {
          onConnect(values);
          // Cleared on submit rather than kept for a retry: a secret sitting in
          // component state after the request that needed it is a secret nobody
          // decided to keep.
          setValues({});
        }}
      >
        {t('studio:addOns.connect.submit', 'Connect')}
      </Button>
    </div>
  );
}

/**
 * SIDELOAD — upload a package this server could not have fetched.
 *
 * ── WHY THE HASH FIELD IS REQUIRED, AND NOT A CONVENIENCE ──────────────────
 *
 * An air-gapped operator has no registry to download from, so the only way in
 * is a file they carried. That path runs the IDENTICAL
 * verify-then-hardened-unpack the download path runs — one code path for
 * bundled, downloaded and uploaded packages — which means it needs the same
 * thing a download gets from the catalog: a hash to verify against, supplied by
 * somebody other than the bytes themselves.
 *
 * Every release publishes exactly this value beside its Download link, so the
 * person doing the sideloading can carry it without trusting this page, and the
 * server refuses anything that does not match. A form that computed the hash
 * from the uploaded file would be verifying the bytes against themselves.
 *
 * ── WHY THE KEY AND VERSION ARE NOT ASKED FOR ──────────────────────────────
 *
 * The server reads them from the package's own `manifest.json`, which is inside
 * the bytes the hash verifies — never from the filename, which an operator can
 * rename. Asking for them added nothing but a way to be wrong: a typed key that
 * differed from the manifest staged the package under a key its bundle URLs do
 * not use, so it installed and then served nothing. The card says what was read
 * once the upload lands.
 */
function SideloadCard({
  busy,
  off = false,
  onUpload,
}: {
  busy: boolean;
  /** The server's operator keeps uploads off: the card stays, read-only, and says why (`app/ownCode.tsx`). */
  off?: boolean;
  /** Resolves to what the server staged, or `undefined` when it was refused. */
  onUpload: (file: File, input: { expectedSha512: string }) => Promise<StagedPackage | undefined>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [sha, setSha] = useState('');
  const [uploaded, setUploaded] = useState<StagedPackage | null>(null);
  // Remounts the file input after an upload: a file input cannot be cleared
  // through React state, and leaving the old file picked invites sending it
  // again with the next package's hash.
  const [picker, setPicker] = useState(0);
  const ready = file !== null && sha.startsWith('sha512-');

  return (
    <Card>
      <CardHeader className="flex items-start gap-3">
        <IconTile>
          <Upload />
        </IconTile>
        <span className="flex flex-col">
          <strong>{t('studio:addOns.sideload.title', 'Upload a package')}</strong>
          <span className="text-sm text-fg-muted">
            {t(
              'studio:addOns.sideload.hint',
              'For a server with no internet. It is checked exactly as a download would be, so it needs the hash that came with it.',
            )}
          </span>
        </span>
      </CardHeader>
      <CardBody className="flex flex-col gap-3">
        {off ? (
          <p id="sideload-off" className="m-0 text-sm text-fg-muted">
            {t('studio:ownCode.addOnsOff', 'Uploads are turned off on this server by its operator. Install add-ons from the catalog.')}
          </p>
        ) : null}
        {uploaded === null ? null : (
          <Alert
            tone="pos"
            role="status"
            title={t('studio:addOns.sideload.uploaded.title', 'Uploaded {name} {version}', {
              name: uploaded.name,
              version: uploaded.version,
            })}
          >
            {uploaded.review?.state === 'pending' || uploaded.review?.state === 'unreviewed' ? (
              <span data-part="add-on-upload-checking">
                {t('studio:addOns.sideload.checking', 'Being checked by the server’s operator. This usually takes a few minutes; install it from the list above once the check passes.')}
              </span>
            ) : (
              t('studio:addOns.sideload.uploaded.body', 'Install it from the list above.')
            )}
            {uploaded.providerWillNotRun === true && (
              <span data-part="add-on-upload-untrusted-code" className="mt-1 flex items-start gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
                {untrustedCodeInWords()}
              </span>
            )}
          </Alert>
        )}
        <FormField label={t('studio:addOns.sideload.file', 'Package file (.tgz)')}>
          <input
            key={picker}
            type="file"
            accept=".tgz,application/gzip"
            disabled={busy || off}
            aria-label={t('studio:addOns.sideload.file', 'Package file (.tgz)')}
            onChange={(event) => {
              setFile(event.currentTarget.files?.[0] ?? null);
              setUploaded(null);
            }}
          />
        </FormField>
        <FormField
          label={t('studio:addOns.sideload.sha', 'Integrity (sha512-…)')}
          helper={t(
            'studio:addOns.sideload.shaHint',
            'The sha512- fingerprint published with the release, shown beside its Download link on adminium.dev/marketplace. The upload is refused if the bytes do not match.',
          )}
        >
          <Input
            value={sha}
            disabled={busy || off}
            placeholder="sha512-…"
            onChange={(event) => {
              setSha(event.currentTarget.value.trim());
            }}
          />
        </FormField>
        <span>
          <OperatorOffTip off={off} why={t('studio:ownCode.addOnsOff', 'Uploads are turned off on this server by its operator. Install add-ons from the catalog.')}>
          <Button
            disabled={!off && (busy || !ready)}
            aria-disabled={off || undefined}
            aria-describedby={off ? 'sideload-off' : undefined}
            className={OFF_LOOK}
            onClick={() => {
              if (off || file === null) return;
              void onUpload(file, { expectedSha512: sha }).then((staged) => {
                if (staged === undefined) return;
                setUploaded(staged);
                // The hash described that file, and would refuse the next one.
                setFile(null);
                setSha('');
                setPicker((n) => n + 1);
              });
            }}
          >
            {t('studio:addOns.sideload.submit', 'Upload')}
          </Button>
          </OperatorOffTip>
        </span>
      </CardBody>
    </Card>
  );
}

/**
 * Poll cadence for a running download. A module constant rather than a prop so
 * the page's own route mount needs no wiring; the suite overrides it by mocking
 * the timer rather than by threading a seam through `studioRoutes`.
 */
const jobPollMs = 400;
/** How often the page reads the list again while the server is fetching it. */
const CATALOG_POLL_MS = 1500;
/** A list older than this is asked for again when the page opens. */
const CATALOG_STALE_MS = 24 * 60 * 60 * 1000;

/** When this page last asked for a stale list by itself. */
let askedForStaleAt = 0;
/** For a test that opens the page more than once. */
export function forgetStaleAsk(): void {
  askedForStaleAt = 0;
}

/** An add-on that provides `payment-provider`: set up in Studio → Payments, never with the connect form. */
function isPaymentAddOn(addOn: { provides: { contract: string }[] }): boolean {
  return addOn.provides.some((entry) => entry.contract === 'payment-provider');
}

/**
 * What an add-on may contact. An add-on with sources lists the hosts per
 * source (each source's calls reach only its own), and the website reader,
 * which Adminium runs itself; any other declared host is listed after them.
 */
function EgressLines({ addOn }: { addOn: AddOnDto }) {
  const sources = addOn.sources ?? [];
  const bySource = new Set(sources.flatMap((one) => one.hosts));
  const rest = addOn.networkAllow.filter((host) => !bySource.has(host));
  return (
    <>
      {sources.map((one) => (
        <p key={one.source} className="text-xs text-fg-muted" data-testid={`add-on-${addOn.key}-source-${one.source}-egress`}>
          <ShieldCheck className="inline size-3" />{' '}
          {one.readsWebsites
            ? t('studio:addOns.installed.sourceWebsite', '{source}: Adminium reads each company’s own website itself', { source: one.source })
            : t('studio:addOns.installed.sourceEgress', '{source} may contact: {hosts}', { source: one.source, hosts: one.hosts.join(', ') })}
        </p>
      ))}
      {rest.length > 0 && (
        <p className="text-xs text-fg-muted">
          <ShieldCheck className="inline size-3" />{' '}
          {t('studio:addOns.installed.egress', 'May contact: {hosts}', { hosts: rest.join(', ') })}
        </p>
      )}
    </>
  );
}

/** An add-on that speaks for several sources (`lead-source`): each source's key is set on its own Sources screen, never with the connect form. */
function isSourcesAddOn(addOn: { provides: { contract: string }[] }): boolean {
  return addOn.provides.some((entry) => entry.contract === 'lead-source');
}

const messageOf = (caught: unknown): string => (caught instanceof Error ? caught.message : String(caught));

/** Why the package of an update could not be downloaded, and what to do about it. */
function notFetchedWords(name: string, version: string, caught: unknown): string {
  const code = caught instanceof ApiError ? (caught.details as { code?: string } | undefined)?.code : undefined;
  if (code === 'UNKNOWN_ADD_ON')
    return t('studio:addOns.update.notOffered', '{name} {version} is not in the catalog now, so nothing was updated. Press “Check for newer” and try again, or upload the package as a file.', { name, version });
  // The server's own sentence says what to do: the catalog is off, or this Adminium is too old.
  if (code !== undefined) return messageOf(caught);
  return t('studio:addOns.update.notFetched', '{name} {version} could not be downloaded, so nothing was updated. Check that this server can reach the internet and press Update again, or upload the package as a file. The server said: {reason}', { name, version, reason: messageOf(caught) });
}

export function AddOnsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [{ data: installed }, { data: catalog }] = useSuspenseQueries({
    queries: [addOnsQuery, addOnCatalogQuery],
  });
  // Payments opens for either payments key; the button is offered to who it opens for.
  const { data: bootstrap } = useQuery(bootstrapQuery());
  // An add-on's points reach every app beside it: the privacy action's alone.
  const openPoints = useQuery({ ...openPointsQuery(), enabled: bootstrap !== undefined && holdsSystemAction(bootstrap, 'privacy.manage') }).data;
  const mayOpenPayments = bootstrap !== undefined && (holdsSystemAction(bootstrap, 'payments.manage') || holdsSystemAction(bootstrap, 'payments.view'));
  // The operator keeps uploads off: the upload card stays, and says so.
  const uploadsOff = useOwnCodeOff('packageUploads');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [askPublic, setAskPublic] = useState<{ addOn: AddOnDto; host: string; refs: string[] } | null>(null);
  /** What the removal being confirmed would take and keep; and the deliberate drop of its tables. */
  const [removal, setRemoval] = useState<{ plan: UninstallPlan | null; drop: boolean; typed: string }>({ plan: null, drop: false, typed: '' });
  const [consent, setConsent] = useState<{
    entry: CatalogEntry;
    check: InstallCheck | null;
    /** The databases to choose from, once the server asked which; and the one chosen. */
    choices: ConnectionChoice[] | null;
    chosen: string | null;
  } | null>(null);
  const [progress, setProgress] = useState<{ pct: number; message: string | null } | null>(null);
  const [vetoed, setVetoed] = useState(false);
  /** An app needs the add-on: refused (it requires it) or warned (a feature of it stops). */
  const [needed, setNeeded] = useState<{ needed: AddOnNeeded; confirm?: () => void } | null>(null);

  /*
   * "Open its settings" on an app's page lands here on `#add-on-<key>`: the
   * add-on's row is brought into view once the list has painted.
   */
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id.startsWith('add-on-')) document.getElementById(id)?.scrollIntoView?.({ block: 'start' });
  }, []);

  const refresh = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ADD_ONS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: ADD_ON_CATALOG_QUERY_KEY }),
      // The sidebar's add-on pages ride the bootstrap: an add-on installed,
      // switched or removed here changes them, and without this its page
      // was missing from the sidebar until somebody reloaded.
      queryClient.invalidateQueries({ queryKey: ['bootstrap'] }),
    ]);
  };

  /**
   * One place that turns a thrown request into page state. Resolves to what
   * the request returned, or `undefined` once its failure is on the page.
   */
  const run = async <T,>(fn: () => Promise<T>, refusedAs?: Omit<AddOnNeeded, 'uses'>): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      const result = await fn();
      await refresh();
      return result;
    } catch (caught) {
      /*
       * The server's own guard: an app requires it. The page read who uses
       * it before the click, so this is a list that changed in between — the
       * same dialog, from the server's list, rather than a bare message.
       */
      if (refusedAs !== undefined && caught instanceof ApiError && caught.code === 'ADD_ON_REQUIRED_BY') {
        const apps = ((caught.details as { apps?: { app: string; name: string; status: string }[] } | undefined)?.apps ?? []);
        setNeeded({
          needed: {
            ...refusedAs,
            uses: apps.map((app) => ({ app: app.app, appName: app.name, status: app.status, need: 'requires', range: null, features: [] })),
          },
        });
        await refresh();
        return undefined;
      }
      setError(installStoppedWords(caught) ?? (caught instanceof Error ? caught.message : String(caught)));
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  /** Uninstall: refused while an app requires it, warned while an app's feature uses it. */
  const askUninstall = (addOn: AddOnDto): void => {
    const uses = addOn.usedBy ?? [];
    const target = { key: addOn.key, name: addOn.name, version: addOn.version };
    const requiring = uses.filter((use) => use.need === 'requires');
    const featured = uses.filter((use) => use.need === 'feature');
    if (requiring.length > 0) {
      setNeeded({ needed: { action: 'uninstall', addOn: target, uses: requiring } });
    } else if (featured.length > 0) {
      setNeeded({
        needed: { action: 'uninstall', addOn: target, uses: featured },
        confirm: () => {
          setNeeded(null);
          void run(() => uninstallAddOn(addOn.key), { action: 'uninstall', addOn: target });
        },
      });
    } else {
      setRemoval({ plan: null, drop: false, typed: '' });
      setPending({ kind: 'uninstall', addOn });
      // What it takes with it, read before anybody confirms. A server that cannot say leaves the plain question.
      const plain: UninstallPlan = { key: addOn.key, version: addOn.version, likeApp: false, pages: { removed: [], kept: [] }, roles: [], tables: [], inUse: { postings: [], features: [] }, requiredBy: [] };
      void fetchUninstallPlan(addOn.key).then(
        // An answer that is not a plan (an older server) is no reason to stand in the way of a plain removal.
        (plan) => setRemoval((current) => ({ ...current, plan: Array.isArray(plan?.inUse?.postings) && Array.isArray(plan.tables) ? plan : plain })),
        () => setRemoval((current) => ({ ...current, plan: plain })),
      );
    }
  };

  /**
   * Update: every copy of the add-on, one after another (every copy runs one
   * version, and an app's update needs each of its add-ons' copies moved
   * first). Each copy straight away when nothing changes in its tables;
   * otherwise what it adds is shown first, naming its database, and the rest
   * wait for that answer. A copy that fails, or a check cancelled, stops the rest.
   */
  const updateQueue = useRef<{ entry: CatalogEntry; copies: UpdateCopy[] } | null>(null);
  const updateNext = async (): Promise<void> => {
    const queued = updateQueue.current;
    const copy = queued?.copies.shift();
    if (queued === null || queued === undefined || copy === undefined) {
      updateQueue.current = null;
      return;
    }
    const { entry } = queued;
    // One copy: no header, as a server that predates copies expects.
    const installId = copy.several && copy.installId !== '' ? copy.installId : undefined;
    const named = copy.several ? copy : undefined;
    const plan = await run(() => onCopy(named, () => fetchUpdatePlan(entry.key, installId)));
    if (plan === undefined) {
      updateQueue.current = null;
      return;
    }
    // Shown first when it changes tables, would open something new to the public (allowed by a tick, never by the click),
    // widens what visitors already see (allowed by a tick), gives apps' roles more of its tables, or keeps a table from
    // roles that reach it today (both gone on with by the Update button under the list).
    if (plan.plan.requiresSchemaChange || asksNewPublicAccess(plan.publicAccess) || (plan.roleTables ?? []).length > 0 || (plan.publicWider ?? []).length > 0 || (plan.tablesClosed ?? []).length > 0) {
      setPending({ kind: 'update', entry, plan, publicAccess: false, publicWider: false, ...(copy.several ? { copy } : {}) });
      return;
    }
    const done = await run(() => onCopy(named, () => updateAddOn(entry.key, plan.checksum, undefined, undefined, installId === undefined ? {} : { installId })));
    if (done === undefined) updateQueue.current = null;
    else await updateNext();
  };
  const askUpdate = (entry: CatalogEntry): void => {
    // Only the copies not on the new version yet: an update that stopped half way carries on from the copy left behind.
    const every = installed.filter((addOn) => addOn.key === entry.key);
    const behind = every.filter((addOn) => addOn.version !== entry.upgradeTo);
    const copies = behind.length === 0 ? every : behind;
    updateQueue.current = {
      entry,
      copies:
        copies.length === 0
          ? [{ installId: '', connectionName: null, n: 1, total: 1, several: false }]
          : copies.map((addOn, index) => ({ installId: addOn.installId ?? '', connectionName: addOn.connectionName ?? null, n: index + 1, total: copies.length, several: every.length > 1 })),
    };
    void (async () => {
      // The catalog knows it and this server has not fetched it yet: the same press does both.
      if (entry.upgradeStaged === false && entry.upgradeTo !== null) {
        const version = entry.upgradeTo;
        if (!(await runJob(() => downloadAddOn(entry.key, version), (caught) => notFetchedWords(entry.name, version, caught)))) {
          updateQueue.current = null;
          return;
        }
      }
      await updateNext();
    })();
  };

  /** Switching it off for one app: refused when that app requires it, warned when a feature of it stops. */
  const toggleAttachment = (addOn: AddOnDto, attachedTo: string, enabled: boolean): void => {
    const target = { key: addOn.key, name: addOn.name, version: addOn.version };
    const go = () =>
      void (async () => {
        const done = await run(() => setAddOnEnabled(addOn.key, attachedTo, !enabled, ...copyOf(addOn)), { action: 'switch-off', addOn: target, host: attachedTo });
        // Switched on, and its public entries were left off the app's key: ask, rather than leave it silently closed.
        const left = done?.publicAccess?.skipped.map((entry) => entry.ref).filter((ref) => ref !== '*') ?? [];
        if (!enabled && left.length > 0) setAskPublic({ addOn, host: attachedTo, refs: left });
      })();
    if (!enabled) {
      go();
      return;
    }
    const uses = (addOn.usedBy ?? []).filter((use) => use.app === attachedTo);
    const requiring = uses.filter((use) => use.need === 'requires');
    const featured = uses.filter((use) => use.need === 'feature');
    if (requiring.length > 0) {
      setNeeded({ needed: { action: 'switch-off', addOn: target, uses: requiring, host: attachedTo } });
    } else if (featured.length > 0) {
      setNeeded({
        needed: { action: 'switch-off', addOn: target, uses: featured, host: attachedTo },
        confirm: () => {
          setNeeded(null);
          go();
        },
      });
    } else {
      go();
    }
  };

  /**
   * Run something that returns a JOB, and follow it to the end.
   *
   * A download is not a request. It runs on the worker — with its retries, its
   * cancellation and its `jobs:<jobId>` topic — so `POST /add-ons/download`
   * answers `{ jobId }` immediately and the bytes arrive later. Without this the
   * page said "done" the instant the job was ENQUEUED and the operator refreshed
   * to find nothing staged.
   *
   * Polled rather than socket-subscribed, deliberately: it is the same read the
   * connect wizard's introspection step uses, it needs no subscription to tear
   * down when the page unmounts mid-download, and it keeps this surface
   * testable without a socket.
   */
  const runJob = async (start: () => Promise<{ jobId: string }>, failed: (caught: unknown) => string = messageOf): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setProgress({ pct: 0, message: null });
    try {
      const { jobId } = await start();
      for (;;) {
        const job = await getAddOnJob(jobId);
        setProgress({ pct: job.progress?.pct ?? 0, message: job.progress?.message ?? null });
        if (job.status === 'succeeded') break;
        if (job.status === 'failed' || job.status === 'cancelled') {
          throw new Error(
            job.lastError ??
              t('studio:addOns.job.failed', 'The download did not finish. Nothing was installed.'),
          );
        }
        await new Promise((resolve) => setTimeout(resolve, jobPollMs));
      }
      await refresh();
      return true;
    } catch (caught) {
      setError(failed(caught));
      return false;
    } finally {
      setProgress(null);
      setBusy(false);
    }
  };

  /** Work out what an install would do — in the database chosen, once one had to be. */
  const check = (entry: CatalogEntry, choices: ConnectionChoice[] | null, chosen: string | null): void => {
    setConsent({ entry, check: null, choices, chosen });
    void (async () => {
      try {
        const found = await checkInstall(entry.key, chosen ?? undefined);
        setConsent((current) => (current?.entry.key === entry.key && current.chosen === chosen ? { entry, check: found, choices, chosen } : current));
      } catch (caught) {
        // Several databases and none named: the dialog asks which, with the server's own list.
        const asked = connectionChoices(caught);
        if (asked !== null && asked.length > 0 && chosen === null) {
          setConsent((current) => (current?.entry.key === entry.key ? { entry, check: null, choices: asked, chosen: null } : current));
          return;
        }
        setError(caught instanceof Error ? caught.message : String(caught));
        setConsent(null);
      }
    })();
  };
  const openConsent = (entry: CatalogEntry): void => check(entry, null, null);

  /*
   * ONE CLICK. Install on a row the list offers: the package is fetched and
   * verified, and then the confirmation opens on what it would add. The plan
   * is read from the package, so it cannot be shown before the fetch; nothing
   * is installed before the dialog's own yes, and a Cancel there leaves the
   * package on this server (its row then reads Install, which opens the
   * dialog at once).
   */
  const [gettingKey, setGettingKey] = useState<string | null>(null);
  const getAndConfirm = async (entry: CatalogEntry): Promise<void> => {
    setGettingKey(entry.key);
    try {
      if (await runJob(() => downloadAddOn(entry.key, entry.version))) openConsent({ ...entry, state: 'staged' });
    } finally {
      setGettingKey(null);
    }
  };

  /*
   * The list, without being asked for: while the server is fetching it (it
   * just started, or somebody pressed "Check for newer" elsewhere) the page
   * reads again; and a list older than a day is asked for once when the page
   * opens. Never while the list is off.
   */
  useEffect(() => {
    if (catalog.refreshing !== true) return;
    const timer = setInterval(() => void queryClient.invalidateQueries({ queryKey: ADD_ON_CATALOG_QUERY_KEY }), CATALOG_POLL_MS);
    return () => clearInterval(timer);
  }, [catalog.refreshing, queryClient]);
  const askedForStale = useRef(false);
  useEffect(() => {
    if (askedForStale.current || !catalog.onlineEnabled || catalog.refreshing === true) return;
    if (catalog.catalogFetchedAt !== null && Date.now() - catalog.catalogFetchedAt < CATALOG_STALE_MS) return;
    // A list that cannot be fetched is not asked for at every opening of the page: once in ten minutes.
    if (Date.now() - askedForStaleAt < 10 * 60 * 1000) return;
    askedForStale.current = true;
    askedForStaleAt = Date.now();
    void refreshCatalog()
      .then(() => queryClient.invalidateQueries({ queryKey: ADD_ON_CATALOG_QUERY_KEY }))
      .catch(() => undefined);
  }, [catalog.onlineEnabled, catalog.refreshing, catalog.catalogFetchedAt, queryClient]);

  // `#skins` opens the Skins tab: the Designer's skin offer sends a person there.
  const [tab, setTab] = useState(() => (typeof window !== 'undefined' && window.location.hash === '#skins' ? 'skins' : 'add-ons'));
  const byKey = new Map(installed.map((addOn) => [addOn.key, addOn]));

  return (
    <PageSurface width="page" className="flex flex-col gap-5">
      <PageActions
        title={t('studio:addOns.title', 'Add-ons')}
        subtitle={t(
          'studio:addOns.subtitle',
          'Extra capabilities you can add to your apps — shipping, artwork, data. Each one says what it needs before you install it.',
        )}
      />

      <PageFormatNote />

      {error !== null && (
        <Alert tone="danger" title={t('studio:addOns.error', 'Something went wrong')}>
          {error}
        </Alert>
      )}

      {vetoed && (
        <Alert
          tone="warn"
          title={t('studio:addOns.veto.title', 'This deployment cannot browse online')}
        >
          {t(
            'studio:addOns.veto.body',
            'The setting is saved, but network features are off for this server and that wins. Downloaded add-ons still work, and you can still upload one yourself.',
          )}
        </Alert>
      )}

      {progress !== null && (
        <Alert tone="info" title={t('studio:addOns.job.title', 'Downloading')}>
          {progress.message ??
            t(
              'studio:addOns.job.body',
              'Fetching and verifying. Nothing is installed until you say so.',
            )}{' '}
          <strong>{`${String(Math.round(progress.pct))}%`}</strong>
        </Alert>
      )}

      <Tabs value={tab} onValueChange={setTab}>
      <TabsList aria-label={t('studio:addOns.skins.tabsLabel', 'Add-ons and skins')}>
        <TabsTrigger value="add-ons">{t('studio:addOns.skins.tabAddOns', 'Add-ons')}</TabsTrigger>
        <TabsTrigger value="skins">{t('studio:addOns.skins.tab', 'Skins')}</TabsTrigger>
      </TabsList>
      <TabsContent value="add-ons" className="flex flex-col gap-5">
      <AddOnBrowser
        catalog={catalog}
        busy={busy}
        onRefreshCatalog={() => {
          void runJob(refreshCatalog);
        }}
        onToggleOnline={(next) => {
          void run(async () => {
            const state = await setCatalogEnabled(next);
            setVetoed(state.vetoed);
          });
        }}
        gettingKey={gettingKey}
        onShowAvailable={() => {
          void (async () => {
            const state = await run(() => setCatalogEnabled(true));
            if (state === undefined) return;
            setVetoed(state.vetoed);
            if (state.onlineEnabled) await runJob(refreshCatalog);
          })();
        }}
        onGet={(entry) => void getAndConfirm(entry)}
        onDownload={(entry) => {
          void runJob(() => downloadAddOn(entry.key, entry.version));
        }}
        onInstall={openConsent}
        onDiscard={(entry) => setPending({ kind: 'discard', entry })}
        onUpgrade={askUpdate}
      />

      {(catalog.refusedUploads ?? []).length === 0 ? null : (
        <Alert tone="danger" role="status" data-part="add-on-upload-refused" title={t('studio:addOns.refused.title', 'Refused by the server operator’s check')}>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {(catalog.refusedUploads ?? []).map((one) => (
              <li key={`${one.key}@${one.version}`}>
                {one.reason === null
                  ? t('studio:addOns.refused.line', '{key} {version} was refused and removed.', { key: one.key, version: one.version })
                  : t('studio:addOns.refused.lineWithReason', '{key} {version} was refused and removed: {reason}', { key: one.key, version: one.version, reason: one.reason })}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <SideloadCard busy={busy} off={uploadsOff} onUpload={(file, input) => run(() => uploadAddOn(file, input))} />

      <Card>
        <CardHeader className="flex items-center gap-3">
          <IconTile>
            <Plug />
          </IconTile>
          <strong>{t('studio:addOns.installed.title', 'Installed')}</strong>
        </CardHeader>
        <CardBody>
          {installed.length === 0 ? (
            <EmptyState
              icon={<Blocks />}
              title={t('studio:addOns.installed.emptyTitle', 'Nothing installed yet')}
              body={t(
                'studio:addOns.installed.emptyBody',
                'Install an add-on above and it will appear here with its hosts and connection.',
              )}
            />
          ) : (
            <ul className="flex flex-col gap-4">
              {installed.map((addOn) => (
                <li key={addOn.installId ?? addOn.key} id={`add-on-${addOn.key}${addOn.slug === undefined || addOn.slug === '' ? '' : `~${addOn.slug}`}`} className="flex flex-col gap-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <AddOnTile addOnKey={addOn.key} />
                    <strong>{addOn.name}</strong>
                    <Badge tone="neutral">{addOn.version}</Badge>
                    {addOn.providedByHost === true && (
                      <Badge tone="neutral" data-part="add-on-from-host">
                        {t('studio:addOns.installed.fromHost', 'Provided by your host')}
                      </Badge>
                    )}
                    {/* Before the badge, a wiped volume left this row reading
                        as a healthy install — down to "Connected", since the
                        credential row survives it. */}
                    {addOn.missing && (
                      <Badge tone="danger">
                        {t('studio:addOns.installed.missing', 'Missing')}
                      </Badge>
                    )}
                    {addOn.connectKind !== 'none' && !isSourcesAddOn(addOn) && addOn.connectAccounts !== true && (
                      <Badge tone={addOn.connected ? 'pos' : 'warn'}>
                        {addOn.connected
                          ? t('studio:addOns.installed.connected', 'Connected')
                          : t('studio:addOns.installed.notConnected', 'Not connected')}
                      </Badge>
                    )}
                  </span>

                  {addOn.missing && (
                    <p className="text-xs text-danger">
                      {t(
                        'studio:addOns.installed.missingBody',
                        'Its files are not on this server, so none of it loads. Install it again, or remove it.',
                      )}
                    </p>
                  )}

                  {/* What the server left out of its code, said here and not only in the server's log. */}
                  {!addOn.missing && (addOn.notLoaded ?? []).length > 0 && (
                    <p role="note" data-part="add-on-not-loaded" className="flex items-start gap-2 text-xs text-fg">
                      <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden="true" />
                      {(addOn.notLoaded ?? []).some((one) => UNTRUSTED_LOADS.has(one.reason))
                        ? t(
                            'studio:addOns.installed.untrusted',
                            'Its code did not load: Adminium does not know who made this package (it is neither one this version ships nor one from the catalogue). Install it from the catalogue to use it.',
                          )
                        : t('studio:addOns.installed.notLoaded', 'Part of its code did not load. The server’s log says why.')}
                    </p>
                  )}

                  {/* A shop's own skin package: whether each shop it dresses wears it, and why not. */}
                  {!addOn.missing && addOn.skin !== undefined && (
                    <>
                      <Badge tone="accent" className="self-start">
                        <button type="button" className="underline-offset-2 hover:underline" onClick={() => setTab('skins')}>
                          {t('studio:addOns.skins.chip', 'Skin')}
                        </button>
                      </Badge>
                      <SkinPackageState addOnKey={addOn.key} version={addOn.version} />
                    </>
                  )}

                  {/* Held for the server operator's check: visitors are not served it until the check passes. */}
                  {addOn.review !== undefined && (
                    <p role="note" data-part="add-on-held" className="flex items-start gap-2 text-xs text-fg">
                      <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden="true" />
                      {addOn.review.state === 'refused'
                        ? t('studio:addOns.installed.heldRefused', 'The server operator’s check refused this package, so visitors are not served it: {reason}', { reason: addOn.review.reason ?? '' })
                        : t('studio:addOns.installed.held', 'Being checked by the server’s operator: visitors are not served it until the check passes, and only this server’s admins see its screens.')}
                    </p>
                  )}

                  {/* An upload from before uploads had to be `local`: it keeps working, and the owner is told what to do. */}
                  {addOn.uploadedNotLocal === true && (
                    <p role="note" data-part="add-on-upload-not-local" className="flex items-start gap-2 text-xs text-fg">
                      <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden="true" />
                      {t(
                        'studio:addOns.installed.uploadNotLocal',
                        'This add-on was uploaded under a name a catalogue add-on could have. It keeps working. To update it, upload it with the publisher “local” and a key that starts “local-”.',
                      )}
                    </p>
                  )}

                  <KeptRowsLine addOn={addOn} />

                  <EgressLines addOn={addOn} />

                  {(addOn.usedBy ?? []).length === 0 ? null : <UsedByLine uses={addOn.usedBy ?? []} />}

                  <div className="flex flex-wrap gap-2">
                    {addOn.attachments.map((attachment) => (
                      <Button
                        key={attachment.attachedTo}
                        size="sm"
                        variant={attachment.enabled ? 'secondary' : 'ghost'}
                        disabled={busy}
                        onClick={() => toggleAttachment(addOn, attachment.attachedTo, attachment.enabled)}
                      >
                        {attachment.name ?? (attachment.attachedTo === 'dashboard' ? t('studio:addOns.installed.dashboard', 'Dashboard') : attachment.attachedTo)}
                        {attachment.enabled
                          ? ` · ${t('studio:addOns.installed.on', 'on')}`
                          : ` · ${t('studio:addOns.installed.off', 'off')}`}
                      </Button>
                    ))}
                  </div>

                  {/* A payment service is set up in Payments: a test and a live
                      set of keys, saved field by field and checked as they are
                      saved. The generic form below would refuse it anyway. */}
                  {isPaymentAddOn(addOn) && mayOpenPayments && (
                    <div>
                      <Button
                        size="sm"
                        variant="secondary"
                        iconRight={<ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />}
                        onClick={() => void navigate({ to: '/studio/payments' })}
                        data-testid={`add-on-${addOn.key}-payments`}
                      >
                        {t('studio:addOns.installed.setUpInPayments', 'Set up in Payments')}
                      </Button>
                    </div>
                  )}
                  {isPaymentAddOn(addOn) && !mayOpenPayments && (
                    <p className="text-[12.5px] text-fg-muted" data-testid={`add-on-${addOn.key}-payments-who`}>
                      {t('studio:addOns.installed.paymentsWho', 'Someone with the “Set up payments” permission sets this up in Payments.')}
                    </p>
                  )}

                  {/* A source add-on keeps one key per source, saved and checked one at a
                      time on its own Sources screen. The generic form would refuse it. */}
                  {isSourcesAddOn(addOn) && (
                    <p className="text-[12.5px] text-fg-muted" data-testid={`add-on-${addOn.key}-sources-where`}>
                      {t('studio:addOns.installed.sourcesWhere', 'Set up its sources on its own Sources screen.')}
                    </p>
                  )}

                  {addOn.connectAccounts === true && <AccountsLine addOn={addOn} />}

                  {!addOn.connected && !isPaymentAddOn(addOn) && !isSourcesAddOn(addOn) && (
                    <ConnectForm
                      addOn={addOn}
                      busy={busy}
                      onConnect={(credentials) => {
                        void run(() => connectAddOn(addOn.key, credentials));
                      }}
                    />
                  )}

                  {/*
                    * The non-secret half. Rendered whether or not the add-on
                    * is connected — a `connect: 'none'` add-on has settings
                    * too, and until the dashboard slot host lands this is the
                    * only place they can be edited.
                    */}
                  <SettingsForm addOn={addOn} busy={busy} />

                  <PointsLine points={openPoints?.find((one) => one.installId === addOn.installId)} />

                  {/* Its own example rows, where it ships some: added and removed here, as an app's are on its settings page. */}
                  <SampleDataCard appKey={addOn.key} kind="add-on" connectionName={null} />

                  <div className="flex gap-2">
                    {addOn.connected && !isSourcesAddOn(addOn) && addOn.connectAccounts !== true && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setPending({ kind: 'disconnect', addOn })}
                      >
                        {t('studio:addOns.installed.disconnect', 'Disconnect')}
                      </Button>
                    )}
                    {/* The host's own add-on is put back at every start: its page can be switched off, the add-on not removed. */}
                    {addOn.providedByHost === true ? (
                      <p className="text-xs text-fg-muted" data-testid={`add-on-${addOn.key}-from-host`}>
                        {t('studio:addOns.installed.fromHostBody', 'Your host installs it each time the server starts, so it can’t be uninstalled here. You can switch its page off.')}
                      </p>
                    ) : (
                      <Button
                        size="sm"
                        variant="destructiveSoft"
                        disabled={busy}
                        onClick={() => askUninstall(addOn)}
                      >
                        {t('studio:addOns.installed.uninstall', 'Uninstall')}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {consent !== null && (
        <ConsentDialog
          entry={consent.entry}
          check={consent.check}
          choices={consent.choices}
          chosen={consent.chosen}
          hosts={byKey.get(consent.entry.key)?.attachments.map((a) => a.attachedTo) ?? []}
          busy={busy}
          onChoose={(connectionId) => check(consent.entry, consent.choices, connectionId)}
          onCancel={() => setConsent(null)}
          onConfirm={(attachTo, publicAccess, maps) => {
            const { entry, chosen, check: agreed } = consent;
            setConsent(null);
            void run(() =>
              installAddOn({
                key: entry.key,
                version: entry.version,
                attachTo,
                ...(chosen === null ? {} : { connectionId: chosen }),
                // The plan the person just read: a database that moved since is said, not built on.
                ...(agreed?.checksum === undefined ? {} : { planChecksum: agreed.checksum }),
                ...(publicAccess ? { publicAccess: true } : {}),
                ...(maps === null ? {} : { maps }),
              }),
            );
          }}
        />
      )}

      {askPublic !== null && (
        <Modal
          open
          onOpenChange={(next) => {
            if (!next) setAskPublic(null);
          }}
        >
          <ModalHeader
            icon={<ShieldCheck />}
            closeLabel={t('studio:addOns.confirm.close', 'Close')}
            title={t('studio:addOns.public.askTitle', 'Allow public access?')}
          />
          <ModalBody>
            <p data-part="add-on-public-ask">
              {t('studio:addOns.public.askBody', '{name} is on for {app}, and nothing of it is open to the public yet. Allowing it puts these on the public key of {app}: {refs}.', {
                name: askPublic.addOn.name,
                app: askPublic.addOn.attachments.find((one) => one.attachedTo === askPublic.host)?.name ?? askPublic.host,
                refs: askPublic.refs.join(', '),
              })}
            </p>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setAskPublic(null)}>
              {t('studio:addOns.public.askLater', 'Not now')}
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => {
                const current = askPublic;
                setAskPublic(null);
                void run(() => attachAddOn(current.addOn.key, current.host, true));
              }}
            >
              {t('studio:addOns.public.askConfirm', 'Allow')}
            </Button>
          </ModalFooter>
        </Modal>
      )}

      {pending !== null && (
        <Modal
          open
          onOpenChange={(next) => {
            if (!next) {
              updateQueue.current = null;
              setPending(null);
            }
          }}
        >
          {/*
           * Three outcomes, three sentences. A shared "are you sure?" would make
           * disconnect — which keeps every table and every row — read as
           * dangerously as uninstall. */}
          <ModalHeader
            icon={<TriangleAlert />}
            tone={pending.kind === 'uninstall' ? 'danger' : 'warn'}
            closeLabel={t('studio:addOns.confirm.close', 'Close')}
            title={
            pending.kind === 'disconnect'
              ? t('studio:addOns.confirm.disconnectTitle', 'Disconnect this add-on')
              : pending.kind === 'uninstall'
                ? t('studio:addOns.confirm.uninstallTitle', 'Uninstall this add-on')
                : pending.kind === 'update'
                  ? pending.copy === undefined
                    ? t('studio:addOns.confirm.updateTitle', 'Update to {version}', { version: pending.plan.to })
                    : t('studio:addOns.confirm.updateCopyTitle', 'Update {addOn} on {database} to {version}', {
                        addOn: pending.entry.name,
                        database: pending.copy.connectionName ?? pending.copy.installId,
                        version: pending.plan.to,
                      })
                  : t('studio:addOns.confirm.discardTitle', 'Discard this download')
            }
          />
          <ModalBody>
            {
            pending.kind === 'disconnect'
              ? t(
                  'studio:addOns.confirm.disconnectBody',
                  'Its keys are deleted and it stops making calls. Every table and every row it created stays exactly as it is, and you can reconnect at any time.',
                )
              : pending.kind === 'uninstall'
                ? (
                    <div className="flex flex-col gap-3">
                      <p>
                        {t(
                          'studio:addOns.confirm.uninstallBody',
                    'Its keys are deleted and its files are removed from this server. Every table and every row it created stays exactly as it is. You can install it again later.',
                        )}
                      </p>
                      {removal.plan !== null && (
                        <UninstallSummary
                          plan={removal.plan}
                          drop={removal.drop}
                          typed={removal.typed}
                          onDrop={(drop) => setRemoval((current) => ({ ...current, drop, typed: '' }))}
                          onTyped={(typed) => setRemoval((current) => ({ ...current, typed }))}
                        />
                      )}
                    </div>
                  )
                : pending.kind === 'update'
                  ? (
                      <div className="flex flex-col gap-3">
                        {pending.copy === undefined || pending.copy.total < 2 ? null : (
                          <p className="text-[12.5px] text-fg-muted" data-part="update-copy">
                            {t('studio:addOns.confirm.updateCopyOf', 'Copy {n} of {total}. Every copy runs one version, so each is updated in turn.', {
                              n: pending.copy.n,
                              total: pending.copy.total,
                            })}
                          </p>
                        )}
                        <p>
                          {pending.plan.plan.requiresSchemaChange
                            ? t(
                                'studio:addOns.confirm.updateBody',
                                'This version changes the add-on’s own tables. Nothing you have is removed; until the update finishes, the add-on does nothing.',
                              )
                            : asksNewPublicAccess(pending.plan.publicAccess)
                              ? t('studio:addOns.confirm.updatePublicBody', 'This version would open more of the add-on to the public. Update without ticking the box and nothing new is opened.')
                              : (pending.plan.publicWider ?? []).length > 0
                                ? t('studio:addOns.confirm.updateWiderBody', 'This version lets visitors see or do more than the one running now. Check what before you update.')
                                : (pending.plan.roleTables ?? []).length === 0
                                  ? t('studio:addOns.confirm.updateClosedBody', 'This version changes which roles reach some of its tables. Check who that is before you update.')
                                  : t('studio:addOns.confirm.updateRolesBody', 'This version lets apps’ roles do more with the add-on’s tables. Check what each gets before you update.')}
                        </p>
                        <PlanSummary plan={pending.plan.plan} />
                        <AppsRoleTablesWiderCard entries={pending.plan.roleTables ?? []} />
                        <TablesClosedCard rows={pending.plan.tablesClosed ?? []} />
                        <PublicWiderCard
                          rows={pending.plan.publicWider ?? []}
                          checked={pending.publicWider}
                          disabled={busy || pending.plan.publicAccess?.canGrant === false}
                          onChange={(next) => setPending((current) => (current?.kind === 'update' ? { ...current, publicWider: next } : current))}
                        />
                        <PublicAccessChoice
                          access={pending.plan.publicAccess}
                          allowed={pending.publicAccess}
                          onAllowed={(next) => setPending((current) => (current?.kind === 'update' ? { ...current, publicAccess: next } : current))}
                          busy={busy}
                        />
                      </div>
                    )
                  : t(
                      'studio:addOns.confirm.discardBody',
                    'The downloaded files are deleted. Nothing was installed, so nothing else changes — you can download it again whenever you like.',
                    )
            }
          </ModalBody>
          <ModalFooter>
            {pending.kind === 'update' && publicWiderHold(pending.plan.publicWider ?? [], pending.publicWider) !== null ? (
              <span className="me-auto text-[12px] text-fg-muted" data-part="update-hold">
                {publicWiderHold(pending.plan.publicWider ?? [], pending.publicWider)}
              </span>
            ) : null}
            <Button
              variant="ghost"
              onClick={() => {
                // A check cancelled stops the copies still to come.
                updateQueue.current = null;
                setPending(null);
              }}
            >
              {t('studio:addOns.confirm.cancel', 'Cancel')}
            </Button>
            <Button
              variant={pending.kind === 'uninstall' ? 'destructive' : pending.kind === 'update' ? 'primary' : 'destructiveSoft'}
              disabled={
                busy ||
                (pending.kind === 'uninstall' && !uninstallAllowed(removal.plan, removal.drop, removal.typed)) ||
                (pending.kind === 'update' && (!pending.plan.plan.installable || publicWiderHold(pending.plan.publicWider ?? [], pending.publicWider) !== null))
              }
              onClick={() => {
                const current = pending;
                const drop = removal.drop ? { confirmKey: removal.typed } : undefined;
                setPending(null);
                void (async () => {
                  const done = await run<unknown>(
                    () => {
                      if (current.kind === 'disconnect') return disconnectAddOn(current.addOn.key);
                      if (current.kind === 'uninstall') return uninstallAddOn(current.addOn.key, drop);
                      // The widened grants were listed above the button: the click is the say.
                      if (current.kind === 'update') {
                        return onCopy(current.copy, () =>
                          updateAddOn(current.entry.key, current.plan.checksum, current.publicAccess, (current.plan.roleTables ?? []).length > 0, {
                            publicWider: current.publicWider,
                            // Listed above the button too.
                            tablesClosed: current.plan.tablesClosedMark,
                            ...(current.copy === undefined ? {} : { installId: current.copy.installId }),
                          }),
                        );
                      }
                      return discardStaged(current.entry.key, current.entry.version);
                    },
                    current.kind === 'uninstall'
                      ? { action: 'uninstall', addOn: { key: current.addOn.key, name: current.addOn.name, version: current.addOn.version } }
                      : undefined,
                  );
                  // The next copy, once this one is done.
                  if (current.kind !== 'update') return;
                  if (done === undefined) updateQueue.current = null;
                  else await updateNext();
                })();
              }}
            >
              {pending.kind === 'disconnect'
                ? t('studio:addOns.confirm.disconnect', 'Disconnect')
                : pending.kind === 'uninstall'
                  ? t('studio:addOns.confirm.uninstall', 'Uninstall')
                  : pending.kind === 'update'
                    ? t('studio:addOns.confirm.update', 'Update')
                    : t('studio:addOns.confirm.discard', 'Discard')}
            </Button>
          </ModalFooter>
        </Modal>
      )}

      {needed === null ? null : (
        <AddOnNeededDialog needed={needed.needed} busy={busy} onClose={() => setNeeded(null)} onConfirm={needed.confirm} />
      )}

      {catalog.addOns.some((entry) => entry.upgradeTo !== null) && (
        <p className="flex items-center gap-1 text-xs text-fg-muted">
          <TriangleAlert className="size-3" />
          {t(
            'studio:addOns.upgradeNote',
            'Updating keeps the hosts an add-on is attached to and the connection it already has.',
          )}
        </p>
      )}
      </TabsContent>
      <TabsContent value="skins">
        <SkinsView />
      </TabsContent>
      </Tabs>
    </PageSurface>
  );
}
