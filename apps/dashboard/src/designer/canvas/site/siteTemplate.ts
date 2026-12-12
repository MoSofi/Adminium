// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Publish as template" in a site session, against the server's routes:
 *
 *   GET  …/designer/sessions/:id/site/template?profile=   → {key, again, description, check}
 *   POST …/site/template/check {profile, ...description}  → the check
 *   POST …/site/template/pack  {profile, ...description}  → {key, version, fileName, integrity, bytes, tarball}
 *   POST …/site/template/confirm {file}                  → 204: the person's word on a picture marked Your own
 *
 * A pack the review refuses is a 422 whose details carry the findings
 * (`{reason: 'TEMPLATE_CHECK', findings}`). The server keeps what was packed in
 * the project's `.adminium/designer/templates.json`, so the next draft says
 * `again` and offers the next version.
 */
import { api, ApiError } from '../../../app/api.js';

export type TemplateProfile = 'private' | 'catalog';
export const TEMPLATE_CATEGORIES = ['food', 'beauty', 'shops', 'services'] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export interface TemplateFinding {
  level: 'must-fix' | 'should-fix' | 'note';
  code: string;
  where: string;
  words: string;
}

export interface TemplateCheck {
  verdict: 'pass' | 'changes';
  findings: TemplateFinding[];
  left: string[];
}

export interface TemplateDescription {
  name: string;
  description: string;
  version: string;
  categories: TemplateCategory[];
}

export interface TemplateDraft {
  /** The template's key: its file is `{key}-{version}.tgz`. */
  key: string;
  again: { template: string; version: string; name?: string } | null;
  description: TemplateDescription;
  check: TemplateCheck;
}

export interface PackedTemplate {
  key: string;
  version: string;
  fileName: string;
  integrity: string;
  bytes: number;
  tarball: string;
}

export type PackOutcome = { ok: true; packed: PackedTemplate } | { ok: false; findings: TemplateFinding[]; message: string };

/** A version the server takes: `1.0.0`, numbers only. */
export const TEMPLATE_VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,6}$/;

const base = (id: string): string => `/api/v1/designer/sessions/${encodeURIComponent(id)}/site/template`;

export function readTemplateDraft(id: string, profile: TemplateProfile): Promise<TemplateDraft> {
  return api.get<TemplateDraft>(`${base(id)}?${new URLSearchParams({ profile }).toString()}`);
}

export function checkTemplate(id: string, profile: TemplateProfile, described: TemplateDescription): Promise<TemplateCheck> {
  return api.post<TemplateCheck>(`${base(id)}/check`, { ...described, profile });
}

export async function confirmTemplatePicture(id: string, file: string): Promise<void> {
  await api.post(`${base(id)}/confirm`, { file });
}

/** What a finding offers in place: the Designer fixes it, adds the missing words, or the person confirms a picture of their own. */
export type FindingAction = 'fix' | 'add' | 'confirm';

/** What the Designer can put right in the site itself; the rest (the name, the catalog's own checks) is not its to fix. */
const DESIGNER_FIXES = new Set(['real-address', 'real-phone', 'secret', 'picture-licence', 'picture-credit', 'app-empty', 'site-invalid', 'seeds-invalid', 'seeds-missing', 'credits-invalid']);

export function actionOf(finding: TemplateFinding): FindingAction | null {
  if (finding.level === 'note') return null;
  if (finding.code === 'picture-own') return 'confirm';
  if (finding.code === 'language-incomplete') return 'add';
  return DESIGNER_FIXES.has(finding.code) ? 'fix' : null;
}

function findingsOf(details: unknown): TemplateFinding[] {
  const list = typeof details === 'object' && details !== null && 'findings' in details ? (details as { findings: unknown }).findings : null;
  if (!Array.isArray(list)) return [];
  return list.filter((one: unknown): one is TemplateFinding => typeof one === 'object' && one !== null && typeof (one as { words?: unknown }).words === 'string');
}

export async function packTemplate(id: string, profile: TemplateProfile, described: TemplateDescription): Promise<PackOutcome> {
  try {
    return { ok: true, packed: await api.post<PackedTemplate>(`${base(id)}/pack`, { ...described, profile }) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 422) return { ok: false, findings: findingsOf(error.details).filter((one) => one.level === 'must-fix'), message: error.message };
    throw error;
  }
}

/** Saves a packed tarball through a link the browser downloads. */
export function saveTarball(fileName: string, base64: string): void {
  const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/gzip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Where the catalog's form is: adminium.dev's template submission, the name and categories filled in. */
export const TEMPLATE_SUBMIT_URL = 'https://adminium.dev/templates/submit/';

export function submitUrl(described: TemplateDescription): string {
  const query = new URLSearchParams({ name: described.name });
  if (described.categories.length > 0) query.set('categories', described.categories.join(','));
  return `${TEMPLATE_SUBMIT_URL}?${query.toString()}`;
}
