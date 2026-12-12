// SPDX-License-Identifier: MIT
/**
 * `reviewRendered(page)`: the drawn half of a skin's review, on a Playwright
 * page already showing the app wearing the skin.
 *
 *  - the DOM checks (`renderedProblems`): hosts readable and uncovered, every
 *    word in a slot shown and readable;
 *  - the ink check: each placed host is photographed, then photographed
 *    again with its text and icons made see-through. When the two are the
 *    same, its words draw nothing (a font of blank glyphs, or a cover);
 *  - axe, when `axe-core` can be loaded: serious and critical findings inside
 *    a slot.
 *
 * Node only (Playwright drives the page). The page's context is opened with
 * `bypassCSP: true`: the checks are scripts of the reviewer's, which a shop's
 * own policy would refuse.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SkinContract } from './contract.js';
import type { HostStandIns } from './rendered.js';
import type { FindingLevel, ReviewFinding, ReviewProfile } from './review.js';

/** The slice of a Playwright page this needs. */
export interface ReviewPage {
  url(): string;
  evaluate<R, A>(fn: (arg: A) => R | Promise<R>, arg: A): Promise<R>;
  addScriptTag(options: { content: string }): Promise<unknown>;
  addStyleTag(options: { content: string }): Promise<unknown>;
  screenshot(options: { clip: { x: number; y: number; width: number; height: number }; animations?: 'disabled' }): Promise<Buffer>;
}

export interface RenderedReview {
  findings: ReviewFinding[];
  /** Whether axe ran. */
  axe: boolean;
  /** Hosts photographed for the ink check. */
  inked: number;
}

/** The kit's DOM checks as one browser file (global `AdminiumSkinKitDom`), for a page to run them itself. */
export function domScript(): string {
  return readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'testing-dom.iife.js'), 'utf8');
}

const AXE_SCRIPT: string = 'axe-core/axe.min.js';

function axeScript(): string | null {
  try {
    const require = createRequire(import.meta.url);
    // By name: axe is the caller's (an optional peer), read only when a drawn review runs.
    return readFileSync(require.resolve(AXE_SCRIPT), 'utf8');
  } catch {
    return null;
  }
}

/** The hosts of each slot that stand in for each other: its `requiredHosts` groups. */
export function hostStandIns(contract: SkinContract): HostStandIns {
  const out: Record<string, readonly (readonly string[])[]> = {};
  for (const [slot, spec] of Object.entries(contract.slots)) if ((spec.requiredHosts ?? []).length > 0) out[slot] = spec.requiredHosts ?? [];
  return out;
}

/** Review the skin a page is wearing, as a shopper's browser draws it. */
export async function reviewRendered(page: ReviewPage, options: { profile?: ReviewProfile; axe?: boolean; standIns?: HostStandIns } = {}): Promise<RenderedReview> {
  const profile = options.profile ?? 'catalog';
  const strict: FindingLevel = profile === 'catalog' ? 'must-fix' : 'should-fix';
  const here = page.url();
  const tag = (f: ReviewFinding): ReviewFinding => ({ ...f, where: `${here} › ${f.where}` });

  const loaded = await page.evaluate(() => typeof (globalThis as { AdminiumSkinKitDom?: unknown }).AdminiumSkinKitDom === 'object', undefined);
  if (!loaded) await page.addScriptTag({ content: domScript() });
  const findings = (
    await page.evaluate(
      (a) => (globalThis as unknown as { AdminiumSkinKitDom: { renderedProblems(root: Document, profile: string, standIns: HostStandIns): ReviewFinding[] } }).AdminiumSkinKitDom.renderedProblems(document, a.profile, a.standIns),
      { profile, standIns: options.standIns ?? {} },
    )
  ).map(tag);

  // The ink check.
  const hosts = await page.evaluate(() => {
    const out: { slot: string; name: string; i: number }[] = [];
    document.querySelectorAll<HTMLElement>('[data-kit-slot] [data-kit-host]').forEach((host, i) => {
      if (host.hasAttribute('data-kit-host-off')) return;
      const hasInk = (host.textContent ?? '').trim() !== '' || host.querySelector('svg') !== null;
      const rect = host.getBoundingClientRect();
      if (!hasInk || rect.width < 1 || rect.height < 1) return;
      host.setAttribute('data-kit-ink', String(i));
      out.push({ slot: host.closest('[data-kit-slot]')?.getAttribute('data-kit-slot') ?? '?', name: host.getAttribute('data-kit-host') ?? '?', i });
    });
    return out;
  }, undefined);
  let inked = 0;
  for (const host of hosts) {
    const clip = await page.evaluate((i) => {
      const el = document.querySelector<HTMLElement>(`[data-kit-ink="${String(i)}"]`);
      if (el === null) return null;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      const x = Math.max(0, Math.floor(r.left));
      const y = Math.max(0, Math.floor(r.top));
      const width = Math.min(window.innerWidth - x, Math.ceil(r.width));
      const height = Math.min(window.innerHeight - y, Math.ceil(r.height));
      return width >= 1 && height >= 1 ? { x, y, width, height } : null;
    }, host.i);
    if (clip === null) continue;
    const before = await page.screenshot({ clip, animations: 'disabled' });
    await page.evaluate((i) => document.querySelector(`[data-kit-ink="${String(i)}"]`)?.setAttribute('data-kit-ink-state', 'off'), host.i);
    await page.addStyleTag({ content: `[data-kit-ink-state="off"], [data-kit-ink-state="off"] * { -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important }
 [data-kit-ink-state="off"] svg, [data-kit-ink-state="off"] svg * { fill: transparent !important; stroke: transparent !important }` });
    const after = await page.screenshot({ clip, animations: 'disabled' });
    await page.evaluate((i) => document.querySelector(`[data-kit-ink="${String(i)}"]`)?.removeAttribute('data-kit-ink-state'), host.i);
    inked++;
    if (before.equals(after)) findings.push(tag({ level: strict, code: 'host-no-ink', where: `slot ${host.slot} › host ${host.name}`, words: `its words draw nothing on the page (blank glyphs in a face, or something over them): a shopper can't see the app's own ${host.name}` }));
  }
  await page.evaluate(() => document.querySelectorAll('[data-kit-ink]').forEach((el) => el.removeAttribute('data-kit-ink')), undefined);

  // axe, over the slots only.
  let axe = false;
  const source = options.axe === false ? null : axeScript();
  if (source !== null) {
    await page.addScriptTag({ content: source });
    const violations = await page.evaluate(async () => {
      const run = (globalThis as unknown as { axe: { run(ctx: unknown, opts: unknown): Promise<{ violations: { id: string; impact: string | null; help: string; nodes: { target: unknown[] }[] }[] }> } }).axe;
      const slots = Array.from(document.querySelectorAll('[data-kit-slot]'));
      if (slots.length === 0) return [];
      const result = await run.run({ include: slots }, { resultTypes: ['violations'] });
      return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => ({ id: v.id, help: v.help, target: String(v.nodes[0]?.target[0] ?? '') }));
    }, undefined);
    axe = true;
    for (const v of violations) findings.push(tag({ level: strict, code: `axe-${v.id}`, where: v.target, words: v.help }));
  }
  return { findings, axe, inked };
}
