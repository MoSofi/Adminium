// SPDX-License-Identifier: MIT
/**
 * A CHILD'S OWN SIGN-IN, from an age the app says (`guardians.adds.login`).
 *
 * A child a guardian added has no address, so nobody signs in as them. Once
 * old enough, their guardian names an address, and Adminium mails it a link.
 * The address becomes the child's only when that link is opened and Continue
 * pressed: whoever holds the mailbox said yes, and is signed in as the child
 * from then on. Until then nothing about the child changed.
 *
 * ── WHAT IS HELD WHEN IT OPENS ─────────────────────────────────────────────
 * Everything is asked again, not only when the link was asked for: the
 * guardian still follows the child, the child is still old enough and still
 * has no address, and the address is nobody else's. The address is written
 * where none is, in one conditional statement, so of two links one is kept.
 *
 * ── CAPS ───────────────────────────────────────────────────────────────────
 * One link open per child: another address takes the earlier one back, so a
 * mistyped address opens nothing once it is put right. Per address, as any
 * invitation: three in fifteen minutes, ten a day, whoever asks; and who asks
 * has a share of their own (`family-mail.ts`). An address somebody signs in
 * with already is sent nothing, and the guardian is told the same as for any
 * other: the asking is kept as any other is, with a link nobody was given.
 *
 * ── THE GUARDIANS ARE TOLD ─────────────────────────────────────────────────
 * A sign-in gives away everything of the child's that the app shows. So every
 * guardian who follows the child is mailed that one was asked for, and to
 * which address, half hidden: whoever finds a session left open cannot do it
 * unseen. Any of them takes it back until it is used ({@link takeBackChildLogin});
 * after that it is the office's to put right.
 *
 * ── TYPED ON THE SIGN-IN PAGE INSTEAD ──────────────────────────────────────
 * A child who types the address there, and does not open the mail, would be
 * somebody new: an empty account would take the address, and the invitation
 * find it taken. So while one waits for an address ({@link childLoginsFor}),
 * no public write makes a person for it, and asking to sign in sends the
 * invitation once more ({@link sendChildLoginAgain}). The page is answered as
 * for every address, before anything about it is known, and the asking is
 * counted as every address's is.
 *
 * Whoever reads the mailbox decides, not whoever typed it into an invitation:
 * the same mail offers an account of their own, which ends what waits. So
 * nobody keeps an address from its owner by inviting it.
 */
import { createHash, randomBytes } from 'node:crypto';

import { publicChallengesRepo, settingsRepo, type DsnCrypto, type MetaDb, type PublicChallenge } from '@adminium/meta';

import type { ConnectionManager } from '../connections/manager.js';
import { CHILD_LOGINS_BLOCK, childLoginAgainLines, childLoginAskedLines, childLoginLines, translatorForLocale } from '../email/builtins.js';
import { CHILD_LOGIN_AGAIN_TEMPLATE_KEY, CHILD_LOGIN_ASKED_TEMPLATE_KEY, CHILD_LOGIN_TEMPLATE_KEY, enqueueEmail } from '../email/send.js';
import { appContact } from '../outbox/sender.js';
import { hashAddress, maskAddress, normaliseAddress, plausibleAddress } from './claim-code.js';
import { linkFreeText } from './plain-text.js';
import { linkSubject, newLinkToken, openPointer, OWN_ACCOUNT_PURPOSE, sealPointer } from './sign-in-link.js';
import { INVITE_SENDS_15M, INVITE_SENDS_DAY, INVITE_TTL_DAYS, INVITE_TTL_MS } from './surface-invite.js';

/** The challenge purpose such a link is kept under; and that of the mark each mail leaves on its address. */
export const CHILD_LOGIN_PURPOSE = 'child-login';
/** Notes such a link under the address it was sent to. */
const FOR_PURPOSE = 'child-login-for';
const SENT_PURPOSE = 'child-login-sent';
const STAND_IN_PURPOSE = 'child-login-stand-in';

/** What a link opens: the child by their key, the address it was sent to, and the guardian who asked. */
export interface ChildLogin {
  child: string;
  address: string;
  guardian: string;
}

const childSubject = (connectionId: string, tableId: string, child: string): string => `child:${createHash('sha256').update(JSON.stringify([connectionId, tableId, child])).digest('hex')}`;

export interface ChildLoginDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  crypto: DsnCrypto;
  addressSecret: Buffer;
}

/** A name typed by a person goes into a stranger's mail only as a name: anything else, and nobody is named. */
const plainName = (name: string | null): string | null => (name !== null && name.trim() !== '' && linkFreeText(name) ? name.trim() : null);

/** Ends what was asked for a child, and what was being copied from it at that moment: looked for until there is nothing left. */
async function endAsked(challenges: ReturnType<typeof publicChallengesRepo>, subject: string, now: number): Promise<void> {
  for (let i = 0; i < 10 && (await challenges.revokePurpose(subject, CHILD_LOGIN_PURPOSE, now)) > 0; i += 1);
}

/** Whether an address had as many of these mails as it may for now: a first one and one sent again count alike. */
const hadEnough = async (challenges: ReturnType<typeof publicChallengesRepo>, mailbox: string, now: number): Promise<boolean> =>
  (await challenges.sentSince(mailbox, now - 15 * 60_000, SENT_PURPOSE)) >= INVITE_SENDS_15M || (await challenges.sentSince(mailbox, now - 24 * 60 * 60_000, SENT_PURPOSE)) >= INVITE_SENDS_DAY;

/**
 * How long the link to an account of one's own works: as long as a mail counts towards the day's most, so an address
 * that is sent no more today has one that works in its mailbox.
 */
const OWN_ACCOUNT_TTL_MS = 24 * 60 * 60_000;

/** The way out every one of these mails carries: an account of the reader's own, which ends what waits for the address. */
async function ownAccountLink(deps: ChildLoginDeps, input: { keyId: string; ref: string; address: string; base: string; surface: string | null; now: number }): Promise<string> {
  const { token, hash } = newLinkToken();
  const destinationHash = hashAddress(deps.addressSecret, input.address);
  await publicChallengesRepo(deps.meta).create(
    {
      keyId: input.keyId,
      ref: input.ref,
      destinationHash,
      codeHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
      expiresAt: input.now + OWN_ACCOUNT_TTL_MS,
      sessionId: null,
      purpose: OWN_ACCOUNT_PURPOSE,
      newDestinationEnc: sealPointer(deps.crypto, input.address),
      subject: linkSubject(destinationHash),
      tokenHash: hash,
      surface: input.surface,
    },
    input.now,
  );
  return `${input.base}/c#${token}`;
}

/** Mails the address the link that makes it the child's own; `held`: it had as many as it may for now, or (`silent`) is sent nothing at all. */
export async function sendChildLogin(
  deps: ChildLoginDeps,
  input: { keyId: string; appKey: string | null; ref: string; connectionId: string; tableId: string; login: ChildLogin; by: string | null; child: string | null; base: string; surface: string | null; locale: string; now: number; silent: boolean },
): Promise<'sent' | 'held' | 'no-mail'> {
  const challenges = publicChallengesRepo(deps.meta);
  const { now, login } = input;
  const address = normaliseAddress(login.address);
  const destinationHash = hashAddress(deps.addressSecret, address);
  const mailbox = linkSubject(destinationHash);
  const silent = input.silent || (await hadEnough(challenges, mailbox, now));
  if (!silent) await challenges.mark({ keyId: input.keyId, ref: input.ref, sessionId: null, subject: mailbox, purpose: SENT_PURPOSE }, now);
  const subject = childSubject(input.connectionId, input.tableId, login.child);
  await endAsked(challenges, subject, now);
  const { token, hash } = newLinkToken();
  const made = await challenges.create(
    {
      keyId: input.keyId,
      ref: input.ref,
      destinationHash,
      // No code: it is opened by its link only.
      codeHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
      expiresAt: now + INVITE_TTL_MS,
      sessionId: null,
      purpose: CHILD_LOGIN_PURPOSE,
      newDestinationEnc: sealPointer(deps.crypto, JSON.stringify({ ...login, address } satisfies ChildLogin)),
      subject,
      tokenHash: hash,
      surface: input.surface,
    },
    now,
  );
  await challenges.noteUnder(addressSubject(deps, input, address), FOR_PURPOSE, made, now);
  if (silent) return 'held';
  const ownLink = await ownAccountLink(deps, { ...input, address });
  const appName = await appNameOf(deps, input);
  const names = { by: plainName(input.by), child: plainName(input.child) };
  const send = async (locale: string) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    return await enqueueEmail({ meta: deps.meta }, { to: address, templateKey: CHILD_LOGIN_TEMPLATE_KEY, locale, vars: { appName, link: `${input.base}/c#${token}`, ownLink, ...childLoginLines(t, names) }, counts: { days: INVITE_TTL_DAYS } });
  };
  if ((await send(input.locale)) !== null) return 'sent';
  return input.locale !== 'en_US' && (await send('en_US')) !== null ? 'sent' : 'no-mail';
}

const appNameOf = async (deps: ChildLoginDeps, input: { appKey: string | null; connectionId: string }): Promise<string> =>
  (input.appKey === null ? null : await appContact(deps.meta, deps.manager, input.appKey, input.connectionId))?.name ?? String((await settingsRepo(deps.meta).get('branding.appName')) ?? 'Adminium');

const addressSubject = (deps: Pick<ChildLoginDeps, 'addressSecret'>, at: { connectionId: string; tableId: string }, address: string): string =>
  `child-for:${createHash('sha256').update(JSON.stringify([at.connectionId, at.tableId, hashAddress(deps.addressSecret, address)])).digest('hex')}`;

/** The sign-ins asked for a child that wait for this address, newest first. The same one question for every address. */
export async function childLoginsFor(deps: Pick<ChildLoginDeps, 'meta' | 'addressSecret'>, at: { connectionId: string; tableId: string }, address: string, now: number): Promise<PublicChallenge[]> {
  return await publicChallengesRepo(deps.meta).openUnder(addressSubject(deps, at, address), FOR_PURPOSE, now);
}

/** One invitation that waits, as it is sent again. */
export interface WaitingLogin {
  challenge: PublicChallenge;
  login: ChildLogin;
  /** Who asks, by name and by address, and the child it is for: as they stand now. */
  by: string | null;
  from: string | null;
  child: string | null;
}

/**
 * Every waiting invitation sent to its address again, in one mail, because
 * somebody asked to sign in with it, beside a way to an account of their own.
 * All of them, since anybody may invite an address and take any name: the
 * reader chooses, and nothing is chosen for them by being the newest. The
 * links sent before go on working, and these no longer than they do: asking
 * again and again keeps nothing waiting. `held`: the address had as many as it
 * may for now, or nothing waits any more.
 */
export async function sendChildLoginAgain(
  deps: ChildLoginDeps,
  input: { keyId: string; appKey: string | null; ref: string; connectionId: string; tableId: string; address: string; waiting: readonly WaitingLogin[]; base: string; surface: string; locale: string; now: number },
): Promise<'sent' | 'held' | 'no-mail'> {
  const challenges = publicChallengesRepo(deps.meta);
  const { now } = input;
  const address = normaliseAddress(input.address);
  const destinationHash = hashAddress(deps.addressSecret, address);
  const mailbox = linkSubject(destinationHash);
  if (await hadEnough(challenges, mailbox, now)) return 'held';
  const lines: { by: string | null; from: string | null; child: string | null; link: string }[] = [];
  for (const one of input.waiting) {
    const { token, hash } = newLinkToken();
    const made = await challenges.create(
      {
        keyId: input.keyId,
        ref: input.ref,
        destinationHash,
        codeHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
        expiresAt: Number(one.challenge.expiresAt),
        sessionId: null,
        purpose: CHILD_LOGIN_PURPOSE,
        newDestinationEnc: sealPointer(deps.crypto, JSON.stringify({ ...one.login, address } satisfies ChildLogin)),
        subject: childSubject(input.connectionId, input.tableId, one.login.child),
        tokenHash: hash,
        surface: input.surface,
      },
      now,
    );
    // Taken back since it was read: the copy, which that did not see, goes too ({@link endAsked} looks again for one it did not).
    if (!(await challenges.stillOpen(one.challenge.id))) {
      await challenges.consume(made.id, now);
      continue;
    }
    await challenges.noteUnder(addressSubject(deps, input, address), FOR_PURPOSE, made, now);
    lines.push({ by: plainName(one.by), from: one.from === null ? null : maskAddress(one.from), child: plainName(one.child), link: `${input.base}/c#${token}` });
  }
  if (lines.length === 0) return 'held';
  await challenges.mark({ keyId: input.keyId, ref: input.ref, sessionId: null, subject: mailbox, purpose: SENT_PURPOSE }, now);
  const ownLink = await ownAccountLink(deps, { ...input, address });
  const appName = await appNameOf(deps, input);
  const send = async (locale: string) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    const { severalLine, rows } = childLoginAgainLines(t, lines);
    return await enqueueEmail({ meta: deps.meta }, { to: address, templateKey: CHILD_LOGIN_AGAIN_TEMPLATE_KEY, locale, vars: { appName, ownLink, severalLine }, rows: { [CHILD_LOGINS_BLOCK]: rows } });
  };
  return (await send(input.locale)) !== null || (input.locale !== 'en_US' && (await send('en_US')) !== null) ? 'sent' : 'no-mail';
}

/**
 * Ends every sign-in that waits for an address: its owner made an account of
 * their own. Set aside, not taken back: whoever asked goes on seeing it wait
 * until its day, as they do for an address that was on file all along.
 */
export async function endChildLoginsFor(deps: Pick<ChildLoginDeps, 'meta' | 'addressSecret'>, at: { connectionId: string; tableId: string }, address: string, now: number): Promise<void> {
  const challenges = publicChallengesRepo(deps.meta);
  for (const one of await childLoginsFor(deps, at, address, now)) await challenges.setAside(one.id, now);
}

/** The key of the person who stands where an address waits for its own (`routes/public/index.ts`, `standInFor`); null for none yet. */
export const standInOf = (deps: Pick<ChildLoginDeps, 'meta' | 'addressSecret'>, at: { connectionId: string; tableId: string }, address: string, now: number): Promise<string | null> =>
  publicChallengesRepo(deps.meta).notedKey(addressSubject(deps, at, address), STAND_IN_PURPOSE, now);
export const keepStandIn = (deps: Pick<ChildLoginDeps, 'meta' | 'addressSecret'>, at: { connectionId: string; tableId: string; keyId: string }, address: string, key: string, now: number): Promise<void> =>
  publicChallengesRepo(deps.meta).noteKey(addressSubject(deps, at, address), STAND_IN_PURPOSE, { keyId: at.keyId, key, expiresAt: now + 30 * 24 * 60 * 60_000 }, now);

/** Tells each guardian that a sign-in was asked for, whether or not anything was sent. Answers how many mails were queued. */
export async function tellGuardians(deps: ChildLoginDeps, input: { appKey: string | null; connectionId: string; guardians: readonly { address: string; locale: string }[]; child: string | null; address: string; page: string }): Promise<number> {
  const appName = await appNameOf(deps, input);
  const child = plainName(input.child);
  let told = 0;
  for (const { address, locale } of input.guardians) {
    if (!plausibleAddress(address)) continue;
    const send = async (language: string) => {
      const { t } = await translatorForLocale(deps.meta, language);
      return await enqueueEmail({ meta: deps.meta }, { to: normaliseAddress(address), templateKey: CHILD_LOGIN_ASKED_TEMPLATE_KEY, locale: language, vars: { appName, link: input.page, ...childLoginAskedLines(t, { child, address: maskAddress(input.address) }) }, counts: { days: INVITE_TTL_DAYS } });
    };
    if ((await send(locale)) !== null || (locale !== 'en_US' && (await send('en_US')) !== null)) told += 1;
  }
  return told;
}

/** The sign-in asked for a child and not used yet: the address, half hidden, and until when it may be used. Null when none is. */
export async function askedChildLogin(deps: Pick<ChildLoginDeps, 'meta' | 'crypto' | 'addressSecret'>, at: { connectionId: string; tableId: string; child: string }, now: number): Promise<{ to: string; until: number } | null> {
  const open = await publicChallengesRepo(deps.meta).openFor(childSubject(at.connectionId, at.tableId, at.child), CHILD_LOGIN_PURPOSE, now);
  // One set aside is told as it was made.
  const login = open === null ? null : childLoginOf(deps, { ...open, clearedAt: null });
  return open === null || login === null ? null : { to: maskAddress(login.address), until: Number(open.expiresAt) };
}

/** Takes back the sign-in asked for a child: its link opens nothing from now on. */
export async function takeBackChildLogin(meta: MetaDb, at: { connectionId: string; tableId: string; child: string }, now: number): Promise<void> {
  await endAsked(publicChallengesRepo(meta), childSubject(at.connectionId, at.tableId, at.child), now);
}

/** What such a challenge opens; null when it is not one, or its sealed address no longer is what it was made for. */
export function childLoginOf(deps: Pick<ChildLoginDeps, 'crypto' | 'addressSecret'>, challenge: PublicChallenge): ChildLogin | null {
  if (challenge.purpose !== CHILD_LOGIN_PURPOSE || challenge.clearedAt !== null) return null;
  const pointer = openPointer(deps.crypto, challenge.newDestinationEnc);
  if (typeof pointer !== 'string') return null;
  try {
    const login = JSON.parse(pointer) as Partial<ChildLogin>;
    if (typeof login.child !== 'string' || typeof login.address !== 'string' || typeof login.guardian !== 'string') return null;
    return hashAddress(deps.addressSecret, login.address) === challenge.destinationHash ? { child: login.child, address: login.address, guardian: login.guardian } : null;
  } catch {
    return null;
  }
}
