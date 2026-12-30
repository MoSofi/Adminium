// SPDX-License-Identifier: MIT
/**
 * `/studio/settings` — the Studio settings hub, ported from the Settings and
 * Workspace Settings design comps per the checklist:
 * workspace identity (what `adminium_settings` supports and the app actually
 * reads today — registry key `branding.appName`), the three enforced `auth.*`
 * security knobs (`PUT /settings/security`), the review-then-confirm save
 * modal (changed fields as key/value rows), one card of cross-links out of
 * the hub (Pages, AI enrichment, Global defaults, translations — one row
 * each), and the danger zone with the type-to-confirm connection delete (the
 * comp's keeper interaction).
 *
 * Identity, security and the SMTP transport are three cards of ONE form:
 * separate section-puts on the wire, one Save button and one confirm modal on
 * the screen.
 *
 * All three are a super-admin surface (`system:settings:manage` server-side);
 * admins still get the danger zone (`connections:manage`). The Global-defaults
 * cross-link is likewise super-admin-only — `/settings/defaults` returns the
 * forbidden state for everyone else — so it is hidden from plain admins.
 */
import { useQuery, useQueryClient, useSuspenseQueries, useSuspenseQuery } from '@tanstack/react-query';
import { useLocation, useNavigate, useParams } from '@tanstack/react-router';
import { useActivityCount } from '../payments/activityApi.js';
import { systemInfoQuery } from '../../app/capabilities.js';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Banknote,
  Blocks,
  Building2,
  Bug,
  Clapperboard,
  Archive,
  Download,
  FileText,
  Files,
  FolderCode,
  Globe2,
  HardDrive,
  Languages,
  LayoutTemplate,
  ListChecks,
  Mail,
  MapPinned,
  MessageSquareText,
  Scale,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UploadCloud,
  Webhook,
  Truck,
} from 'lucide-react';
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  FormField,
  IconTile,
  Input,
  KeyValueList,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Switch,
  type KeyValueItem,
} from '@adminium/ui';

import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { ErrorReportsPage } from './ErrorReportsPage.js';
import { MapsSettingsPage } from './MapsSettingsPage.js';
import { MediaSettingsPage } from './MediaSettingsPage.js';
import { LinkOriginLocked } from './LinkOriginLocked.js';
import { EmailSignIn, EmailSignInReturn } from './EmailSignIn.js';
import { signsInToMicrosoft365WithPassword } from './microsoftSmtp.js';
import { isLocked } from '../../settings/SetByOperator.js';
import { DoNotEmailPage } from '../marketing/DoNotEmailPage.js';
import { BRANDING_QUERY_KEY, type BrandingData } from '../../app/branding.js';
import { deleteBrandingLogo, uploadBrandingLogo } from '../../app/brandingLogo.js';
import { t } from '../../i18n/t.js';
import { OnboardingEntry } from '../../onboarding/OnboardingEntry.js';
import { projectOverviewQuery } from '../project/projectOverviewApi.js';
import {
  PUBLIC_API_QUERY_KEY,
  publicApiStateQuery,
  setPublicApiState,
  type PublicApiState,
} from '../api-keys/apiKeysApi.js';
import { useAppToasts } from '../../pages/toasts.js';
import type { ConnectionDto } from '../api.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { LegalNeedsWarning } from '../legal/LegalNeeds.js';
import { openPointsQuery } from '../points/pointsApi.js';
import { connectionsQuery, DeleteConnectionModal } from '../hub/ConnectionsHub.js';
import {
  EMAIL_SETTINGS_QUERY_KEY,
  emailSettingsQuery,
  putEmailSettings,
  putSecuritySettings,
  putWorkspaceBranding,
  SECURITY_SETTINGS_QUERY_KEY,
  securitySettingsQuery,
  WORKSPACE_SETTINGS_QUERY_KEY,
  workspaceSettingsQuery,
  type EmailSender,
  type EmailSettings,
  type EmailSettingsInput,
  type EmailSettingsPutBody,
  type SecuritySettings,
  type WorkspaceSettingsData,
} from './workspaceApi.js';
import { PublicApiNeeds } from '../public-api/PublicApiNeeds.js';
import { LocalDatabasesCard } from './LocalDatabasesCard.js';
import { BounceCard } from '../marketing/BounceCard.js';
import { SenderMarketingBlock } from '../marketing/SenderMarketingBlock.js';
import {
  MARKETING_QUERY_KEY,
  marketingQuery,
  putMarketingReplyTo,
  putPostalAddress,
  type MarketingSender,
  type MarketingSettings,
} from '../marketing/marketingApi.js';

const SUPER_ADMIN_ROLE = 'super-admin';

// --- identity form (super admin) ------------------------------------------------

/**
 * A logo edit is STAGED, like every other field on this card: picking a file
 * shows a local preview, and nothing reaches the server until Save. The
 * alternative — uploading on pick — makes one control on a form-shaped card
 * behave unlike the rest of it, so a half-finished edit is already live on
 * every screen of the app while the name beside it is still a draft.
 */
type StagedLogo =
  | { kind: 'keep' }
  /** `previewUrl` is an object URL owned by the form; revoked when it changes. */
  | { kind: 'replace'; file: File; previewUrl: string }
  | { kind: 'remove' };

const KEEP: StagedLogo = { kind: 'keep' };

interface FormValues {
  appName: string;
  showVersion: boolean;
  logo: StagedLogo;
  /**
   * The two numbers are held as TYPED TEXT, not as numbers. A `number` state
   * has no way to represent "the field is momentarily empty because someone is
   * retyping it", so clearing 720 to type 24 would snap the box to 0 — a value
   * the admin never typed and which is out of range besides.
   */
  sessionTtlHours: string;
  passwordMinLength: string;
  require2fa: boolean;
  offlinePages: boolean;
  /**
   * SMTP, held as typed text for the same reason as the two numbers above. The
   * password is the odd one: it starts empty on EVERY load, because the server
   * never sends one back, so empty means "keep what is stored" rather than
   * "there is none". The field's helper says so, and `save` below turns it into
   * a wire decision — omit the key, or send an empty string to clear it.
   */
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  smtpSecure: boolean;
  /** Staged clear of a configured transport, like the logo's `remove`. */
  smtpRemove: boolean;
  /**
   * The configured From addresses beyond the SMTP one. The SMTP From
   * address is the implicit first sender and is not a row here — it cannot
   * be removed.
   */
  senders: EmailSender[];
  /** `email.maxAttachmentBytes` as typed MB text, for the same reason as the
   * numbers above. */
  attachmentMb: string;
  /** `system.publicOrigin` as typed; empty = not set. */
  publicOrigin: string;
  /** The sender's postal address every marketing mail carries (`email.postalAddress`); empty = not set. */
  postalAddress: string;
  /** "Replies to marketing mail go to" (`email.marketingReplyTo`); empty = not set. */
  marketingReplyTo: string;
}

/** The registry's cap on `email.postalAddress`. */
const POSTAL_ADDRESS_MAX = 300;
/** `REPLY_TO` in apps/server/src/email/send.ts, mirrored: one plain address. */
const REPLY_TO_SHAPE = /^[^\s@,;:<>"()[\]\\]+@[^\s@,;:<>"()[\]\\]+\.[^\s@,;:<>"()[\]\\]+$/;

/** A sender's address as the server compares it (`bareAddress`): the part in angle brackets, trimmed, in lower case. */
function bareOf(value: string): string {
  const angled = /<([^>]+)>/.exec(value);
  return (angled?.[1] ?? value).trim().toLowerCase();
}

const MB = 1024 * 1024;
/** The registry's own bounds on `email.maxAttachmentBytes`, in MB. */
const ATTACHMENT_MB_MIN = 0.25;
const ATTACHMENT_MB_MAX = 50;

function toMb(bytes: number): string {
  return String(Math.round((bytes / MB) * 100) / 100);
}

/** Parsed and bounded, or null for a draft that is not a usable number. */
function boundedMb(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '' || !/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= ATTACHMENT_MB_MIN && value <= ATTACHMENT_MB_MAX ? value : null;
}

/** Submission port for a cleartext relay — what a first-time form should suggest. */
const SMTP_DEFAULT_PORT = '587';

/**
 * `normalizePublicOrigin` in apps/server/src/security/public-origin.ts,
 * mirrored: an http(s) origin and nothing more, written the way `URL` writes
 * it, or null. The route re-checks; this puts the refusal under the field.
 */
const LINK_ORIGIN_SHAPE = /^https?:\/\/[^\s/?#@\\]+\/?$/i;
const LINK_ORIGIN_LABEL = /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/;
const LINK_ORIGIN_MAX_LENGTH = 255;

function linkOriginOf(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed.length > LINK_ORIGIN_MAX_LENGTH || !LINK_ORIGIN_SHAPE.test(trimmed)) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  const host = url.hostname.endsWith('.') ? url.hostname.slice(0, -1) : url.hostname;
  if (!host.startsWith('[') && !host.split('.').every((label) => LINK_ORIGIN_LABEL.test(label))) return null;
  return url.origin.length <= LINK_ORIGIN_MAX_LENGTH ? url.origin : null;
}

function toValues(
  data: WorkspaceSettingsData,
  security: SecuritySettings,
  email: EmailSettings,
  marketing: MarketingSettings,
): FormValues {
  return {
    appName: data.branding.appName,
    showVersion: data.branding.showVersion,
    logo: KEEP,
    sessionTtlHours: String(security.sessionTtlHours),
    passwordMinLength: String(security.passwordMinLength),
    require2fa: security.require2fa,
    // A server from before the switch says nothing of it, and keeps no page either.
    offlinePages: security.offlinePages ?? false,
    smtpHost: email.host ?? '',
    smtpPort: email.port === null ? SMTP_DEFAULT_PORT : String(email.port),
    smtpUser: email.user ?? '',
    smtpPass: '',
    smtpFrom: email.from ?? '',
    smtpSecure: email.secure ?? false,
    smtpRemove: false,
    senders: email.senders.map((sender) => ({ ...sender })),
    attachmentMb: toMb(email.maxAttachmentBytes),
    publicOrigin: email.publicOrigin ?? '',
    postalAddress: marketing.postalAddress ?? '',
    marketingReplyTo: marketing.replyTo ?? '',
  };
}

// Client-side mirrors of `settingsSecurityPutBody` in the route's schema.ts —
// same reason the logo cap is mirrored above: a 422 after a save that also
// carried other edits is a worse way to learn a number is out of range.
const SESSION_TTL_MIN = 1;
/** 8760 hours = a year; the registry's own ceiling. */
const SESSION_TTL_MAX = 8760;
const PASSWORD_MIN_FLOOR = 8;
const PASSWORD_MIN_CEILING = 128;
const SMTP_PORT_MIN = 1;
const SMTP_PORT_MAX = 65535;
/**
 * `assertSmtpHostAllowed` in apps/server/src/email/config.ts, mirrored: a bare
 * hostname or IP, optionally bracketed for IPv6. It exists because SMTP is
 * line-oriented — a scheme, a credential or a newline pasted into this box is
 * an injection primitive, not a typo — and mirroring it puts the refusal under
 * the field rather than on a save that also carried other sections.
 */
const SMTP_HOST_RE = /^\[?[A-Za-z0-9.:_-]+]?$/;
const SMTP_HOST_MAX = 255;
/** RFC 5321's addressable-path cap, the same bound the route applies to a sender. */
const SMTP_FROM_MAX_LENGTH = 320;

/**
 * The typed text as an in-range integer, or null when it is not one.
 *
 * Parsed with a digit test rather than `Number()`, which answers 0 for the
 * empty string and happily accepts `1e3`, ` 24 ` and `24.5` — none of which is
 * a thing a person means to have typed into an hours box.
 */
function boundedInt(raw: string, min: number, max: number): number | null {
  if (!/^[0-9]+$/.test(raw.trim())) return null;
  const value = Number(raw.trim());
  return value >= min && value <= max ? value : null;
}

/** Client-side mirror of the route's cap — a 1 MiB refusal after a 4 MB upload is rude. */
const LOGO_MAX_BYTES = 1024 * 1024;
const LOGO_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'];
const LOGO_ACCEPT = LOGO_MIMES.join(',');

/**
 * The logo row: a drop target that doubles as the preview and the file picker,
 * with replace/remove beside it. Purely a controlled input — it stages, the
 * form saves.
 *
 * The tile is the drop zone rather than a separate dashed panel because it is
 * already the shape of the result: the same square the rail reserves, showing
 * what the rail will show.
 */
function LogoField({
  current,
  staged,
  onStage,
  disabled,
}: {
  /** The saved logo URL, or null for the built-in mark. */
  current: string | null;
  staged: StagedLogo;
  onStage: (next: StagedLogo) => void;
  disabled: boolean;
}): ReactNode {
  const toasts = useAppToasts();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  // What the tile shows: the staged file, or the saved logo, or nothing.
  const preview =
    staged.kind === 'replace' ? staged.previewUrl : staged.kind === 'remove' ? null : current;

  function pick(file: File | undefined): void {
    if (file === undefined) return;
    // Both checks mirror the route's, so a bad file is refused where it was
    // chosen rather than at the end of a save that also carried other edits.
    if (!LOGO_MIMES.includes(file.type)) {
      toasts.push({
        variant: 'error',
        title: t(
          'studio:settingsHub.identity.logo.badType',
          'Choose a PNG, JPEG, WebP, GIF or SVG image.',
        ),
      });
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      toasts.push({
        variant: 'error',
        title: t('studio:settingsHub.identity.logo.tooLarge', 'That image is larger than 1 MB.'),
      });
      return;
    }
    onStage({ kind: 'replace', file, previewUrl: URL.createObjectURL(file) });
  }

  return (
    <FormField label={t('studio:settingsHub.identity.logo.label', 'Logo')}>
      {/* The WHOLE row is the target — a 44px tile is a small thing to aim a
          dragged file at, and a drop that lands 10px outside it navigates the
          browser to the image instead. Not a `<button>`: it contains two, and
          nesting them is invalid; the buttons inside are the keyboard path,
          and the click handler skips clicks that came from one of them. */}
      <div
        data-part="branding-logo-dropzone"
        data-dragging={dragging ? '' : undefined}
        onClick={(event) => {
          if (disabled) return;
          if ((event.target as HTMLElement).closest('button') === null) inputRef.current?.click();
        }}
        onDragOver={(event) => {
          // Without preventDefault the browser navigates to the dropped file.
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          // Only when the pointer leaves the ROW: dragging across the tile or a
          // button fires dragleave on the child and would flicker the state off.
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!disabled) pick(event.dataTransfer.files[0]);
        }}
        className={
          'flex cursor-pointer items-center gap-3.5 rounded-lg border border-dashed ' +
          'border-border-strong bg-surface-2 p-3.5 transition-colors duration-150 ' +
          'hover:border-fg-subtle data-[dragging]:border-accent data-[dragging]:bg-accent-soft'
        }
      >
        {/* The same square the rail reserves, so the preview is the result. */}
        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-border bg-surface">
          {preview === null ? (
            <UploadCloud className="size-5 text-fg-subtle" aria-hidden="true" />
          ) : (
            /* Decorative: the field's own "Logo" label names it, and the
               controls beside it say what can be done with it. */
            <img src={preview} alt="" className="size-9 object-contain" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="text-body-sm font-semibold text-fg">
            {t('studio:settingsHub.identity.logo.drop', 'Drop an image here')}
          </div>
          <p className="mt-0.5 truncate text-caption text-fg-subtle">
            {staged.kind === 'replace'
              ? staged.file.name
              : t(
                  'studio:settingsHub.identity.logo.helper',
                  'PNG, JPEG, WebP, GIF or SVG, up to 1 MB. Replaces the built-in mark everywhere.',
                )}
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={LOGO_ACCEPT}
          className="hidden"
          data-testid="branding-logo-input"
          onChange={(event) => {
            pick(event.target.files?.[0]);
            // Reset so re-picking the SAME file after a failure still fires.
            event.target.value = '';
          }}
        />

        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          {preview === null
            ? t('studio:settingsHub.identity.logo.upload', 'Upload logo')
            : t('studio:settingsHub.identity.logo.replace', 'Replace logo')}
        </Button>

        {staged.kind === 'keep' ? (
          current === null ? null : (
            <Button
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => onStage({ kind: 'remove' })}
            >
              {t('studio:settingsHub.identity.logo.remove', 'Remove')}
            </Button>
          )
        ) : (
          /* A staged logo cannot be typed back the way a name can, so the one
             way out of it is explicit. */
          <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onStage(KEEP)}>
            {t('studio:settingsHub.identity.logo.undo', 'Undo')}
          </Button>
        )}
      </div>
    </FormField>
  );
}

function WorkspaceForm({
  initial,
  initialSecurity,
  initialEmail,
  initialMarketing,
}: {
  initial: WorkspaceSettingsData;
  initialSecurity: SecuritySettings;
  initialEmail: EmailSettings;
  initialMarketing: MarketingSettings;
}): ReactNode {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toasts = useAppToasts();
  const [values, setValues] = useState<FormValues>(() =>
    toValues(initial, initialSecurity, initialEmail, initialMarketing),
  );
  const [reviewOpen, setReviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  // Mail goes out through a sign-in: the password fields stay hidden until someone chooses a password instead.
  const [usePassword, setUsePassword] = useState(false);
  const signedIn = (initialEmail.signIn ?? null) !== null && !usePassword;

  const before = toValues(initial, initialSecurity, initialEmail, initialMarketing);
  // The senders' keys and DNS move without the draft: read live, not from the form's snapshot.
  const marketing = useQuery({ ...marketingQuery(), initialData: initialMarketing }).data;

  // `/studio/settings#email` — where the email manager's "Email settings" and
  // "Manage senders" items land: scroll the SMTP card into view. Any other id
  // on the page works the same (the send dialog's fix links open
  // `#marketing-postal-address`, `#senders`, `#email-link-origin`, `#bounces`),
  // and a field it names takes the focus.
  const hash = useLocation({ select: (location) => location.hash });
  useEffect(() => {
    const id = hash.replace(/^#/, '');
    if (id === '') return;
    const target = document.getElementById(id);
    if (target === null) return;
    target.scrollIntoView({ block: id === 'email' ? 'start' : 'center' });
    const field = target instanceof HTMLInputElement ? target : id === 'email' ? null : target.querySelector('input');
    field?.focus({ preventScroll: true });
  }, [hash]);

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]): void {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  /** Staging owns the object URL: every transition out of `replace` frees it. */
  function stageLogo(next: StagedLogo): void {
    setValues((prev) => {
      if (prev.logo.kind === 'replace') URL.revokeObjectURL(prev.logo.previewUrl);
      return { ...prev, logo: next };
    });
  }
  // Leaving the page mid-edit frees it too — the form is remounted by key on
  // every server change, so this runs more often than an unmount suggests.
  useEffect(() => {
    return () => {
      if (values.logo.kind === 'replace') URL.revokeObjectURL(values.logo.previewUrl);
    };
  }, [values.logo]);

  const nameDirty = values.appName.trim() !== before.appName;
  const versionDirty = values.showVersion !== before.showVersion;
  const logoDirty = values.logo.kind !== 'keep';

  const sessionTtl = boundedInt(values.sessionTtlHours, SESSION_TTL_MIN, SESSION_TTL_MAX);
  const passwordMin = boundedInt(
    values.passwordMinLength,
    PASSWORD_MIN_FLOOR,
    PASSWORD_MIN_CEILING,
  );
  // Compared as the typed text, so a draft that does not parse still counts as
  // an edit — otherwise an emptied box would read as pristine and the Save
  // button would go quiet instead of telling the admin the field is wrong.
  const ttlDirty = values.sessionTtlHours !== before.sessionTtlHours;
  const passwordMinDirty = values.passwordMinLength !== before.passwordMinLength;
  const require2faDirty = values.require2fa !== before.require2fa;
  const offlineDirty = values.offlinePages !== before.offlinePages;
  const securityDirty = ttlDirty || passwordMinDirty || require2faDirty || offlineDirty;

  // --- smtp ------------------------------------------------------------------
  const smtpHost = values.smtpHost.trim();
  const smtpUser = values.smtpUser.trim();
  const smtpFrom = values.smtpFrom.trim();
  const smtpPort = boundedInt(values.smtpPort, SMTP_PORT_MIN, SMTP_PORT_MAX);
  /**
   * Whether this card describes a relay at all. An unconfigured workspace opens
   * with every box empty and a suggested port, and must stay pristine and
   * error-free until someone types into it — a settings screen that greets a
   * first-time admin with three red fields is telling them they broke
   * something.
   */
  const smtpFilled = smtpHost !== '' || smtpFrom !== '' || smtpUser !== '' || values.smtpPass !== '';
  const smtpInUse = !values.smtpRemove && (initialEmail.configured || smtpFilled);
  const smtpDirty =
    values.smtpRemove ||
    (smtpInUse &&
      (values.smtpHost !== before.smtpHost ||
        values.smtpPort !== before.smtpPort ||
        values.smtpUser !== before.smtpUser ||
        values.smtpPass !== '' ||
        values.smtpFrom !== before.smtpFrom ||
        values.smtpSecure !== before.smtpSecure));
  const smtpHostInvalid =
    smtpInUse && (smtpHost.length === 0 || smtpHost.length > SMTP_HOST_MAX || !SMTP_HOST_RE.test(smtpHost));
  const smtpFromInvalid = smtpInUse && !smtpFrom.includes('@');
  // The server refuses a username with no password (`buildSmtpValue`), and on a
  // workspace with nothing stored an empty box cannot mean "keep the stored
  // one". Where a password IS stored, only the server knows, so that case is
  // left to its 422 rather than guessed at here.
  const smtpPassMissing = smtpInUse && smtpUser !== '' && values.smtpPass === '' && !initialEmail.configured;

  // --- senders + attachment cap -----------------------------------
  const sendersNormalized = values.senders.map((sender) => ({
    name: sender.name.trim(),
    address: sender.address.trim(),
  }));
  const sendersDirty = JSON.stringify(sendersNormalized) !== JSON.stringify(before.senders);
  const sendersInvalid = sendersNormalized.some(
    (sender) => !sender.address.includes('@') || sender.address.length > SMTP_FROM_MAX_LENGTH,
  );
  const attachmentMb = boundedMb(values.attachmentMb);
  const capDirty = values.attachmentMb !== before.attachmentMb;

  // --- the address in email links (system.publicOrigin) -----------------------
  // Compared NORMALIZED, so retyping the stored value with a capital or a
  // trailing slash is not an edit. Empty is a real value: it clears the setting.
  const linkOriginText = values.publicOrigin.trim();
  const linkOrigin = linkOriginText === '' ? null : linkOriginOf(linkOriginText);
  const linkOriginInvalid = linkOriginText !== '' && linkOrigin === null;
  // Set by the server's operator: shown read-only, never sent.
  const originLocked = isLocked(initialEmail.locks?.publicOrigin);
  // On a trial the operator's relay sends all mail: its panel stands where the mail server fields are.
  const trialRelay = initialEmail.relay != null && initialEmail.relay.kind !== 'operator' ? initialEmail.relay : null;
  // Elsewhere, the operator's mail server while the installation has none of its own: its panel stands above the fields.
  const operatorRelay = initialEmail.relay?.kind === 'operator' ? initialEmail.relay : null;
  const relayPanel = trialRelay ?? operatorRelay;
  const linkOriginDirty = !originLocked && (linkOrigin ?? linkOriginText) !== before.publicOrigin;

  // --- marketing mail: the postal address and the reply address --------------
  const postalText = values.postalAddress.trim();
  const postalDirty = postalText !== before.postalAddress;
  const postalInvalid = postalText.length > POSTAL_ADDRESS_MAX;
  const replyText = values.marketingReplyTo.trim();
  const replyDirty = replyText.toLowerCase() !== before.marketingReplyTo.toLowerCase();
  const replyInvalid = replyText !== '' && (replyText.length > 254 || !REPLY_TO_SHAPE.test(replyText));

  // --- marketing mail: the block under each saved sender ----------------------
  // A sender as the server saved it: a row being typed into, or one not yet
  // saved, has no block until it is (its DNS and key are about the saved one).
  const implicitSender = marketing.senders.find((sender) => sender.implicit) ?? null;
  const savedSender = (address: string): MarketingSender | null => marketing.senders.find((sender) => !sender.implicit && sender.address === bareOf(address)) ?? null;
  const shown: MarketingSender[] = [
    ...(implicitSender !== null && smtpFrom !== '' && implicitSender.address === bareOf(smtpFrom) ? [implicitSender] : []),
    ...values.senders.flatMap((sender) => {
      const saved = savedSender(sender.address);
      return saved === null ? [] : [saved];
    }),
  ];
  // The postal address and the reply address are one each per install: they
  // show in one block, the first sender's at the business's own domain.
  const hostAddress = (shown.find((sender) => !sender.freeMail) ?? shown[0])?.address ?? null;
  const marketingBlockFor = (sender: MarketingSender | null): ReactNode =>
    sender === null ? null : (
      <SenderMarketingBlock
        sender={sender}
        host={sender.address === hostAddress}
        postal={{
          value: values.postalAddress,
          error: postalInvalid ? t('studio:marketingMail.postal.error', 'At most 300 characters.') : null,
          onChange: (value) => set('postalAddress', value),
        }}
        replyTo={{
          value: values.marketingReplyTo,
          error: replyInvalid ? t('studio:marketingMail.replyTo.error', 'Enter one e-mail address, such as hello@example.com.') : null,
          onChange: (value) => set('marketingReplyTo', value),
        }}
      />
    );

  const dirty =
    nameDirty ||
    versionDirty ||
    logoDirty ||
    securityDirty ||
    smtpDirty ||
    sendersDirty ||
    capDirty ||
    linkOriginDirty ||
    postalDirty ||
    replyDirty;

  const appNameInvalid = values.appName.trim().length === 0 || values.appName.trim().length > 60;
  const invalid =
    appNameInvalid ||
    sessionTtl === null ||
    passwordMin === null ||
    smtpHostInvalid ||
    smtpFromInvalid ||
    smtpPassMissing ||
    (smtpInUse && smtpPort === null) ||
    sendersInvalid ||
    attachmentMb === null ||
    linkOriginInvalid ||
    postalInvalid ||
    replyInvalid;

  // Review-then-confirm: the modal lists exactly what changes.
  const change = (beforeValue: string, afterValue: string): string =>
    t('studio:settingsHub.review.change', '{before} → {after}', {
      before: beforeValue,
      after: afterValue,
    });
  const onOff = (on: boolean): string =>
    on ? t('studio:settingsHub.review.shown', 'Shown') : t('studio:settingsHub.review.hidden', 'Hidden');
  // Shown/Hidden reads wrong for a policy switch — the version chip is or is
  // not on screen, a 2FA requirement is or is not in force.
  const onOffState = (on: boolean): string =>
    on ? t('studio:settingsHub.review.on', 'On') : t('studio:settingsHub.review.off', 'Off');
  const changes: KeyValueItem[] = [];
  if (nameDirty) {
    changes.push({
      label: t('studio:settingsHub.identity.appName.label', 'Application name'),
      value: change(before.appName, values.appName.trim()),
    });
  }
  if (versionDirty) {
    changes.push({
      label: t('studio:settingsHub.identity.showVersion.label', 'Version in the sidebar'),
      value: change(onOff(before.showVersion), onOff(values.showVersion)),
    });
  }
  if (values.logo.kind === 'replace') {
    changes.push({
      label: t('studio:settingsHub.identity.logo.label', 'Logo'),
      // The file's own name is the only honest "after" for bytes.
      value: values.logo.file.name,
    });
  } else if (values.logo.kind === 'remove') {
    changes.push({
      label: t('studio:settingsHub.identity.logo.label', 'Logo'),
      value: t('studio:settingsHub.identity.logo.remove', 'Remove'),
    });
  }
  if (require2faDirty) {
    changes.push({
      label: t('studio:settingsHub.security.require2fa.label', 'Require two-factor auth'),
      value: change(onOffState(before.require2fa), onOffState(values.require2fa)),
    });
  }
  if (ttlDirty) {
    changes.push({
      label: t('studio:settingsHub.security.sessionTtl.label', 'Session lifetime (hours)'),
      value: change(before.sessionTtlHours, values.sessionTtlHours.trim()),
    });
  }
  if (passwordMinDirty) {
    changes.push({
      label: t('studio:settingsHub.security.passwordMin.label', 'Minimum password length'),
      value: change(before.passwordMinLength, values.passwordMinLength.trim()),
    });
  }
  if (offlineDirty) {
    changes.push({
      label: t('studio:settingsHub.security.offline.label', 'Pages that open without a signal'),
      value: change(onOffState(before.offlinePages), onOffState(values.offlinePages)),
    });
  }
  if (values.smtpRemove) {
    changes.push({
      label: t('studio:settingsHub.email.heading', 'Email (SMTP)'),
      value: t('studio:settingsHub.email.review.removed', 'Removed'),
    });
  } else if (smtpDirty) {
    // One row per changed field, like every other section — except the
    // password, which has no before and whose after must never be shown.
    if (values.smtpHost !== before.smtpHost) {
      changes.push({
        label: t('studio:settingsHub.email.host.label', 'SMTP host'),
        value: change(before.smtpHost === '' ? '—' : before.smtpHost, smtpHost),
      });
    }
    if (values.smtpPort !== before.smtpPort) {
      changes.push({
        label: t('studio:settingsHub.email.port.label', 'Port'),
        value: change(before.smtpPort, values.smtpPort.trim()),
      });
    }
    if (values.smtpSecure !== before.smtpSecure) {
      changes.push({
        label: t('studio:settingsHub.email.secure.label', 'Implicit TLS'),
        value: change(onOffState(before.smtpSecure), onOffState(values.smtpSecure)),
      });
    }
    if (values.smtpUser !== before.smtpUser) {
      changes.push({
        label: t('studio:settingsHub.email.user.label', 'Username'),
        value: change(before.smtpUser === '' ? '—' : before.smtpUser, smtpUser === '' ? '—' : smtpUser),
      });
    }
    if (values.smtpPass !== '') {
      changes.push({
        label: t('studio:settingsHub.email.pass.label', 'Password'),
        value: t('studio:settingsHub.email.review.password', 'Replaced'),
      });
    }
    if (values.smtpFrom !== before.smtpFrom) {
      changes.push({
        label: t('studio:settingsHub.email.from.label', 'From address'),
        value: change(before.smtpFrom === '' ? '—' : before.smtpFrom, smtpFrom),
      });
    }
  }

  if (sendersDirty) {
    const list = (senders: EmailSender[]): string =>
      senders.length === 0 ? '—' : senders.map((sender) => sender.address).join(', ');
    changes.push({
      label: t('studio:settingsHub.email.senders.review', 'Senders'),
      value: change(list(before.senders), list(sendersNormalized)),
    });
  }
  if (capDirty) {
    changes.push({
      label: t('studio:settingsHub.email.attachmentCap.label', 'Attachment limit (MB)'),
      value: change(before.attachmentMb, values.attachmentMb.trim()),
    });
  }
  if (linkOriginDirty) {
    changes.push({
      label: t('studio:settingsHub.email.linkOrigin.label', 'Address in email links'),
      value: change(before.publicOrigin === '' ? '—' : before.publicOrigin, linkOrigin ?? '—'),
    });
  }
  if (postalDirty) {
    changes.push({
      label: t('studio:marketingMail.postal.label', 'Postal address'),
      value: change(before.postalAddress === '' ? '—' : before.postalAddress, postalText === '' ? '—' : postalText),
    });
  }
  if (replyDirty) {
    changes.push({
      label: t('studio:marketingMail.replyTo.label', 'Replies to marketing mail go to'),
      value: change(before.marketingReplyTo === '' ? '—' : before.marketingReplyTo, replyText === '' ? '—' : replyText),
    });
  }

  function save(): void {
    setSaving(true);
    void (async () => {
      try {
        // Bytes first: the branding PUT re-reads the logo for its reply, so
        // this order makes the reply the one true post-save state. When only
        // the logo changed there is no PUT to make, and the logo route's own
        // reply carries the same three fields.
        const staged = values.logo;
        const afterLogo =
          staged.kind === 'replace'
            ? await uploadBrandingLogo(staged.file)
            : staged.kind === 'remove'
              ? await deleteBrandingLogo()
              : null;
        const data =
          nameDirty || versionDirty
            ? await putWorkspaceBranding({
                appName: values.appName.trim(),
                showVersion: values.showVersion,
              })
            : { branding: afterLogo ?? initial.branding };

        // Last, and only when it changed: the security PUT is a separate
        // section-put, so a failure here must not be able to roll back a logo
        // that is already stored. Ordering it after the branding write keeps
        // the partial-failure story the same one branding already had.
        if (securityDirty && sessionTtl !== null && passwordMin !== null) {
          const security = await putSecuritySettings({
            sessionTtlHours: sessionTtl,
            require2fa: values.require2fa,
            passwordMinLength: passwordMin,
            ...(offlineDirty ? { offlinePages: values.offlinePages } : {}),
          });
          queryClient.setQueryData(SECURITY_SETTINGS_QUERY_KEY, security);
        }

        // Third section-put, same partial-failure story: last, and only when it
        // changed. This one carries a secret, so it is also the only one whose
        // reply cannot be reconstructed from what was sent.
        const emailBody: EmailSettingsPutBody = {};
        if (values.smtpRemove) {
          emailBody.smtp = null;
        } else if (smtpDirty && smtpPort !== null) {
          const next: EmailSettingsInput = {
            host: smtpHost,
            port: smtpPort,
            user: smtpUser,
            from: smtpFrom,
            secure: values.smtpSecure,
            // Typed ⇒ send it. Not typed and no username ⇒ send the empty
            // string, which CLEARS any stored secret: an open relay has no use
            // for one, and a password nobody can see and nothing can send with
            // is not worth keeping encrypted at rest. Not typed WITH a username
            // ⇒ omit the field, which keeps the stored password — the whole
            // reason it is optional on the wire.
            ...(values.smtpPass !== ''
              ? { pass: values.smtpPass }
              : smtpUser === ''
                ? { pass: '' }
                : {}),
          };
          emailBody.smtp = next;
        }
        // The senders and the cap ride the same PUT, each only when it changed
        // (absent = untouched on the wire).
        if (sendersDirty) emailBody.senders = sendersNormalized;
        if (capDirty && attachmentMb !== null) emailBody.maxAttachmentBytes = Math.round(attachmentMb * MB);
        if (linkOriginDirty && !linkOriginInvalid) emailBody.publicOrigin = linkOrigin;
        if (Object.keys(emailBody).length > 0) {
          queryClient.setQueryData(EMAIL_SETTINGS_QUERY_KEY, await putEmailSettings(emailBody));
        }
        // The marketing mail fields: each its own put, only when it changed.
        if (postalDirty && !postalInvalid) {
          const postalAddress = await putPostalAddress(postalText === '' ? null : postalText);
          queryClient.setQueryData<MarketingSettings>(MARKETING_QUERY_KEY, (prev) => (prev === undefined ? prev : { ...prev, postalAddress }));
        }
        if (replyDirty && !replyInvalid) {
          const replyTo = await putMarketingReplyTo(replyText === '' ? null : replyText);
          queryClient.setQueryData<MarketingSettings>(MARKETING_QUERY_KEY, (prev) => (prev === undefined ? prev : { ...prev, replyTo }));
        }
        // A sender added or removed changes the marketing blocks under them.
        if (sendersDirty || smtpDirty || linkOriginDirty) void queryClient.invalidateQueries({ queryKey: MARKETING_QUERY_KEY });

        queryClient.setQueryData(WORKSPACE_SETTINGS_QUERY_KEY, data);
        // The rail reads the branding query, not this one — without this the
        // wordmark keeps the old name until the next reload.
        queryClient.setQueryData<BrandingData>(BRANDING_QUERY_KEY, (prev) =>
          prev === undefined ? prev : { ...prev, ...data.branding },
        );
        toasts.push({
          variant: 'success',
          title: t('studio:settingsHub.saved', 'Server settings updated'),
        });
        setReviewOpen(false);
      } catch {
        toasts.push({
          variant: 'error',
          title: t('studio:settingsHub.saveFailed', 'Could not save the server settings. Try again.'),
        });
      } finally {
        setSaving(false);
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        {/* `justify-start`: CardHeader's own `justify-between` is for a header
            with a trailing control, and this one has none — left to itself it
            throws the heading to the far edge, away from its icon. */}
        <CardHeader className="flex items-center justify-start gap-3">
          <IconTile tone="accent" size="md" icon={<Building2 />} />
          <h3 className="text-section text-fg">
            {t('studio:settingsHub.identity.heading', 'Server identity')}
          </h3>
        </CardHeader>
        <CardBody>
          <FormField
            label={t('studio:settingsHub.identity.appName.label', 'Application name')}
            helper={t(
              'studio:settingsHub.identity.appName.helper',
              'Shown in the sidebar, browser title, and emails.',
            )}
            {...(appNameInvalid
              ? { error: t('studio:settingsHub.identity.appName.error', 'Enter a name of at most 60 characters.') }
              : {})}
          >
            <Input value={values.appName} onChange={(event) => set('appName', event.target.value)} />
          </FormField>

          <div className="mt-4">
            <LogoField
              current={initial.branding.logoUrl}
              staged={values.logo}
              onStage={stageLogo}
              disabled={saving}
            />
          </div>

          <div className="mt-4 flex items-center gap-3 border-t border-border pt-4">
            <div className="min-w-0 flex-1">
              <div className="text-body-sm font-bold text-fg">
                {t('studio:settingsHub.identity.showVersion.label', 'Version in the sidebar')}
              </div>
              <p className="mt-0.5 text-caption text-fg-subtle">
                {t(
                  'studio:settingsHub.identity.showVersion.helper',
                  'The build number beside the logo. Off hides which version you run.',
                )}
              </p>
            </div>
            <Switch
              checked={values.showVersion}
              onCheckedChange={(checked) => set('showVersion', checked)}
              aria-label={t('studio:settingsHub.identity.showVersion.label', 'Version in the sidebar')}
            />
          </div>
        </CardBody>
      </Card>

      {/* A second card, not a second form: `PUT /settings/security` is its own
          section-put but it is the SAME admin doing the same sitting, so it
          rides the one Save button and the one review modal above. Two save
          buttons on one screen is how half a settings change gets shipped. */}
      <Card>
        <CardHeader className="flex items-center justify-start gap-3">
          <IconTile tone="accent" size="md" icon={<ShieldCheck />} />
          <h3 className="text-section text-fg">
            {t('studio:settingsHub.security.heading', 'Security')}
          </h3>
        </CardHeader>
        <CardBody>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-body-sm font-bold text-fg">
                {t('studio:settingsHub.security.require2fa.label', 'Require two-factor auth')}
              </div>
              {/* `require2fa.desc` — "Every member must enable 2FA to sign in." —
                  is deliberately NOT rendered. It is false: the flag is advisory,
                  and the note below says so. Showing both put two contradicting
                  sentences three lines apart, which is worse than showing
                  neither. The key stays in the bundles (removing it costs 8
                  locales for nothing) and is simply unused here; the boundary
                  note carries the explanation instead. */}
            </div>
            <Switch
              checked={values.require2fa}
              onCheckedChange={(checked) => set('require2fa', checked)}
              aria-label={t(
                'studio:settingsHub.security.require2fa.label',
                'Require two-factor auth',
              )}
            />
          </div>

          {/* The setting's name overpromises and the line above it repeats the
              promise, so the boundary is stated where the switch is thrown
              rather than left in the registry docblock
              (packages/meta/src/schema/settings-registry.ts, `auth.require2fa`):
              the flag hardens ENROLMENT, not access. */}
          <div className="mt-3 flex items-start gap-2 rounded-md border border-border bg-surface-2 p-3">
            <TriangleAlert aria-hidden className="mt-px size-4 shrink-0 text-warn" />
            <p className="text-caption text-fg-muted">
              {t(
                'studio:settingsHub.security.require2fa.note',
                'Advisory, not a barrier: members without 2FA are sent to set it up and can no longer turn it off, but their sign-in is never blocked, and API keys are unaffected.',
              )}
            </p>
          </div>

          <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
            <FormField
              label={t('studio:settingsHub.security.sessionTtl.label', 'Session lifetime (hours)')}
              {...(sessionTtl === null
                ? {
                    error: t(
                      'studio:settingsHub.security.sessionTtl.error',
                      'Between {min, number} and {max, number} hours.',
                      { min: SESSION_TTL_MIN, max: SESSION_TTL_MAX },
                    ),
                  }
                : {})}
            >
              {/* `inputMode`, not `type="number"`: a number input silently
                  swallows a scroll wheel over a focused field, and its spinner
                  is a poor way to reach 8760. */}
              <Input
                inputMode="numeric"
                value={values.sessionTtlHours}
                onChange={(event) => set('sessionTtlHours', event.target.value)}
              />
            </FormField>

            <FormField
              label={t('studio:settingsHub.security.passwordMin.label', 'Minimum password length')}
              {...(passwordMin === null
                ? {
                    error: t(
                      'studio:settingsHub.security.passwordMin.error',
                      'Between {min, number} and {max, number} characters.',
                      { min: PASSWORD_MIN_FLOOR, max: PASSWORD_MIN_CEILING },
                    ),
                  }
                : {})}
            >
              <Input
                inputMode="numeric"
                value={values.passwordMinLength}
                onChange={(event) => set('passwordMinLength', event.target.value)}
              />
            </FormField>
          </div>

          {initialSecurity.offlinePages === undefined ? null : (
            <div className="mt-4 flex items-center gap-3 border-t border-border pt-4">
              <div className="min-w-0 flex-1">
                <div className="text-body-sm font-bold text-fg">
                  {t('studio:settingsHub.security.offline.label', 'Pages that open without a signal')}
                </div>
                <p className="mt-0.5 text-caption text-fg-muted">
                  {t(
                    'studio:settingsHub.security.offline.note',
                    'Some apps and add-ons keep a person’s own list on their phone for up to 36 hours, so it opens where there is no signal. Ask everyone who uses them to lock their phone’s screen. Switched off, each phone deletes what it kept the next time it is online; what still waits to be sent stays.',
                  )}
                </p>
              </div>
              <Switch
                checked={values.offlinePages}
                onCheckedChange={(checked) => set('offlinePages', checked)}
                aria-label={t('studio:settingsHub.security.offline.label', 'Pages that open without a signal')}
              />
            </div>
          )}
        </CardBody>
      </Card>

      {/* A third card of the same form, for the same reason as Security: one
          admin, one sitting, one Save. It is here at all because the transport
          that gates password reset, user invites and scheduled reports had no
          surface anywhere in the product — `PUT /api/v1/settings/email` by hand
          or a config-bundle import were the only ways to set it. */}
      <Card id="email">
        <CardHeader className="flex items-center justify-start gap-3">
          <IconTile tone="accent" size="md" icon={<Mail />} />
          <h3 className="text-section text-fg">
            {t('studio:settingsHub.email.heading', 'Email (SMTP)')}
          </h3>
        </CardHeader>
        <CardBody>
          {relayPanel !== null ? (
            // A trial: the operator's mail service in place of the mail server fields, nothing to change. The operator's
            // mail server standing in for the installation's own: above the fields, which replace it once saved.
            <Suspense fallback={null}>
              <TrialEmailPanelLazy relay={relayPanel} />
            </Suspense>
          ) : null}
          {trialRelay === null && initialEmail.locks?.smtp?.allowed !== false && !values.smtpRemove && !usePassword ? (
            <>
              <EmailSignInReturn />
              <EmailSignIn
                signIn={initialEmail.signIn ?? null}
                apps={initialEmail.signInApps ?? []}
                hint={initialEmail.user}
                microsoft365={signsInToMicrosoft365WithPassword(initialEmail.host, initialEmail.user)}
                onSignedIn={() => void queryClient.invalidateQueries({ queryKey: EMAIL_SETTINGS_QUERY_KEY })}
                onOpenMailboxes={() => void navigate({ to: '/settings/mailboxes' })}
              />
            </>
          ) : null}
          {signedIn ? (
            <p className="mb-4 text-caption text-fg-muted">
              <Button
                variant="link"
                size="sm"
                onClick={() => {
                  // A password instead: the fields start empty, and a save replaces the sign-in.
                  setUsePassword(true);
                  setValues((current) => ({ ...current, smtpHost: '', smtpPort: '587', smtpUser: '', smtpPass: '', smtpSecure: false }));
                }}
              >
                {t('studio:settingsHub.email.signIn.usePassword', 'Use a mail server and password instead')}
              </Button>
            </p>
          ) : null}
          {trialRelay !== null || operatorRelay !== null || initialEmail.configured ? null : (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-border bg-surface-2 p-3">
              <TriangleAlert aria-hidden className="mt-px size-4 shrink-0 text-warn" />
              <p className="text-caption text-fg-muted">
                {t(
                  'studio:settingsHub.email.unconfigured',
                  'No mail server is set, so Adminium cannot send password resets, user invites or scheduled reports.',
                )}
              </p>
            </div>
          )}

          {/* Staged removal, like the logo's: nothing is cleared until Save, and
              the review modal names it. */}
          {trialRelay !== null || signedIn ? null : (
          <fieldset disabled={values.smtpRemove} className="contents">
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <FormField
                label={t('studio:settingsHub.email.host.label', 'SMTP host')}
                {...(smtpHostInvalid
                  ? {
                      error: t(
                        'studio:settingsHub.email.host.error',
                        'A bare hostname or IP address — no scheme, port or credentials.',
                      ),
                    }
                  : {})}
              >
                <Input
                  value={values.smtpHost}
                  autoComplete="off"
                  onChange={(event) => set('smtpHost', event.target.value)}
                />
              </FormField>

              <FormField
                label={t('studio:settingsHub.email.port.label', 'Port')}
                {...(smtpInUse && smtpPort === null
                  ? {
                      error: t(
                        'studio:settingsHub.email.port.error',
                        'Between {min, number} and {max, number}.',
                        { min: SMTP_PORT_MIN, max: SMTP_PORT_MAX },
                      ),
                    }
                  : {})}
              >
                <Input
                  inputMode="numeric"
                  value={values.smtpPort}
                  onChange={(event) => set('smtpPort', event.target.value)}
                />
              </FormField>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <FormField
                label={t('studio:settingsHub.email.user.label', 'Username')}
                helper={t(
                  'studio:settingsHub.email.user.helper',
                  'Leave empty for a relay that does not authenticate.',
                )}
              >
                <Input
                  value={values.smtpUser}
                  autoComplete="off"
                  onChange={(event) => set('smtpUser', event.target.value)}
                />
              </FormField>

              <FormField
                label={t('studio:settingsHub.email.pass.label', 'Password')}
                helper={t(
                  'studio:settingsHub.email.pass.helper',
                  'Stored encrypted and never shown again. Leave blank to keep the current one.',
                )}
                {...(smtpPassMissing
                  ? {
                      error: t(
                        'studio:settingsHub.email.pass.error',
                        'This username needs a password.',
                      ),
                    }
                  : {})}
              >
                {/* `new-password`, not `current-password`: this is not the
                    admin's own credential, and a manager offering to fill it
                    would put someone else's saved password on the wire. */}
                <Input
                  type="password"
                  value={values.smtpPass}
                  autoComplete="new-password"
                  spellCheck={false}
                  onChange={(event) => set('smtpPass', event.target.value)}
                />
              </FormField>
            </div>

            <div className="mt-4">
              <FormField
                label={t('studio:settingsHub.email.from.label', 'From address')}
                helper={t(
                  'studio:settingsHub.email.from.helper',
                  'A bare address, or a display name in front of one.',
                )}
                {...(smtpFromInvalid
                  ? { error: t('studio:settingsHub.email.from.error', 'Enter an email address.') }
                  : {})}
              >
                <Input
                  value={values.smtpFrom}
                  autoComplete="off"
                  onChange={(event) => set('smtpFrom', event.target.value)}
                />
              </FormField>
            </div>

            <div className="mt-4 flex items-center gap-3 border-t border-border pt-4">
              <div className="min-w-0 flex-1">
                <div className="text-body-sm font-bold text-fg">
                  {t('studio:settingsHub.email.secure.label', 'Implicit TLS')}
                </div>
                <p className="mt-0.5 text-caption text-fg-subtle">
                  {t(
                    'studio:settingsHub.email.secure.helper',
                    'On for port 465. Off starts in cleartext and upgrades with STARTTLS, which is what port 587 expects.',
                  )}
                </p>
              </div>
              <Switch
                checked={values.smtpSecure}
                onCheckedChange={(checked) => set('smtpSecure', checked)}
                aria-label={t('studio:settingsHub.email.secure.label', 'Implicit TLS')}
              />
            </div>
          </fieldset>
          )}

          {trialRelay === null && initialEmail.configured ? (
            <div className="mt-4 flex items-center justify-end border-t border-border pt-4">
              {values.smtpRemove ? (
                <Button variant="ghost" size="sm" onClick={() => set('smtpRemove', false)}>
                  {t('common.undo', 'Undo')}
                </Button>
              ) : (
                <Button
                  variant="destructiveSoft"
                  size="sm"
                  onClick={() => set('smtpRemove', true)}
                >
                  {t('studio:settingsHub.email.remove', 'Remove mail server')}
                </Button>
              )}
            </div>
          ) : null}
          {/* Sending only: mail coming in is read from a mailbox, on a page of its own. */}
          <p data-part="email-mailboxes" className="mt-4 border-t border-border pt-4 text-caption text-fg-muted">
            {t('studio:settingsHub.email.mailboxes', 'This is for sending. Mail coming in is read from a mailbox.')}{' '}
            <Button variant="link" size="sm" onClick={() => void navigate({ to: '/settings/mailboxes' })}>
              {t('studio:settingsHub.email.mailboxesLink', 'Mailboxes')}
            </Button>
          </p>
        </CardBody>
      </Card>

      {/* The senders a document may choose as its From, and the
          attachment cap. Part of the SAME form and the same review
          modal; the manager's Email settings / Manage senders items both land
          on `#email`, which is the SMTP card above. */}
      <Card>
        <CardHeader className="flex items-center justify-start gap-3">
          <IconTile tone="accent" size="md" icon={<Mail />} />
          <h3 className="text-section text-fg">
            {t('studio:settingsHub.email.senders.heading', 'Senders')}
          </h3>
        </CardHeader>
        <CardBody>
          <p className="mb-4 text-caption text-fg-muted">
            {t(
              'studio:settingsHub.email.senders.helper',
              'Addresses an email may be sent from. The SMTP From address is always available.',
            )}
          </p>

          <ul id="senders" className="flex flex-col gap-3" data-part="email-senders">
            {smtpFrom === '' ? null : (
              <li className="overflow-hidden rounded-lg border border-border">
                <div className="flex items-center gap-3 bg-surface-2 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-body-sm text-fg">{smtpFrom}</span>
                  <span className="shrink-0 rounded-full bg-surface-3 px-2 py-0.5 text-caption font-bold text-fg-muted">
                    {t('studio:settingsHub.email.senders.implicit', 'SMTP From address')}
                  </span>
                </div>
                {marketingBlockFor(implicitSender !== null && implicitSender.address === bareOf(smtpFrom) ? implicitSender : null)}
              </li>
            )}
            {values.senders.map((sender, index) => {
              const address = sender.address.trim();
              const invalidAddress = !address.includes('@') || address.length > SMTP_FROM_MAX_LENGTH;
              return (
                // Index keys are correct here: rows are a positional list the
                // admin adds to and removes from, with no identity of their own.
                <li key={index} className="overflow-hidden rounded-lg border border-border">
                  <div className="grid gap-3 p-4 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
                    <FormField label={t('studio:settingsHub.email.senders.name', 'Display name')}>
                      <Input
                        value={sender.name}
                        autoComplete="off"
                        onChange={(event) =>
                          set(
                            'senders',
                            values.senders.map((row, i) => (i === index ? { ...row, name: event.target.value } : row)),
                          )
                        }
                      />
                    </FormField>
                    <FormField
                      label={t('studio:settingsHub.email.senders.address', 'Address')}
                      {...(invalidAddress
                        ? { error: t('studio:settingsHub.email.senders.error', 'Enter an email address.') }
                        : {})}
                    >
                      <Input
                        value={sender.address}
                        autoComplete="off"
                        onChange={(event) =>
                          set(
                            'senders',
                            values.senders.map((row, i) => (i === index ? { ...row, address: event.target.value } : row)),
                          )
                        }
                      />
                    </FormField>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => set('senders', values.senders.filter((_, i) => i !== index))}
                    >
                      {t('studio:settingsHub.email.senders.remove', 'Remove sender')}
                    </Button>
                  </div>
                  {marketingBlockFor(savedSender(sender.address))}
                </li>
              );
            })}
          </ul>

          <div className="mt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => set('senders', [...values.senders, { name: '', address: '' }])}
            >
              {t('studio:settingsHub.email.senders.add', 'Add sender')}
            </Button>
          </div>

          {/* Where links in password-reset and invitation emails point
              (system.publicOrigin). On this card, beside the cap, because it
              shapes the message rather than the relay and saves without one.
              The row pattern is the cap's own. */}
          <div id="email-link-origin" className="mt-4 border-t border-border pt-4 sm:max-w-md">
            {originLocked ? (
              <LinkOriginLocked origin={initialEmail.publicOrigin} />
            ) : (
              <FormField
                label={t('studio:settingsHub.email.linkOrigin.label', 'Address in email links')}
                helper={t(
                  'studio:settingsHub.email.linkOrigin.helper',
                  'Password-reset and invitation links open this address. If it is empty, Adminium fills it in from the next admin who signs in or saves a change, unless they are on localhost.',
                )}
                {...(linkOriginInvalid
                  ? {
                      error: t(
                        'studio:settingsHub.email.linkOrigin.error',
                        'Enter an address such as https://admin.example.com, with no path.',
                      ),
                    }
                  : {})}
              >
                <Input
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  value={values.publicOrigin}
                  onChange={(event) => set('publicOrigin', event.target.value)}
                />
              </FormField>
            )}
          </div>

          <div className="mt-4 border-t border-border pt-4 sm:max-w-xs">
            <FormField
              label={t('studio:settingsHub.email.attachmentCap.label', 'Attachment limit (MB)')}
              helper={t(
                'studio:settingsHub.email.attachmentCap.helper',
                'The most one message may carry in attachments.',
              )}
              {...(attachmentMb === null
                ? {
                    error: t(
                      'studio:settingsHub.email.attachmentCap.error',
                      'Between {min, number} and {max, number} MB.',
                      { min: ATTACHMENT_MB_MIN, max: ATTACHMENT_MB_MAX },
                    ),
                  }
                : {})}
            >
              <Input
                inputMode="decimal"
                value={values.attachmentMb}
                onChange={(event) => set('attachmentMb', event.target.value)}
              />
            </FormField>
          </div>
        </CardBody>
      </Card>

      {/* Where the mail service reports bounces and spam: its own card after
          Senders (comp 5a). Its saves are its own, at the click: a key pasted
          into a form that waits for "Save changes" is a key left in a draft. */}
      <BounceCard />

      <div className="flex items-center justify-end gap-3">
        <Button disabled={!dirty || invalid} onClick={() => setReviewOpen(true)}>
          {t('studio:settingsHub.save', 'Save changes')}
        </Button>
      </div>

      <Modal
        size="sm"
        open={reviewOpen}
        onOpenChange={(open) => {
          if (!saving) setReviewOpen(open);
        }}
      >
        <ModalHeader
          title={t('studio:settingsHub.review.title', 'Save server settings')}
          subtitle={t('studio:settingsHub.review.subtitle', 'Review your changes before saving.')}
          closeLabel={t('studio:settingsHub.review.close', 'Close')}
        />
        <ModalBody>
          <KeyValueList items={changes} />
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" disabled={saving} onClick={() => setReviewOpen(false)}>
            {t('studio:settingsHub.review.cancel', 'Cancel')}
          </Button>
          <Button loading={saving} onClick={save}>
            {t('studio:settingsHub.review.confirm', 'Save changes')}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}

function WorkspaceFormLoader(): ReactNode {
  // One `useSuspenseQueries`, not three `useSuspenseQuery` calls: the second of
  // those does not start until the first has resolved and the component has
  // re-run, which turns independent GETs into a waterfall.
  const [{ data }, { data: security }, { data: email }, { data: marketing }] = useSuspenseQueries({
    queries: [workspaceSettingsQuery(), securitySettingsQuery(), emailSettingsQuery(), marketingQuery()],
  });
  // Remount on server change so a realtime refetch resets the draft — every
  // field the form owns is in the key, or an edit made elsewhere would leave
  // this one showing a stale value it would then save back. The SMTP password
  // is the one field with nothing to put here, and needs nothing: it is write
  // -only, so there is no stale copy of it to show.
  const key = [
    data.branding.appName,
    String(data.branding.showVersion),
    String(security.sessionTtlHours),
    String(security.require2fa),
    String(security.offlinePages ?? ''),
    String(security.passwordMinLength),
    String(email.configured),
    email.host ?? '',
    String(email.port ?? ''),
    email.user ?? '',
    email.from ?? '',
    String(email.secure ?? ''),
    email.signIn?.account ?? '',
    email.signIn?.error ?? '',
    email.senders.map((sender) => `${sender.name}<${sender.address}>`).join(','),
    String(email.maxAttachmentBytes),
    email.publicOrigin ?? '',
    marketing.postalAddress ?? '',
    marketing.replyTo ?? '',
  ].join('|');
  return (
    <WorkspaceForm key={key} initial={data} initialSecurity={security} initialEmail={email} initialMarketing={marketing} />
  );
}

// --- danger zone (admin+) -------------------------------------------------------

function DangerZone(): ReactNode {
  const { data: connections } = useSuspenseQuery(connectionsQuery());
  const [deleting, setDeleting] = useState<ConnectionDto | null>(null);

  return (
    <Card className="border-danger/30">
      {/* Same `justify-start` as the identity header, same reason. */}
      <CardHeader className="flex items-center justify-start gap-3">
        <IconTile tone="danger" size="md" icon={<TriangleAlert />} />
        <div>
          <h3 className="text-section text-fg">
            {t('studio:settingsHub.danger.heading', 'Danger zone')}
          </h3>
          <p className="text-caption text-fg-subtle">
            {t('studio:settingsHub.danger.subtitle', 'Irreversible actions.')}
          </p>
        </div>
      </CardHeader>
      <CardBody className="divide-y divide-border">
        {connections.length === 0 ? (
          <p className="py-2 text-body-sm text-fg-muted">
            {t('studio:settingsHub.danger.empty', 'Nothing to delete — no connections yet.')}
          </p>
        ) : (
          connections.map((connection) => (
            <div key={connection.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-body font-bold text-fg">{connection.name}</div>
                <div className="mt-0.5 text-caption text-fg-subtle">
                  {t(
                    'studio:settingsHub.danger.deleteDesc',
                    'Deletes the connection and its generated pages. Your database is not touched. Cannot be undone.',
                  )}
                </div>
              </div>
              <Button variant="destructiveSoft" size="sm" onClick={() => setDeleting(connection)}>
                {t('studio:settingsHub.danger.deleteCta', 'Delete connection')}
              </Button>
            </div>
          ))
        )}
      </CardBody>
      <DeleteConnectionModal
        connection={deleting}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        onDeleted={() => setDeleting(null)}
      />
    </Card>
  );
}

// --- the public API's two switches (api-keys.manage) --------------------------

/**
 * "Public API": the on/off switch of the public API and of its
 * documentation page.
 *
 * ── OUTSIDE THE SAVE FORM, ON PURPOSE ──────────────────────────────────────
 * Each switch applies on the click, with no Save and no review. The first is
 * the kill switch of the one surface that answers strangers, and a kill
 * switch that waits for a Save is not one. The form's "one Save" rule governs
 * the form; these were never in it.
 *
 * Level 1 — `ADMINIUM_PUBLIC_API_ORIGINS` unset — is a stated fact with its
 * remedy, never a control: its remedy is an env var and a restart.
 */
function PublicApiCard(): ReactNode {
  const queryClient = useQueryClient();
  const toasts = useAppToasts();
  const state = useQuery(publicApiStateQuery());
  const [busy, setBusy] = useState<'enabled' | 'docsEnabled' | null>(null);

  if (state.data === undefined) return null;
  const current = state.data;

  function flip(which: 'enabled' | 'docsEnabled', next: boolean): void {
    setBusy(which);
    void (async () => {
      try {
        const reply = await setPublicApiState({ [which]: next });
        queryClient.setQueryData<PublicApiState>(PUBLIC_API_QUERY_KEY, reply);
      } catch {
        toasts.push({
          variant: 'error',
          title: t('studio:settingsHub.apiCard.failed', 'The switch did not change. Try again.'),
        });
      } finally {
        setBusy(null);
      }
    })();
  }

  const rows = [
    {
      key: 'enabled' as const,
      label: t('studio:settingsHub.apiCard.api.label', 'Public API'),
      helper: t(
        'studio:settingsHub.apiCard.api.helper',
        'Serve the endpoints your keys are scoped to. Off, every key stops working at once; nothing is deleted.',
      ),
      checked: current.enabled,
    },
    {
      key: 'docsEnabled' as const,
      label: t('studio:settingsHub.apiCard.docs.label', 'API documentation page'),
      helper: t(
        'studio:settingsHub.apiCard.docs.helper',
        'A public page at /api-docs listing the endpoints your live keys can call — staff-level ones included — with their paths, methods and column names, to anyone who can reach this server. It shows no data and no keys.',
      ),
      checked: current.docsEnabled,
    },
  ];

  return (
    <Card>
      <CardHeader className="flex items-center justify-start gap-3">
        <IconTile tone="accent" size="md" icon={<Webhook />} />
        <h3 className="text-section text-fg">{t('studio:settingsHub.apiCard.heading', 'Public API')}</h3>
      </CardHeader>
      <CardBody>
        {current.registered ? null : (
          <div className="mb-4">
            <Alert
              tone="info"
              title={t('studio:settingsHub.apiCard.notRegistered.title', 'Not enabled on this server')}
              body={
                <>
                  <p className="mb-2">
                    {t(
                      'studio:settingsHub.apiCard.notRegistered.body',
                      'These switches change nothing until the server is started with what the public API needs.',
                    )}
                  </p>
                  <PublicApiNeeds missing={current.missing ?? ['origins']} />
                </>
              }
            />
          </div>
        )}
        {rows.map((row, i) => (
          <div
            key={row.key}
            className={`flex items-center gap-3${i === 0 ? '' : ' mt-4 border-t border-border pt-4'}`}
          >
            <div className="min-w-0 flex-1">
              <div className="text-body-sm font-bold text-fg">{row.label}</div>
              <p className="mt-0.5 text-caption text-fg-subtle">{row.helper}</p>
            </div>
            <Switch
              checked={row.checked}
              disabled={busy !== null}
              onCheckedChange={(checked) => flip(row.key, checked)}
              aria-label={row.label}
            />
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

// --- cross-links ----------------------------------------------------------------

/**
 * One row of the cross-link card: icon, name + one line of what lives there,
 * and the button that opens it. Rows are siblings under a `divide-y` parent, so
 * the separator is drawn as a top border on every row but the first — which is
 * what keeps the last row from carrying a trailing hairline above the card's
 * own edge, whichever rows the role gates leave out.
 */
function LinkRow({
  icon,
  heading,
  body,
  cta,
  onOpen,
  aside,
}: {
  icon: ReactNode;
  heading: string;
  body: string;
  cta: string;
  onOpen: () => void;
  /** Beside the heading: a count that wants attention, say. */
  aside?: ReactNode;
}): ReactNode {
  return (
    <div className="flex items-center gap-3 px-[var(--card-pad)] py-[calc(var(--card-pad)*0.7)]">
      <IconTile tone="accent" size="md" icon={icon} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-section text-fg">{heading}</h3>
          {aside}
        </div>
        <p className="text-caption text-fg-subtle">{body}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={onOpen}>
        {cta}
      </Button>
    </div>
  );
}

// --- page -----------------------------------------------------------------------

export interface StudioSettingsPageProps {
  /** Router-injected: opens `/settings/defaults` (surface). */
  onOpenGlobalDefaults: () => void;
  onOpenTranslations: () => void;
  /** Router-injected: opens `/studio/settings/ai` (Admin+). */
  onOpenAiSettings: () => void;
  /** Router-injected: opens `/studio/pages` (lifecycle surface, Admin+). */
  onOpenPages: () => void;
  /** `/studio/storage`. */
  onOpenStorage: () => void;
  /** `/studio/lists`: the answers a column accepts, named once. */
  onOpenLists: () => void;
  /** `/studio/add-ons`. */
  onOpenAddOns: () => void;
  /** `/studio/templates`: the templates adminium.dev lists, on a server with sites. */
  onOpenTemplates?: (() => void) | undefined;
  /** `/studio/payments`: payment services, ways to pay, the pay page. */
  onOpenPayments?: (() => void) | undefined;
  /** `/studio/shipping`: the carrier each app ships with, its key, label size and limits. */
  onOpenShipping?: (() => void) | undefined;
  /** `/studio/texts`: the business's own text provider, templates, activity and the do-not-text list. */
  onOpenTexts?: (() => void) | undefined;
  /** `/studio/documents`: which table a document is drawn from. */
  onOpenDocuments?: (() => void) | undefined;
  /** `/studio/public-api`. */
  onOpenPublicApi: () => void;
  /** `/studio/settings/project`: the project folder this server runs (super admins). */
  onOpenProject?: (() => void) | undefined;
  /** `/studio/settings/export`: Export everything (super admins). */
  onOpenExport?: (() => void) | undefined;
  /** `/studio/privacy`: the privacy notice, a person's data, how long things are kept (`privacy.manage`). */
  onOpenPrivacy?: (() => void) | undefined;
  /** `/studio/privacy/records`: what is kept, holds, who opened what (`privacy.records` or `privacy.manage`). */
  onOpenRecords?: (() => void) | undefined;
  /** `/studio/legal`: the legal texts each app's customers read, per install, and this server's own. */
  onOpenLegal?: (() => void) | undefined;
  onOpenPoints?: (() => void) | undefined;
  /** Never set on the hub: see {@link StudioSettingsOrMapsProps}. */
  maps?: undefined;
  doNotEmail?: undefined;
  privacy?: undefined;
  texts?: undefined;
  mailboxes?: undefined;
  media?: undefined;
  errorReports?: undefined;
}

/** The privacy page: a chunk of its own, loaded from this one's only when it is opened. */
/** The trial's mail panel: its own chunk, fetched only on a trial. */
const TrialEmailPanelLazy = lazy(async () => await import('./TrialEmailPanel.js'));

const PrivacyPageLazy = lazy(async () => {
  const mod = await import('../privacy/PrivacyPage.js');
  return { default: mod.PrivacyPage };
});

/** The Texts page: a chunk of its own, loaded from this one's only when it is opened. */
const TextsPageLazy = lazy(async () => {
  const mod = await import('../texts/TextsPage.js');
  return { default: mod.TextsPage };
});

/** Settings → Mailboxes: a chunk of its own, loaded from this one's only when it is opened. */
const MailboxesPageLazy = lazy(async () => {
  const mod = await import('../mailboxes/MailboxesPage.js');
  return { default: mod.MailboxesPage };
});

/** `/settings/mailboxes` and `/settings/mailboxes/$id`: the route's id and moves, read here rather than in the entry's route tree. */
function MailboxesRoute(): ReactNode {
  const navigate = useNavigate();
  const { id } = useParams({ strict: false }) as { id?: string };
  return (
    <Suspense fallback={null}>
      <MailboxesPageLazy
        mailboxId={id}
        onOpenMailbox={(next) => void (next === null ? navigate({ to: '/settings/mailboxes' }) : navigate({ to: '/settings/mailboxes/$id', params: { id: next } }))}
        onOpenEmailSettings={() => void navigate({ to: '/studio/settings', hash: 'email' })}
      />
    </Suspense>
  );
}

/**
 * What the router mounts from this chunk: the hub, or — for `/settings/maps`,
 * with `maps` — the Maps page, or — for `/email-templates/do-not-email`, with
 * `doNotEmail` — the do-not-email list, or — for `/studio/privacy`, with
 * `privacy` — the privacy page (its own chunk, fetched from here), or — for
 * `/studio/texts`, with `texts` — the Texts page (likewise), or — for
 * `/settings/mailboxes`, with `mailboxes` — Settings → Mailboxes (likewise), or — for
 * `/settings/media`, with `media` — Settings → Video players, or — for
 * `/settings/error-reports`, with `errorReports` — Settings → Error reports, which
 * ride in the hub's chunk so that they add no lazy ref of their own to
 * everybody's first load.
 */
export type StudioSettingsOrMapsProps =
  | StudioSettingsPageProps
  | { maps: true; doNotEmail?: undefined; privacy?: undefined; texts?: undefined; mailboxes?: undefined; media?: undefined; errorReports?: undefined }
  | { doNotEmail: true; maps?: undefined; privacy?: undefined; texts?: undefined; mailboxes?: undefined; media?: undefined; errorReports?: undefined }
  | { privacy: true; maps?: undefined; doNotEmail?: undefined; texts?: undefined; mailboxes?: undefined; media?: undefined; errorReports?: undefined }
  | { texts: true; maps?: undefined; doNotEmail?: undefined; privacy?: undefined; mailboxes?: undefined; media?: undefined; errorReports?: undefined }
  | { mailboxes: true; maps?: undefined; doNotEmail?: undefined; privacy?: undefined; texts?: undefined; media?: undefined; errorReports?: undefined }
  | { media: true; maps?: undefined; doNotEmail?: undefined; privacy?: undefined; texts?: undefined; mailboxes?: undefined; errorReports?: undefined }
  | { errorReports: true; maps?: undefined; doNotEmail?: undefined; privacy?: undefined; texts?: undefined; mailboxes?: undefined; media?: undefined };

export function StudioSettingsPage(props: StudioSettingsOrMapsProps): ReactNode {
  if (props.mailboxes === true) return <MailboxesRoute />;
  if (props.media === true) return <MediaSettingsPage />;
  if (props.errorReports === true) return <ErrorReportsPage />;
  if (props.texts === true) {
    return (
      <Suspense fallback={null}>
        <TextsPageLazy />
      </Suspense>
    );
  }
  if (props.privacy === true) {
    return (
      <Suspense fallback={null}>
        <PrivacyPageLazy />
      </Suspense>
    );
  }
  if (props.doNotEmail === true) return <DoNotEmailPage />;
  return props.maps === true ? <MapsSettingsPage /> : <StudioSettingsHub {...props} />;
}

function StudioSettingsHub({
  onOpenGlobalDefaults,
  onOpenTranslations,
  onOpenAiSettings,
  onOpenPages,
  onOpenStorage,
  onOpenLists,
  onOpenAddOns,
  onOpenTemplates,
  onOpenDocuments,
  onOpenPayments,
  onOpenShipping,
  onOpenTexts,
  onOpenPublicApi,
  onOpenProject,
  onOpenExport,
  onOpenPrivacy,
  onOpenRecords,
  onOpenLegal,
  onOpenPoints,
}: StudioSettingsPageProps): ReactNode {
  const navigate = useNavigate();
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const isSuperAdmin = bootstrap.roles.includes(SUPER_ADMIN_ROLE);
  const holds = (action: Parameters<typeof holdsSystemAction>[1]) => holdsSystemAction(bootstrap, action);
  // Templates are a site's: the row shows only on a server with sites.
  const sites = useQuery({ ...systemInfoQuery(), enabled: onOpenTemplates !== undefined }).data?.sites === true;
  // Only a server that runs a project folder answers; the row shows only then.
  const project = useQuery({ ...projectOverviewQuery(), enabled: isSuperAdmin && onOpenProject !== undefined });
  // Payments that still need a look: the same count as the Payments page's Activity tab.
  const paymentsOpen = useActivityCount((holds('payments.manage') || holds('payments.view')) && onOpenPayments !== undefined);
  // The legal texts' warning and row: this server's set is written under `privacy.manage`, and so is every install's.
  const legalOpen = holds('privacy.manage') && onOpenLegal !== undefined;
  // The points to check have a row once an app or an add-on names one.
  const openPoints = useQuery({ ...openPointsQuery(), enabled: holds('privacy.manage') && onOpenPoints !== undefined }).data;

  return (
    <PageSurface width="page" className="flex flex-col gap-4">
      {/* Inside the surface, not a sibling of it: as a fragment peer this
          banner was the first child of <main>, so it ran edge-to-edge above a
          page that starts 28px in — the one screen where the gutter visibly
          did not hold. */}
      <OnboardingEntry bootstrap={bootstrap} />
      {/* The heading lives in the topbar, not the page body: the shell would
          otherwise say "Home" above a page that names itself, and the h1 would
          scroll away from the surface it labels. */}
      <PageActions
        title={t('studio:settingsHub.title', 'Server settings')}
        subtitle={t(
          'studio:settingsHub.subtitle',
          'Identity, security and destructive actions for this server.',
        )}
      />

      {/* One warning for every app that still needs a legal text: never a pause. */}
      <LegalNeedsWarning enabled={legalOpen} />

      {/* The settings routes check `settings.manage`, which a role other than
          the Super Admin may hold (a marketer setting up their senders). */}
      {holds('settings.manage') ? (
        <WorkspaceFormLoader />
      ) : (
        <Alert
          tone="info"
          title={t('studio:settingsHub.superAdminOnlyTitle', 'Super admin required')}
          body={t(
            'studio:settingsHub.superAdminOnly',
            'Only a super admin can change the server’s identity and security settings.',
          )}
        />
      )}

      {/* Connections: "Allow databases on this server". A Super Admin's switch (its routes refuse
          anyone else), after General and Email as the comp's settings order has it. */}
      {isSuperAdmin ? <LocalDatabasesCard /> : null}

      {holds('api-keys.manage') ? <PublicApiCard /> : null}

      {/* One card, one row per destination: four separate cards read as four
          unrelated settings groups when they are all the same thing — a link
          out of this hub. `padded={false}` because the rows carry the
          `--card-pad` themselves, `divide-y` for the hairlines between them. */}
      <Card padded={false} className="divide-y divide-border">
        {/* Each row below is drawn only for a viewer holding the `system:` key
            its page's routes check (`holdsSystemAction`). These rows used to be
            drawn for every Admin on the theory that finding a door you could be
            granted beats not seeing it; in practice the built-in Admin holds
            none of `pages.manage`, `storage.manage`, `manifests.manage` or
            `api-keys.manage`, so four of them led to a 403. A row for a surface
            the viewer cannot open is not a door, it is a dead end.

            Pages (/studio/pages) is also the only way in now that the avatar
            menu no longer lists Pages. */}
        {holds('pages.manage') ? (
          <LinkRow
            icon={<Files />}
            heading={t('studio:settingsHub.pagesCard.heading', 'Pages')}
            body={t(
              'studio:settingsHub.pagesCard.body',
              'Add, edit and delete pages, change what each one shows, and reorder the sidebar.',
            )}
            cta={t('studio:settingsHub.pagesCard.cta', 'Manage pages')}
            onOpen={onOpenPages}
          />
        ) : null}

        {/* AI enrichment (/studio/settings/ai): its routes check `llm.run`. */}
        {holds('llm.run') ? (
          <LinkRow
            icon={<Sparkles />}
            heading={t('studio:settingsHub.aiCard.heading', 'AI enrichment')}
            body={t(
              'studio:settingsHub.aiCard.body',
              'Configure an AI provider (or the copy-paste round-trip) to enrich labels, groups and relations.',
            )}
            cta={t('studio:settingsHub.aiCard.cta', 'Open AI settings')}
            onOpen={onOpenAiSettings}
          />
        ) : null}

        {/* Maps (/settings/maps): its routes check `settings.manage`. */}
        {holds('settings.manage') ? (
          <LinkRow
            icon={<MapPinned />}
            heading={t('studio:settingsHub.mapsCard.heading', 'Maps')}
            body={t('studio:settingsHub.mapsCard.body', 'Whether maps are shown, which servers are asked, and what each of them learns.')}
            cta={t('studio:settingsHub.mapsCard.cta', 'Open maps')}
            onOpen={() => void navigate({ to: '/settings/maps' })}
          />
        ) : null}

        {/* Video players (/settings/media): its routes check `settings.manage`. */}
        {holds('settings.manage') ? (
          <LinkRow
            icon={<Clapperboard />}
            heading={t('studio:settingsHub.mediaCard.heading', 'Video players')}
            body={t('studio:settingsHub.mediaCard.body', 'Which video services a customer page may show a film from.')}
            cta={t('studio:settingsHub.mediaCard.cta', 'Open video players')}
            onOpen={() => void navigate({ to: '/settings/media' })}
          />
        ) : null}

        {/* Error reports (/settings/error-reports): only where somebody operates this server. */}
        {bootstrap.operated !== undefined && holds('settings.manage') ? (
          <LinkRow
            icon={<Bug />}
            heading={t('studio:settingsHub.errorReportsCard.heading', 'Error reports')}
            body={t('studio:settingsHub.errorReportsCard.body', 'Whether this server sends anonymous error reports, and every one it sent.')}
            cta={t('studio:settingsHub.errorReportsCard.cta', 'Open error reports')}
            onOpen={() => void navigate({ to: '/settings/error-reports' })}
          />
        ) : null}

        {/* Storage (/studio/storage): its routes check `storage.manage`. */}
        {holds('storage.manage') ? (
          <LinkRow
            icon={<HardDrive />}
            heading={t('studio:settingsHub.storageCard.heading', 'Storage')}
            body={t(
              'studio:settingsHub.storageCard.body',
              'Choose where uploaded files, exports and other stored bytes live — this server, a bucket, or your own server.',
            )}
            cta={t('studio:settingsHub.storageCard.cta', 'Open storage')}
            onOpen={onOpenStorage}
          />
        ) : null}

        {/* Lists (/studio/lists) — ungated beyond this hub: READING the lists
            needs only a session, so the page always opens; its writes ride
            `system:schema:remap`. A Studio route without a row here is born
            unreachable. */}
        <LinkRow
          icon={<ListChecks />}
          heading={t('studio:settingsHub.listsCard.heading', 'Lists')}
          body={t(
            'studio:settingsHub.listsCard.body',
            'The answers a column accepts \u2014 countries, stages, departments \u2014 named once and used from anywhere.',
          )}
          cta={t('studio:settingsHub.listsCard.cta', 'Open lists')}
          onOpen={onOpenLists}
        />

        {/* Add-ons (/studio/add-ons) — the acquisition and runtime surface for
            26/32; its routes check `system:manifests:manage`. Until this row
            existed the page had a route and no inbound link at all — the docs
            told operators to open "Studio → Add-ons" and there was nothing to
            click. */}
        {holds('manifests.manage') ? (
          <LinkRow
            icon={<Blocks />}
            heading={t('studio:settingsHub.addOnsCard.heading', 'Add-ons')}
            body={t(
              'studio:settingsHub.addOnsCard.body',
              'Browse, install and connect add-ons — extra blocks, data packs and integrations — or upload one yourself.',
            )}
            cta={t('studio:settingsHub.addOnsCard.cta', 'Open add-ons')}
            onOpen={onOpenAddOns}
          />
        ) : null}

        {/* Templates (/studio/templates): adminium.dev's templates, to remix in the
            Designer. Its routes check `system:manifests:manage`, as Add-ons'. */}
        {holds('manifests.manage') && sites && onOpenTemplates !== undefined ? (
          <LinkRow
            icon={<LayoutTemplate />}
            heading={t('studio:settingsHub.templatesCard.heading', 'Templates')}
            body={t('studio:settingsHub.templatesCard.body', 'Sites with a little back end, made with Adminium. Remix one in the Designer and make it yours.')}
            cta={t('studio:settingsHub.templatesCard.cta', 'Open templates')}
            onOpen={onOpenTemplates}
          />
        ) : null}

        {/* Document mappings (/studio/documents). The page had a route and no
            inbound link anywhere: an operator with the invoices add-on
            installed had to be told the address to map a table to it. Its
            writes check `system:manifests:manage`, as the add-ons' do. */}
        {holds('manifests.manage') && onOpenDocuments !== undefined ? (
          <LinkRow
            icon={<FileText />}
            heading={t('studio:settingsHub.documentsCard.heading', 'Document mappings')}
            body={t(
              'studio:settingsHub.documentsCard.body',
              'Say which table an invoice, a receipt or a statement is drawn from, what draws it, and who it is emailed to.',
            )}
            cta={t('studio:settingsHub.documentsCard.cta', 'Open document mappings')}
            onOpen={onOpenDocuments}
          />
        ) : null}

        {/* Payments (/studio/payments). Either payments key opens it: a
            bookkeeper with `payments.view` reads it, `payments.manage` sets
            it up. Every route behind it checks the same keys. */}
        {(holds('payments.manage') || holds('payments.view')) && onOpenPayments !== undefined ? (
          <LinkRow
            icon={<Banknote />}
            heading={t('studio:settingsHub.paymentsCard.heading', 'Payments')}
            body={t(
              'studio:settingsHub.paymentsCard.body',
              'Let customers pay what they owe: pay links, a pay page, Stripe and PayPal, and ways to pay by hand.',
            )}
            cta={t('studio:settingsHub.paymentsCard.cta', 'Open payments')}
            onOpen={onOpenPayments}
            aside={
              paymentsOpen > 0 ? (
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-warn hover:underline"
                  onClick={() => void navigate({ href: '/studio/payments?tab=activity' })}
                  data-testid="settings-hub-payments-look"
                >
                  <span className="size-[7px] rounded-full bg-warn" aria-hidden="true" />
                  {t('studio:payments.activity.countLabel', '{count, plural, one {# needs a look} other {# need a look}}', { count: paymentsOpen })}
                </button>
              ) : null
            }
          />
        ) : null}

        {/* Texts (/studio/texts): every route behind it checks `sms.manage`, a desk's `privacy.people`, or the right to read customers' texts. */}
        {(holds('sms.manage') || holds('privacy.people') || holds('texts.read') || holds('texts.reply')) && onOpenTexts !== undefined ? (
          <LinkRow
            icon={<MessageSquareText />}
            heading={t('studio:settingsHub.textsCard.heading', 'Texts')}
            body={t('studio:settingsHub.textsCard.body', 'Send customers short texts from your own Twilio or Telnyx account.')}
            cta={t('studio:settingsHub.textsCard.cta', 'Open texts')}
            onOpen={onOpenTexts}
          />
        ) : null}

        {/* Shipping (/studio/shipping): every route behind it checks `shipping.manage`. */}
        {holds('shipping.manage') && onOpenShipping !== undefined ? (
          <LinkRow
            icon={<Truck />}
            heading={t('studio:settingsHub.shippingCard.heading', 'Shipping')}
            body={t('studio:settingsHub.shippingCard.body', 'Choose the carrier each app ships with, connect its key, and set label size and who can buy labels.')}
            cta={t('studio:settingsHub.shippingCard.cta', 'Open shipping')}
            onOpen={onOpenShipping}
          />
        ) : null}

        {/* Privacy & public pages (/studio/privacy): its routes check
            `privacy.manage`, which reads a person's data past every table and
            row limit. Only the Super Admin holds it unless it is granted on
            purpose; a marketer with `settings.manage` does not see the row. */}
        {holds('privacy.manage') && onOpenPrivacy !== undefined ? (
          <LinkRow
            icon={<ShieldCheck />}
            heading={t('studio:privacy.hub.heading', 'Privacy & public pages')}
            body={t('studio:privacy.hub.body', 'Your privacy notice, one person’s data, and how long things are kept.')}
            cta={t('studio:privacy.hub.cta', 'Open privacy')}
            onOpen={onOpenPrivacy}
          />
        ) : null}
        {/* Legal texts (/studio/legal): per install, beside this server's own set. Studio › Texts (SMS) is another page. */}
        {legalOpen ? (
          <LinkRow
            icon={<Scale />}
            heading={t('studio:legal.title', 'Legal texts')}
            body={t('studio:legal.hub.body', 'The legal notice, privacy notice, terms and withdrawal information each app’s customers read, and the business they name.')}
            cta={t('studio:legal.hub.cta', 'Open legal texts')}
            onOpen={onOpenLegal}
          />
        ) : null}
        {/* Points to check (/studio/points): what an app decided, and a lawyer or a tax adviser looks at. */}
        {openPoints !== undefined && openPoints.length > 0 && onOpenPoints !== undefined ? (
          <LinkRow
            icon={<ListChecks />}
            heading={t('studio:points.title', 'Points to check')}
            body={t('studio:points.hub.body', 'What your apps decided, and a lawyer or a tax adviser should look at for your country.')}
            cta={t('studio:points.hub.cta', 'Open points to check')}
            onOpen={onOpenPoints}
          />
        ) : null}
        {(holds('privacy.records') || holds('privacy.manage')) && onOpenRecords !== undefined ? (
          <LinkRow
            icon={<Archive />}
            heading={t('studio:privacy.records.title', 'Record keeping')}
            body={t('studio:privacy.records.subtitle', 'What’s kept, for how long, and who opened what')}
            cta={t('studio:privacy.records.hubCta', 'Open record keeping')}
            onOpen={onOpenRecords}
          />
        ) : null}

        {/* Public API (/studio/public-api). Its only inbound link was inline
            prose on the Hosted apps page, rendered ONLY for a customer-side
            surface with no key bound yet — so the page was unreachable without
            hosted surfaces, and the link removed itself the moment someone
            bound the key it sent them to mint. That contextual shortcut is
            still useful where it appears; this row is the standing door, for
            holders of `system:api-keys:manage`, which every route it calls
            checks. */}
        {holds('api-keys.manage') ? (
          <LinkRow
            icon={<Webhook />}
            heading={t('studio:settingsHub.publicApiCard.heading', 'API keys')}
            body={t(
              'studio:settingsHub.publicApiCard.body',
              'Create endpoints and the keys that may call them.',
            )}
            cta={t('studio:settingsHub.publicApiCard.cta', 'Open API keys')}
            onOpen={onOpenPublicApi}
          />
        ) : null}

        {/* Global defaults is a super-admin-only surface (/settings/defaults) — hide
            the cross-link from plain admins rather than sending them to a forbidden
            dead-end. */}
        {isSuperAdmin ? (
          <LinkRow
            icon={<Globe2 />}
            heading={t('studio:settingsHub.defaultsCard.heading', 'Appearance & language defaults')}
            body={t(
              'studio:settingsHub.defaultsCard.body',
              'Server-wide theme, accent, density and language live under Global defaults.',
            )}
            cta={t('studio:settingsHub.defaultsCard.cta', 'Open global defaults')}
            onOpen={onOpenGlobalDefaults}
          />
        ) : null}

        {/* The project folder this server runs. Super admins only, like the
            page itself, and only when there is a project to show. */}
        {isSuperAdmin && onOpenProject !== undefined && project.data != null ? (
          <LinkRow
            icon={<FolderCode />}
            heading={t('studio:settingsHub.projectCard.heading', 'Project')}
            body={t(
              'studio:settingsHub.projectCard.body',
              'The project folder this server runs: its hooks, actions and page files.',
            )}
            cta={t('studio:settingsHub.projectCard.cta', 'Open project')}
            onOpen={onOpenProject}
          />
        ) : null}

        {/* Export everything: one file with the whole installation. Its routes
            answer a Super Admin only, so the row shows only to one. */}
        {isSuperAdmin && onOpenExport !== undefined ? (
          <LinkRow
            icon={<Download />}
            heading={t('studio:exportEverything.hub.heading', 'Export everything')}
            body={t('studio:exportEverything.hub.body', 'One file with everything you made in this installation, to keep or to move to another host.')}
            cta={t('studio:exportEverything.hub.cta', 'Open export')}
            onOpen={onOpenExport}
          />
        ) : null}

        {/* The page's own key: it renders the 403 state for anyone without it,
            so hiding the cross-link keeps them out of a dead end. */}
        {holds('translations.manage') ? (
          <LinkRow
            icon={<Languages />}
            heading={t('studio:settingsHub.translationsCard.heading', 'Languages & translations')}
            body={t(
              'studio:settingsHub.translationsCard.body',
              'Reword anything in Adminium, choose which languages people can pick, and add your own.',
            )}
            cta={t('studio:settingsHub.translationsCard.cta', 'Open translations')}
            onOpen={onOpenTranslations}
          />
        ) : null}
      </Card>

      {/* Deleting a connection rides `system:connections:manage`, and so does
          the list this card reads — without the key there is nothing here a
          click could do, so there is no card. */}
      {holds('connections.manage') ? <DangerZone /> : null}
    </PageSurface>
  );
}
