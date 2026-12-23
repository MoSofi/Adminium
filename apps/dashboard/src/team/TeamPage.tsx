// SPDX-License-Identifier: MIT
/**
 * `/settings/team` — "People": the user directory, and the surface that closes the v1
 * blocker: before it, a self-hosted Adminium could create exactly ONE account
 * during setup and had no API or UI to create a second, while a complete RBAC
 * engine sat unreachable behind that one user.
 *
 * THE INVITE RESULT IS THIS PAGE'S REASON FOR EXISTING.
 *
 * `POST /users` mints an activation token and hands back the path ONCE,
 * whether or not the invite was also emailed (`emailSent` says which). The
 * link is returned either way on purpose: an install with no SMTP configured
 * has no other channel, and one whose relay silently drops the message still
 * needs the fallback.
 * That single reply is the ONLY route a teammate has to the activation screen.
 * So the link renders in a one-time banner in COMPONENT STATE (never the query
 * cache), exactly as `api-keys/ApiKeysPage.tsx` renders its plaintext key, and
 * the "Email it instead" affordance is rendered VISIBLY DISABLED behind
 * `emailSendGate` with its `smtp-not-configured` reason spelled out — the
 * "never hide, always explain". Nothing on this page ever says or implies that
 * mail went out.
 *
 * The banner survives a failed refetch for the same reason the api-keys one
 * does: the list below can be empty or stale while a real, unrecoverable
 * credential exists, and unmounting the only copy of it would be the worst
 * possible response to a network blip.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MailCheck, MailWarning, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ConfirmModal,
  EmptyState,
  FormField,
  Input,
  Label,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  MonoText,
  SearchInput,
  Select,
  Spinner,
  StatusPill,
  Tag,
} from '@adminium/ui';
import { tagForLocale, type LocaleId } from '@adminium/i18n';

import { bootstrapQuery, holdsSystemAction } from '../app/bootstrap.js';
import { emailSendGate, useCapabilities } from '../app/capabilityGates.js';
import { PageActions } from '../shell/PageActionsProvider.js';
import { PageSurface } from '../shell/PageSurface.js';
import { t } from '../i18n/t.js';
import { useCommonWords } from '../i18n/commonWords.js';
import { CopyButton } from '../studio/connect/CopyButton.js';
import { peopleFailureText } from './peopleRefusals.js';
import { peopleQuery, rolesQuery, type RoleListItem } from './rolesApi.js';
import {
  EMPTY_USER_FILTERS,
  TEAM_USERS_KEY,
  activationLink,
  createUser,
  deleteUser,
  formatSince,
  formatStamp,
  handOverRows,
  namedRowsByTable,
  patchUser,
  resendInvite,
  setUserRoles,
  teamsQuery,
  userRowsQuery,
  userStatusTone,
  usersQuery,
  type NamedRows,
  type UserDto,
  type UserFilters,
  type UserInvite,
  type UserStatus,
  type UserStatusPatch,
} from './teamApi.js';
import { copiedLinksQuery, endCopiedLinks } from '../status-links/statusLinksApi.js';

/** Statuses offered in the filter, in the order the directory reads best. */
const STATUS_FILTERS: readonly UserStatus[] = ['active', 'invited', 'suspended', 'sample'];

function statusLabel(status: UserStatus): string {
  switch (status) {
    case 'active':
      return t('team.status.active', 'Active');
    case 'invited':
      return t('team.status.invited', 'Invited');
    case 'suspended':
      return t('team.status.suspended', 'Suspended');
    case 'sample':
      return t('team.status.sample', 'Sample person');
  }
}

// --- the one-time invite banner ----------------------------------------------

interface InviteResult {
  invite: UserInvite;
  email: string;
  /** Whether the server queued the invitation mail — its own report, not a guess from this instance's settings. */
  emailSent: boolean;
}

/**
 * The activation link, once.
 *
 * `origin` comes from the browser rather than the server because a self-host is
 * reached on an address the server cannot know (reverse proxy, LAN address,
 * tunnel) — the origin the admin is looking at right now is by construction one
 * that resolves.
 */
function InviteBanner({ result, onDismiss }: { result: InviteResult; onDismiss: () => void }): ReactNode {
  const { flags, resolved } = useCapabilities();
  const gate = emailSendGate(flags);
  const { data: bootstrap } = useQuery(bootstrapQuery());
  const localeTag = tagForLocale((bootstrap?.prefs.locale ?? 'en_US') as LocaleId);
  const [now] = useState(() => Date.now());

  const link = activationLink(window.location.origin, result.invite.activationPath);
  const expires = formatStamp(result.invite.expiresAt, localeTag);
  const expiresIn = formatSince(result.invite.expiresAt, localeTag, now);

  return (
    <Card data-testid="team-invite-banner">
      <CardHeader className="justify-between flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-section text-fg">{t('team.invite.created.title', 'Invitation created')}</h2>
          <p className="text-body-sm text-fg-muted">
            {result.emailSent
              ? t(
                  'team.invite.created.bodyEmailed',
                  'Adminium emailed this link to {email}. It is here too in case the email does not arrive, and it is shown once — Adminium stores only a hash of it.',
                  { email: result.email },
                )
              : t(
                  'team.invite.created.body',
                  'Send this link to {email} yourself. It is shown once — Adminium stores only a hash of it, so if you lose it you will have to delete the invitation and issue a new one.',
                  { email: result.email },
                )}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          {t('common.dismiss', 'Dismiss')}
        </Button>
      </CardHeader>
      <CardBody className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-2 p-3">
          <MonoText className="min-w-0 flex-1 break-all text-body-sm" data-testid="team-invite-link">
            {link}
          </MonoText>
          <CopyButton
            value={link}
            label={t('team.invite.copyLink', 'Copy link')}
            copiedLabel={t('team.invite.copied', 'Copied')}
          />
        </div>

        {expires === null ? null : (
          <p className="text-body-sm text-fg-subtle">
            {expiresIn === null
              ? t('team.invite.expires', 'The link expires {at}.', { at: expires })
              : t('team.invite.expiresRelative', 'The link expires {at} ({relative}).', {
                  at: expires,
                  relative: expiresIn,
                })}
          </p>
        )}

        {/*
          The email row, rendered rather than hidden. The button is here so
          the absence has a shape the admin can see and a sentence that explains
          it; `resolved` guards the CLAIM — a failed /system/info probe must not
          tell an operator with a working relay that they have no mail server.
        */}
        {/*
          What the SERVER did with this invitation, said first. The page used to
          print "did not email" whatever happened — a guess from the instance's
          capabilities, shown beside an invitation that had just arrived.
        */}
        {result.emailSent ? (
          <Alert
            tone="pos"
            icon={<MailCheck />}
            data-testid="team-invite-emailed"
            title={t('team.invite.emailed.title', 'Adminium emailed this link')}
            body={t(
              'team.invite.emailed.body',
              'The invitation is on its way to {email}. If it has not arrived in a few minutes, share the link above over a channel you already trust.',
              { email: result.email },
            )}
          />
        ) : (
        <Alert
          tone="warn"
          icon={<MailWarning />}
          title={t('team.invite.noEmail.title', 'Adminium did not email this link')}
          body={
            resolved && gate.reason === 'smtp-not-configured'
              ? t(
                  'team.invite.noEmail.smtp',
                  'No SMTP server is configured on this instance, so there is nothing to send mail with. Share the link over a channel you already trust.',
                )
              : t(
                  'team.invite.noEmail.unknown',
                  'Adminium could not check whether this instance can send mail. Share the link over a channel you already trust.',
                )
          }
          action={
            <Button variant="secondary" size="sm" disabled data-testid="team-invite-email">
              {t('team.invite.emailIt', 'Email the invitation')}
            </Button>
          }
        />
        )}
      </CardBody>
    </Card>
  );
}

// --- invite dialog -----------------------------------------------------------

interface InviteDialogProps {
  open: boolean;
  /** `system:roles:manage` — a role in the invite body also requires it. */
  mayAssignRoles: boolean;
  roles: readonly RoleListItem[];
  busy: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (body: { email: string; name: string; roleIds?: string[] }) => void;
}

function InviteDialog({
  open,
  mayAssignRoles,
  roles,
  busy,
  error,
  onOpenChange,
  onSubmit,
}: InviteDialogProps): ReactNode {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [roleIds, setRoleIds] = useState<string[]>([]);

  const canSubmit = email.trim() !== '' && name.trim() !== '' && !busy;

  return (
    <Modal
      open={open}
      size="md"
      onOpenChange={(next) => {
        if (!next) {
          setEmail('');
          setName('');
          setRoleIds([]);
        }
        onOpenChange(next);
      }}
    >
      <ModalHeader
        icon={<UserPlus />}
        title={t('team.inviteDialog.title', 'Invite a teammate')}
        subtitle={t(
          'team.inviteDialog.description',
          'Adminium creates the account and gives you a one-time activation link to pass on.',
        )}
        closeLabel={t('common.close', 'Close')}
      />
      <ModalBody>
        <form
          id="invite-teammate"
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit) return;
            // `roleIds` is omitted rather than sent empty: any role at all in
            // the body makes the route additionally require
            // `system:roles:manage`, so a users-only admin inviting nobody to
            // any role must not be 403'd for a field they never filled in.
            onSubmit({
              email: email.trim(),
              name: name.trim(),
              ...(roleIds.length === 0 ? {} : { roleIds }),
            });
          }}
        >
          <FormField label={t('team.inviteDialog.email', 'Email')} required>
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t('team.inviteDialog.emailPlaceholder', 'name@example.com')}
              maxLength={320}
              autoFocus
            />
          </FormField>

          <FormField label={t('team.inviteDialog.name', 'Name')} required>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('team.inviteDialog.namePlaceholder', 'e.g. Dana Osei')}
              maxLength={120}
            />
          </FormField>

          {mayAssignRoles ? (
            <FormField
              label={t('team.inviteDialog.roles', 'Roles')}
              helper={t(
                'team.inviteDialog.rolesHelper',
                'Pick the least-privileged role that lets them do their job. You can change this later.',
              )}
            >
              <RoleCheckboxes idPrefix="invite" roles={roles} selected={roleIds} onChange={setRoleIds} />
            </FormField>
          ) : null}

          {error === null ? null : (
            <Alert
              role="alert"
              tone="danger"
              title={t('team.inviteDialog.failed', 'Could not create the invitation')}
              body={error}
              data-testid="team-invite-error"
            />
          )}
        </form>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button type="submit" form="invite-teammate" disabled={!canSubmit} loading={busy}>
          {t('team.inviteDialog.submit', 'Create invitation')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function RoleCheckboxes(props: {
  idPrefix: string;
  roles: readonly RoleListItem[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
}): ReactNode {
  if (props.roles.length === 0) {
    return (
      <p className="text-body-sm text-fg-muted">
        {t('team.roles.unavailable', 'Roles are not visible to your account, so none can be assigned here.')}
      </p>
    );
  }
  const shown = props.roles.filter((role) => role.partsOff !== true || props.selected.includes(role.id));
  const noteId = `${props.idPrefix}-roles-above`;
  const someAbove = shown.some((role) => role.mayChange === false);
  return (
    <div className="flex flex-col gap-2">
      {/* A role whose part of its app is switched off is offered to nobody new; somebody who holds it sees it, to take it away. */}
      {shown.map((role) => {
        const id = `${props.idPrefix}-role-${role.id}`;
        const checked = props.selected.includes(role.id);
        // Above the viewer: shown as it stands, neither given nor taken away here.
        const above = role.mayChange === false;
        return (
          <div key={role.id} className="flex items-center gap-2">
            <Checkbox
              id={id}
              checked={checked}
              disabled={above}
              aria-describedby={above ? noteId : undefined}
              onCheckedChange={(next) => {
                props.onChange(
                  next
                    ? [...props.selected, role.id]
                    : props.selected.filter((entry) => entry !== role.id),
                );
              }}
            />
            <Label htmlFor={id} className={above ? 'text-body-sm text-fg-muted' : 'text-body-sm text-fg'}>
              {role.name}
            </Label>
          </div>
        );
      })}
      {someAbove ? (
        <p id={noteId} className="text-caption text-fg-muted" data-testid="team-roles-above">
          {t('team.roles.above', 'Roles that hold permissions you do not have cannot be given or taken away here.')}
        </p>
      ) : null}
    </div>
  );
}

// --- per-row role editor -----------------------------------------------------

function RolesDialog(props: {
  user: UserDto;
  roles: readonly RoleListItem[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (roleIds: string[]) => void;
}): ReactNode {
  const [selected, setSelected] = useState<string[]>(props.user.roles.map((role) => role.id));

  return (
    <Modal open size="sm" onOpenChange={(next) => { if (!next) props.onClose(); }}>
      <ModalHeader
        icon={<ShieldCheck />}
        title={t('team.rolesDialog.title', 'Roles for {name}', { name: props.user.name })}
        subtitle={t('team.rolesDialog.description', 'A user gets the union of every role they hold.')}
        closeLabel={t('common.close', 'Close')}
      />
      <ModalBody>
        {props.user.status === 'invited' ? (
          <p className="mb-3 text-body-sm text-fg-muted" data-testid="team-roles-invited">
            {t('team.rolesDialog.invitedNote', 'Giving this person another role ends their current invitation: send them a new link afterwards.')}
          </p>
        ) : null}
        <RoleCheckboxes
          idPrefix={`user-${props.user.id}`}
          roles={props.roles}
          selected={selected}
          onChange={setSelected}
        />
        {props.error === null ? null : (
          <Alert
            role="alert"
            tone="danger"
            className="mt-4"
            title={t('team.rolesDialog.failed', 'Could not change the roles')}
            body={props.error}
          />
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={props.onClose} disabled={props.busy}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button loading={props.busy} onClick={() => props.onSave(selected)}>
          {t('common.save', 'Save')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

// --- the rows a person leaves -------------------------------------------------

/** Why the rows are being handed on: decides the words, and whether "nobody for now" is an answer. */
type HandOverMode = 'remove' | 'suspend' | 'later';

/**
 * "Hand their N rows to…": the rows that are this person's, a line a table,
 * and who takes them. A private table's rows are said to stay, never counted;
 * a database that could not be read is named. Suspending may leave the rows
 * where they are ("Nobody for now"); removing for good may not.
 */
function HandOverRows(props: { person: UserDto; rows: NamedRows; mode: HandOverMode; takerId: string; onTaker: (id: string) => void; testId: string }): ReactNode {
  const { person, rows } = props;
  const takers = useQuery({ ...peopleQuery(), enabled: rows.total > 0 });
  const owed = namedRowsByTable(rows);
  if (rows.named.length + rows.unreadable.length === 0 && !rows.private) return null;
  return (
    <div className="mt-3 flex flex-col gap-2 rounded-lg border border-border p-3" data-testid={props.testId}>
      {rows.total === 0 ? null : (
        <>
          <p className="font-semibold text-fg">{t('team.handOver.title', 'Hand their {count, plural, one {# row} other {# rows}} to…', { count: rows.total })}</p>
          <p>
            {props.mode === 'remove'
              ? t('team.handOver.remove', '{name} owns these. Removed for good, they would be nobody’s: choose who takes them.', { name: person.name })
              : props.mode === 'suspend'
                ? t('team.handOver.suspend', '{name} owns these. Suspended, they stay {name}’s until somebody takes them.', { name: person.name })
                : t('team.handOver.later', '{name} is suspended and still owns these. Choose who takes them.', { name: person.name })}
          </p>
          <ul className="list-disc ps-5">
            {owed.moved.map((line) => (
              <li key={line.label}>{t('team.remove.rows.line', '{table}: {count}', { table: line.label, count: line.rows })}</li>
            ))}
          </ul>
          <FormField label={t('team.remove.rows.to', 'Hand them to')} required={props.mode !== 'suspend'}>
            <Select value={props.takerId} onChange={(event) => props.onTaker(event.target.value)} data-testid={`${props.testId}-to`}>
              <option value="">{props.mode === 'suspend' ? t('team.handOver.keep', 'Nobody for now') : t('team.remove.rows.choose', 'Choose a person…')}</option>
              {(takers.data ?? [])
                .filter((one) => one.id !== person.id)
                .map((one) => (
                  <option key={one.id} value={one.id}>
                    {one.name}
                  </option>
                ))}
            </Select>
          </FormField>
        </>
      )}
      {!owed.kept ? null : <p data-testid={`${props.testId}-kept`}>{t('team.remove.rows.kept', 'Rows of private tables stay as they are: nobody else may read them.')}</p>}
      {rows.unreadable.length === 0 ? null : (
        <p data-testid={`${props.testId}-unreadable`}>
          {t('team.remove.rows.unreadable', 'Could not check {names}. Rows there may still name this person.', { names: rows.unreadable.map((one) => one.connectionName).join(', ') })}
        </p>
      )}
    </div>
  );
}

/** How many status links somebody was handed; null when that could not be read, which is not none. */
function useCopiedLinks(userId: string): number | null {
  const query = useQuery(copiedLinksQuery(userId));
  return query.isError ? null : (query.data ?? 0);
}

/** "End the status links they copied": asked where an account is suspended or removed, unless there are none. */
function CopiedLinks(props: { person: UserDto; links: number | null; checked: boolean; onChange: (next: boolean) => void }): ReactNode {
  if (props.links === 0) return null;
  return (
    <label className="mt-3 flex cursor-pointer items-start gap-2" data-testid="team-copied-links">
      <Checkbox checked={props.checked} onCheckedChange={(next) => props.onChange(next === true)} />
      <span>
        <span className="block font-semibold text-fg">
          {props.links === null
            ? t('team.statusLinks.endAny', 'End any status page links {name} copied', { name: props.person.name })
            : t('team.statusLinks.end', 'End the {count, plural, one {# status page link} other {# status page links}} {name} copied', { count: props.links, name: props.person.name })}
        </span>
        <span className="block">{t('team.statusLinks.why', '{name} could still open them. Messages already sent with them stop working too; the next message makes a new link.', { name: props.person.name })}</span>
      </span>
    </label>
  );
}

/**
 * Suspend, asking first who takes the person's rows; or, for somebody already
 * suspended, hand their rows on. Suspending is one call that hands the rows
 * over only once the server has agreed to the suspension, so a refused
 * suspension moves nothing.
 */
function SuspendDialog(props: { user: UserDto; mode: 'suspend' | 'later'; onClose: () => void; onDone: () => Promise<void> }): ReactNode {
  const { user, mode } = props;
  const rows = useQuery(userRowsQuery(user.id));
  const [takerId, setTakerId] = useState('');
  const links = useCopiedLinks(user.id);
  const [endLinks, setEndLinks] = useState(true);
  const endsLinks = links !== 0 && endLinks;
  const act = useMutation({
    mutationFn: async () => {
      if (mode === 'later' && takerId === '' && !endsLinks) throw new Error(t('team.remove.rows.needed', 'Choose who takes the rows first.'));
      if (mode === 'later') {
        if (endsLinks) await endCopiedLinks(user.id);
        if (takerId !== '') await handOverRows(user.id, takerId);
      } else await deleteUser(user.id, false, takerId === '' ? undefined : takerId, endsLinks);
    },
    onSuccess: props.onDone,
  });
  const nothing = mode === 'later' && rows.data !== undefined && rows.data.total === 0 && !endsLinks;
  return (
    <Modal open size="md" onOpenChange={(next) => { if (!next && !act.isPending) props.onClose(); }}>
      <ModalHeader
        icon={<UserMinus />}
        title={mode === 'suspend' ? t('team.suspend.title', 'Suspend {name}?', { name: user.name }) : t('team.handOver.laterTitle', 'Hand {name}’s rows on', { name: user.name })}
        closeLabel={t('common.close', 'Close')}
      />
      <ModalBody className="text-body-sm text-fg-muted" data-testid="team-suspend-dialog">
        {mode === 'suspend' ? (
          <>
            <p>{t('team.suspend.body', '{name} can no longer sign in, and is signed out everywhere. Their account, roles and history stay, and you can reactivate them.', { name: user.name })}</p>
            <p className="mt-2" data-testid="team-suspend-keys">{t('team.apiKeys.revokedOnSuspend', 'Any API keys {name} made are revoked now. Reactivating {name} does not bring them back.', { name: user.name })}</p>
          </>
        ) : null}
        {rows.isError ? (
          <Alert role="alert" tone="warn" className="mt-3" title={t('team.handOver.unknown', 'Which rows name {name} could not be read.', { name: user.name })} body={rows.error.message} />
        ) : rows.data === undefined ? null : (
          <HandOverRows person={user} rows={rows.data} mode={mode} takerId={takerId} onTaker={setTakerId} testId="team-suspend-rows" />
        )}
        <CopiedLinks person={user} links={links} checked={endLinks} onChange={setEndLinks} />
        {nothing ? <p className="mt-3" data-testid="team-suspend-nothing">{t('team.handOver.none', 'No row names {name}.', { name: user.name })}</p> : null}
        {act.error === null ? null : (
          <Alert
            role="alert"
            tone="danger"
            className="mt-3"
            data-testid="team-suspend-error"
            title={mode === 'suspend' ? t('team.suspend.failed', 'The account was not suspended') : t('team.handOver.failed', 'The rows were not handed over')}
            body={peopleFailureText(act.error)}
          />
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={props.onClose} disabled={act.isPending}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button
          variant={mode === 'suspend' ? 'destructive' : 'primary'}
          // Asked once the rows are known: a suspension sent before the question is shown would move nothing it should.
          disabled={rows.isPending || nothing}
          loading={act.isPending}
          onClick={() => act.mutate()}
          data-testid="team-suspend-confirm"
        >
          {mode === 'later'
            ? takerId === '' && endsLinks
              ? t('team.statusLinks.confirm', 'End the links')
              : t('team.handOver.confirm', 'Hand them over')
            : takerId === ''
              ? t('team.action.suspend', 'Suspend')
              : t('team.suspend.confirmHand', 'Hand over and suspend')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

// --- page --------------------------------------------------------------------

export function TeamPage(): ReactNode {
  // This screen's words load with it, not with the first paint.
  useCommonWords();
  const queryClient = useQueryClient();
  const { data: bootstrap } = useQuery(bootstrapQuery());
  const [filters, setFilters] = useState<UserFilters>(EMPTY_USER_FILTERS);
  // NOT a suspense query, and the invite banner is the reason. A suspense hook
  // re-suspends whenever the query key changes, so a single keystroke in the
  // search box would throw this component to the route's fallback, unmount it,
  // and take the one-time activation link — which nothing can reissue — down
  // with it. The list owns its own pending and error states instead, which also
  // keeps a failed refetch from hiding a credential the admin is still holding.
  const users = useInfiniteQuery(usersQuery(filters));
  // `GET /roles` and `PUT /users/:id/roles` need `system:roles:manage`, while
  // this page needs only `system:users:manage` — the built-in Admin holds the
  // second and not the first. So the role list is not even ASKED for without
  // the key (every refused call is a `permission.denied` audit row), and every
  // control it feeds — the Roles button, the role filter, the invite pickers —
  // is absent rather than disabled. The role CHIPS do not depend on it: the
  // list route embeds `user.roles` for exactly this reason. Still tolerant of a
  // failure, like the api-keys page, since a grant can move after sign-in.
  const mayManageRoles = bootstrap !== undefined && holdsSystemAction(bootstrap, 'roles.manage');
  const roles = useQuery({ ...rolesQuery(), retry: false, enabled: mayManageRoles });

  const [invite, setInvite] = useState<InviteResult | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editingRoles, setEditingRoles] = useState<UserDto | null>(null);
  const [removing, setRemoving] = useState<UserDto | null>(null);
  const [suspending, setSuspending] = useState<{ user: UserDto; mode: 'suspend' | 'later' } | null>(null);
  // Which teams each person is in, for the list's Teams column: the same "manage users" this page needs.
  const teams = useQuery(teamsQuery());
  const teamsOf = useMemo(() => {
    const out = new Map<string, { name: string; lead: boolean }[]>();
    for (const team of teams.data?.teams ?? []) for (const member of team.members) out.set(member.userId, [...(out.get(member.userId) ?? []), { name: team.name, lead: member.lead }]);
    return out;
  }, [teams.data]);

  const localeTag = tagForLocale((bootstrap?.prefs.locale ?? 'en_US') as LocaleId);
  // Captured once per mount: a per-render Date.now() makes every relative
  // stamp a new value and the page impossible to snapshot.
  const [now] = useState(() => Date.now());

  const roleList = roles.data ?? [];
  const mayEditRoles = mayManageRoles && roles.isSuccess;
  const actor =
    bootstrap === undefined
      ? null
      : { id: bootstrap.user.id, superAdmin: bootstrap.roles.includes('super-admin') };
  const rows = useMemo(() => users.data?.pages.flatMap((page) => page.users) ?? [], [users.data]);
  // Whole-directory tallies, not page-scoped — so paging does not change them.
  const counts = users.data?.pages[0]?.counts ?? null;

  const create = useMutation({
    // THE ACTIVATION LINK NEVER BECOMES MUTATION DATA — same structural rule as
    // the api-keys plaintext: `useMutation` keeps whatever the mutationFn
    // resolves to, for the page lifetime plus gcTime, in the devtools Mutations
    // tab and in anything that serialises the QueryClient. `reset()` in
    // `onSuccess` does not help (the success state is dispatched after the
    // callbacks). The only durable fix is not to hand the secret over.
    mutationFn: async (body: {
      email: string;
      name: string;
      roleIds?: string[];
    }): Promise<{ id: string }> => {
      const reply = await createUser(body);
      setInvite({ invite: reply.invite, email: reply.user.email, emailSent: reply.emailSent });
      return { id: reply.user.id };
    },
    onSuccess: async () => {
      setInviteOpen(false);
      await queryClient.invalidateQueries({ queryKey: TEAM_USERS_KEY });
    },
  });

  const resend = useMutation({
    mutationFn: async (user: UserDto): Promise<{ id: string }> => {
      const reply = await resendInvite(user.id);
      setInvite({ invite: reply.invite, email: user.email, emailSent: reply.emailSent });
      return { id: user.id };
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: TEAM_USERS_KEY });
    },
  });

  const setStatus = useMutation({
    mutationFn: (input: { id: string; status: UserStatusPatch }) =>
      patchUser(input.id, { status: input.status }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: TEAM_USERS_KEY });
    },
  });
  // The row actions below have no dialog of their own to show a refusal in, so
  // the newest failure among them renders once above the table. Without it a
  // 409 ("cannot suspend the last Super Admin") was a click that did nothing.
  const rowError = setStatus.error ?? resend.error;

  const saveRoles = useMutation({
    mutationFn: (input: { id: string; roleIds: string[] }) => setUserRoles(input.id, input.roleIds),
    onSuccess: async () => {
      setEditingRoles(null);
      await queryClient.invalidateQueries({ queryKey: TEAM_USERS_KEY });
    },
  });

  // THE HARD DELETE, deliberately. `DELETE /users/:id` without `?permanent`
  // suspends — which is what the per-row Suspend control already does through
  // PATCH — so a Remove that quietly suspended would be a second button for
  // the first button's job, and the directory would still list the account the
  // admin believes they removed. Spending the flag here makes the two controls
  // mean two different things, and the confirm copy says what the extra one
  // costs (prefs, sessions and reset tokens CASCADE; `settings.updated_by`
  // goes NULL, so the workspace loses the record of who changed what).
  // …and the rows that name them go to somebody first. Removed for good, the deals a person owned would be
  // nobody's that a colleague held to "their own rows" could reach; the server refuses the delete while any
  // such row is left, so the dialog asks whom to hand them to and names them in the delete itself.
  const namedRows = useQuery({ ...userRowsQuery(removing?.id ?? ''), enabled: removing !== null });
  const [takerId, setTakerId] = useState('');
  const removingLinks = useCopiedLinks(removing?.id ?? '');
  const [endLinks, setEndLinks] = useState(true);
  const remove = useMutation({
    mutationFn: async (user: UserDto) => {
      const owes = (namedRows.data?.total ?? 0) > 0;
      if (owes && takerId === '') throw new Error(t('team.remove.rows.needed', 'Choose who takes the rows first.'));
      // One call: the server hands the rows over only once it has agreed to the removal, and ends their links after it.
      await deleteUser(user.id, true, owes ? takerId : undefined, removingLinks !== 0 && endLinks);
    },
    onSuccess: async () => {
      setRemoving(null);
      setTakerId('');
      await queryClient.invalidateQueries({ queryKey: TEAM_USERS_KEY });
    },
  });

  const filtered = filters.q !== '' || filters.status !== '' || filters.roleId !== '';

  const dismissRowError = () => {
    setStatus.reset();
    resend.reset();
  };

  return (
    <PageSurface width="page" className="flex flex-col gap-5">
      <PageActions
        title={t('team.title', 'People')}
        subtitle={t('team.subtitle', 'Everyone who can sign in, with their roles and teams.')}
      >
        <Button
          iconLeft={<UserPlus className="size-4" />}
          onClick={() => setInviteOpen(true)}
          data-testid="team-invite"
        >
          {t('team.inviteButton', 'Invite teammate')}
        </Button>
      </PageActions>

      {invite === null ? null : <InviteBanner result={invite} onDismiss={() => setInvite(null)} />}

      {rowError === null ? null : (
        <Alert
          role="alert"
          tone="danger"
          data-testid="team-action-error"
          title={t('team.actionFailed', 'That change was not made')}
          body={peopleFailureText(rowError)}
          action={
            <Button variant="ghost" size="sm" onClick={dismissRowError}>
              {t('common.dismiss', 'Dismiss')}
            </Button>
          }
        />
      )}

      <Card padded={false}>
        <CardHeader className="justify-between flex flex-wrap items-center gap-3">
          <SearchInput
            className="min-w-52 flex-1"
            value={filters.q}
            placeholder={t('team.search', 'Search name or email')}
            aria-label={t('team.search', 'Search name or email')}
            onChange={(event) => setFilters({ ...filters, q: event.target.value })}
            onClear={() => setFilters({ ...filters, q: '' })}
            clearLabel={t('common.clearSearch', 'Clear search')}
          />
          <Select
            wrapperClassName="w-40"
            value={filters.status}
            aria-label={t('team.filterStatus', 'Filter by status')}
            onChange={(event) =>
              setFilters({ ...filters, status: event.target.value as UserStatus | '' })
            }
          >
            <option value="">{t('team.filterStatusAny', 'Any status')}</option>
            {STATUS_FILTERS.map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </Select>
          {mayManageRoles ? (
            <Select
              wrapperClassName="w-44"
              value={filters.roleId}
              disabled={roleList.length === 0}
              aria-label={t('team.filterRole', 'Filter by role')}
              onChange={(event) => setFilters({ ...filters, roleId: event.target.value })}
            >
              <option value="">{t('team.filterRoleAny', 'Any role')}</option>
              {roleList.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </Select>
          ) : null}

          {/* Whole-directory tallies from the reply, so they keep telling the
              truth while a filter narrows the rows below them. */}
          {counts === null ? null : (
            <span className="w-full text-body-sm text-fg-subtle" data-testid="team-counts">
              {t(
                'team.counts',
                '{active} active · {invited} invited · {suspended} suspended',
                { active: counts.active, invited: counts.invited, suspended: counts.suspended },
              )}
            </span>
          )}
          {counts === null || (counts.sample ?? 0) === 0 ? null : (
            <span className="w-full text-body-sm text-fg-subtle" data-testid="team-sample-note">
              {t(
                'team.sampleNote',
                '{count} sample people came with an app’s sample data. They cannot sign in, and removing the sample data removes them.',
                { count: counts.sample ?? 0 },
              )}
            </span>
          )}
        </CardHeader>
        <CardBody className="p-0">
          {users.isPending ? (
            <div className="flex items-center justify-center gap-2 p-8 text-body-sm text-fg-muted">
              <Spinner size="sm" />
              {t('common.loading', 'Loading')}
            </div>
          ) : users.isError ? (
            <div className="p-4">
              <Alert
                role="alert"
                tone="danger"
                data-testid="team-list-error"
                title={t('team.listFailed.title', 'Could not load the directory')}
                body={users.error.message}
                action={
                  <Button variant="secondary" size="sm" onClick={() => void users.refetch()}>
                    {t('common.retry', 'Retry')}
                  </Button>
                }
              />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              compact
              preset={filtered ? 'no-matches' : 'no-data'}
              icon={<Users />}
              title={
                filtered
                  ? t('team.empty.filtered.title', 'No one matches these filters')
                  : t('team.empty.title', 'Only you have an account')
              }
              body={
                filtered
                  ? t('team.empty.filtered.body', 'Clear the filters to see the whole directory.')
                  : t('team.empty.body', 'Invite a teammate to give them their own sign-in and role.')
              }
              data-testid="team-empty"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-body-sm" data-testid="team-table">
                <thead>
                  <tr className="border-b border-border text-micro uppercase text-fg-subtle">
                    <th scope="col" className="px-4 py-2 text-start font-bold">
                      {t('team.column.person', 'Person')}
                    </th>
                    <th scope="col" className="px-4 py-2 text-start font-bold">
                      {t('team.column.status', 'Status')}
                    </th>
                    <th scope="col" className="px-4 py-2 text-start font-bold">
                      {t('team.column.roles', 'Roles')}
                    </th>
                    <th scope="col" className="px-4 py-2 text-start font-bold">
                      {t('team.column.teams', 'Teams')}
                    </th>
                    <th scope="col" className="px-4 py-2 text-start font-bold">
                      {t('team.column.lastSeen', 'Last seen')}
                    </th>
                    <th scope="col" className="px-4 py-2 text-end font-bold">
                      {t('team.column.actions', 'Actions')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((user) => (
                    <UserRow
                      key={user.id}
                      user={user}
                      teams={teamsOf.get(user.id) ?? []}
                      localeTag={localeTag}
                      now={now}
                      busy={setStatus.isPending || resend.isPending}
                      mayManageRoles={mayManageRoles}
                      mayEditRoles={mayEditRoles}
                      rolesRefused={roles.isError}
                      mayActOn={mayActOn(actor, user)}
                      isSelf={actor?.id === user.id}
                      onEditRoles={() => {
                        saveRoles.reset();
                        setEditingRoles(user);
                      }}
                      onResend={() => resend.mutate(user)}
                      // Suspending asks who takes their rows first; reactivating asks nothing.
                      onToggleSuspended={() =>
                        user.status === 'suspended' ? setStatus.mutate({ id: user.id, status: 'active' }) : setSuspending({ user, mode: 'suspend' })
                      }
                      onHandOn={() => setSuspending({ user, mode: 'later' })}
                      onRemove={() => {
                        remove.reset();
                        setRemoving(user);
                      }}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {users.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            variant="secondary"
            loading={users.isFetchingNextPage}
            onClick={() => void users.fetchNextPage()}
            data-testid="team-load-more"
          >
            {t('team.loadMore', 'Load more')}
          </Button>
        </div>
      ) : null}

      <InviteDialog
        open={inviteOpen}
        mayAssignRoles={mayManageRoles}
        roles={roleList}
        busy={create.isPending}
        error={create.error === null ? null : peopleFailureText(create.error)}
        onOpenChange={(open) => {
          setInviteOpen(open);
          if (!open) create.reset();
        }}
        onSubmit={(body) => create.mutate(body)}
      />

      {editingRoles === null ? null : (
        <RolesDialog
          key={editingRoles.id}
          user={editingRoles}
          roles={roleList}
          busy={saveRoles.isPending}
          error={saveRoles.error === null ? null : peopleFailureText(saveRoles.error)}
          onClose={() => {
            setEditingRoles(null);
            saveRoles.reset();
          }}
          onSave={(roleIds) => saveRoles.mutate({ id: editingRoles.id, roleIds })}
        />
      )}

      {suspending === null ? null : (
        <SuspendDialog
          key={`${suspending.user.id}-${suspending.mode}`}
          user={suspending.user}
          mode={suspending.mode}
          onClose={() => setSuspending(null)}
          onDone={async () => {
            setSuspending(null);
            await queryClient.invalidateQueries({ queryKey: TEAM_USERS_KEY });
          }}
        />
      )}

      {removing === null ? null : (
        <ConfirmModal
          open
          onOpenChange={(open) => {
            if (!open) {
              setRemoving(null);
              setTakerId('');
              remove.reset();
            }
          }}
          data-testid="team-remove-confirm"
          title={t('team.remove.title', 'Delete account permanently')}
          body={
            <>
              {t(
                'team.remove.body',
                'This erases {name}’s account, their preferences and their sign-in sessions, and blanks their name from the record of settings they changed. Suspending instead keeps all of it and only stops them signing in. This cannot be undone.',
                { name: removing.name },
              )}
              <p className="mt-2" data-testid="team-remove-keys">{t('team.apiKeys.revokedOnRemove', 'Any API keys {name} made are revoked.', { name: removing.name })}</p>
              {namedRows.data === undefined ? null : (
                <HandOverRows person={removing} rows={namedRows.data} mode="remove" takerId={takerId} onTaker={setTakerId} testId="team-remove-rows" />
              )}
              <CopiedLinks person={removing} links={removingLinks} checked={endLinks} onChange={setEndLinks} />
              {remove.error === null ? null : (
                <Alert
                  role="alert"
                  tone="danger"
                  className="mt-3"
                  data-testid="team-remove-error"
                  title={t('team.remove.failed', 'The account was not deleted')}
                  body={peopleFailureText(remove.error)}
                />
              )}
            </>
          }
          confirmWord={removing.email}
          promptLabel={t('team.remove.prompt', 'Type “{email}” to confirm', { email: removing.email })}
          confirmLabel={t('team.remove.confirm', 'Delete permanently')}
          cancelLabel={t('common.cancel', 'Cancel')}
          closeLabel={t('common.close', 'Close')}
          busy={remove.isPending}
          onConfirm={async () => {
            // The refusal renders in the dialog from `remove.error`; letting the
            // rejection escape would only make it an unhandled one.
            await remove.mutateAsync(removing).catch(() => undefined);
          }}
        />
      )}
    </PageSurface>
  );
}

/**
 * May the viewer change this account at all? Not when it holds Super Admin and
 * the viewer does not: `users.manage` is not a licence to suspend, delete,
 * re-role or re-invite the people who hold every permission there is — the
 * server refuses it with a 403 (`routes/users`), so the row does not offer it.
 * `null` (bootstrap still loading) offers nothing.
 */
function mayActOn(actor: { id: string; superAdmin: boolean } | null, user: UserDto): boolean {
  if (actor === null) return false;
  // A sample person is the sample data's: nothing about them is changed by hand (the server refuses it too).
  if (user.status === 'sample') return false;
  if (actor.superAdmin) return true;
  return !user.roles.some((role) => role.slug === 'super-admin');
}

function UserRow(props: {
  user: UserDto;
  /** The teams this person is in, and whether they lead each. */
  teams: readonly { name: string; lead: boolean }[];
  localeTag: string;
  now: number;
  busy: boolean;
  /** `PUT /users/:id/roles` also requires `system:roles:manage`. */
  mayManageRoles: boolean;
  /** The role list has loaded, so the Roles dialog has something to offer. */
  mayEditRoles: boolean;
  /** The role list came back 403/failed — the only signal we have for WHY. */
  rolesRefused: boolean;
  /** False on a Super Admin's row unless the viewer is one — see {@link mayActOn}. */
  mayActOn: boolean;
  /** The viewer's own row: the server refuses to suspend or delete it. */
  isSelf: boolean;
  onEditRoles: () => void;
  onResend: () => void;
  onToggleSuspended: () => void;
  /** A suspended person's rows, handed on afterwards. */
  onHandOn: () => void;
  onRemove: () => void;
}): ReactNode {
  const { user } = props;
  const lastSeen = formatSince(user.lastLoginAt, props.localeTag, props.now);
  const lastSeenExact = formatStamp(user.lastLoginAt, props.localeTag);

  return (
    <tr className="border-b border-border/60 last:border-0" data-testid="team-row">
      <td className="px-4 py-2.5">
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-fg">{user.name}</span>
          <span className="truncate text-caption text-fg-subtle">{user.email}</span>
        </div>
      </td>
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <StatusPill status={user.status} tone={userStatusTone(user.status)}>
            {statusLabel(user.status)}
          </StatusPill>
          {user.totpEnabled ? (
            <Badge tone="pos" title={t('team.twoFactorOn', 'Two-factor authentication is on')}>
              {t('team.twoFactorShort', '2FA')}
            </Badge>
          ) : null}
        </div>
      </td>
      <td className="px-4 py-2.5">
        {user.roles.length === 0 ? (
          <span className="text-fg-subtle">{t('team.noRoles', 'No roles')}</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {user.roles.map((role) => (
              <Tag key={role.id}>{role.name}</Tag>
            ))}
          </div>
        )}
      </td>
      <td className="px-4 py-2.5 text-fg-muted" data-testid="team-row-teams">
        {props.teams.length === 0 ? (
          <span className="text-fg-subtle">—</span>
        ) : (
          props.teams.map((team) => (team.lead ? t('team.teamLeads', '{team} (leads)', { team: team.name }) : team.name)).join(', ')
        )}
      </td>
      <td className="px-4 py-2.5 text-fg-muted">
        {lastSeen === null ? (
          <span className="text-fg-subtle">{t('team.neverSignedIn', 'Never signed in')}</span>
        ) : (
          <span title={lastSeenExact ?? undefined}>{lastSeen}</span>
        )}
      </td>
      <td className="px-4 py-2.5">
        <div className="flex flex-wrap justify-end gap-1">
          {props.mayActOn && props.mayManageRoles ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={props.busy || !props.mayEditRoles}
              // Only claim the reason once we actually have one: a still-loading
              // role list is disabled too, and telling that admin they lack a
              // permission they hold is worse than saying nothing.
              title={
                props.rolesRefused
                  ? t('team.rolesLocked', 'Changing roles needs the “Manage roles” permission.')
                  : undefined
              }
              onClick={props.onEditRoles}
            >
              {t('team.action.roles', 'Roles')}
            </Button>
          ) : null}
          {props.mayActOn && user.status === 'invited' ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={props.busy || user.signInLocked === true}
              title={user.signInLocked === true ? t('team.roles.signInLocked', 'This person holds permissions or rows you do not reach, so only somebody who reaches them can send a new link.') : undefined}
              onClick={props.onResend}
            >
              {t('team.action.resend', 'New link')}
            </Button>
          ) : null}
          {props.mayActOn && !props.isSelf && user.status === 'suspended' ? (
            <Button variant="ghost" size="sm" disabled={props.busy} onClick={props.onHandOn}>
              {t('team.action.handOn', 'Hand on rows')}
            </Button>
          ) : null}
          {props.mayActOn && !props.isSelf ? (
            <>
              <Button variant="ghost" size="sm" disabled={props.busy} onClick={props.onToggleSuspended}>
                {user.status === 'suspended'
                  ? t('team.action.reactivate', 'Reactivate')
                  : t('team.action.suspend', 'Suspend')}
              </Button>
              <Button variant="ghost" size="sm" disabled={props.busy} onClick={props.onRemove}>
                {t('team.action.remove', 'Delete')}
              </Button>
            </>
          ) : null}
        </div>
      </td>
    </tr>
  );
}
