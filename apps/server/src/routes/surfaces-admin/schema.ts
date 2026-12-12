// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Zod schemas for `routes/surfaces-admin`. Mirrored client-side by
 * `studio/apps/hostedAppsApi.ts` — the copied-mirror convention: change both
 * together.
 */
import { z } from 'zod';

import { COMING_SOON_MESSAGE_MOST } from '@adminium/meta';

export const surfaceSide = z.enum(['staff', 'customer']);
export type SurfaceSideDto = z.infer<typeof surfaceSide>;

export const staffPlacement = z.enum(['internal', 'external']);
export type StaffPlacementDto = z.infer<typeof staffPlacement>;

/**
 * A host mapped to one side of an app. The APP KEY vocabulary is the surfaces
 * directory's (`clients`, `clinic`, …) — the same shape the mint flow binds
 * keys with.
 */
export const surfaceAppTarget = z.object({
  appKey: z.string().min(1).max(64),
  side: surfaceSide,
  /** Which instance this host serves; absent is the app's own mount. */
  instance: z.string().min(1).max(32).optional(),
  /** Which customer surface of the install this host serves; absent is surface one (`main`). */
  surface: z.string().min(1).max(32).optional(),
  /** The host the surface's mail links use. */
  primary: z.literal(true).optional(),
});

/**
 * A host mapped to the add-on pages a stranger sees (`/x/…`): `/` sends a
 * visitor to `home`. Stored apart (`surfaces.pageHosts`), edited and saved
 * with the app hosts as one map.
 */
export const surfacePagesTarget = z.object({ kind: z.literal('pages'), home: z.string().min(1).max(200) }).strict();

/** A mapped host's target: the add-on pages, or one side of an app. */
export const surfaceDomainTarget = z.union([surfacePagesTarget, surfaceAppTarget]);
export type SurfaceDomainTargetDto = z.infer<typeof surfaceDomainTarget>;

export const surfaceSummary = z.object({
  appKey: z.string(),
  /**
   * The copy this row is about, as its settings are keyed: the app's key for
   * the copy with the plain addresses (and an app installed nowhere, a
   * project's), `<key>~<slug>` for a later copy. Its routes below take it as
   * `:appKey`.
   */
  address: z.string(),
  /** The copy's install, or null for a surface no install stands behind. */
  installId: z.string().nullable(),
  side: surfaceSide,
  /** URL prefix the surface serves under, e.g. `/apps/clients/staff`. */
  prefix: z.string(),
  /**
   * Whether the build emitted a usable `surface.json` nav contract. False
   * means "this surface predates the toolkit; internal placement
   * unavailable" — Studio says exactly that, never an empty section.
   */
  navAvailable: z.boolean(),
  /** Items in the emitted nav, 0 when unavailable. */
  navItems: z.number().int().nonnegative(),
  /** Staff surfaces only: where the surface appears. Null on customer. */
  staffPlacement: staffPlacement.nullable(),
  /**
   * Customer surfaces only: the newest LIVE key bound to this app — what
   * `surface-config.json` would serve right now. Null on staff surfaces (no
   * key by design) and on customer surfaces with nothing bound.
   */
  boundKey: z
    .object({ id: z.string(), name: z.string(), prefix: z.string() })
    .nullable(),
  /**
   * Staff surfaces only: which connection this surface reads. Null means
   * unbound — the app infers "the only connection serving", which is right
   * on a single-connection instance and a guess on any other.
   */
  connectionId: z.string().nullable(),
  /**
   * The operator's own name for this app, or null when they have not set one.
   * Distinct from {@link appName}: null here is what makes the field render
   * empty with the app's own name as its placeholder, rather than pre-filling
   * a value nobody chose and freezing it on the next save.
   */
  nameOverride: z.string().nullable(),
  /**
   * What the app is CALLED right now, resolved for this session's locale: the
   * override when set, otherwise the app's own label from `surface.json`, and
   * the app key when the build emitted none.
   */
  appName: z.string(),
  /** Hosts currently mapped to this surface, normalized. */
  domains: z.array(z.string()),
});
export type SurfaceSummaryDto = z.infer<typeof surfaceSummary>;

export const surfaceInstance = z.object({
  /** URL segment naming this tenant: `/apps/<appKey>/<slug>/<side>/`. */
  slug: z.string(),
  connectionId: z.string(),
});
export type SurfaceInstanceDto = z.infer<typeof surfaceInstance>;

export const surfacesListReply = z.object({
  surfaces: z.array(surfaceSummary),
  /** The full `surfaces.domains` map — what the domains editor round-trips. */
  domains: z.record(z.string(), surfaceDomainTarget),
  /** Per app, its extra instances — what the instances editor round-trips. */
  instances: z.record(z.string(), z.array(surfaceInstance)),
  /** The live forms' and landing pages' addresses (`/x/forms/<slug>`, `/x/pages/<slug>`): what a pages host's home may be picked from. */
  pageHomes: z.array(z.string()),
});

/**
 * Full-map write, like the domains editor and for the same reasons: the screen
 * shows every instance and saves every instance, so REMOVING one needs no
 * second verb, and the audit entry carries a whole before/after rather than a
 * diff to reassemble.
 */
export const surfaceInstancesBody = z.object({
  instances: z
    .record(
      z.string().min(1).max(64),
      z.array(z.object({ slug: z.string().min(1).max(32), connectionId: z.string().min(1) })).max(32),
    )
    .refine((map) => Object.values(map).flat().length <= 128, {
      message: 'at most 128 instances in total',
    }),
});

export const surfaceInstancesReply = z.object({
  instances: z.record(z.string(), z.array(surfaceInstance)),
});

export const surfacePlacementParams = z.object({
  /** An app's key, or `<key>~<slug>` for a later copy of it. */
  appKey: z.string().min(1).max(100),
});

export const surfacePlacementBody = z.object({
  staff: staffPlacement,
});

export const surfacePlacementReply = z.object({
  appKey: z.string(),
  staff: staffPlacement,
});

/**
 * Full-map write, not a patch: the editor shows the whole map and saves the
 * whole map, so removing a row is expressible without a second verb — and the
 * audit entry carries a complete before/after instead of a diff to reassemble.
 */
export const surfaceDomainsBody = z.object({
  domains: z
    .record(z.string().min(1).max(255), surfaceDomainTarget)
    .refine((map) => Object.keys(map).length <= 64, {
      message: 'at most 64 mapped hosts',
    }),
});

export const surfaceDomainsReply = z.object({
  domains: z.record(z.string(), surfaceDomainTarget),
});

/**
 * The operator's own name for an app.
 *
 * `null` clears it and restores whatever name the app's build carries. Trimmed
 * and length-capped: this lands in a sidebar row and in the app's own chrome,
 * and neither has room for a paragraph.
 */
export const surfaceNameBody = z.object({
  name: z.string().trim().min(1).max(60).nullable(),
});

export const surfaceNameReply = z.object({
  appKey: z.string(),
  name: z.string().nullable(),
});

export const surfaceConnectionBody = z.object({
  /** `null` clears the binding and restores the single-connection inference. */
  connectionId: z.string().min(1).nullable(),
});

export const surfaceConnectionReply = z.object({
  appKey: z.string(),
  connectionId: z.string().nullable(),
});

/* ------------------------------------------------------- customer surfaces */

export const customerSurfaceDto = z.object({
  id: z.string(),
  /** The owner's name; null for surface one when none was given (the app's own name shows). */
  name: z.string().nullable(),
  audience: z.enum(['open', 'signed-in', 'group']),
  open: z.boolean(),
  /** A skin package key; null for the shop's own look; absent for the install's own. */
  skin: z.string().nullable().optional(),
  /** Its hosts, the primary first. */
  domains: z.array(z.string()),
  primary: z.string().nullable(),
  /** How many addresses are invited to its group. */
  members: z.number().int(),
  /** Coming soon: the message and opening day its page shows; null while live or closed. */
  soon: z.object({ message: z.string().nullable(), opensOn: z.string().nullable() }).nullable(),
});

export const customerSurfacesReply = z.object({
  surfaces: z.array(customerSurfaceDto),
  /** The skin packages attached to this install, for each surface's Skin select. */
  skins: z.array(z.object({ key: z.string(), name: z.string() })),
  most: z.number().int(),
  /** The skin the server's admin chose for every install of this app, worn on surfaces with no pick (Studio locks their select). */
  everyInstall: z.object({ key: z.string(), version: z.string() }).nullable(),
  /** The skin a surface set to "Same as the install" wears in this shop (its own choice, else the first attached); null for none. */
  installSkin: z.string().nullable(),
});

export const customerSurfacesBody = z.object({
  surfaces: z
    .array(
      z
        .object({
          id: z.string().min(1).max(32),
          name: z.string().max(60).nullable().optional(),
          audience: z.enum(['open', 'signed-in', 'group']).optional(),
          open: z.boolean().optional(),
          skin: z.string().min(1).max(80).nullable().optional(),
          /** Coming soon, with what its page says; null or absent is live (or closed, with `open: false`). */
          soon: z
            .object({
              message: z.string().max(COMING_SOON_MESSAGE_MOST * 2).nullable().optional(),
              opensOn: z.string().max(10).nullable().optional(),
            })
            .strict()
            .nullable()
            .optional(),
        })
        .strict(),
    )
    .min(1)
    .max(8),
});

/** A staff preview of a coming-soon surface: the one-use address to open, and when it stops working. */
export const surfacePreviewReply = z.object({ url: z.string(), expiresAt: z.number().int() });
/** What a preview wears in place of the surface's own skin: a stored package (`key@version`) or a staged draft. */
export const surfacePreviewBody = z
  .object({
    skin: z
      .union([
        z.object({ pkg: z.string().regex(/^[a-z][a-z0-9-]{1,79}@\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/) }).strict(),
        z.object({ draft: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/) }).strict(),
      ])
      .optional(),
  })
  .strict()
  .nullish();
/** A skin draft staged for a preview: every file by its package path, base64. */
export const skinDraftBody = z.object({ files: z.record(z.string().max(200), z.string().max(28 * 1024 * 1024)) }).strict();
export const skinDraftReply = z.object({ draftId: z.string(), bytes: z.number().int() });

export const surfaceMemberDto = z.object({ id: z.string(), email: z.string(), invitedAt: z.number().int() });
export const surfaceMembersReply = z.object({ members: z.array(surfaceMemberDto) });
export const surfaceMemberBody = z.object({ email: z.string().trim().min(3).max(254) }).strict();
export const surfaceMemberReply = z.object({
  member: surfaceMemberDto,
  created: z.boolean(),
  /** What became of the invitation's e-mail: sent, held by the per-address caps, or why none could go. */
  mail: z.enum(['sent', 'held', 'no-key', 'no-sign-in', 'no-address', 'no-mail']),
});
export const surfaceMemberParams = z.object({ appKey: z.string().min(1).max(160), surface: z.string().min(1).max(32) });
export const surfaceMemberIdParams = surfaceMemberParams.extend({ id: z.string().min(1).max(64) });
