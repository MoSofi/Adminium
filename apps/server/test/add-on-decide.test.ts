// SPDX-License-Identifier: MIT
/**
 * An add-on's deciding code, run: one classic script in a bare context made
 * for the call, with no clock, no randomness, no network and no way to make
 * code from text; JSON in, JSON out; an answer at once and in time, or none.
 */
import { spawn } from 'node:child_process';
import vm from 'node:vm';

import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { DECIDER_FILE_MAX, DECIDER_OUTPUT_MAX, DECIDER_OUTSIDE_MAX, DECIDER_REST_MS, DECIDER_TIMEOUT_MS, DECIDER_TIRED, DECIDER_WALL_MS, DeciderFailed, callDecider, loadDecider, type DeciderFailure, type InstalledDecider } from '../src/add-ons/decide.js';

const load = (source: string) => loadDecider({ key: 'kit', version: '1.0.0', path: 'dist/server.js', bytes: Buffer.from(source, 'utf8') });
const failure = (run: () => unknown): DeciderFailure | 'answered' => {
  try {
    run();
    return 'answered';
  } catch (error) {
    if (error instanceof DeciderFailed) return error.cause;
    throw error;
  }
};

describe('loading a deciding file', () => {
  it('compiles it once and reads which questions it answers', () => {
    const both = load('module.exports = { rows: function (input) { return { rows: [] }; }, adjust: function () { return {}; }, helper: 1 };');
    expect(both.kinds).toEqual(['rows', 'adjust']);
    expect(both.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(both.script).toBeInstanceOf(vm.Script);
    expect(load('exports.rows = function () { return {}; };').kinds).toEqual(['rows']);
    expect(load('module.exports.adjust = function () { return {}; };').kinds).toEqual(['adjust']);
    // Other bytes are another decider.
    expect(load('module.exports = { rows: function () { return 1; } };').sha256).not.toBe(both.sha256);
  });

  it('refuses a file that is too large, will not compile, or answers neither question', () => {
    expect(() => load(`module.exports = { rows: function () { return {}; } };//${'x'.repeat(DECIDER_FILE_MAX)}`)).toThrow(/the most that is run is 524288/);
    expect(() => load('module.exports = {')).toThrow();
    expect(() => load('module.exports = { plan: function () {} };')).toThrow(/exports none of "rows", "adjust" and "check"/);
    expect(() => load('module.exports = 7;')).toThrow(/exports none of/);
    expect(() => load('module.exports = { rows: 1 };')).toThrow(/exports none of/);
  });

  it('refuses a file that reaches for a module system or the process as it loads', () => {
    expect(() => load('const fs = require("node:fs"); module.exports = { rows: function () { return {}; } };')).toThrow(/does not load: require is not defined/);
    expect(() => load('module.exports = { rows: function () { return {}; } }; process.exit(1);')).toThrow(/does not load: process is not defined/);
    expect(() => load('while (true) {} module.exports = { rows: function () {} };')).toThrow(/does not load/);
  });
});

describe('asking it a question', () => {
  it('hands the input in and reads the answer back, as plain data of this process', () => {
    const decider = load('module.exports = { rows: function (input) { return { echo: input, sum: input.lines.reduce(function (s, l) { return s + l.qty; }, 0) }; } };');
    const input = { lines: [{ qty: 2 }, { qty: 3 }], when: '2026-10-05' };
    const answer = callDecider('rows', decider, input) as { echo: unknown; sum: number };
    expect(answer).toEqual({ echo: input, sum: 5 });
    expect(answer.echo).not.toBe(input);
    // An object of this process: nothing of the context came out.
    expect(Object.getPrototypeOf(answer)).toBe(Object.prototype);
    expect(Array.isArray((answer.echo as typeof input).lines)).toBe(true);
  });

  it('gives it no clock, no randomness, no network, no timers and no way to make code from text', () => {
    const decider = load(`module.exports = { rows: function () {
      var names = ['Date', 'Intl', 'fetch', 'process', 'require', 'setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'WebAssembly', 'SharedArrayBuffer', 'Atomics', 'eval', 'Function', 'WeakRef', 'FinalizationRegistry', 'console', 'globalThis.Buffer'];
      var seen = {};
      for (var i = 0; i < names.length; i += 1) { try { seen[names[i]] = typeof (0, globalThis)[names[i]]; } catch (e) { seen[names[i]] = 'threw'; } }
      seen.random = typeof Math.random;
      seen.json = typeof JSON.parse;
      seen.locale = (1234.5).toFixed(1);
      return seen;
    } };`);
    const seen = callDecider('rows', decider, {}) as Record<string, string>;
    const { random, json, locale, ...globals } = seen;
    expect(Object.values(globals).every((type) => type === 'undefined')).toBe(true);
    expect(Object.keys(globals)).toHaveLength(18);
    expect(random).toBe('undefined');
    // The language itself is all there.
    expect(json).toBe('function');
    expect(locale).toBe('1234.5');
  });

  it.each([
    ['a function made from text', "(function () {}).constructor('return 1')()"],
    ['the array constructor\'s constructor', "[].constructor.constructor('return 1')()"],
    ['an async function made from text', "(async function () {}).constructor('return 1')"],
    ['a generator made from text', "(function* () {}).constructor('return 1')"],
  ])('refuses %s', (_name, attempt) => {
    const decider = load(`module.exports = { rows: function () { return ${attempt}; } };`);
    const error = (() => {
      try {
        callDecider('rows', decider, {});
      } catch (caught) {
        return caught as DeciderFailed;
      }
      return null;
    })();
    expect(error?.cause).toBe('threw');
    expect(error?.detail).toMatch(/Code generation from strings disallowed/);
  });

  it('reads what was thrown without running the add-on\'s code: no getter, no toString, no trap', () => {
    const thrown = (what: string): DeciderFailed => {
      try {
        callDecider('rows', load(`module.exports = { rows: function () { throw ${what}; } };`), {});
      } catch (caught) {
        return caught as DeciderFailed;
      }
      throw new Error('the call went through');
    };
    // Each of these would answer LEAK were its code run here — or never answer, were it a loop: the call's time limit has stopped counting by then.
    for (const what of [
      '{ get message() { return "LEAK"; } }',
      '{ toString: function () { return "LEAK"; } }',
      'new Proxy({}, { get: function () { return "LEAK"; }, getOwnPropertyDescriptor: function () { return { value: "LEAK", configurable: true }; } })',
      'Object.defineProperty(new Error("x"), "message", { get: function () { return "LEAK"; } })',
      'Object.defineProperty(new Error("x"), "code", { get: function () { return "ERR_SCRIPT_EXECUTION_TIMEOUT"; } })',
    ]) {
      const failed = thrown(what);
      expect(failed.cause, what).toBe('threw');
      expect(failed.detail, what).not.toMatch(/LEAK/);
    }
    // A plain message is still told, and so is a thrown word.
    expect(thrown('new Error("not this one")').detail).toBe('not this one');
    expect(thrown('{ message: "said so" }').detail).toBe('said so');
    expect(thrown('"a word"').detail).toBe('a word');
    expect(thrown('7').detail).toBe('7');
  });

  it('freezes what it was handed, all the way down', () => {
    // A change that would throw throws; one that plain code makes in silence is not made.
    const push = load('module.exports = { rows: function (input) { input.lines.push(1); return {}; } };');
    const strict = load('"use strict"; module.exports = { rows: function (input) { input.lines[0].qty = 9; return {}; } };');
    expect(failure(() => callDecider('rows', push, { lines: [{ qty: 1 }] }))).toBe('threw');
    expect(failure(() => callDecider('rows', strict, { lines: [{ qty: 1 }] }))).toBe('threw');
    const quiet = load('module.exports = { rows: function (input) { input.lines[0].qty = 9; input.extra = 1; delete input.when; return input; } };');
    expect(callDecider('rows', quiet, { lines: [{ qty: 1 }], when: 'now' })).toEqual({ lines: [{ qty: 1 }], when: 'now' });
    const frozen = load('module.exports = { rows: function (input) { return { top: Object.isFrozen(input), list: Object.isFrozen(input.lines), row: Object.isFrozen(input.lines[0]) }; } };');
    expect(callDecider('rows', frozen, { lines: [{ qty: 1 }] })).toEqual({ top: true, list: true, row: true });
  });

  it('keeps nothing between two calls: the second starts as the first did', () => {
    const decider = load('var n = 0; module.exports = { rows: function () { n += 1; return { n: n }; } };');
    expect(callDecider('rows', decider, {})).toEqual({ n: 1 });
    expect(callDecider('rows', decider, {})).toEqual({ n: 1 });
  });

  it('gives no answer when the code runs on, once it had its time: it is not asked a second time', () => {
    const decider = load('module.exports = { rows: function () { while (true) {} } };');
    const started = performance.now();
    expect(failure(() => callDecider('rows', decider, {}))).toBe('timeout');
    const took = performance.now() - started;
    expect(took).toBeGreaterThanOrEqual(DECIDER_TIMEOUT_MS - 20);
    // (On a computer that gives it its time; a busy one may take until the end by the clock.)
    expect(took).toBeLessThan(DECIDER_WALL_MS + 500);
    // A chain of promises that feeds itself after the answer is stopped the same way.
    const chain = load('module.exports = { rows: function () { var again = function () { Promise.resolve().then(again); }; again(); return {}; } };');
    expect(failure(() => callDecider('rows', chain, {}))).toBe('timeout');
  });

  /** Some work of a fair size: tens of milliseconds of computing, on a slow computer that measures coverage too. */
  const someWork = () => {
    for (let turns = 1e6; ; turns *= 2) {
      const decider = load(`module.exports = { rows: function () { var n = 0; for (var i = 0; i < ${String(turns)}; i += 1) n += i % 7; return { n: n }; } };`);
      const before = process.cpuUsage();
      const answer = callDecider('rows', decider, {});
      const used = process.cpuUsage(before);
      if (used.user + used.system >= 20_000) return { decider, answer };
    }
  };

  it('counts what the code computed, not what the clock did: a process that was stopped for a while still gets its answer', async () => {
    const { decider, answer } = someWork();
    // This very process, stopped by the system for longer than the limit, again and again, as a busy computer does.
    const until = performance.now() + 4_000;
    const pid = String(process.pid);
    const stopper = spawn('sh', ['-c', `for i in 1 2 3 4; do kill -STOP ${pid}; sleep 0.4; kill -CONT ${pid}; sleep 0.05; done`], { stdio: 'ignore' });
    let ended = false;
    stopper.once('exit', () => (ended = true));
    let longest = 0;
    while (!ended && performance.now() < until) {
      const started = performance.now();
      expect(callDecider('rows', decider, {})).toEqual(answer);
      longest = Math.max(longest, performance.now() - started);
      await new Promise((resolve) => setTimeout(resolve, 1));
    }
    expect(ended).toBe(true);
    // It really was stopped in the middle of a call.
    expect(longest).toBeGreaterThan(DECIDER_TIMEOUT_MS);
  });

  it('waits for a computer too busy to run the code no longer than the end by the clock, and does not hold it against the code', () => {
    const loop = load('module.exports = { rows: function () { while (true) {} } }; // starved');
    // As seen by a process that hardly ever gets its turn.
    const spy = vi.spyOn(process as { threadCpuUsage: () => NodeJS.CpuUsage }, 'threadCpuUsage').mockReturnValue({ user: 0, system: 0 });
    try {
      for (let call = 0; call < DECIDER_TIRED + 1; call += 1) {
        const started = performance.now();
        expect(failure(() => callDecider('rows', loop, {}))).toBe('timeout');
        const took = performance.now() - started;
        expect(took).toBeGreaterThan(DECIDER_WALL_MS - 50);
        expect(took).toBeLessThan(DECIDER_WALL_MS + 500);
      }
    } finally {
      spy.mockRestore();
    }
  }, 30_000);

  it('does not let code that never ends hold the process up call after call: it is left alone for a while, then asked again', () => {
    const decider = load('module.exports = { rows: function (input) { if (input.loop) while (true) {} return { ok: true }; } };');
    const ask = (loop: boolean) => failure(() => callDecider('rows', decider, { loop }));
    /** Asks once more, and says whether the code was left alone. */
    const resting = (): boolean => {
      try {
        callDecider('rows', decider, { loop: true });
      } catch (error) {
        return error instanceof DeciderFailed && error.detail.startsWith('not asked');
      }
      throw new Error('it answered');
    };
    // An answer in between begins the count again.
    for (let call = 1; call < DECIDER_TIRED; call += 1) expect(ask(true)).toBe('timeout');
    expect(ask(false)).toBe('answered');
    let asked = 0;
    // (A computer too busy to give a call its time makes it more: such a call is not counted.)
    for (; asked < 12 && !resting(); asked += 1);
    expect(asked).toBeGreaterThanOrEqual(DECIDER_TIRED);
    const started = performance.now();
    for (let call = 0; call < 200; call += 1) expect(ask(call % 2 === 0)).toBe('timeout');
    expect(performance.now() - started).toBeLessThan(DECIDER_TIMEOUT_MS);
    const now = performance.now();
    const later = vi.spyOn(performance, 'now').mockReturnValue(now + DECIDER_REST_MS + 1);
    try {
      expect(ask(false)).toBe('answered');
    } finally {
      later.mockRestore();
    }
    expect(ask(false)).toBe('answered');
  }, 30_000);

  /** Whether a call was made at all: code left alone is not asked. */
  const leftAlone = (decider: InstalledDecider, opts: Parameters<typeof callDecider>[3]): boolean => {
    try {
      callDecider('rows', decider, { loop: true }, opts);
    } catch (error) {
      return error instanceof DeciderFailed && error.detail.startsWith('not asked');
    }
    throw new Error('it answered');
  };
  const LOOPS = 'module.exports = { rows: function (input) { if (input.loop) while (true) {} return { ok: true }; } };';

  it('is not left alone for calls made for somebody outside, however many run on, and their answers do not begin the count again', () => {
    const decider = load(`${LOOPS} // outside`);
    const outside = () => ({ scope: 'shop', outside: { bytes: 0 } });
    for (let call = 0; call < DECIDER_TIRED + 1; call += 1) expect(leftAlone(decider, outside())).toBe(false);
    expect(leftAlone(decider, { scope: 'shop' })).toBe(false);
    expect(callDecider('rows', decider, {}, outside())).toEqual({ ok: true });
    let asked = 1;
    for (; asked < 12 && !leftAlone(decider, { scope: 'shop' }); asked += 1);
    expect(asked).toBeGreaterThanOrEqual(DECIDER_TIRED);
    // Left alone means nobody is waited for: somebody outside is refused as well.
    expect(leftAlone(decider, outside())).toBe(true);
  }, 30_000);

  it('is not left alone for what nobody of the business asked by hand, and hands that over whole', () => {
    const decider = load(`${LOOPS} // alone`);
    for (let call = 0; call < DECIDER_TIRED + 1; call += 1) expect(leftAlone(decider, { scope: 'shop', alone: true })).toBe(false);
    expect(leftAlone(decider, { scope: 'shop' })).toBe(false);
    expect(callDecider('rows', decider, { text: 'x'.repeat(DECIDER_OUTSIDE_MAX + 1) }, { scope: 'shop', alone: true })).toEqual({ ok: true });
  }, 30_000);

  it('is left alone where it ran on, and asked as ever anywhere else', () => {
    const decider = load(`${LOOPS} // places`);
    for (let asked = 0; asked < 12 && !leftAlone(decider, { scope: 'one' }); asked += 1);
    expect(leftAlone(decider, { scope: 'one' })).toBe(true);
    expect(callDecider('rows', decider, {}, { scope: 'two' })).toEqual({ ok: true });
  }, 30_000);

  it('is not handed more than one save from outside may hand over, all its calls together', () => {
    const decider = load('module.exports = { rows: function (input) { return { got: input.text.length }; } };');
    const save = { bytes: 0 };
    const half = 'x'.repeat(DECIDER_OUTSIDE_MAX / 2);
    expect(callDecider('rows', decider, { text: half }, { outside: { bytes: 0 } })).toEqual({ got: half.length });
    expect(failure(() => callDecider('rows', decider, { text: half }, { outside: save }))).toBe('answered');
    expect(failure(() => callDecider('rows', decider, { text: half }, { outside: save }))).toBe('too-much');
    // The business's own save has no such limit.
    expect(callDecider('rows', decider, { text: half + half })).toEqual({ got: DECIDER_OUTSIDE_MAX });
  });

  it('gives no answer for a promise, a throw, a value JSON cannot hold, too much, or the wrong question', () => {
    expect(failure(() => callDecider('rows', load('module.exports = { rows: async function () { return {}; } };'), {}))).toBe('thenable');
    expect(failure(() => callDecider('rows', load('module.exports = { rows: function () { return { then: function () {} }; } };'), {}))).toBe('thenable');
    expect(failure(() => callDecider('rows', load('module.exports = { rows: function () { return undefined; } };'), {}))).toBe('shape');
    expect(failure(() => callDecider('rows', load('module.exports = { rows: function () { var a = {}; a.a = a; return a; } };'), {}))).toBe('threw');
    expect(failure(() => callDecider('adjust', load('module.exports = { rows: function () { return {}; } };'), {}))).toBe('no-method');
    const large = load(`module.exports = { rows: function () { return { text: 'x'.repeat(${String(DECIDER_OUTPUT_MAX)}) }; } };`);
    expect(failure(() => callDecider('rows', large, {}))).toBe('too-large');
    const under = load(`module.exports = { rows: function () { return { text: 'x'.repeat(${String(DECIDER_OUTPUT_MAX - 100)}) }; } };`);
    expect(failure(() => callDecider('rows', under, {}))).toBe('answered');
  });

  it('carries the add-on\'s own words out, cut short, and never its error object', () => {
    const decider = load(`module.exports = { rows: function () { throw new Error('${'no stock '.repeat(60)}'); } };`);
    try {
      callDecider('rows', decider, {});
      throw new Error('answered');
    } catch (error) {
      expect(error).toBeInstanceOf(DeciderFailed);
      const failed = error as DeciderFailed;
      expect(failed.cause).toBe('threw');
      expect(failed.detail.startsWith('no stock no stock')).toBe(true);
      expect(failed.detail).toHaveLength(200);
      expect(failed.message).toBe('The add-on\'s code gave no answer (threw).');
      // The message a caller may show never repeats the add-on's text.
      expect(failed.message).not.toContain('no stock');
    }
  });

  it('holds the answer to the contract\'s shape when one is given', () => {
    const decider = load('module.exports = { rows: function (input) { return input.good ? { rows: [], extra: 1 } : { rows: "none" }; } };');
    const shape = z.object({ rows: z.array(z.unknown()) }).strict();
    expect(failure(() => callDecider('rows', decider, { good: false }, { shape }))).toBe('shape');
    expect(failure(() => callDecider('rows', decider, { good: true }, { shape }))).toBe('shape');
    expect(callDecider('rows', decider, { good: true }, { shape: z.object({ rows: z.array(z.unknown()) }) })).toEqual({ rows: [] });
  });

  it('says so once when an answer was slow', () => {
    const lines: string[] = [];
    const slow = load('module.exports = { rows: function () { var n = 0; for (var i = 0; i < 1.5e8; i += 1) n += i % 7; return { n: n }; } };');
    const quick = load('module.exports = { rows: function () { return {}; } };');
    callDecider('rows', quick, {}, { log: (message) => lines.push(message) });
    expect(lines).toEqual([]);
    try {
      callDecider('rows', slow, {}, { log: (message) => lines.push(message) });
    } catch {
      // A machine slow enough to time it out has nothing to warn about.
      return;
    }
    expect(lines).toEqual(['an add-on took long to decide']);
  });
});
