// SPDX-License-Identifier: MIT
/**
 * The few small pieces every page under `/x/` draws: an icon, a mail link and
 * a wait in words. A file of their own, so that a page with no form on it
 * does not load the form (`FormBody.tsx`) for them.
 */
import type { ReactNode } from 'react';
import { LoaderCircle, Mail, type LucideIcon } from 'lucide-react';

export function Icon({ of: Of, size = 18 }: { of: LucideIcon | 'spinner'; size?: number }): ReactNode {
  if (Of === 'spinner') return <LoaderCircle className="x-icon x-spin" size={size} strokeWidth={2} aria-hidden="true" />;
  return <Of className="x-icon" size={size} strokeWidth={2} aria-hidden="true" />;
}

export function MailLink({ email, icon = false }: { email: string; icon?: boolean }): ReactNode {
  return (
    <a href={`mailto:${email}`} className={icon ? 'x-contact' : undefined}>
      {icon ? <Icon of={Mail} size={16} /> : null}
      <bdi dir="ltr">{email}</bdi>
    </a>
  );
}

/** A wait in seconds, said as the page's language says "in an hour". */
export function waitWords(seconds: number | null, tag: string, day = false): string {
  const rtf = new Intl.RelativeTimeFormat(tag, { numeric: 'auto' });
  // A day's cap opens again tomorrow, whatever the hours.
  if (day) return rtf.format(1, 'day');
  const s = seconds === null || seconds <= 0 ? 3600 : seconds;
  return s >= 3600 ? rtf.format(Math.ceil(s / 3600), 'hour') : rtf.format(Math.max(1, Math.ceil(s / 60)), 'minute');
}
