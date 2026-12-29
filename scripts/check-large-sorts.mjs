#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * MySQL sorts a row with every column the query reads, and refuses the whole
 * query ("Out of sort memory") when one JSON value in it is larger than its
 * sort buffer, 256 KB by default. One row is enough. An app's or an add-on's
 * manifest is that large today, so a sorted read of the server's own store
 * must sort ids alone and fetch the rows after: `rowsInOrder` and `inIdOrder`
 * in packages/meta/src/repos/util.ts.
 *
 * This finds a query with an `orderBy` that selects, or filters by, a JSON
 * column of the store. Every JSON column counts as large until it is named in
 * SMALL below, so a new one is caught. Read past without a word:
 *
 *   - a walk along the key: ordered by `id` alone with a limit, which the
 *     database reads in the key's order and never sorts;
 *   - a query of an app's or a customer's own tables: which columns they hold
 *     is not known here.
 *
 * `text` columns are not looked at: MySQL sorts a row that holds a long one.
 *
 *   node scripts/check-large-sorts.mjs              check the tree
 *   node scripts/check-large-sorts.mjs --self-test  prove the reader sees one
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TABLES = 'packages/meta/src/schema/tables.ts';
const ts = createRequire(join(root, 'packages/meta/package.json'))('typescript');

/** JSON columns that stay far below the sort buffer: what is written to them is capped, or is a short list, a few settings or one reference. */
const SMALL = {
  adminium_app_updates: ['fromTables'],
  adminium_audit_log: ['entity', 'changes'], // 16 KB at most, cut on writing
  adminium_calendar_sync: ['readCalendars'],
  adminium_connected_accounts: ['scopes'],
  adminium_document_profiles: ['mapping', 'options', 'trigger', 'deliver'],
  adminium_documents: ['claim'],
  adminium_files: ['entity', 'made'],
  adminium_locales: ['pluralCategories'],
  adminium_membership_settings: ['mapping'],
  adminium_notification_prefs: ['channels'],
  adminium_notifications: ['entity'],
  adminium_original_dues: ['entity'],
  adminium_outside_parts: ['figures'],
  adminium_payable_profiles: ['mapping'],
  adminium_payment_attempts: ['paidWith', 'problem'],
  adminium_payment_methods: ['label', 'rules', 'details'],
  adminium_privacy_exports: ['counts'],
  adminium_project_apps: ['failure', 'removals'],
  adminium_role_permissions: ['actions'],
  adminium_roles: ['modules', 'names'],
  adminium_scheduled_reports: ['schedule', 'recipients', 'boardOptions'],
  adminium_storage_destinations: ['config'],
  adminium_sweep_runs: ['classes'],
  adminium_users: ['recoveryCodes'],
  adminium_workspace_installs: ['apps', 'workspaceChoice'],
  adminium_workspace_saves: ['appSaveIds'],
};

const parse = (name, text) => ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
const walk = (node, visit) => {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
};

/** table → its JSON columns, read from the store's schema. */
export function jsonColumnsOf(source) {
  const file = parse('tables.ts', source);
  const columns = new Map();
  const out = new Map();
  walk(file, (node) => {
    if (!ts.isInterfaceDeclaration(node)) return;
    for (const member of node.members) {
      if (!ts.isPropertySignature(member) || member.type === undefined) continue;
      const type = member.type.getText(file);
      const name = member.name.getText(file).replaceAll(/['"]/g, '');
      if (/\bJsonColumn\b/.test(type)) columns.set(node.name.text, [...(columns.get(node.name.text) ?? []), name]);
    }
  });
  walk(file, (node) => {
    if (ts.isPropertySignature(node) && /^adminium_/.test(node.name.getText(file)) && node.type !== undefined) out.set(node.name.getText(file), columns.get(node.type.getText(file)) ?? []);
  });
  return out;
}

const FUNCTIONS = new Set([ts.SyntaxKind.FunctionDeclaration, ts.SyntaxKind.FunctionExpression, ts.SyntaxKind.ArrowFunction, ts.SyntaxKind.MethodDeclaration, ts.SyntaxKind.SourceFile]);

/** What one value holds, by the names in reach of `at`: the expressions it was made or added to with. */
function madeOf(name, at) {
  for (let scope = at.parent; scope !== undefined; scope = scope.parent) {
    if (!FUNCTIONS.has(scope.kind)) continue;
    const found = [];
    walk(scope, (node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name && node.initializer !== undefined) found.push(node.initializer);
      else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(node.left) && node.left.text === name) found.push(node.right);
      else if (ts.isFunctionDeclaration(node) && node.name?.text === name) found.push(node);
    });
    if (found.length > 0) return found;
  }
  return [];
}

/** Every call of the query `expression` belongs to: `[method, arguments]`, following the names it was built through. */
function callsOf(expression, seen = new Set()) {
  const calls = [];
  const go = (node) => {
    if (node === undefined || seen.has(node)) return;
    seen.add(node);
    if (ts.isCallExpression(node)) {
      if (ts.isPropertyAccessExpression(node.expression)) {
        calls.push([node.expression.name.text, node]);
        go(node.expression.expression);
      } else if (ts.isIdentifier(node.expression)) for (const made of madeOf(node.expression.text, node)) go(made);
    } else if (ts.isIdentifier(node)) for (const made of madeOf(node.text, node)) go(made);
    else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isAwaitExpression(node)) go(node.expression);
    else if (ts.isConditionalExpression(node)) {
      go(node.whenTrue);
      go(node.whenFalse);
    } else if (ts.isArrowFunction(node) || ts.isFunctionDeclaration(node)) {
      if (node.body !== undefined && !ts.isBlock(node.body)) go(node.body);
      else if (node.body !== undefined) walk(node.body, (inner) => { if (ts.isReturnStatement(inner)) go(inner.expression); });
    }
  };
  go(expression);
  return calls;
}

const literals = (node) => {
  const out = [];
  walk(node, (inner) => { if (ts.isStringLiteralLike(inner)) out.push(inner.text); });
  return out;
};

/** The queries of one file that sort rows with a JSON column of the store in them: `{ line, table, columns }`. */
export function sortsIn(name, source, tables) {
  if (!source.includes('.orderBy(')) return [];
  const file = parse(name, source);
  const found = new Map();
  walk(file, (node) => {
    if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression) || node.expression.name.text !== 'orderBy') return;
    // The whole chain, from its last call.
    let whole = node;
    while (whole.parent !== undefined && (ts.isPropertyAccessExpression(whole.parent) || ts.isCallExpression(whole.parent)) && whole.parent.expression === whole) whole = whole.parent;
    const calls = callsOf(whole);
    const from = calls
      .filter(([method]) => /^(selectFrom|(inner|left)Join)$/.test(method))
      .flatMap(([, call]) => literals(call.arguments[0]).slice(0, 1))
      .map((text) => {
        const [table, alias] = text.split(/\s+as\s+/);
        return { table, alias: alias ?? table };
      });
    const selects = calls.filter(([method]) => /^select(All)?$/.test(method));
    const order = calls.filter(([method]) => method === 'orderBy').flatMap(([, call]) => literals(call.arguments[0]));
    if (from.length === 1 && order.every((column) => column === 'id') && order.length > 0 && calls.some(([method]) => method === 'limit')) return;
    // Every name the query gives a call, and those of a list of columns kept under a name.
    const texts = calls.filter(([method]) => method !== 'selectFrom').flatMap(([, call]) => call.arguments.flatMap(literals));
    for (const [, call] of selects) for (const argument of call.arguments) walk(argument, (inner) => { if (ts.isIdentifier(inner)) for (const made of madeOf(inner.text, inner)) texts.push(...literals(made)); });
    for (const { table, alias } of from) {
      const json = tables.get(table) ?? [];
      const every = selects.some(([method, call]) => method === 'selectAll' && (call.arguments.length === 0 || literals(call).includes(alias)));
      const named = new Set(
        texts.flatMap((text) => {
          const [first, second] = text.split(/\s+as\s+/)[0].split('.');
          return second === undefined ? [first] : first === alias ? [second] : [];
        }),
      );
      const columns = json.filter((column) => every || named.has(column));
      if (columns.length === 0) continue;
      const line = file.getLineAndCharacterOfPosition(whole.getEnd()).line + 1;
      found.set(`${line} ${table}`, { line, table, columns });
    }
  });
  return [...found.values()];
}

const withoutSmall = (tables) => new Map([...tables].map(([table, columns]) => [table, columns.filter((column) => !(SMALL[table] ?? []).includes(column))]));

function selfTest() {
  const tables = jsonColumnsOf('interface A { id: string; body: JsonColumn | null; name: string } interface B { id: string } interface DB { adminium_a: A; adminium_b: B }');
  const cases = [
    ["db.selectFrom('adminium_a').selectAll().orderBy('name').execute()", 1],
    ["db.selectFrom('adminium_a').select(['id', 'body']).orderBy('name').execute()", 1],
    ["function f() { let q = db.selectFrom('adminium_a').selectAll(); q = q.where('id', '=', x); return q.orderBy('name').execute(); }", 1],
    ["const cols = ['id', 'body'] as const; db.selectFrom('adminium_a').select(cols).orderBy('name').execute()", 1],
    ["db.selectFrom('adminium_b as b').innerJoin('adminium_a as a', 'a.id', 'b.id').select(['b.id', 'a.body']).orderBy('b.id').execute()", 1],
    ["db.selectFrom('adminium_a').select('id').where(holds(meta, 'body', x)).orderBy('name').execute()", 1],
    ["db.selectFrom('adminium_a').select('id').orderBy('name').execute()", 0],
    ["db.selectFrom('adminium_a').selectAll().where('id', '=', x).execute()", 0],
    ["db.selectFrom('adminium_a').selectAll().where('id', '>', x).orderBy('id').limit(5).execute()", 0],
    ["db.selectFrom('adminium_b').selectAll().orderBy('name').execute()", 0],
  ];
  const wrong = cases.filter(([source, count]) => sortsIn('case.ts', source, tables).length !== count);
  if (wrong.length > 0) {
    console.error(`check-large-sorts: the reader is wrong about:\n${wrong.map(([source]) => `  ${source}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`check-large-sorts: self-test passed (${cases.length} queries).`);
}

function check() {
  const all = jsonColumnsOf(readFileSync(join(root, TABLES), 'utf8'));
  const gone = Object.entries(SMALL).flatMap(([table, columns]) => columns.filter((column) => !(all.get(table) ?? []).includes(column)).map((column) => `${table}.${column}`));
  const tables = withoutSmall(all);
  if ([...all.values()].flat().length < 50) throw new Error(`${TABLES}: its JSON columns were not found.`);
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'packages/meta/src', 'apps/server/src'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((path) => path.endsWith('.ts') && existsSync(join(root, path)));
  const found = files.flatMap((path) => sortsIn(path, readFileSync(join(root, path), 'utf8'), tables).map((one) => ({ path, ...one })));
  if (gone.length > 0) console.error(`check-large-sorts: SMALL names what is no JSON column of the store: ${gone.join(', ')}`);
  for (const { path, line, table, columns } of found) console.error(`${path}:${line} sorts rows of ${table} with ${columns.join(', ')} in them`);
  if (found.length > 0) console.error('\nMySQL refuses such a sort once one value is larger than 256 KB. Sort ids alone and fetch the rows after (`rowsInOrder`), or name the column in SMALL when what is written to it is capped.');
  if (found.length + gone.length > 0) process.exit(1);
  console.log(`check-large-sorts: ${files.length} files, no sort carries a large JSON column.`);
}

if (process.argv.includes('--self-test')) selfTest();
else check();
