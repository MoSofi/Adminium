// SPDX-License-Identifier: AGPL-3.0-only
/**
 * STRUCTURED OUTPUT FOR AN ADD-ON PAGE'S OWN-KEY TEXT, as a prompt contract.
 *
 * The provider clients take no JSON schema (`@adminium/llm` `ProviderClient.complete`), so a schema
 * an add-on page sends is said to the model in its system text, its reply is read as ONE JSON object
 * (`extractJsonObject`), checked here against the schema, and asked again once with the failures
 * listed, as the enrichment run repairs its answer (`llm/direct-runner.ts` `buildRepairMessage`).
 *
 * THE SCHEMA IS A SUBSET OF JSON SCHEMA, the part a page needs to say a shape: `type` (one or a list
 * of `object`, `array`, `string`, `number`, `integer`, `boolean`, `null`), `properties`, `required`,
 * `additionalProperties: false`, `items`, `enum`, `const`, `minLength`/`maxLength`,
 * `minItems`/`maxItems`, `minimum`/`maximum`. Any other keyword is said to the model and not
 * checked. Its root is an object. It is at most 16 KB and 16 levels deep.
 */
import { extractJsonObject } from '@adminium/llm';

/** The largest schema taken, as JSON. */
export const MAKE_SCHEMA_MAX_BYTES = 16 * 1024;
/** The deepest a schema nests. */
export const MAKE_SCHEMA_MAX_DEPTH = 16;
/** The failures listed in a repair, at most. */
export const MAKE_REPAIR_ERRORS = 20;

export interface SchemaFailure {
  /** Where, as a JSON pointer-ish path (`items[2].title`); empty for the root. */
  path: string;
  message: string;
}

type Schema = Record<string, unknown>;
const isObject = (value: unknown): value is Schema => value !== null && typeof value === 'object' && !Array.isArray(value);
const TYPES = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null']);

/** Why a schema is not one this server takes, or null. */
export function schemaRefusal(schema: unknown): string | null {
  if (!isObject(schema)) return 'The schema must be a JSON object.';
  if (Buffer.byteLength(JSON.stringify(schema), 'utf8') > MAKE_SCHEMA_MAX_BYTES) return `The schema is larger than ${String(MAKE_SCHEMA_MAX_BYTES / 1024)} KB.`;
  if (schema.type !== 'object') return 'The schema’s root must be `"type": "object"`.';
  const deep = (value: unknown, depth: number): boolean => {
    if (depth > MAKE_SCHEMA_MAX_DEPTH) return true;
    if (Array.isArray(value)) return value.some((one) => deep(one, depth + 1));
    if (isObject(value)) return Object.values(value).some((one) => deep(one, depth + 1));
    return false;
  };
  if (deep(schema, 0)) return `The schema nests deeper than ${String(MAKE_SCHEMA_MAX_DEPTH)} levels.`;
  const badType = (value: unknown): boolean => {
    if (Array.isArray(value)) return value.some(badType);
    if (!isObject(value)) return false;
    const type = value.type;
    if (type !== undefined && !(typeof type === 'string' ? TYPES.has(type) : Array.isArray(type) && type.every((one) => typeof one === 'string' && TYPES.has(one)))) return true;
    return Object.values(value).some(badType);
  };
  if (badType(schema)) return 'The schema names a type that is not one of object, array, string, number, integer, boolean or null.';
  return null;
}

const typeOf = (value: unknown): string => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value === 'number' ? (Number.isInteger(value) ? 'integer' : 'number') : typeof value);
const fits = (type: string, value: unknown): boolean => {
  const actual = typeOf(value);
  return actual === type || (type === 'number' && actual === 'integer');
};
const at = (path: string, key: string | number): string => (typeof key === 'number' ? `${path}[${String(key)}]` : path === '' ? key : `${path}.${key}`);

/** Where `value` does not fit `schema` (the subset above); empty when it does. */
export function checkAgainst(schema: unknown, value: unknown, path = '', out: SchemaFailure[] = []): SchemaFailure[] {
  if (!isObject(schema) || out.length >= MAKE_REPAIR_ERRORS) return out;
  const fail = (message: string): void => {
    if (out.length < MAKE_REPAIR_ERRORS) out.push({ path, message });
  };
  const types = typeof schema.type === 'string' ? [schema.type] : Array.isArray(schema.type) ? schema.type.filter((one): one is string => typeof one === 'string') : [];
  if (types.length > 0 && !types.some((type) => fits(type, value))) {
    fail(`expected ${types.join(' or ')}, got ${typeOf(value)}`);
    return out;
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((one) => JSON.stringify(one) === JSON.stringify(value))) fail(`must be one of ${JSON.stringify(schema.enum).slice(0, 300)}`);
  if (schema.const !== undefined && JSON.stringify(schema.const) !== JSON.stringify(value)) fail(`must be ${JSON.stringify(schema.const).slice(0, 300)}`);
  if (typeof value === 'string') {
    const length = [...value].length;
    if (typeof schema.maxLength === 'number' && length > schema.maxLength) fail(`is ${String(length)} characters, at most ${String(schema.maxLength)}`);
    if (typeof schema.minLength === 'number' && length < schema.minLength) fail(`is ${String(length)} characters, at least ${String(schema.minLength)}`);
  }
  if (typeof value === 'number') {
    if (typeof schema.maximum === 'number' && value > schema.maximum) fail(`must be at most ${String(schema.maximum)}`);
    if (typeof schema.minimum === 'number' && value < schema.minimum) fail(`must be at least ${String(schema.minimum)}`);
  }
  if (Array.isArray(value)) {
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) fail(`has ${String(value.length)} items, at most ${String(schema.maxItems)}`);
    if (typeof schema.minItems === 'number' && value.length < schema.minItems) fail(`has ${String(value.length)} items, at least ${String(schema.minItems)}`);
    if (isObject(schema.items)) value.forEach((item, index) => checkAgainst(schema.items, item, at(path, index), out));
  }
  if (isObject(value)) {
    const properties = isObject(schema.properties) ? schema.properties : {};
    for (const name of Array.isArray(schema.required) ? schema.required : []) {
      if (typeof name === 'string' && !Object.prototype.hasOwnProperty.call(value, name) && out.length < MAKE_REPAIR_ERRORS) out.push({ path: at(path, name), message: 'is required' });
    }
    for (const [name, child] of Object.entries(value)) {
      if (Object.prototype.hasOwnProperty.call(properties, name)) checkAgainst(properties[name], child, at(path, name), out);
      else if (schema.additionalProperties === false && out.length < MAKE_REPAIR_ERRORS) out.push({ path: at(path, name), message: 'is not a property the schema names' });
    }
  }
  return out;
}

/** What the system text says of the reply: one JSON object, fitting the schema. */
export function schemaContract(schema: Schema): string {
  return [
    'Reply with ONE JSON object and nothing else: no prose, no Markdown fences.',
    'It must fit this JSON schema (lengths count characters):',
    JSON.stringify(schema),
  ].join('\n');
}

/** The reply read as the schema's object: the object, or the failures to ask again with. */
export function readStructured(text: string, schema: Schema): { ok: true; value: Record<string, unknown> } | { ok: false; failures: SchemaFailure[] } {
  const found = extractJsonObject(text);
  if (!found.ok) return { ok: false, failures: [{ path: '', message: 'the reply is not one JSON object' }] };
  let value: unknown;
  try {
    value = JSON.parse(found.json);
  } catch {
    return { ok: false, failures: [{ path: '', message: 'the reply is not valid JSON' }] };
  }
  if (!isObject(value)) return { ok: false, failures: [{ path: '', message: 'the reply is not one JSON object' }] };
  const failures = checkAgainst(schema, value);
  return failures.length === 0 ? { ok: true, value } : { ok: false, failures };
}

/** The repair turn: each failure as path and message, then the contract again (as `buildRepairMessage` writes one). */
export function repairMessage(failures: readonly SchemaFailure[]): string {
  const list = failures
    .slice(0, MAKE_REPAIR_ERRORS)
    .map((failure) => `- ${failure.path === '' ? '(root)' : failure.path}: ${failure.message}`)
    .join('\n');
  return ['Your previous reply did not fit the JSON schema:', list, 'Return the corrected COMPLETE JSON object now: one JSON object, no prose, no fences.'].join('\n');
}
