// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The rule document, as the CLIENT sees it (42-automations-and-workflow-
 * logs.md).
 *
 * Re-declared rather than imported: the dashboard may not depend on
 * `@adminium/meta` (the dep-cruiser rule `dashboard-no-meta-adapters-llm`),
 * so these types are a mirror of `json-payloads.ts`'s automation section. The
 * server is the authority — it re-parses everything this page sends — and the
 * `automations-routes.test.ts` refusals are what notice a drift.
 *
 * The shape is the COMP'S OWN nested list, not a DAG: `nodes` in order, and a
 * branch node carrying exactly two branches each with their own `nodes`
 * (Automation Rules 274-307). A branch may not contain another branch (comp
 * 570), which is why `BranchChildNode` excludes it and the picker hides the
 * tile inside a branch.
 */

export type NodeKind = 'trigger' | 'action' | 'condition' | 'branch' | 'wait' | 'stop';
export type DurationUnit = 'minutes' | 'hours' | 'days';

export type ConditionOp =
  | 'is'
  | 'is_not'
  | 'contains'
  | 'gt'
  | 'lt'
  | 'is_empty'
  | 'not_empty'
  | 'within_next'
  | 'within_last'
  | 'more_than_ago'
  | 'more_than_ahead';

export interface RelativeOperand {
  amount: number;
  unit: DurationUnit;
}

export type ConditionOperand = string | number | RelativeOperand;

export interface FieldLeft {
  field: string;
}

export interface CountLeft {
  count: {
    table: string;
    matchColumn: string;
    equalsField: string;
    where?: { left: FieldLeft; op: ConditionOp; right?: ConditionOperand } | undefined;
  };
}

/** An add-on's words about the row a link of the record names (`inventory:stock` of `variant_id`): written by an app, shown, never built here. */
export interface WordsLeft {
  words: string;
  of: string;
}

export interface Condition {
  left: FieldLeft | CountLeft | WordsLeft;
  op: ConditionOp;
  right?: ConditionOperand | undefined;
}

export type EmailRecipient =
  | { kind: 'field'; column: string }
  | { kind: 'fixed'; addresses: string[] }
  /** The person a staff column of the record names (`owner_id`, or `<link>.<staff column>`). */
  | { kind: 'staff'; column: string }
  /** The people a table that lists people against the record names for it, by that table's id: those of them who can open it. */
  | { kind: 'listed'; table: string };

export type MailClass = 'marketing' | 'service';
export type MailPurpose = 'newsletter' | 'surveys';

export type NotificationAudience = { roles: string[] } | { users: string[] } | { column: string } | { listed: string };

/** One section of a summary: the rows of a table whose `owner` is the person written to, or every row they reach. */
export interface DigestSection {
  key: string;
  table: string;
  /** None on a section of every row the person reaches (`reach: 'readable'`, an app's rule writes it). */
  owner?: string;
  /** Whose rows: the person's own, their team's too, or every row they reach; an app's rule writes it, and the editor keeps it. */
  reach?: 'own' | 'team' | 'readable';
  where: Condition[];
  orderBy: { column: string; dir: 'asc' | 'desc' } | null;
  limit: number;
  /** Only the rows of this year, or of the last days, by a date column, on the business's calendar: an app's rule writes it, and the editor keeps it. */
  within?: { column: string; this: 'year' } | { column: string; lastDays: number };
}

/**
 * A value a step writes: text, "now", what a column of the app's settings row
 * holds, or a day so many days after a date of the record (or after now). The
 * last two are written by an app's own rules; the step's editor shows them.
 */
export type WriteValue =
  | string
  | { now: true }
  | { setting: { table: string; column: string } }
  | { daysAfter: { column?: string; now?: true; days: number; setting?: { table: string; column: string }; at?: string } };

export type Action =
  | {
      kind: 'email';
      templateKey: string | null;
      to: EmailRecipient | null;
      /**
       * What fills a placeholder the record does not: its name → a text,
       * which may carry `{{record.column}}`. Absent on a step written before
       * a step could say.
       */
      vars?: Record<string, string> | undefined;
      /** Where a reply goes: the person a staff column names. Set by an app's own rules; the step's editor keeps it as it is. */
      replyTo?: { staff: string } | undefined;
      /**
       * Marketing or service mail: said only of a mail to the record's own
       * address (`to.kind` `field`). The do-not-email list stops marketing
       * mail, never service mail. A step that says none goes as service mail,
       * as it did before a step could say.
       */
      class?: MailClass | undefined;
      /** Why a marketing mail writes ("Why you're writing"): the consent it needs. None is the newsletter. */
      purpose?: MailPurpose | undefined;
    }
  | {
      kind: 'notification';
      to: NotificationAudience | null;
      title: string;
      body: string | null;
      /** The notice in other languages, by tag, as an app's rule ships it: each person is told in theirs. */
      locales?: Record<string, { title: string; body: string | null }> | undefined;
      /** Told at once, also in the person's quiet hours. */
      urgent?: boolean | undefined;
    }
  | {
      kind: 'record.create';
      table: string | null;
      values: Record<string, WriteValue>;
      /** What later steps call the row this one makes: `{{steps.<name>.<column>}}`. */
      name?: string | undefined;
    }
  /** A summary for each person who holds one of the roles: one email each, of the rows that are theirs. */
  | { kind: 'digest'; templateKey: string | null; to: { roles: string[] } | null; sections: DigestSection[]; sendEmpty: boolean }
  | { kind: 'record.update'; values: Record<string, WriteValue> }
  /**
   * Draws a document. Written by a document mapping's own trigger, never by
   * the picker: the mapping decides what is drawn and where it is sent, so
   * this step is shown and not edited here.
   */
  | { kind: 'document.render'; profileId: string }
  /**
   * A step an installed add-on gives ("Issue a voucher"): which add-on, which
   * step, and what fills each of the step's inputs. What the inputs ARE is
   * read from the add-on (`Sources`), never kept here.
   */
  | { kind: 'add-on.step'; addOn: string; step: string; addOnName?: string | undefined; inputs: Record<string, string> }
  /**
   * Fills in a company record's EMPTY details from a lead source add-on's
   * free registers (never a website, a paid source or a people source), by
   * its number, else its name and town.
   */
  | { kind: 'company.fill'; addOn: string; sources: string[]; addOnName?: string | undefined }
  /**
   * SEND TEXT: one installed text template, to the number in a column of the
   * record. Whether it may go (consent, the do-not-text list, the country, the
   * sending hours, today's limit) is the server's send path to decide when it
   * runs, never this step's.
   */
  | {
      kind: 'text';
      templateKey: string | null;
      /** The column that holds the number: `mobile`, or `<link>.<column>`. */
      to: { kind: 'field'; column: string } | null;
      /** What fills a placeholder the record does not. */
      vars?: Record<string, string> | undefined;
      /** A date-and-time column: the text is never sent after that moment. */
      notAfter?: string | undefined;
    }
  | {
      kind: 'webhook';
      url: string | null;
      method: 'POST' | 'PUT';
      bodyKind: 'json' | 'text' | 'slack';
      body: string | null;
      headerName: string | null;
      /** Always null in a reply: the server never sends a stored value back. */
      headerValueEncrypted: string | null;
      /** A new value typed here — sent once, sealed by the server, never returned. */
      headerValue?: string | undefined;
      /** Whether the server holds a value for this step. */
      headerValueSet?: boolean | undefined;
    };

interface NodeBase {
  id: string;
  title: string;
  sub?: string | null | undefined;
}

export type TriggerNode = NodeBase & { kind: 'trigger' };
export type ActionNode = NodeBase & { kind: 'action'; onError: boolean; action: Action };
export type FilterNode = NodeBase & { kind: 'condition'; onError: boolean; condition: Condition };
export type WaitNode = NodeBase & { kind: 'wait'; amount: number; unit: DurationUnit };
export type StopNode = NodeBase & { kind: 'stop' };

/** Everything a branch may hold — never a trigger, never another branch. */
export type BranchChildNode = ActionNode | FilterNode | WaitNode | StopNode;

export interface Branch {
  id: string;
  label: string;
  nodes: BranchChildNode[];
}

export type BranchNode = NodeBase & {
  kind: 'branch';
  condition: Condition;
  branches: [Branch, Branch];
};

export type FlowNode = TriggerNode | BranchNode | BranchChildNode;

export interface Graph {
  version: 1;
  nodes: FlowNode[];
}

// --- the trigger ------------------------------------------------------------

export type RecordEvent = 'created' | 'updated' | 'deleted';

export type Schedule =
  | { kind: 'interval'; everyMinutes: '5' | '10' | '15' | '30' | '60' }
  | {
      kind: 'daily' | 'weekly' | 'monthly';
      time: string;
      dayOfWeek?: number | null | undefined;
      dayOfMonth?: number | null | undefined;
      timezone: string;
    };

export type Trigger =
  | {
      kind: 'record';
      event: RecordEvent;
      connectionId: string;
      table: string;
      watch: boolean;
      changedColumn?: string | null | undefined;
      when?: Condition[] | undefined;
    }
  | {
      kind: 'schedule';
      connectionId: string | null;
      schedule: Schedule;
      /** `once`: true, one time ever; `'per-spell'`, one time for each spell the row matches. */
      forEach?: { table: string; where: Condition[]; once: boolean | 'per-spell' } | undefined;
    }
  | {
      /** A card's figure, read on a schedule as its saver reads it; the rule runs when it crosses `line`. */
      kind: 'figure';
      connectionId: string;
      descriptor: Record<string, unknown>;
      crosses: 'above' | 'below' | 'change';
      line: number;
      schedule: Schedule;
      pageId?: string | undefined;
      widgetId?: string | undefined;
    };

// --- the comp's own helpers (Automation Rules 386-403) ----------------------

export interface Located {
  node: FlowNode;
  list: FlowNode[] | BranchChildNode[];
  index: number;
  inBranch: boolean;
}

/** Find a node anywhere in the graph, with the list it lives in (comp 392). */
export function locate(graph: Graph, id: string): Located | null {
  for (let i = 0; i < graph.nodes.length; i += 1) {
    const node = graph.nodes[i] as FlowNode;
    if (node.id === id) return { node, list: graph.nodes, index: i, inBranch: false };
    if (node.kind === 'branch') {
      for (const branch of node.branches) {
        const k = branch.nodes.findIndex((child) => child.id === id);
        if (k >= 0) {
          return { node: branch.nodes[k] as FlowNode, list: branch.nodes, index: k, inBranch: true };
        }
      }
    }
  }
  return null;
}

export function branchById(graph: Graph, branchId: string): Branch | null {
  for (const node of graph.nodes) {
    if (node.kind !== 'branch') continue;
    for (const branch of node.branches) if (branch.id === branchId) return branch;
  }
  return null;
}

/** Steps including branch children — the flow header's count (comp 388). */
export function countSteps(nodes: readonly FlowNode[]): number {
  return nodes.reduce(
    (total, node) =>
      total +
      1 +
      (node.kind === 'branch'
        ? node.branches.reduce((inner, branch) => inner + branch.nodes.length, 0)
        : 0),
    0,
  );
}

/** Every node in walk order, branch children included. */
export function flatten(graph: Graph): FlowNode[] {
  const out: FlowNode[] = [];
  for (const node of graph.nodes) {
    out.push(node);
    if (node.kind === 'branch') for (const branch of node.branches) out.push(...branch.nodes);
  }
  return out;
}

/**
 * Ids are generated CLIENT-side and must not collide with anything already in
 * the graph — a duplicate is a 422 from the server's own uniqueness check, and
 * the operation that produced it (usually Duplicate) would fail on save
 * rather than on the click.
 */
export function newId(graph: Graph, seed = 'n'): string {
  const taken = new Set<string>();
  for (const node of flatten(graph)) {
    taken.add(node.id);
    if (node.kind === 'branch') for (const branch of node.branches) taken.add(branch.id);
  }
  let n = taken.size + 1;
  while (taken.has(`${seed}${String(n)}`)) n += 1;
  return `${seed}${String(n)}`;
}

/** A structural copy — every op works on one of these, never in place. */
export function cloneGraph(graph: Graph): Graph {
  return structuredClone(graph);
}
