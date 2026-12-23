// SPDX-License-Identifier: MIT
/**
 * Plan 92's words (LA3, LA14): an entry's `media`, the kinds a column takes
 * for films, recordings and captions, the larger size a film may be, the
 * kinds a guest may upload, and the accessibility statement among the legal
 * texts. Each asks the release that reads it.
 */
import { describe, expect, it } from 'vitest';

import {
  FILE_COLUMN_KINDS,
  FILE_COLUMN_MAX_BYTES,
  FILE_COLUMN_MEDIA_MAX_BYTES,
  FILE_UPLOAD_KINDS,
  GATED_MEDIA_FLOOR,
  installFloorWords,
  LEGAL_TEXT_KINDS,
  MEDIA_FILE_KINDS,
  MEDIA_LARGE_FLOOR,
  MEDIA_PLAY_KINDS,
  takesMediaOnly,
  validateManifest,
  WORD_FLOORS,
} from '../src/index.js';

const en = (text: string) => ({ 'en-US': text });
type Doc = Record<string, unknown>;

const film = (extra: Doc = {}) => ({ file: { accept: ['mp4', 'webm'], maxBytes: 500 * 1024 * 1024, ...extra } });

/** A school: students, their enrolments, lessons with a film and captions, and an open trailer. */
function school(lessons: Doc = {}, trailers: Doc = {}, floor = MEDIA_LARGE_FLOOR, more: Doc = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.school.desc', fallback: 'School.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: floor, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'school', label: en('School'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'students', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'email', type: 'text', maxLength: 254, unique: true }, { ref: 'name', type: 'text', maxLength: 120 }] },
        {
          ref: 'lessons',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'student_id', type: 'fk', references: 'students' },
            { ref: 'title', type: 'text', maxLength: 120 },
            { ref: 'film', type: 'text', maxLength: 64, nullable: true, rules: film() },
            { ref: 'captions', type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['vtt'], maxBytes: 1024 * 1024 } } },
            { ref: 'notes', type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['pdf'], maxBytes: 1024 * 1024 } } },
          ],
        },
        {
          ref: 'trailers',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'title', type: 'text', maxLength: 120 },
            { ref: 'film', type: 'text', maxLength: 64, nullable: true, rules: film() },
          ],
        },
      ],
    },
    pages: [{ ref: 'school-lessons', template: 'page-crud', title: { key: 't.lessons', fallback: 'Lessons' }, nav: { group: 'school', icon: 'list', order: 1 }, bindings: { rows: 'lessons' } }],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } },
      { side: 'customer', kind: 'spa', entry: 'index.html', routes: { learn: '/' } },
    ],
    publicAccess: [
      { table: 'students', methods: ['GET'], select: ['name'], claim: { match: ['email', 'name'] } },
      { table: 'lessons', methods: ['GET'], select: ['id', 'title', 'film', 'captions', 'notes'], media: ['film', 'captions'], claimedBy: { table: 'students', column: 'student_id' }, ...lessons },
      { table: 'trailers', methods: ['GET'], select: ['id', 'title', 'film'], media: ['film'], ...trailers },
    ],
    ...more,
  };
}

const issuesOf = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`);
};
const wordsOf = (doc: Doc, names: readonly string[]) => installFloorWords(doc).filter((found) => names.includes(found.word)).map((found) => `${found.word} ${found.path}`);

describe('media a page plays', () => {
  it('is an entry word of its own release, valid on a course a person signs in to and on an open trailer', () => {
    expect(WORD_FLOORS['publicAccess.media']).toBe(GATED_MEDIA_FLOOR);
    expect(issuesOf(school())).toEqual([]);
    expect(wordsOf(school(), ['publicAccess.media'])).toEqual(['publicAccess.media publicAccess.1.media', 'publicAccess.media publicAccess.2.media']);
    expect(issuesOf(school({}, {}, '0.4.0-rc.15')).join('\n')).toContain('"publicAccess.media" is read by Adminium 0.4.0-rc.16 and later');
  });

  const cases: [string, Doc, Doc, string][] = [
    ['is a column of files', { media: ['title'] }, {}, '"lessons.title" holds no file: a text column with a file rule (rules.file)'],
    ['is a column there is', { media: ['movie'] }, {}, '"lessons" has no column "movie"'],
    ['is shown by the entry', { select: ['id', 'title', 'captions'], media: ['film'] }, {}, '"film" is not one of the columns the entry shows'],
    ['is never written by a browser', { methods: ['GET', 'PATCH'], writable: ['film'] }, {}, '"film" is played by a link the server hands out, so a browser never writes it'],
    ['is named once', { media: ['film', 'film'] }, {}, 'a media column is named twice'],
    ['is at most eight', { media: Array.from({ length: 9 }, () => 'film') }, {}, 'Too big'],
    ['anyone may play is read only', {}, { methods: ['GET', 'POST'], writable: ['title'] }, "media anyone may play is served through an entry that only reads rows; a signed-in person's media needs a claim"],
    ['anyone may play is no session’s alone', {}, { level: 'verified' }, 'media anyone may play is never on rows read by a signed-in session alone; give the entry a claim'],
    ['anyone may play is the customer key’s', {}, { key: 'staff' }, "media anyone may play is served through the app's customer key"],
  ];
  it.each(cases)('%s', (_, lessons, trailers, said) => {
    expect(issuesOf(school(lessons, trailers)).join('\n')).toContain(said);
  });
});

describe('the kinds and sizes of a film, a recording and captions', () => {
  it('are m4a and vtt among a column’s kinds, played with mp4, webm, mp3, wav and ogg', () => {
    expect(MEDIA_FILE_KINDS).toEqual(['m4a', 'vtt']);
    for (const kind of MEDIA_FILE_KINDS) expect(FILE_COLUMN_KINDS).toContain(kind);
    expect(MEDIA_PLAY_KINDS).toEqual(['mp4', 'webm', 'mp3', 'm4a', 'wav', 'ogg']);
    expect(takesMediaOnly(['mp4', 'webm'])).toBe(true);
    expect(takesMediaOnly(['mp4', 'pdf'])).toBe(false);
    expect(takesMediaOnly(['vtt'])).toBe(false);
    expect(takesMediaOnly([])).toBe(false);
  });

  it('ask for the release that reads them, column by column', () => {
    const words = wordsOf(school(), ['file.mediaKinds', 'file.mediaLarge']);
    expect(words).toEqual([
      'file.mediaLarge requiredSchema.tables.1.columns.3.rules.file.maxBytes',
      'file.mediaKinds requiredSchema.tables.1.columns.4.rules.file.accept',
      'file.mediaLarge requiredSchema.tables.2.columns.2.rules.file.maxBytes',
    ]);
    expect(WORD_FLOORS['file.mediaKinds']).toBe(GATED_MEDIA_FLOOR);
    expect(WORD_FLOORS['file.mediaLarge']).toBe(MEDIA_LARGE_FLOOR);
  });

  it('lets only a column of films and recordings be larger than any other file, up to 2 GiB', () => {
    expect(FILE_COLUMN_MEDIA_MAX_BYTES).toBe(2 * 1024 * 1024 * 1024);
    const doc = school();
    const lessons = (doc['requiredSchema'] as { tables: { columns: Doc[] }[] }).tables[1]!;
    const notes = lessons.columns.find((column) => column['ref'] === 'notes')!;
    (notes['rules'] as { file: Doc }).file['maxBytes'] = FILE_COLUMN_MAX_BYTES + 1;
    expect(issuesOf(doc).join('\n')).toContain('requiredSchema.tables.1.columns.5.rules.file.maxBytes: a file column takes at most 104857600 bytes; only a column of films and recordings');
    const big = school();
    const bigLessons = (big['requiredSchema'] as { tables: { columns: Doc[] }[] }).tables[1]!;
    (bigLessons.columns.find((column) => column['ref'] === 'film')!['rules'] as { file: Doc }).file['maxBytes'] = FILE_COLUMN_MEDIA_MAX_BYTES + 1;
    expect(issuesOf(big)).not.toEqual([]);
  });
});

describe('what a guest may upload', () => {
  it('is Word, zip and a recording now, each a word of plan 92’s release', () => {
    for (const kind of ['office', 'zip', 'mp3', 'm4a', 'wav', 'ogg']) expect(Object.values(FILE_UPLOAD_KINDS)).toContain(kind);
    const doc = school();
    const lessons = (doc['requiredSchema'] as { tables: { columns: Doc[] }[] }).tables[1]!;
    const notes = lessons.columns.find((column) => column['ref'] === 'notes')!;
    notes['rules'] = { file: { accept: ['pdf', 'office', 'zip', 'mp3'], maxBytes: 1024 * 1024, upload: { kinds: ['office', 'mp3'], maxBytes: 1024 * 1024, maxCount: 1 } } };
    expect(wordsOf(doc, ['file.guestKinds'])).toEqual(['file.guestKinds requiredSchema.tables.1.columns.5.rules.file.upload.kinds']);
    expect(WORD_FLOORS['file.guestKinds']).toBe(GATED_MEDIA_FLOOR);
  });
});

describe('the accessibility statement', () => {
  it('is a legal kind of its own release, named in kinds or imported', () => {
    expect(LEGAL_TEXT_KINDS).toContain('accessibility');
    expect(WORD_FLOORS['legal.accessibility']).toBe(GATED_MEDIA_FLOOR);
    const named = school({}, {}, MEDIA_LARGE_FLOOR, { legal: { kinds: ['legal_notice', 'privacy', 'accessibility'] } });
    expect(issuesOf(named)).toEqual([]);
    expect(wordsOf(named, ['legal.accessibility'])).toEqual(['legal.accessibility legal.kinds']);
    expect(wordsOf(school({}, {}, GATED_MEDIA_FLOOR, { legal: { kinds: ['legal_notice'] } }), ['legal.accessibility'])).toEqual([]);
    const older = issuesOf(school({ media: undefined }, { media: undefined }, '0.4.0-rc.15', { legal: { kinds: ['accessibility'] } })).join('\n');
    expect(older).toContain('"legal.accessibility" is read by Adminium 0.4.0-rc.16 and later');
  });
});
