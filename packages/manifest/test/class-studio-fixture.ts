// SPDX-License-Identifier: MIT
/**
 * A small class studio whose places are booked by what a person holds
 * (`table.book`): people and who follows a child, classes, spots, plans and
 * memberships, a price for one class, marks. Read by the manifest's own tests
 * and installed for real by the server's.
 */
export type Doc = Record<string, any>;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}): Doc => ({ ref, type: 'text', maxLength, nullable: true, ...more });
const at = (ref: string, more: Doc = {}): Doc => ({ ref, type: 'timestamptz', nullable: true, ...more });
const int = (ref: string, more: Doc = {}): Doc => ({ ref, type: 'int', nullable: true, ...more });
const yes = (ref: string, value: boolean): Doc => ({ ref, type: 'bool', default: value });
const choice = (ref: string, values: string[], more: Doc = {}): Doc => ({ ref, type: 'enum', enum: values, default: values[0], ...more });
const fk = (ref: string, references: string, more: Doc = {}): Doc => ({ ref, type: 'fk', references, ...more });
const money = (ref: string, more: Doc = {}): Doc => ({ ref, type: 'money', nullable: true, ...more });
const copied = (via: string, from: string, more: Doc = {}): Doc => ({ rules: { copy: { via, from, ...more } } });
const state = (value: string): Doc => ({ eq: ['state', value] });
const TAKES = ['held', 'booked', 'attended', 'no_show'];
const taken = { or: TAKES.map(state) };

const PERIODS: Doc = {
  ref: 'membership_periods',
  columns: [
    pk,
    fk('membership_id', 'memberships'),
    fk('plan_id', 'membership_plans', { nullable: true }),
    choice('kind', ['period', 'difference']),
    { ref: 'starts_on', type: 'date' },
    { ref: 'ends_on', type: 'date' },
    { ref: 'amount', type: 'decimal', scale: 'currency', nullable: true },
    { ref: 'refunded', type: 'decimal', scale: 'currency', default: 0 },
    { ref: 'paid', type: 'decimal', scale: 'currency', nullable: true, rules: { rollup: { from: 'payments', via: 'period_id', sum: 'amount', balance: { column: 'due', of: 'amount' } } } },
    { ref: 'due', type: 'decimal', scale: 'currency', nullable: true },
    choice('state', ['due', 'paid', 'refunded', 'disputed', 'void']),
  ],
};

/** The bookings table's rule, as such a studio writes it. */
export function studioBook(): Doc {
  return {
    session: {
      column: 'session_id',
      starts: 'starts_at',
      ends: 'ends_at',
      where: [{ column: 'state', in: ['planned'] }],
      public: [{ column: 'kind', in: ['class'] }],
      closed: { column: 'state', in: ['cancelled'] },
      opens: 'opens_at',
      online: 'online_places',
      cancelUntil: 'cancel_until',
      ages: { from: 'age_from', to: 'age_to' },
      fee: { on: 'fee_on', amount: 'fee_amount' },
    },
    person: { column: 'person_id', where: [{ column: 'state', in: ['active'] }], born: 'born_on', name: 'name' },
    by: 'booked_by_id',
    payer: 'payer_id',
    stands: 'stands',
    returned: { column: 'gives_back', in: [1] },
    key: 'client_key',
    fills: 'fills',
    refilled: 'refilled',
    freeUntil: 'free_until',
    excused: { column: 'excused', asked: 'asked_at' },
    state: { column: 'state', held: 'held', booked: 'booked', came: 'attended', cancelled: 'cancelled', late: 'late_cancelled', closed: 'class_cancelled', lapsed: 'lapsed' },
    way: { column: 'way', values: { membership: 'membership', single: 'single', free: 'free' } },
    channel: { column: 'channel', online: 'online', desk: 'desk', list: 'list' },
    membership: {
      column: 'membership_id',
      plan: { table: 'membership_plans', name: 'name', perWeek: 'per_week', perMonth: 'per_month', aheadDays: 'open_days' },
      covers: [{ everything: { column: 'covers', in: ['all'] }, table: 'plan_kinds', plan: 'plan_id', column: 'kind_id', session: 'kind_id' }],
    },
    newcomer: {
      table: 'order_lines',
      for: 'for_person_id',
      order: { column: 'order_id', table: 'orders', buyer: 'person_id' },
      when: { column: 'intro', in: [true] },
      column: 'product_id',
      counts: { column: 'state', in: ['open', 'paid'] },
      before: [{ table: 'bookings', person: 'person_id', where: [{ column: 'state', in: ['booked', 'attended', 'late_cancelled'] }] }, { table: 'memberships', person: 'person_id' }],
      reason: 'intro_reason',
    },
    single: { where: [{ column: 'price', empty: false }], price: 'price', total: 'price' },
    free: { where: [{ column: 'free', in: [true] }] },
    spot: { column: 'spot_id', table: 'spots', room: 'room_id', number: 'number', session: 'room_id', asked: { table: 'rooms', column: 'pick_spot' }, out: { table: 'spot_blocks', spot: 'spot_id', from: 'from_on', until: 'until_on' } },
    marks: { table: 'marks', person: 'person_id', booking: 'booking_id', at: 'made_at', where: [{ column: 'counts', in: [true] }], most: 2, days: 30, block: 7, until: 'blocked_until' },
    desk: { reason: 'reason', may: ['block', 'age', 'free'] },
    list: {
      table: 'waiting_list',
      session: 'session_id',
      person: 'person_id',
      by: 'by_id',
      booking: 'booking_id',
      priority: 'priority',
      joined: 'joined_at',
      state: { column: 'state', waiting: 'waiting', offered: 'offered', booked: 'booked', left: 'left', closed: 'closed' },
      offered: 'offered_at',
      until: 'offer_until',
      spot: 'spot_id',
      lapsed: 'lapsed_at',
      passed: { at: 'passed_at', why: 'why' },
      on: 'list_on',
      cutoff: 'list_until',
      minutes: 30,
      most: 3,
      lapse: { most: 2, days: 30, back: 14 },
      quiet: { from: { table: 'settings', column: 'quiet_from' }, to: { table: 'settings', column: 'quiet_to' } },
      promoted: { column: 'promoted', minutes: 60 },
    },
  };
}

/** The studio; `book` changed first by `edit`, `bookings` the whole table by `table`. */
export function classStudio(edit: { book?: (book: Doc) => void; table?: (table: Doc) => void; entry?: (entry: Doc) => void } = {}): Doc {
  const book = studioBook();
  edit.book?.(book);
  const bookings: Doc = {
    ref: 'bookings',
    columns: [
      pk,
      { ref: 'client_key', type: 'text', maxLength: 64, nullable: true, unique: true },
      fk('session_id', 'sessions'),
      fk('person_id', 'people'),
      fk('booked_by_id', 'people', { nullable: true }),
      fk('payer_id', 'people', { nullable: true }),
      choice('way', ['membership', 'pack', 'single', 'free']),
      fk('membership_id', 'memberships', { nullable: true }),
      fk('spot_id', 'spots', { nullable: true }),
      int('spot_number', copied('spot_id', 'number', { mode: 'always' })),
      int('spot_taken', { rules: { formula: { if: [taken, 'spot_number', { div: [1, 0] }] } } }),
      choice('state', ['booked', 'held', 'attended', 'no_show', 'cancelled', 'late_cancelled', 'class_cancelled', 'lapsed']),
      choice('channel', ['online', 'desk', 'list']),
      at('free_until'),
      yes('refilled', false),
      yes('promoted', false),
      yes('excused', false),
      at('asked_at'),
      text('reason', 200),
      fk('fills', 'bookings', { nullable: true }),
      money('price', copied('session_id', 'price')),
      { ref: 'holds_place', type: 'int', default: 0, rules: { formula: { if: [taken, 1, 0] } } },
      { ref: 'gives_back', type: 'int', default: 0, rules: { formula: { if: [{ or: [state('cancelled'), state('class_cancelled'), state('lapsed'), { and: [state('late_cancelled'), { eq: ['refilled', true] }] }] }, 1, 0] } } },
      int('stands', { rules: { formula: { if: [{ eq: ['gives_back', 1] }, { div: [1, 0] }, 1] } } }),
    ],
    unique: [['session_id', 'person_id', 'stands'], ['session_id', 'spot_taken']],
    capacity: { kind: 'parent', via: 'session_id', size: { column: 'places' }, countWhere: { column: 'state', values: TAKES }, lockBy: 'session_id' },
    states: {
      column: 'state',
      initial: 'booked',
      starts: ['held'],
      moves: {
        held: ['booked', 'lapsed', 'class_cancelled'],
        booked: ['attended', 'no_show', { to: 'cancelled', requires: { time: { before: { column: 'free_until', or: [{ column: 'cancel_until', via: 'session_id' }] } } } }, 'late_cancelled', 'class_cancelled'],
        attended: ['no_show', 'class_cancelled'],
        no_show: ['attended', 'class_cancelled'],
        late_cancelled: ['booked', 'class_cancelled'],
        cancelled: [],
        class_cancelled: [],
        lapsed: [],
      },
    },
    book,
  };
  edit.table?.(bookings);
  const entry: Doc = { table: 'bookings', methods: ['GET'], select: ['id', 'session_id', 'state', 'way', 'spot_id'], claimedBy: { table: 'people', column: 'person_id' }, level: 'verified', guardian: true, book: { guardian: true } };
  edit.entry?.(entry);
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'class-studio',
    name: 'Class studio',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'class-studio.about', fallback: 'Classes booked by what a person holds.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.9' },
    capabilities: [],
    frontends: ['staff', 'customer'].map((side) => ({ kind: 'spa', entry: `${side}/index.html`, side })),
    pages: [{ ref: 'studio-classes', template: 'page-crud', title: { key: 's.classes', fallback: 'Classes' }, nav: { group: 'manifest:class-studio', icon: 'list', order: 1 }, bindings: { main: 'sessions' } }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', columns: [pk, { ref: 'studio_name', type: 'text', maxLength: 120 }, { ref: 'currency', type: 'text', maxLength: 3, default: 'EUR' }, text('quiet_from', 5), text('quiet_to', 5), { ref: 'majority', type: 'int', default: 18 }] },
        { ref: 'people', columns: [pk, text('name', 80), text('email', 254, { nullable: false, unique: true, rules: { normalize: 'email' } }), { ref: 'born_on', type: 'date', nullable: true }, yes('minor', false), choice('state', ['active', 'blocked']), at('blocked_until')] },
        { ref: 'guardian_links', columns: [pk, fk('guardian_id', 'people'), fk('child_id', 'people'), choice('state', ['invited', 'active', 'ended']), at('guardian_at'), at('child_at'), at('office_at'), at('ended_at'), choice('ended_by', ['student', 'guardian', 'desk'], { nullable: true, default: undefined })] },
        { ref: 'rooms', columns: [pk, { ref: 'name', type: 'text', maxLength: 60 }, yes('pick_spot', false)] },
        { ref: 'spots', columns: [pk, fk('room_id', 'rooms'), { ref: 'number', type: 'int' }] },
        { ref: 'spot_blocks', columns: [pk, fk('spot_id', 'spots'), { ref: 'from_on', type: 'date' }, { ref: 'until_on', type: 'date', nullable: true }] },
        { ref: 'kinds', columns: [pk, { ref: 'name', type: 'text', maxLength: 60 }] },
        {
          ref: 'sessions',
          columns: [
            pk,
            fk('kind_id', 'kinds'),
            fk('room_id', 'rooms'),
            choice('kind', ['class', 'private']),
            { ref: 'starts_at', type: 'timestamptz' },
            { ref: 'ends_at', type: 'timestamptz' },
            { ref: 'places', type: 'int' },
            int('online_places'),
            at('opens_at'),
            at('cancel_until'),
            yes('list_on', true),
            at('list_until'),
            int('age_from'),
            int('age_to'),
            money('price'),
            yes('free', false),
            yes('fee_on', false),
            money('fee_amount'),
            // How many are in: a total of its bookings, so a save of one holds the class.
            { ref: 'booked', type: 'int', default: 0, rules: { rollup: { from: 'bookings', via: 'session_id', sum: 'holds_place' } } },
            choice('state', ['planned', 'cancelled']),
          ],
        },
        {
          ref: 'membership_plans',
          columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'price', type: 'decimal', scale: 'currency' }, choice('period', ['month', 'day', 'week', 'year']), { ref: 'period_count', type: 'int', default: 1 }, choice('covers', ['all', 'chosen']), int('per_week'), int('per_month'), int('open_days'), yes('active', true)],
        },
        { ref: 'plan_kinds', columns: [pk, fk('plan_id', 'membership_plans'), fk('kind_id', 'kinds')] },
        {
          ref: 'memberships',
          columns: [pk, fk('person_id', 'people'), text('email', 254), fk('plan_id', 'membership_plans'), choice('status', ['pending', 'trialing', 'active', 'past_due', 'lapsed', 'paused', 'cancelling', 'ended']), { ref: 'paid_through', type: 'date', nullable: true }, at('renews_at'), choice('way', ['provider', 'link', 'trial'])],
        },
        PERIODS,
        { ref: 'payments', columns: [pk, fk('period_id', 'membership_periods'), { ref: 'amount', type: 'decimal', scale: 'currency' }, { ref: 'paid_at', type: 'timestamptz' }, choice('method', ['online', 'bank']), text('reference', 64, { unique: true }), { ref: 'refunded', type: 'decimal', scale: 'currency', default: 0 }] },
        bookings,
        { ref: 'products', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, yes('intro', false)] },
        { ref: 'orders', columns: [pk, fk('person_id', 'people'), choice('state', ['open', 'paid', 'lapsed', 'returned'])] },
        { ref: 'order_lines', columns: [pk, fk('order_id', 'orders'), fk('product_id', 'products'), fk('for_person_id', 'people', { nullable: true }), { ref: 'intro', type: 'bool', default: false, nullable: true, ...copied('product_id', 'intro') }, text('intro_reason', 120)] },
        {
          ref: 'waiting_list',
          columns: [
            pk,
            fk('session_id', 'sessions'),
            fk('person_id', 'people'),
            fk('by_id', 'people', { nullable: true }),
            fk('booking_id', 'bookings', { nullable: true }),
            fk('spot_id', 'spots', { nullable: true }),
            { ref: 'priority', type: 'int', default: 0 },
            at('joined_at'),
            choice('state', ['waiting', 'offered', 'booked', 'left', 'closed']),
            at('offered_at'),
            at('offer_until'),
            at('lapsed_at'),
            at('passed_at'),
            text('why', 40),
          ],
          unique: [['session_id', 'person_id']],
          states: { column: 'state', initial: 'waiting', moves: { waiting: ['offered', 'booked', 'left', 'closed'], offered: ['booked', 'waiting', 'left', 'closed'], booked: ['waiting'], left: ['waiting'], closed: [] } },
        },
        { ref: 'marks', columns: [pk, fk('person_id', 'people'), fk('booking_id', 'bookings'), { ref: 'made_at', type: 'timestamptz' }, yes('counts', true)] },
      ],
    },
    publicAccess: [
      { table: 'settings', methods: ['GET'], select: ['studio_name'], everySurface: true },
      {
        table: 'people',
        methods: ['GET'],
        select: ['id', 'name'],
        claim: { verify: 'email-link', email: 'email' },
        humanCheck: true,
        guardians: { table: 'guardian_links', guardian: 'guardian_id', student: 'child_id', state: { column: 'state', active: 'active', ended: 'ended', invited: 'invited' }, proofs: { guardian: 'guardian_at', student: 'child_at', office: 'office_at' }, ended: 'ended_at', endedBy: 'ended_by', minor: 'minor' },
      },
      entry,
    ],
    memberships: [
      {
        members: 'memberships',
        plans: { table: 'membership_plans', name: 'name', amount: 'price', currency: { setting: { table: 'settings', column: 'currency' } }, period: 'period', periodCount: 'period_count', active: 'active' },
        member: { customer: 'person_id', email: 'email', plan: 'plan_id', status: { column: 'status', values: { pending: 'pending', trialing: 'trialing', active: 'active', pastDue: 'past_due', lapsed: 'lapsed', paused: 'paused', cancelling: 'cancelling', ended: 'ended' } }, paidThrough: 'paid_through', renewsAt: 'renews_at', way: 'way' },
        periods: { table: 'membership_periods', membership: 'membership_id', plan: 'plan_id', kind: 'kind', start: 'starts_on', end: 'ends_on', amount: 'amount', due: 'due', state: { column: 'state', due: 'due', paid: 'paid', refunded: 'refunded', disputed: 'disputed', void: 'void' } },
        returnTo: '/membership',
      },
    ],
    payments: {
      payables: [
        {
          table: 'membership_periods',
          label: 'id',
          amount: { column: 'amount' },
          currency: { setting: { table: 'settings', column: 'currency' } },
          due: { column: 'due' },
          payments: { kind: 'table', table: 'payments', link: 'period_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'reference', refunded: 'refunded' },
          status: { column: 'state', paid: 'paid', refunded: 'refunded', from: ['due'] },
          payableWhen: [{ column: 'state', eq: 'due' }],
          returnTo: '/membership',
          receipt: 'engine',
        },
      ],
    },
  };
}
