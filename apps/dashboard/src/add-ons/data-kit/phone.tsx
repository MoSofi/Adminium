// SPDX-License-Identifier: MIT
/**
 * THE PHONE PARTS: a map, a signature pad and a field of photos for an
 * add-on's page. They are the parts an app's own screens mount
 * (`kit-host/parts`), so a driver signs on the same pad wherever they are.
 *
 * Each part's code is fetched when it is first drawn, and it draws itself
 * inside an element of the page. What an app's screen hands a part from its
 * side's config, the dashboard hands it here: the language, the direction,
 * where maps come from, and the real table behind the add-on's short name. A
 * page can name no table but its add-on's own.
 *
 * A part is told only what changed. It keeps some of its props itself (the
 * pin the person picked, a pin's new spot until the rows are read again), and
 * a page that is drawn again for another reason must not undo that.
 */
import type { MapViewPin, MapViewProps, OfflineBarProps, PhotoInputProps, SignaturePadProps } from '@adminium/add-on-contracts/runtime';
import { useTheme } from '@adminium/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';

import { api, csrfHeaders } from '../../app/api.js';
import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { t } from '../../i18n/t.js';
import type { KitMounted, KitPartProps, MapPin, MapWay } from '../../kit-host/contract.js';
import { useLocaleTag } from '../locale.js';
import { useAddOnKept } from './context.js';
import { resolveOwnTable, useKit } from './resolve.js';

type PhonePart = 'map' | 'signature' | 'photos' | 'offline';
type Mount<N extends PhonePart> = (element: Element, props: KitPartProps[N]) => Promise<KitMounted<KitPartProps[N]>>;
type AnyFunction = (...args: unknown[]) => unknown;

const LOAD: { readonly [N in PhonePart]: () => Promise<{ default: Mount<N> }> } = {
  map: () => import('../../kit-host/parts/map.js'),
  signature: () => import('../../kit-host/parts/signature.js'),
  photos: () => import('../../kit-host/parts/photos.js'),
  offline: () => import('../../kit-host/parts/offline.js'),
};

/** One fetch of each part's code, however many of it a page draws at once. A fetch that failed is tried again by the next one drawn. */
const loading = new Map<PhonePart, Promise<{ default: unknown }>>();
function load<N extends PhonePart>(name: N): Promise<{ default: Mount<N> }> {
  let one = loading.get(name);
  if (one === undefined) {
    one = LOAD[name]().catch((cause: unknown) => {
      loading.delete(name);
      throw cause;
    });
    loading.set(name, one);
  }
  return one as Promise<{ default: Mount<N> }>;
}

/** Whether two values say the same: a list written out again on each draw is no change. A thing with functions of its own (a queue) is only ever itself. */
const plain = (value: object): boolean => !Object.values(value).some((one) => typeof one === 'function');
const same = (a: unknown, b: unknown): boolean => Object.is(a, b) || (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && plain(a) && plain(b) && JSON.stringify(a) === JSON.stringify(b));

/** One part, mounted for as long as the page draws it. */
function Part<N extends PhonePart>({ name, props }: { name: N; props: KitPartProps[N] }): ReactNode {
  const box = useRef<HTMLDivElement | null>(null);
  const mounted = useRef<KitMounted<KitPartProps[N]> | null>(null);
  const [state, setState] = useState<'loading' | 'drawn' | 'failed'>('loading');
  /** What the page gives now. The functions the part holds call through this, so one written anew on each draw is no change either. */
  const now = useRef<Record<string, unknown>>({});
  now.current = props as unknown as Record<string, unknown>;
  const through = useRef(new Map<string, AnyFunction>());
  const given = useRef<Record<string, unknown>>({});

  const forPart = (): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(now.current).map(([key, value]) => {
        if (typeof value !== 'function') return [key, value];
        if (!through.current.has(key)) through.current.set(key, (...args) => (now.current[key] as AnyFunction | undefined)?.(...args));
        return [key, through.current.get(key)];
      }),
    );
  const tell = (part: KitMounted<KitPartProps[N]>): void => {
    const next = forPart();
    const changed = [...new Set([...Object.keys(given.current), ...Object.keys(next)])].filter((key) => !same(given.current[key], next[key]));
    given.current = next;
    if (changed.length > 0) part.update(Object.fromEntries(changed.map((key) => [key, next[key]])) as Partial<KitPartProps[N]>);
  };

  useEffect(() => {
    // An element of its own for each mount: a page left and drawn again at once never meets the last one's root.
    const element = document.createElement('div');
    box.current?.append(element);
    let left = false;
    void (async () => {
      try {
        const { default: mount } = await load(name);
        if (left) return;
        given.current = forPart();
        const part = await mount(element, given.current as unknown as KitPartProps[N]);
        if (left) return part.unmount();
        mounted.current = part;
        // What the page said while the part was on its way.
        tell(part);
        setState('drawn');
      } catch {
        if (!left) setState('failed');
      }
    })();
    return () => {
      left = true;
      const part = mounted.current;
      mounted.current = null;
      // The part has a root of its own, which React does not take down while it is drawing this one.
      setTimeout(() => {
        part?.unmount();
        element.remove();
      }, 0);
    };
    // The part is mounted once; what changes after that is told to it below.
  }, [name]);
  useEffect(() => {
    if (mounted.current !== null) tell(mounted.current);
  });

  return (
    <div className="min-w-0 max-w-full" data-part={`phone-${name}`} aria-busy={state === 'loading' ? true : undefined}>
      <div ref={box} />
      {state === 'failed' ? (
        <p role="alert" className="text-body-sm text-fg-muted">
          {t('addOns:dataKit.partFailed', 'This part of the page could not be loaded. Reload the page to try again.')}
        </p>
      ) : null}
    </div>
  );
}

/** What every part takes from the person's session. */
function useCommon(): { locale: string; dir: 'ltr' | 'rtl'; theme: 'light' | 'dark' } {
  const locale = useLocaleTag();
  const { dir, theme } = useTheme();
  return { locale, dir, theme: theme === 'dark' ? 'dark' : 'light' };
}

/** A position as a row holds it: a decimal is text there. */
const degrees = (value: number | string | null): number => (typeof value === 'number' ? value : value === null || value.trim() === '' ? Number.NaN : Number(value));
const pinOf = (pin: MapViewPin): MapPin | null => {
  const [lat, lng] = [degrees(pin.lat), degrees(pin.lng)];
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { id: pin.id, label: pin.label, lat, lng, ...(pin.tone === undefined ? {} : { tone: pin.tone }), ...(pin.by === undefined ? {} : { by: pin.by }) };
};

const measured = async (stops: readonly { lat: number; lng: number }[]): Promise<MapWay> => (await api.post<{ data: MapWay }>('/api/v1/geo/route', { stops })).data;

export function MapView({ pins, selected, onSelect, onMovePin, route, units, listLabel, emptyLabel, 'aria-label': ariaLabel }: MapViewProps): ReactNode {
  const common = useCommon();
  const boot = useQuery(bootstrapQuery()).data;
  const placed = useMemo(() => pins.map(pinOf).filter((pin) => pin !== null), [pins]);
  // The session says whether maps are shown and from where. Until it has, and from a server that says nothing, they are off.
  const maps = boot?.maps ?? { enabled: false, server: null, routing: false };
  const way = route === true ? measured : typeof route === 'function' ? route : undefined;
  return (
    <Part
      name="map"
      props={{
        ...common,
        maps,
        pins: placed,
        ...(selected === undefined ? {} : { selected }),
        ...(onSelect === undefined ? {} : { onSelect }),
        ...(onMovePin === undefined ? {} : { onMovePin }),
        ...(way === undefined ? {} : { route: way }),
        ...(units === undefined ? {} : { units }),
        ...(listLabel === undefined ? {} : { listLabel }),
        ...(emptyLabel === undefined ? {} : { emptyLabel }),
        ...(ariaLabel === undefined ? {} : { ariaLabel }),
        ...(boot !== undefined && holdsSystemAction(boot, 'settings.manage') ? { settingsHref: '/settings/maps' } : {}),
      }}
    />
  );
}

/** The table and the column a page's files are for, and the way there: the token is the session's at each call, never one kept. */
function useFileTarget(table: string, column: string, send: SignaturePadProps['fetch']) {
  const kit = useKit();
  const at = resolveOwnTable(kit, table);
  return {
    connectionId: at.connectionId,
    table: at.id,
    column,
    csrfToken: '',
    fetch: (input: string, init: RequestInit = {}): Promise<Response> => (send ?? ((path, options) => fetch(path, options)))(input, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), ...csrfHeaders() } }),
  };
}

type FilePart = Pick<SignaturePadProps, 'label' | 'aria-label' | 'disabled' | 'invalid'>;
const look = ({ label, 'aria-label': ariaLabel, disabled, invalid }: FilePart) => ({
  ...(label === undefined ? {} : { label }),
  ...(ariaLabel === undefined ? {} : { ariaLabel }),
  // Said even when they are not: a pad that was closed is opened again by being told so.
  disabled: disabled === true,
  invalid: invalid === true,
});

export function SignaturePad({ table, column, fetch: send, value, onChange, ...rest }: SignaturePadProps): ReactNode {
  const common = useCommon();
  const target = useFileTarget(table, column, send);
  return <Part name="signature" props={{ ...common, ...target, ...look(rest), value: value ?? null, onChange }} />;
}

export function PhotoInput({ table, column, fetch: send, value, max, maxSide, onChange, onBusy, ...rest }: PhotoInputProps): ReactNode {
  const common = useCommon();
  const target = useFileTarget(table, column, send);
  return (
    <Part
      name="photos"
      props={{ ...common, ...target, ...look(rest), value: value ?? [], ...(max === undefined ? {} : { max }), ...(maxSide === undefined ? {} : { maxSide }), onChange, ...(onBusy === undefined ? {} : { onBusy }) }}
    />
  );
}

/** The bar of a page that works without a signal: what the page gives it, and what the host knows of the phone. */
export function OfflineBar({ queue, asOf, describe, refusal, onTell }: OfflineBarProps): ReactNode {
  const common = useCommon();
  const page = useAddOnKept();
  const [, again] = useReducer((count: number) => count + 1, 0);
  useEffect(() => page?.offline.subscribe(again), [page]);
  // The last save has gone: a newer version of the page has nothing more to wait for.
  useEffect(() => {
    if (queue === undefined || page === null) return undefined;
    const waits = () => queue.lines().some((line) => line.state === 'waiting' || line.state === 'sending');
    let waited = waits();
    return queue.subscribe(() => {
      const now = waits();
      if (waited && !now) void page.look();
      waited = now;
    });
  }, [queue, page]);
  return (
    <Part
      name="offline"
      props={{
        ...common,
        queue,
        asOf: asOf ?? null,
        // Said as soon as it is known: a page that has only just asked says nothing yet.
        keeps: page === null ? false : page.offline.keeps(),
        newer: page?.offline.newer() === true,
        describe,
        refusal,
        onTell,
      }}
    />
  );
}
