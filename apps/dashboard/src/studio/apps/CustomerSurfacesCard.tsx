// SPDX-License-Identifier: MIT
/**
 * The app page's "Customer surfaces" card: the shops one install serves to
 * its customers (the open shop, a trade shop, a members' shop), each with its
 * domains and the one its mail links use, who may open it, its skin, and its
 * switch. Domains are still added on Hosted apps; here a domain is moved to a
 * surface and made its primary.
 *
 * Built to the P5 comp's surfaces section. Where it departs:
 *  1. The Skin select lists the skin packages attached to this install, "The
 *     shop's own look" and "Same as the install": a shop's built-in looks are
 *     the app's own and are set per surface in the app (Look). A surface that
 *     wears the shop's own look links to that screen.
 *  2. A group is the surface's own list of invited addresses, shown under it
 *     with an invite field, rather than a group picked from the app's groups:
 *     one group per surface, by invitation.
 *  3. Each domain carries a Surface select, so a host added on Hosted apps can
 *     be moved here; and a surface can be added and removed.
 *
 * Every row is the server's (`GET /surfaces/:address/customer-surfaces`).
 */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Alert, Badge, Button, DateInput, FormField, Input, MonoText, Select, Spinner, Textarea } from '@adminium/ui';
import { DoorOpen, ExternalLink, Globe, Mail, Trash2, UserPlus } from 'lucide-react';

import { t } from '../../i18n/t.js';
import type { StaffTarget } from '../../pages/staffLink.js';
import {
  SURFACES_QUERY_KEY,
  customerSurfacesKey,
  customerSurfacesQuery,
  domainsWith,
  inviteSurfaceMember,
  previewSurface,
  removeSurfaceMember,
  saveCustomerSurfaces,
  saveSurfaceDomains,
  surfaceInput,
  surfaceMembersKey,
  surfaceMembersQuery,
  surfacesQuery,
  type ComingSoonDto,
  type CustomerSurfaceDto,
  type CustomerSurfaceInput,
  type SurfaceAudience,
} from './hostedAppsApi.js';

/** A change to one surface; `undefined` sets a field back to the install's. */
type SurfacePatch = { [K in keyof CustomerSurfaceInput]?: CustomerSurfaceInput[K] | undefined };

const CARD = 'rounded-[14px] border border-border bg-surface px-[19px] py-[18px] shadow-sm';

/** The id a new surface gets from its name: lower-case words joined by hyphens, a letter first. */
export function surfaceIdFrom(name: string, taken: readonly string[]): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+|-+$/g, '')
    .slice(0, 28)
    .replace(/-+$/, '');
  const stem = base === '' ? 'surface' : base;
  let id = stem;
  for (let n = 2; taken.includes(id); n += 1) id = `${stem}-${String(n)}`;
  return id;
}

/** The longest message a coming-soon page shows (the server's `COMING_SOON_MESSAGE_MOST`). */
export const SOON_MESSAGE_MOST = 280;

/** Live, coming soon or closed: one or another. */
export type SurfaceState = 'live' | 'soon' | 'closed';

export function surfaceStateOf(surface: Pick<CustomerSurfaceDto, 'open' | 'soon'>): SurfaceState {
  if (!surface.open) return 'closed';
  return surface.soon === null || surface.soon === undefined ? 'live' : 'soon';
}

/** What a save sends to put a surface in a state: coming soon keeps what its page already says. */
export function statePatch(surface: Pick<CustomerSurfaceDto, 'soon'>, state: SurfaceState): { open: boolean; soon: ComingSoonDto | null } {
  if (state === 'closed') return { open: false, soon: null };
  if (state === 'live') return { open: true, soon: null };
  return { open: true, soon: surface.soon ?? { message: null, opensOn: null } };
}

function stateWord(surface: CustomerSurfaceDto): string {
  if (!surface.open) return t('studio:surfacesCard.state.closed', 'Closed');
  if (surface.soon !== null && surface.soon !== undefined) return t('studio:surfacesCard.state.soon', 'Coming soon');
  if (surface.audience === 'signed-in') return t('studio:surfacesCard.state.signedIn', 'Signed-in only');
  if (surface.audience === 'group') return t('studio:surfacesCard.state.group', 'Group only');
  return t('studio:surfacesCard.state.open', 'Open');
}

export function CustomerSurfacesCard({ address, appName, looks = null }: { address: string; appName: string; /** The app's own screen for its looks, when it has one this person may use. */ looks?: StaffTarget | null }) {
  const queryClient = useQueryClient();
  const surfaces = useQuery(customerSurfacesQuery(address));
  const map = useQuery(surfacesQuery());
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: customerSurfacesKey(address) });
    void queryClient.invalidateQueries({ queryKey: SURFACES_QUERY_KEY });
  };
  const failed = (cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause));

  const save = useMutation({
    mutationFn: (next: CustomerSurfaceInput[]) => saveCustomerSurfaces(address, next),
    onSuccess: (reply) => {
      setError(null);
      queryClient.setQueryData(customerSurfacesKey(address), reply);
    },
    onError: failed,
  });
  const moveDomain = useMutation({
    mutationFn: async (change: { host: string; surface?: string; primary?: true }) => {
      const domains = map.data?.domains ?? {};
      return saveSurfaceDomains(domainsWith(domains, change.host, change));
    },
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: failed,
  });

  if (surfaces.isPending) return <Spinner />;
  if (surfaces.isError) return null;
  const { surfaces: list, skins, most } = surfaces.data;
  const everyInstall = surfaces.data.everyInstall ?? null;
  // The skin "Same as the install" wears in this shop, by its name.
  const installSkin = surfaces.data.skins.find((skin) => skin.key === surfaces.data.installSkin)?.name ?? null;
  const busy = save.isPending || moveDomain.isPending;

  const change = (id: string, patch: SurfacePatch) => {
    save.mutate(
      list.map((surface) => {
        if (surface.id !== id) return surfaceInput(surface);
        const next: Record<string, unknown> = { ...surfaceInput(surface), ...patch };
        // A value set back to "the install's" is no value at all.
        for (const [field, value] of Object.entries(next)) if (value === undefined) delete next[field];
        return next as unknown as CustomerSurfaceInput;
      }),
    );
  };
  const remove = (id: string) => save.mutate(list.filter((surface) => surface.id !== id).map(surfaceInput));
  const add = (event: FormEvent) => {
    event.preventDefault();
    const name = newName.trim();
    if (name === '') return;
    const id = surfaceIdFrom(name, list.map((surface) => surface.id));
    save.mutate([...list.map(surfaceInput), { id, name, audience: 'open', open: true }], { onSuccess: () => setNewName('') });
  };
  const nameOf = (surface: CustomerSurfaceDto) => surface.name ?? appName;

  return (
    <section className={CARD} aria-labelledby="customer-surfaces-h">
      <div className="flex items-center gap-2">
        <Globe size={16} aria-hidden="true" className="text-fg-muted" />
        <h2 id="customer-surfaces-h" className="m-0 text-[15px] font-extrabold">
          {t('studio:surfacesCard.title', 'Customer surfaces')}
        </h2>
      </div>
      <p className="mt-1.5 text-[13px] text-fg-muted">
        {t('studio:surfacesCard.alwaysOpen', 'The legal pages and “Cancel a contract” stay open on every surface, even a closed one.')}
      </p>
      {error === null ? null : <Alert tone="danger" title={error} />}
      <div className="mt-3 flex flex-col gap-3">
        {list.map((surface) => (
          <SurfaceRow
            key={surface.id}
            address={address}
            surface={surface}
            name={nameOf(surface)}
            others={list.filter((other) => other.id !== surface.id).map((other) => ({ id: other.id, name: nameOf(other) }))}
            skins={skins}
            everyInstall={everyInstall}
            installSkin={installSkin}
            looks={looks}
            busy={busy}
            onChange={(patch) => change(surface.id, patch)}
            onRemove={surface.id === 'main' ? null : () => remove(surface.id)}
            onMove={(host, to) => moveDomain.mutate({ host, surface: to })}
            onPrimary={(host) => moveDomain.mutate({ host, primary: true })}
          />
        ))}
      </div>
      {list.length >= most ? null : (
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={add}>
          <FormField label={t('studio:surfacesCard.addLabel', 'Add a surface')} className="min-w-0 flex-[1_1_220px]">
            <Input
              value={newName}
              maxLength={60}
              placeholder={t('studio:surfacesCard.addPlaceholder', 'Trade')}
              onChange={(event) => setNewName(event.target.value)}
            />
          </FormField>
          <Button type="submit" variant="secondary" disabled={busy || newName.trim() === ''}>
            {t('studio:surfacesCard.add', 'Add')}
          </Button>
        </form>
      )}
    </section>
  );
}

/** To the app's own screen for its looks and colours: on its own address in a new tab, as the sidebar opens it. */
function LooksLink({ target, surface }: { target: StaffTarget; surface: string }) {
  const words = {
    className: 'inline-flex min-h-6 items-center gap-1 self-start text-[12.5px] font-semibold text-accent hover:underline',
    'aria-label': t('studio:surfacesCard.changeLookOf', 'Change the look: {name}', { name: surface }),
  };
  return target.external ? (
    <a href={target.href} target="_blank" rel="noreferrer" {...words}>
      {t('studio:surfacesCard.changeLook', 'Change the look')} <ExternalLink size={12} aria-hidden="true" />
    </a>
  ) : (
    <Link to={target.href} {...words}>
      {t('studio:surfacesCard.changeLook', 'Change the look')}
    </Link>
  );
}

function SurfaceRow(props: {
  address: string;
  surface: CustomerSurfaceDto;
  name: string;
  others: { id: string; name: string }[];
  skins: { key: string; name: string }[];
  /** The every-install switch: a surface on "Same as the install" wears it, and its select is locked. */
  everyInstall: { key: string; version: string } | null;
  /** What "Same as the install" wears in this shop, by name; null for the shop's own look. */
  installSkin: string | null;
  looks: StaffTarget | null;
  busy: boolean;
  onChange: (patch: SurfacePatch) => void;
  onRemove: (() => void) | null;
  onMove: (host: string, to: string) => void;
  onPrimary: (host: string) => void;
}) {
  const { surface, name, busy } = props;
  const heading = `surface-${surface.id}-h`;
  const skinValue = surface.skin === undefined ? '' : surface.skin === null ? '-' : surface.skin;
  // Under the every-install switch only a surface that follows its install is covered; one with its own pick keeps it.
  const locked = props.everyInstall !== null && surface.skin === undefined;
  const ownLook = surface.skin === null || (surface.skin === undefined && props.everyInstall === null && props.installSkin === null);
  const state = surfaceStateOf(surface);
  return (
    <article className="rounded-[12px] border border-border bg-surface-2 p-3.5" aria-labelledby={heading}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={heading} className="m-0 text-[14px] font-extrabold">
          {name}
        </h3>
        <Badge tone={state === 'soon' ? 'warn' : surface.open ? 'pos' : 'neutral'}>{stateWord(surface)}</Badge>
        <span className="flex-1" />
        <Select
          aria-label={t('studio:surfacesCard.stateLabel', 'State of {name}', { name })}
          wrapperClassName="w-40"
          value={state}
          disabled={busy}
          onChange={(event) => props.onChange(statePatch(surface, event.target.value as SurfaceState))}
        >
          <option value="live">{t('studio:surfacesCard.stateLive', 'Live')}</option>
          <option value="soon">{t('studio:surfacesCard.stateSoon', 'Coming soon')}</option>
          <option value="closed">{t('studio:surfacesCard.stateClosed', 'Closed')}</option>
        </Select>
      </div>

      {state === 'soon' && surface.soon !== null && surface.soon !== undefined ? (
        <ComingSoonEditor key={`${surface.soon.message ?? ''}|${surface.soon.opensOn ?? ''}`} address={props.address} surface={surface} soon={surface.soon} busy={busy} onSave={(soon) => props.onChange({ soon })} />
      ) : null}

      <div className="mt-2.5 flex flex-col gap-1.5">
        <span className="text-[11.5px] font-bold text-fg-muted">{t('studio:surfacesCard.domains', 'Domains')}</span>
        {surface.domains.length === 0 ? (
          <span className="text-[12.5px] text-fg-muted">
            {t('studio:surfacesCard.noDomain', 'No domain yet. Add one on Hosted apps, then move it here.')}
          </span>
        ) : (
          surface.domains.map((host) => (
            <div key={host} className="flex flex-wrap items-center gap-2">
              <MonoText className="text-[12.5px]">{host}</MonoText>
              {host === surface.primary ? (
                <Badge tone="accent">
                  <Mail size={11} aria-hidden="true" /> {t('studio:surfacesCard.primary', 'Primary · used in e-mail links')}
                </Badge>
              ) : (
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => props.onPrimary(host)}>
                  {t('studio:surfacesCard.makePrimary', 'Make primary')}
                </Button>
              )}
              {props.others.length === 0 ? null : (
                <Select
                  aria-label={t('studio:surfacesCard.moveLabel', 'Surface for {host}', { host })}
                  wrapperClassName="w-44"
                  value={surface.id}
                  disabled={busy}
                  onChange={(event) => props.onMove(host, event.target.value)}
                >
                  <option value={surface.id}>{name}</option>
                  {props.others.map((other) => (
                    <option key={other.id} value={other.id}>
                      {other.name}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          ))
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap gap-2.5">
        <FormField label={t('studio:surfacesCard.audience', 'Who can open it')} className="min-w-0 flex-[1_1_180px]">
          <Select value={surface.audience} disabled={busy} onChange={(event) => props.onChange({ audience: event.target.value as SurfaceAudience })}>
            <option value="open">{t('studio:surfacesCard.audienceOpen', 'Open to everyone')}</option>
            <option value="signed-in">{t('studio:surfacesCard.audienceSignedIn', 'Signed-in customers')}</option>
            <option value="group">{t('studio:surfacesCard.audienceGroup', 'Invited customers')}</option>
          </Select>
        </FormField>
        <div className="flex min-w-0 flex-[1_1_180px] flex-col gap-1.5">
          <FormField
            label={t('studio:surfacesCard.skin', 'Skin')}
            {...(locked ? { helper: t('studio:surfacesCard.skinServer', 'Chosen for every install of this app in Add-ons › Skins: {skin}', { skin: props.everyInstall?.key ?? '' }) } : {})}
          >
            <Select
              value={skinValue}
              disabled={busy || locked}
              onChange={(event) => {
                const value = event.target.value;
                props.onChange({ skin: value === '' ? undefined : value === '-' ? null : value });
              }}
            >
              <option value="">{props.installSkin === null ? t('studio:surfacesCard.skinInstall', 'Same as the install') : t('studio:surfacesCard.skinInstallNamed', 'Same as the install ({skin})', { skin: props.installSkin })}</option>
              <option value="-">{t('studio:surfacesCard.skinNone', 'The shop’s own look')}</option>
              {props.skins.map((skin) => (
                <option key={skin.key} value={skin.key}>
                  {skin.name}
                </option>
              ))}
            </Select>
          </FormField>
          {ownLook && props.looks !== null ? <LooksLink target={props.looks} surface={name} /> : null}
        </div>
      </div>

      {surface.audience === 'group' ? <MembersList address={props.address} surface={surface.id} /> : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px] text-fg-muted">
        <DoorOpen size={13} aria-hidden="true" />
        {state === 'soon'
          ? t('studio:surfacesCard.soonStill', 'Coming soon: visitors see the opening page, with the legal notice and privacy texts. Payment services and e-mail links keep working.')
          : surface.open
            ? t('studio:surfacesCard.alwaysHere', 'Always open here: the legal pages and “Cancel a contract”.')
            : t('studio:surfacesCard.closedStill', 'Closed, but still open: the legal pages and “Cancel a contract”.')}
      </div>

      {props.onRemove === null ? null : (
        <div className="mt-2 flex justify-end">
          <Button variant="ghost" size="sm" disabled={busy || surface.domains.length > 0} onClick={props.onRemove}>
            <Trash2 size={13} aria-hidden="true" /> {t('studio:surfacesCard.remove', 'Remove surface')}
          </Button>
        </div>
      )}
    </article>
  );
}

/**
 * A coming-soon surface's page: the owner's message and opening day, saved
 * together, and "Preview the site" — a one-use address on the surface's own
 * domain that lets this person see the shop as it will be (`POST …/preview`).
 */
function ComingSoonEditor(props: { address: string; surface: CustomerSurfaceDto; soon: ComingSoonDto; busy: boolean; onSave: (soon: ComingSoonDto) => void }) {
  const { surface, soon } = props;
  const [message, setMessage] = useState(soon.message ?? '');
  const [opensOn, setOpensOn] = useState(soon.opensOn ?? '');
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const changed = message.trim() !== (soon.message ?? '') || opensOn !== (soon.opensOn ?? '');
  const reachable = surface.domains.length > 0 || surface.id === 'main';
  const preview = async () => {
    setError(null);
    setOpening(true);
    // Opened at once, on the click: a tab opened after the answer would be taken for a pop-up.
    const tab = window.open('', '_blank');
    try {
      const { url } = await previewSurface(props.address, surface.id);
      if (tab === null) {
        window.location.assign(url);
        return;
      }
      tab.opener = null;
      tab.location.href = url;
    } catch (cause: unknown) {
      tab?.close();
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setOpening(false);
    }
  };
  return (
    <div className="mt-2.5 flex flex-col gap-2 rounded-[10px] border border-border bg-surface p-3">
      <p className="m-0 text-[12.5px] text-fg-muted">
        {t('studio:surfacesCard.soonHelp', 'Visitors see a page with your business name, this message, the opening day and links to your legal notice and privacy texts. Nothing of the shop opens until you set it live.')}
      </p>
      <FormField label={t('studio:surfacesCard.soonMessage', 'Message on the page')} className="min-w-0">
        <Textarea value={message} maxLength={SOON_MESSAGE_MOST} rows={2} disabled={props.busy} onChange={(event) => setMessage(event.target.value)} />
      </FormField>
      <div className="flex flex-wrap items-end gap-2">
        <FormField label={t('studio:surfacesCard.soonOpensOn', 'Opening day')} className="min-w-0 flex-[0_1_200px]">
          <DateInput value={opensOn} disabled={props.busy} onChange={(event) => setOpensOn(event.target.value)} />
        </FormField>
        <Button variant="secondary" disabled={props.busy || !changed} onClick={() => props.onSave({ message: message.trim() === '' ? null : message.trim(), opensOn: opensOn === '' ? null : opensOn })}>
          {t('studio:surfacesCard.soonSave', 'Save the page')}
        </Button>
        <span className="flex-1" />
        <Button variant="ghost" disabled={props.busy || opening || !reachable} onClick={() => void preview()}>
          <ExternalLink size={13} aria-hidden="true" /> {t('studio:surfacesCard.preview', 'Preview the site')}
        </Button>
      </div>
      <p className="m-0 text-[12px] text-fg-muted">
        {reachable
          ? t('studio:surfacesCard.previewHelp', 'The preview opens in a new tab for a few hours, for people with this app’s staff access. Orders placed while previewing are real.')
          : t('studio:surfacesCard.previewNoDomain', 'Map a domain to this surface to preview it.')}
      </p>
      {error === null ? null : <Alert tone="danger" title={error} />}
    </div>
  );
}

function MembersList({ address, surface }: { address: string; surface: string }) {
  const queryClient = useQueryClient();
  const members = useQuery(surfaceMembersQuery(address, surface));
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [told, setTold] = useState<{ tone: 'pos' | 'warn'; text: string } | null>(null);
  const done = () => {
    setError(null);
    void queryClient.invalidateQueries({ queryKey: surfaceMembersKey(address, surface) });
    void queryClient.invalidateQueries({ queryKey: customerSurfacesKey(address) });
  };
  const invite = useMutation({
    mutationFn: (value: string) => inviteSurfaceMember(address, surface, value),
    onSuccess: (reply) => {
      setEmail('');
      setTold(
        reply.mail === 'sent'
          ? { tone: 'pos', text: t('studio:surfacesCard.inviteSent', 'Invitation sent to {email}.', { email: reply.member.email }) }
          : reply.mail === 'held'
            ? { tone: 'warn', text: t('studio:surfacesCard.inviteHeld', '{email} is on the list. Several invitations went to this address just now, so no e-mail went this time.', { email: reply.member.email }) }
            : { tone: 'warn', text: t('studio:surfacesCard.inviteNoMail', '{email} is on the list, but no invitation e-mail could go. Check that this surface has a domain, the app signs customers in by e-mail, and e-mail is set up.', { email: reply.member.email }) },
      );
      done();
    },
    onError: (cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)),
  });
  const remove = useMutation({ mutationFn: (id: string) => removeSurfaceMember(address, surface, id), onSuccess: done });

  return (
    <div className="mt-2.5 flex flex-col gap-1.5">
      <span className="text-[11.5px] font-bold text-fg-muted">
        {t('studio:surfacesCard.members', 'Invited ({n})', { n: members.data?.members.length ?? 0 })}
      </span>
      <p className="m-0 text-[12px] text-fg-muted">
        {t('studio:surfacesCard.membersHelp', 'They sign in with the address invited, on this surface’s domain. Taking someone off shuts it to them at once.')}
      </p>
      {(members.data?.members ?? []).map((member) => (
        <div key={member.id} className="flex items-center gap-2">
          <MonoText className="min-w-0 flex-1 truncate text-[12.5px]">{member.email}</MonoText>
          <Button
            variant="ghost"
            size="sm"
            disabled={remove.isPending}
            aria-label={t('studio:surfacesCard.removeMember', 'Take {email} off', { email: member.email })}
            onClick={() => remove.mutate(member.id)}
          >
            <Trash2 size={13} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (email.trim() !== '') invite.mutate(email.trim());
        }}
      >
        <FormField label={t('studio:surfacesCard.inviteLabel', 'Invite by e-mail')} className="min-w-0 flex-[1_1_220px]">
          <Input type="email" value={email} maxLength={254} onChange={(event) => setEmail(event.target.value)} />
        </FormField>
        <Button type="submit" variant="secondary" disabled={invite.isPending || email.trim() === ''}>
          <UserPlus size={13} aria-hidden="true" /> {t('studio:surfacesCard.invite', 'Invite')}
        </Button>
      </form>
      {told === null ? null : <Alert tone={told.tone} title={told.text} />}
      {error === null ? null : <Alert tone="danger" title={error} />}
    </div>
  );
}
