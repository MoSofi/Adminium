// SPDX-License-Identifier: MIT
/**
 * A status page: what an app may say of it, and what it is refused. Whoever
 * holds the link reads the page, so each refusal here is one thing a stranger
 * with a forwarded mail does not get to see.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, statusLinkNeeded, textNeedsStatusLink, STATUS_LINK_DAYS_MAX, STATUS_PAGES_FLOOR, statusPageColumns, statusPersonal, validateManifest, withoutModules, WORD_FLOORS } from '../src/index.js';
import { deliveries } from './deliveries-fixture.js';
import { mayGoWithout, workshop, type Doc } from './status-pages-fixture.js';

const said = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const changed = (change: (doc: Doc) => void): string => {
  const doc = workshop();
  change(doc);
  return said(doc).join('\n');
};
const page = (doc: Doc): Doc => doc['statusPages'][0];
const en = (text: string) => ({ 'en-US': text });
const table = (doc: Doc, ref: string): Doc => doc['requiredSchema'].tables.find((one: Doc) => one['ref'] === ref);

describe('a status page', () => {
  it('is an app’s word and an add-on’s, from its own release', () => {
    expect(said(workshop())).toEqual([]);
    const addOn = deliveries({}, { statusPages: [{ id: 'delivery', table: 'stops', title: en('Your delivery'), steps: { column: 'state', path: [{ in: ['out'], label: en('On its way') }] }, until: { after: 'done_at' } }] });
    const stops = table(addOn, 'stops');
    stops['columns'].push({ ref: 'done_at', type: 'timestamptz', nullable: true });
    expect(said(addOn)).toEqual([]);
    expect(installFloorWords(workshop()).map((one) => one.word)).toEqual(expect.arrayContaining(['statusPages', 'outbox.statusLinks']));
    expect([WORD_FLOORS['statusPages'], WORD_FLOORS['outbox.statusLinks']]).toEqual([STATUS_PAGES_FLOOR, STATUS_PAGES_FLOOR]);
    expect(changed((doc) => (doc['compatibility'].minAdminiumVersion = '0.4.9'))).toContain('"statusPages" is read by Adminium 0.4.13 and later');
  });

  it('names a table of its own, once, and a moment its link ends after', () => {
    expect(changed((doc) => (page(doc)['table'] = 'bikes'))).toContain('"bikes" is not a table of this manifest');
    expect(changed((doc) => doc['statusPages'].push(structuredClone(page(doc))))).toContain('"repair" is declared twice');
    expect(changed((doc) => (page(doc)['until'] = { after: 'bike' }))).toContain('"jobs.bike" is not a day or a moment that may be empty');
    expect(changed((doc) => (page(doc)['until'] = { after: 'ready_at', days: STATUS_LINK_DAYS_MAX + 1 }))).not.toBe('');
    expect(changed((doc) => delete page(doc)['until'])).not.toBe('');
    expect(changed((doc) => (table(doc, 'jobs')['columns'].find((c: Doc) => c['ref'] === 'collected_at')['nullable'] = false))).toContain('a link works on while it is');
  });

  it('has steps of one choice column, a state in one of them', () => {
    expect(changed((doc) => (page(doc)['steps'].column = 'bike'))).toContain('"jobs.bike" is not a choice of states');
    expect(changed((doc) => page(doc)['steps'].path[0].in.push('lost'))).toContain('"lost" is not one of "state"\'s values');
    expect(changed((doc) => page(doc)['steps'].path[1].in.push('waiting'))).toContain('"waiting" is a step already');
    expect(changed((doc) => page(doc)['steps'].stopped[0].in.push('ready'))).toContain('"ready" is a step already');
    expect(changed((doc) => (page(doc)['steps'].path[0].at = 'number'))).toContain('"jobs.number" is not a day or a moment');
    // A state with no step is no mistake: the page shows no step for it.
    expect(changed((doc) => page(doc)['steps'].path.splice(1, 1))).toBe('');
  });

  it.each([
    ['desk_key', 'a secret'],
    ['pickup_code', 'a code'],
    ['mechanic_id', 'a member of staff'],
    ['customer_id', 'a link to another row'],
    ['extra', 'kept as json'],
    ['id', 'kept as a key'],
  ])('never shows %s, marked or not', (column, why) => {
    for (const personal of [{}, { personal: true }]) expect(changed((doc) => page(doc)['show'].push({ column, label: en('It'), ...personal }))).toContain(`"jobs.${column}" is ${why}`);
  });

  it('shows personal data only when the page says so, and names it for the owner', () => {
    expect(changed((doc) => page(doc)['show'].push({ column: 'pickup_address', label: en('Address') }))).toContain('"jobs.pickup_address" holds personal data');
    const doc = workshop();
    page(doc)['show'].push({ column: 'pickup_address', label: en('Address'), personal: true });
    // The text would send the link to a page that now shows an address.
    expect(said(doc).join('\n')).toContain('"job_ready_text" is a text, and "repair" shows personal data (jobs.pickup_address)');
    doc['outbox'].statusLinks.pop();
    doc['textTemplates'][0].locales['en-US'].body = '{{appName}}: your bike is ready.';
    expect(said(doc)).toEqual([]);
    expect(statusPersonal(doc)).toEqual([{ page: 'repair', table: 'jobs', column: 'pickup_address' }]);
    expect(statusPersonal(workshop())).toEqual([]);
    // A mark that quiets the guess on staff's screens does not quiet it here, and a window's end is named too.
    expect(
      changed((d) => {
        table(d, 'jobs')['columns'].find((c: Doc) => c['ref'] === 'pickup_address')['rules'] = { personal: false };
        page(d)['show'].push({ column: 'pickup_address', label: en('Where') });
      }),
    ).toContain('"jobs.pickup_address" holds personal data');
    const span = workshop();
    page(span)['show'][3].personal = true;
    expect(statusPersonal(span).map((one) => one.column)).toEqual(['from_at', 'to_at']);
    // Lines are read by the same people.
    expect(changed((d) => page(d)['lines'].show.push({ column: 'phone', label: en('Phone') }))).toContain('"parts.phone" is not a column');
    expect(
      changed((d) => {
        table(d, 'parts')['columns'].push({ ref: 'phone', type: 'text', maxLength: 20, nullable: true });
        page(d)['lines'].show.push({ column: 'phone', label: en('Phone') });
      }),
    ).toContain('"parts.phone" holds personal data');
  });

  it('is never of a table that is closed to all but its people', () => {
    for (const [word, value, why] of [
      ['private', true, 'private'],
      ['readLog', { subject: 'customer_id' }, 'read-logged'],
    ] as const) {
      expect(changed((doc) => (table(doc, 'jobs')[word] = value))).toContain(`"jobs" is ${why}: nobody reads it through a link`);
    }
    expect(changed((doc) => (table(doc, 'parts')['private'] = true))).toContain('"parts" is private: nobody reads it through a link');
  });

  it('says how far each line is where the lines have steps, and then needs none of its own', () => {
    const lines = { table: 'jobs', via: 'visit_id', steps: structuredClone(page(workshop())['steps']), show: [{ column: 'bike', label: en('Bike') }] };
    const visits = (change: (doc: Doc, visit: Doc) => void = () => undefined) =>
      changed((doc) => {
        doc['requiredSchema'].tables.splice(1, 0, { ref: 'visits', keyField: 'id', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'collected_at', type: 'timestamptz', nullable: true }] });
        table(doc, 'jobs')['columns'].push({ ref: 'visit_id', type: 'fk', references: 'visits', nullable: true });
        const visit: Doc = { id: 'visit', table: 'visits', title: en('Your visit'), lines: structuredClone(lines), until: { after: 'collected_at' } };
        doc['statusPages'].push(visit);
        change(doc, visit);
      });
    expect(visits()).toBe('');
    expect(visits((_, visit) => delete visit['lines'].steps)).toContain('a status page says how far something is: give the row "steps", or its lines');
    expect(visits((_, visit) => (visit['lines'].steps.column = 'bike'))).toContain('statusPages.1.lines.steps.column: "jobs.bike" is not a choice of states');
    expect(visits((_, visit) => (visit['lines'].steps.path[0].at = 'collected_on'))).toContain('"jobs.collected_on" is not a column');
    expect(visits((doc) => (table(doc, 'jobs')['private'] = true))).toContain('"jobs" is private');
    expect(statusPageColumns({ ...page(workshop()), table: 'visits', steps: undefined, show: undefined, lines } as never).map((one) => `${one.table}.${one.column}`)).toEqual(['jobs.state', 'jobs.ready_at', 'jobs.collected_at', 'jobs.bike']);
    // Its lines gone with a part, nothing is left to say.
    const doc = workshop();
    doc['statusPages'] = [{ id: 'visit', table: 'customers', title: en('Your visit'), lines: { ...lines, via: 'customer_id' }, until: { after: 'collected_at' } }];
    table(doc, 'jobs')['module'] = 'stock';
    expect(withoutModules(doc, ['stock'])['statusPages']).toBeUndefined();
  });

  it('draws a window between two of one kind, and lines through their link', () => {
    expect(changed((doc) => (page(doc)['show'][3].to = 'due_on'))).toContain('a window runs between two times, two days or two moments');
    expect(changed((doc) => (page(doc)['show'][0].to = 'bike'))).toContain('a window runs between');
    expect(changed((doc) => (page(doc)['lines'].via = 'name'))).toContain('"parts.name" is not a link to "jobs"');
    expect(changed((doc) => (page(doc)['person'] = 'bike'))).toContain('"jobs.bike" is not a link to whose row it is');
  });

  it('gives every column it reads, for the check of who may hand the link out', () => {
    const columns = statusPageColumns(page(workshop()) as never).map((one) => `${one.table}.${one.column}`);
    expect(columns).toEqual(['jobs.state', 'jobs.ready_at', 'jobs.collected_at', 'jobs.number', 'jobs.bike', 'jobs.total', 'jobs.from_at', 'jobs.to_at', 'jobs.due_on', 'parts.name', 'parts.qty']);
  });
});

describe('a message that carries the link', () => {
  it('is of a kind that is sent, to a page that is there, about a row the outbox names', () => {
    expect(changed((doc) => (doc['outbox'].statusLinks[0].kind = 'later'))).toContain('"later" is not one of the outbox\'s kinds');
    expect(changed((doc) => (doc['outbox'].statusLinks[0].page = 'order'))).toContain('"order" is not one of the statusPages');
    expect(changed((doc) => delete doc['outbox'].links)).toContain('the outbox has no link to "jobs"');
    expect(changed((doc) => doc['outbox'].statusLinks.push({ kind: 'job_ready', page: 'repair' }))).toContain('"job_ready" is named twice');
    const two = (doc: Doc) => {
      table(doc, 'messages')['columns'].push({ ref: 'old_job_id', type: 'fk', references: 'jobs', nullable: true });
      doc['outbox'].links.old = 'old_job_id';
    };
    expect(changed(two)).toContain('the outbox has several links to "jobs" (job, old)');
    expect(
      changed((doc) => {
        two(doc);
        for (const entry of doc['outbox'].statusLinks) entry.link = 'job';
      }),
    ).toBe('');
  });

  it('goes only to somebody the page is about', () => {
    // The page's rows link to nobody the outbox writes to.
    const apart = (doc: Doc) => {
      table(doc, 'jobs')['columns'].find((c: Doc) => c['ref'] === 'customer_id')['references'] = 'parts';
      delete page(doc)['person'];
    };
    expect(changed(apart)).toContain('"jobs" does not link to "customers", where the outbox reads the address');
    expect(changed((doc) => delete page(doc)['person'])).toContain('"repair" says no "person": name the link of "jobs" to "customers"');
    // A page that names its person goes to nobody else its rows link: not to a supplier, by the outbox or by a producer.
    const supplied = (doc: Doc) => table(doc, 'jobs')['columns'].push({ ref: 'supplier_id', type: 'fk', references: 'suppliers', nullable: true });
    const suppliers = (doc: Doc) => {
      doc['requiredSchema'].tables.splice(1, 0, { ...structuredClone(table(doc, 'customers')), ref: 'suppliers' });
      supplied(doc);
      table(doc, 'messages')['columns'].push({ ref: 'supplier_id', type: 'fk', references: 'suppliers', nullable: true });
      doc['outbox'].links.supplier = 'supplier_id';
    };
    expect(changed((doc) => {
      suppliers(doc);
      doc['outbox'].producers = [{ kind: 'job_ready', link: 'supplier_id', onCreate: { table: 'suppliers' }, recipient: { column: 'email' } }];
    })).toContain('"job_ready" goes to an address of "suppliers", and "repair" is about its "person" ("customer_id")');
    // A page nobody sends needs none.
    const quiet = workshop();
    delete page(quiet)['person'];
    delete quiet['outbox'].statusLinks;
    quiet['emailTemplates'].shift();
    quiet['textTemplates'][0].locales['en-US'].body = '{{appName}}: your bike is ready.';
    quiet['outbox'].kinds.job_ready = 'workshop-thanks';
    expect(said(quiet)).toEqual([]);
    const producer = { kind: 'job_ready', link: 'job_id', onCreate: { table: 'jobs' } };
    expect(changed((doc) => (doc['outbox'].producers = [producer]))).toBe('');
    const setting = changed((doc) => (doc['outbox'].producers = [{ ...producer, recipient: { setting: { table: 'customers', column: 'email' } } }]));
    expect(setting).toContain('"job_ready" goes to an address a setting holds, and a status link goes only to the person its row is about');
    expect(changed((doc) => (doc['outbox'].producers = [{ ...producer, staff: { user: { table: 'jobs', column: 'mechanic_id' } } }]))).toContain('"job_ready" goes to staff');
  });

  it('prints it, and no other message does', () => {
    expect(changed((doc) => doc['outbox'].statusLinks.shift())).toContain('"workshop-ready" prints {{status_link}}, which is filled only for a kind the outbox names in statusLinks: name "job_ready" there');
    expect(changed((doc) => doc['outbox'].statusLinks.push({ kind: 'thanks', page: 'repair' }))).toContain('"thanks" is sent with "workshop-thanks", which prints no {{status_link}}');
  });

  describe('that a message may go without', () => {
    const advised = (change: (doc: Doc) => void = () => undefined): string[] => {
      const doc = workshop();
      mayGoWithout(doc);
      change(doc);
      const result = validateManifest(doc);
      expect(result.ok ? [] : result.issues).toEqual([]);
      return result.warnings.filter((one) => one.path.startsWith('outbox.statusLinks')).map((one) => `${one.path}: ${one.message}`);
    };

    it('is a word of its own, said as true or not at all', () => {
      const doc = workshop();
      expect(installFloorWords(doc).map((one) => one.word)).not.toContain('outbox.statusLinks.orWithout');
      mayGoWithout(doc);
      expect(installFloorWords(doc)).toContainEqual(expect.objectContaining({ word: 'outbox.statusLinks.orWithout', path: 'outbox.statusLinks.2.orWithout' }));
      expect(WORD_FLOORS['outbox.statusLinks.orWithout']).toBe(STATUS_PAGES_FLOOR);
      expect(changed((one) => (one['outbox'].statusLinks[0].orWithout = false))).not.toBe('');
    });

    it('is advised of words that need the link, by language, and of a log that cannot say it', () => {
      expect(advised()).toEqual([]);
      expect(advised((doc) => (doc['outbox'].statusLinks[0].orWithout = true))).toEqual([expect.stringContaining('outbox.statusLinks.0.orWithout: "workshop-ready" (en-US) cannot do without {{status_link}}, so "job_ready" is not sent where nobody could open the link')]);
      expect(advised((doc) => (doc['outbox'].statusLinks[1].orWithout = true))).toEqual([expect.stringContaining('"workshop-ready-text" (en-US) cannot do without {{status_link}}')]);
      expect(advised((doc) => {
        const { locales } = doc['emailTemplates'].find((one: Doc) => one['key'] === 'workshop-news');
        locales['de-DE'] = { subject: 'Ihr Fahrrad: {{status_link}}', blocks: locales['en-US'].blocks };
      })).toEqual([expect.stringContaining('"workshop-news" (de-DE) cannot do without')]);
      expect(advised((doc) => delete doc['outbox'].columns.error)).toEqual([expect.stringContaining('names no "error" column'), expect.stringContaining('names no "error" column')]);
    });

    const text = (words: string, more: Doc = {}): Doc => ({ block: 'email.text', data: { text: words }, ...more });
    const hello = text('Hello');
    it.each<[string, Doc[], boolean]>([
      ['a sentence that ends in it', [text('Here: {{status_link}}')], true],
      ['a backup of nothing', [text('Hello {{status_link|}}')], false],
      ['a block tied to it', [hello, text('Here: {{status_link}}', { showWhen: { var: 'status_link' } })], false],
      ['a block tied to something else', [hello, text('Here: {{status_link}}', { showWhen: { var: 'job.bike' } })], true],
      ['other words that print it after all', [text('Here', { showWhen: { var: 'status_link' }, otherwise: 'See {{status_link}}' })], true],
      ['a block sent only with it', [hello, { block: 'email.text', data: { text: 'Here: {{status_link}}', onlyWith: 'status_link' } }], false],
      ['a button of its own, which is left out', [hello, { block: 'email.button', data: { label: 'Open', url: ' {{status_link|}} ' } }], false],
      ['a button with an address of its own instead', [hello, { block: 'email.button', data: { label: 'Open', url: '{{status_link|https://bikes.example}}' } }], false],
      ['a button whose address has more to it', [hello, { block: 'email.button', data: { label: 'Open', url: '{{status_link|}}?from=mail' } }], true],
      ['a chip, which is drawn with no address', [hello, { block: 'email.social', data: { links: [{ label: 'Open', url: '{{status_link|}}' }] } }], true],
      ['nothing but the button', [{ block: 'email.button', data: { label: 'Open', url: '{{status_link}}' } }], true],
    ])('tells whether an email holds without it: %s', (_what, blocks, needed) => {
      expect(statusLinkNeeded({ subject: 'News', blocks })).toBe(needed);
    });

    it('tells it of the subject, the first line and the footer, and of a text', () => {
      for (const part of ['subject', 'preheader', 'footer']) expect(statusLinkNeeded({ blocks: [hello], [part]: 'See {{status_link}}' })).toBe(true);
      expect(['Ready. {{status_link}}', '{{status_link|}}', 'Ready. {{status_link|}}', '{{status_link|Ask at the desk}}'].map(textNeedsStatusLink)).toEqual([true, true, false, false]);
    });
  });

  it('goes with the page when the part it belongs to is not made', () => {
    const doc = workshop();
    table(doc, 'parts')['module'] = 'stock';
    expect(withoutModules(doc, ['stock'])['statusPages'][0].lines).toBeUndefined();
    table(doc, 'jobs')['module'] = 'stock';
    const without = withoutModules(doc, ['stock']);
    expect(without['statusPages']).toBeUndefined();
    expect(without['outbox'].statusLinks).toBeUndefined();
  });
});
