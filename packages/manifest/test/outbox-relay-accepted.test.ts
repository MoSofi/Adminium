// SPDX-License-Identifier: AGPL-3.0-only
/** `outbox.columns.relayAcceptedAt`: a moment only Adminium writes. */
import { describe, expect, it } from 'vitest';

import { WORD_FLOORS, installFloorWords, validateManifest } from '../src/index.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };

function manifest(accepted: Doc | null, floor = WORD_FLOORS['outbox.relayAcceptedAt']): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'staff',
    name: 'Staff',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'Staff.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: floor },
    requiredSchema: {
      tables: [
        { ref: 'people', columns: [id, { ref: 'email', type: 'text', maxLength: 254, nullable: true }] },
        {
          ref: 'messages',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: ['notice'] },
            { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
            { ref: 'to_address', type: 'text', maxLength: 254 },
            { ref: 'person_id', type: 'fk', references: 'people', nullable: true },
            { ref: 'sent_at', type: 'timestamptz', nullable: true },
            ...(accepted === null ? [] : [{ ref: 'accepted_at', nullable: true, type: 'timestamptz', ...accepted }]),
          ],
        },
      ],
    },
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to_address', sentAt: 'sent_at', ...(accepted === null ? {} : { relayAcceptedAt: 'accepted_at' }) },
      recipient: { via: 'person_id', table: 'people', email: 'email' },
      kinds: { notice: 'staff-notice' },
      classes: { notice: 'service' },
    },
    emailTemplates: [{ key: 'staff-notice', name: 'Notice', locales: { 'en-US': { subject: 'A notice', blocks: [{ block: 'email.text', data: { text: 'Hello {{recipient.name}}.' } }] } } }],
    pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const said = (doc: Doc): string => {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};

describe('the relay-accepted column', () => {
  it('validates, and asks for the release that reads it', () => {
    expect(said(manifest({}))).toBe('');
    expect(installFloorWords(manifest({})).map((one) => one.word)).toContain('outbox.relayAcceptedAt');
    expect(said(manifest({}, '0.3.40'))).toContain('outbox.relayAcceptedAt');
  });

  it('is optional', () => {
    expect(said(manifest(null))).toBe('');
    expect(installFloorWords(manifest(null)).map((one) => one.word)).not.toContain('outbox.relayAcceptedAt');
  });

  it('must be a moment', () => {
    expect(said(manifest({ type: 'text', maxLength: 40 }))).toContain('a timestamptz');
  });

  it('is written by Adminium alone: no rule of the app decides it', () => {
    expect(said(manifest({ rules: { required: true } }))).toContain('which Adminium writes');
  });
});
