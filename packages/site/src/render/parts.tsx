// SPDX-License-Identifier: MIT
/**
 * THE CODE PARTS, DRAWN. Each reads only through the host's slots (a
 * setting, the rows of an entry, the form door) and draws text as text. The
 * map link of "where we are" is built with `URLSearchParams` to one fixed
 * host; no map tile is ever loaded.
 */
import type { ReactNode } from 'react';

import type { FormElement, PartElement, SiteFormField } from '../document.js';
import { BOOKING_FIELDS } from '../parts.js';
import type { Ctx, PriceListRows, SiteRow } from './context.js';
import { Words } from './text.js';

type NodeAttrs = { className: string; 'data-node-id'?: string; 'data-ai'?: string; 'data-template'?: string };

const str = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/** The opening hours a setting holds: one line a day or a span ("Mon–Fri 12:00–22:00"). */
function OpeningHours({ node, ctx }: { node: PartElement; ctx: Ctx }) {
  const key = str(node.settings['hours']);
  const value = key === undefined ? null : (ctx.props.slots?.setting?.(key) ?? null);
  const lines = (value ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  if (lines.length === 0 && !ctx.canvas) return null;
  return (
    <>
      <Title node={node} ctx={ctx} />
      <ul className="site-hours">
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      <Note node={node} ctx={ctx} />
    </>
  );
}

/** A price list: rows grouped by a column, each with its name, description and price. */
function PriceList({ node, ctx }: { node: PartElement; ctx: Ctx }) {
  const entry = str(node.settings['entry']);
  const group = str(node.settings['group']);
  const order = str(node.settings['order']);
  const asked: PriceListRows | null = entry === undefined ? null : { kind: 'price-list', entry, ...(group === undefined ? {} : { by: group }), ...(order === undefined ? {} : { order }) };
  const rows = asked === null ? null : (ctx.props.slots?.rows?.(asked) ?? null);
  if (rows === null || rows.length === 0) return ctx.canvas ? <Title node={node} ctx={ctx} /> : null;
  const name = str(node.settings['name']) ?? 'name';
  const price = str(node.settings['price']) ?? 'price';
  const description = str(node.settings['description']);
  const currency = str(node.settings['currency']);
  const groups: { value: string; rows: SiteRow[] }[] = [];
  for (const row of rows) {
    const value = group === undefined ? '' : String(row.values[group] ?? '');
    let at = groups.find((one) => one.value === value);
    if (at === undefined) groups.push((at = { value, rows: [] }));
    at.rows.push(row);
  }
  const money = (value: unknown) => ctx.props.slots?.money?.(value, currency) ?? String(value ?? '');
  return (
    <>
      <Title node={node} ctx={ctx} />
      {groups.map((one) => (
        <section key={one.value} className="site-prices">
          {one.value !== '' ? <h3 className="site-group-title">{one.value}</h3> : null}
          <dl>
            {one.rows.map((row) => (
              <div key={row.id} className="site-price">
                <dt>{String(row.values[name] ?? '')}</dt>
                <dd className="site-price-value">{money(row.values[price])}</dd>
                {description !== undefined && typeof row.values[description] === 'string' ? <dd className="site-price-note">{row.values[description]}</dd> : null}
              </div>
            ))}
          </dl>
        </section>
      ))}
      <Note node={node} ctx={ctx} />
    </>
  );
}

/** The map search a "where we are" links to: one fixed host, the address as a query parameter. */
export function mapLinkOf(address: string): string {
  return `https://www.openstreetmap.org/search?${new URLSearchParams({ query: address }).toString()}`;
}

function WhereWeAre({ node, ctx }: { node: PartElement; ctx: Ctx }) {
  const key = str(node.settings['address']);
  const address = key === undefined ? null : (ctx.props.slots?.setting?.(key)?.trim() ?? null);
  if ((address === null || address === '') && !ctx.canvas) return null;
  return (
    <>
      <Title node={node} ctx={ctx} />
      <address className="site-address">{(address ?? '').split(/\r?\n/).map((line, i) => (i === 0 ? line : [<br key={i} />, line]))}</address>
      {node.settings['mapLink'] === true && address !== null && address !== '' && !ctx.canvas ? (
        <a className="site-link" href={mapLinkOf(address.replace(/\s+/g, ' '))} rel="noopener noreferrer">
          {address.split(/\r?\n/)[0]}
        </a>
      ) : null}
      <Note node={node} ctx={ctx} />
    </>
  );
}

/** A booking request: a form with a date and a time, answered by the forms door like any site form. */
export function bookingForm(node: PartElement): FormElement | null {
  const s = node.settings;
  const entry = str(s['entry']);
  const submit = str(s['submit']);
  const done = str(s['done']);
  if (entry === undefined || submit === undefined || done === undefined) return null;
  const fields: SiteFormField[] = [];
  for (const field of BOOKING_FIELDS) {
    const column = s[field.setting];
    if (typeof column !== 'string') continue;
    // The way back to the visitor: an e-mail address or a phone number when the part says which.
    const kind: SiteFormField['kind'] = field.setting === 'contact' && (s['contactAs'] === 'email' || s['contactAs'] === 'tel') ? s['contactAs'] : field.kind;
    fields.push({ column, kind, label: field.label, ...(field.required ? { required: true as const } : {}) });
  }
  return { id: node.id, kind: 'form', entry, fields, submit, done };
}

function BookingRequest({ node, ctx }: { node: PartElement; ctx: Ctx }) {
  const form = bookingForm(node);
  if (form === null) return null;
  const drawn = ctx.props.slots?.form?.(form, (key) => ctx.text(key)) ?? null;
  if (drawn === null && !ctx.canvas) return null;
  return (
    <>
      <Title node={node} ctx={ctx} />
      {drawn}
    </>
  );
}

function Title({ node, ctx }: { node: PartElement; ctx: Ctx }) {
  const key = str(node.settings['title']);
  return key === undefined ? null : (
    <h2 className="site-heading site-part-title">
      <Words id={key} ctx={ctx} />
    </h2>
  );
}

function Note({ node, ctx }: { node: PartElement; ctx: Ctx }) {
  const key = node.part === 'booking-request' ? undefined : str(node.settings['note']);
  return key === undefined ? null : (
    <p className="site-part-note">
      <Words id={key} ctx={ctx} />
    </p>
  );
}

/**
 * A code part, drawn by the host when it asks to, else by the renderer. The
 * bodies are called, not mounted, so one with nothing to show leaves the
 * part out instead of drawing an empty box.
 */
export function Part({ node, ctx, props }: { node: PartElement; ctx: Ctx; props: NodeAttrs }): ReactNode {
  const host = ctx.props.slots?.part?.(node);
  let body: ReactNode;
  if (host !== undefined) body = host;
  else
    switch (node.part) {
      case 'opening-hours':
        body = OpeningHours({ node, ctx });
        break;
      case 'price-list':
        body = PriceList({ node, ctx });
        break;
      case 'where-we-are':
        body = WhereWeAre({ node, ctx });
        break;
      case 'booking-request':
        body = BookingRequest({ node, ctx });
        break;
      default:
        body = null;
    }
  if (body === null) return ctx.canvas ? <div {...props} data-unknown={String(node.part)} /> : null;
  return <div {...props}>{body}</div>;
}
