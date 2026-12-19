// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Whether an add-on's page may offer Adminium Studio to this session: Studio
 * is on for this server and the person holds `ai.make` (bootstrap's
 * `studio.allowed`). Kept here, in the entry, so the shell can say it before
 * the data kit's chunk is ever loaded; `host.data.studio.available` reads it.
 */
let allowed = false;

export function setStudioAvailable(next: boolean): void {
  allowed = next;
}

export function studioAvailable(): boolean {
  return allowed;
}
