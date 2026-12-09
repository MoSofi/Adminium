// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site's icons (`@adminium/site`'s `SITE_ICONS`), drawn: each name the
 * format takes, by its Lucide face. What a visitor's page and the canvas give
 * the renderer's `icon` slot; a name the format does not have draws nothing.
 * Always beside words, so each is hidden from a screen reader.
 */
import type { ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Coffee,
  Gift,
  Heart,
  House,
  Info,
  Leaf,
  Lock,
  Mail,
  MapPin,
  Menu,
  Move,
  Music,
  Phone,
  Scissors,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  ThumbsUp,
  Truck,
  Users,
  Utensils,
  VolumeX,
  Wind,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { SiteIcon } from '@adminium/site';

export const SITE_ICON_FACES: Readonly<Record<SiteIcon, LucideIcon>> = {
  check: Check,
  star: Star,
  heart: Heart,
  'shield-check': ShieldCheck,
  clock: Clock,
  calendar: Calendar,
  'map-pin': MapPin,
  phone: Phone,
  mail: Mail,
  truck: Truck,
  leaf: Leaf,
  sparkles: Sparkles,
  zap: Zap,
  wind: Wind,
  'volume-x': VolumeX,
  move: Move,
  users: Users,
  wrench: Wrench,
  'thumbs-up': ThumbsUp,
  lock: Lock,
  'arrow-right': ArrowRight,
  'arrow-left': ArrowLeft,
  'chevron-right': ChevronRight,
  menu: Menu,
  search: Search,
  'shopping-bag': ShoppingBag,
  utensils: Utensils,
  coffee: Coffee,
  scissors: Scissors,
  camera: Camera,
  music: Music,
  gift: Gift,
  home: House,
  info: Info,
};

/** The renderer's `icon` slot: the icon by its name, sized by the text it sits in; null for a name the format does not have. */
export function siteIcon(name: string): ReactNode {
  const Face = Object.hasOwn(SITE_ICON_FACES, name) ? SITE_ICON_FACES[name as SiteIcon] : undefined;
  return Face === undefined ? null : <Face aria-hidden="true" focusable="false" width="1em" height="1em" />;
}

/**
 * The renderer's `money` slot: an amount in the page's language and the
 * currency given (the part's own, else the install's), or the amount alone
 * when there is no currency to say. A value that is no number is drawn as it
 * came.
 */
export function siteMoney(language: string, fallback: string | null): (value: unknown, currency: string | undefined) => string {
  return (value, currency) => {
    const amount = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
    if (!Number.isFinite(amount)) return value === null || value === undefined ? '' : String(value);
    const code = currency ?? fallback;
    try {
      return code === null ? new Intl.NumberFormat(language, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount) : new Intl.NumberFormat(language, { style: 'currency', currency: code }).format(amount);
    } catch {
      return amount.toFixed(2);
    }
  };
}
