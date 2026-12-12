// SPDX-License-Identifier: AGPL-3.0-only
/**
 * About resource: `GET /api/v1/about` and `GET
 * /api/v1/about/update-check`.
 *
 * Backs the in-app About screen — version, AGPL-3.0 + the source offer
 * ("the AGPL source offer is satisfied by linking to the public repo … from
 * the instance footer ('About' screen, M10 scope)"), the meta-store engine,
 * and the self-host update-available notice.
 *
 * Session-gated: the version string is a fingerprinting aid, so an anonymous
 * visitor to a self-hosted instance does not get to read which build (and thus
 * which unpatched CVEs) it is running. `GET /healthz` stays public for probes.
 *
 * `/about/update-check` is separate from `/about` on purpose: About must render
 * instantly from local state, while the update check may make an outbound call
 * (only when `updates.checkEnabled` — see ../../telemetry/update-check.ts for
 * why that is its own preference). Opted out ⇒ `{ status: 'disabled' }` and no
 * network, so the notice cannot become a beacon.
 */
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { settingsRepo, type MetaDb } from '@adminium/meta';

import { APP_VERSION } from '../../version.js';
import { COUNTRY_TABLE_CREDIT, countryTable } from '../../views/geo.js';
import type { UpdateCheckService } from '../../telemetry/update-check.js';
import { aboutReply, aboutUpdateCheckReply, type AboutReply, type AboutUpdateCheckReply } from './schema.js';
import { effectiveValue, settingLock } from '../../trial/operator-lock.js';
import { ORDINARY_POLICY, type TrialPolicy } from '../../trial/policy.js';

/** AGPL-3.0-only — matches every workspace package.json `license` field. */
export const LICENSE_SPDX = 'AGPL-3.0-only';
/**
 * The offer is only satisfied by a link that actually reaches the source, so
 * this must name the repository that hosts it: github.com/MoSofi/Adminium.
 * The `adminium/adminium` slug belongs to an unrelated third party — pointing
 * the offer there would send users to a stranger's empty repo.
 */
export const SOURCE_URL = 'https://github.com/MoSofi/Adminium';
export const LICENSE_URL = 'https://github.com/MoSofi/Adminium/blob/main/LICENSE';

/** The country table's build month and the credit DB-IP's licence asks for; null with no table read. */
function countryTableAbout(): NonNullable<AboutReply['data']['countryTable']> | null {
  const state = countryTable();
  return state.state === 'ready' ? { month: state.table.month, credit: { ...COUNTRY_TABLE_CREDIT } } : null;
}

export interface AboutRoutesDeps {
  meta: MetaDb;
  updates: UpdateCheckService;
  version?: string | undefined;
  /** Trial mode locks both consents off: About says what is in force (`trial/operator-lock.ts`). Default: nothing locked. */
  policy?: Pick<TrialPolicy, 'allows'> | undefined;
}

/**
 * The newest applied migration name, or `null` when there is none or the read
 * fails (About version field).
 *
 * NEVER THROWS, for the reason `smtpConfigured` in the system route does not: a
 * meta-store blip must not take the whole About payload — including `version`
 * and the AGPL source offer, which are the compliance artifact — down with it.
 * `null` is the honest "unknown" the desktop panel already renders as a
 * fallback. `adminium_migrations.name` is the same row `readMetaMigrationVersion`
 * reads for a backup manifest, so the two agree by construction.
 */
async function latestMetaMigration(meta: MetaDb): Promise<string | null> {
  try {
    const rows = await meta.db
      .selectFrom('adminium_migrations')
      .select('name')
      .orderBy('name', 'desc')
      .limit(1)
      .execute();
    return rows[0]?.name ?? null;
  } catch {
    return null;
  }
}

export function aboutRoutes(deps: AboutRoutesDeps): FastifyPluginAsyncZod {
  const { meta, updates } = deps;
  const version = deps.version ?? APP_VERSION;
  const settings = settingsRepo(meta);

  return async (app) => {
    app.get(
      '/about',
      {
        preHandler: [app.requireMeta, app.requireAuth],
        schema: { response: { 200: aboutReply } },
      },
      async (): Promise<AboutReply> => {
        const [storedTelemetry, updateCheckEnabled, metaMigrationVersion] = await Promise.all([
          settings.get('telemetry.enabled'),
          updates.isEnabled(),
          latestMetaMigration(meta),
        ]);
        const telemetryEnabled = effectiveValue('telemetry.enabled', settingLock(deps.policy ?? ORDINARY_POLICY, 'telemetry.enabled'), storedTelemetry);
        return {
          data: {
            version,
            license: LICENSE_SPDX,
            sourceUrl: SOURCE_URL,
            licenseUrl: LICENSE_URL,
            metaEngine: meta.dialect,
            metaMigrationVersion,
            node: process.version,
            telemetry: { enabled: telemetryEnabled },
            updates: { checkEnabled: updateCheckEnabled },
            countryTable: countryTableAbout(),
          },
        };
      },
    );

    app.get(
      '/about/update-check',
      {
        preHandler: [app.requireMeta, app.requireAuth],
        schema: { response: { 200: aboutUpdateCheckReply } },
      },
      async (): Promise<AboutUpdateCheckReply> => ({ data: await updates.check() }),
    );
  };
}
