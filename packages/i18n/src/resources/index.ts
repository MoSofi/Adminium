// SPDX-License-Identifier: MIT
/**
 * The complete en-US catalogue, for the surfaces that need every namespace at
 * once: the key index behind the Translations editor (../keys.ts), the
 * cross-locale parity gate (./parity.test.ts) and the override merge
 * (../overrides.ts, which reaches this module through a dynamic import).
 *
 * NOT the runtime set. The dashboard's boot path imports {@link EN_US_EAGER}
 * from ./eager.js and the namespace axis from ./namespaces.js; `studio` is
 * fetched on demand for every locale, en-US included (./lazy.ts). Importing
 * THIS module from anything on the boot path puts the whole console's English
 * back in the entry chunk, which is what `apps/dashboard`'s
 * check-entry-budget ratchet exists to catch.
 */
import automations from './en-us/automations.js';
import dataio from './en-us/dataio.js';
import designer from './en-us/designer.js';
import desktop from './en-us/desktop.js';
import pay from './en-us/pay.js';
import payments from './en-us/payments.js';
import mailDoor from './en-us/mailDoor.js';
import x from './en-us/x.js';
import xChat from './en-us/xChat.js';
import xConnect from './en-us/xConnect.js';
import xStatus from './en-us/xStatus.js';
import xPin from './en-us/xPin.js';
import tracking from './en-us/tracking.js';
import analytics from './en-us/analytics.js';
import email from './en-us/email.js';
import files from './en-us/files.js';
import assistant from './en-us/assistant.js';
import addOns from './en-us/addOns.js';
import apiDocs from './en-us/apiDocs.js';
import onboarding from './en-us/onboarding.js';
import project from './en-us/project.js';
import reportBuilder from './en-us/reportBuilder.js';
import roles from './en-us/roles.js';
import studio from './en-us/studio.js';
import commonDeferred from './en-us/common-deferred.js';
import errorsDeferred from './en-us/errors-deferred.js';
import uiDeferred from './en-us/ui-deferred.js';

import { EN_US_EAGER } from './eager.js';
import type { Namespace, ResourceBundle } from './namespaces.js';

export {
  DEFERRED_NAMESPACES,
  EAGER_NAMESPACES,
  NAMESPACES,
  COMMON_DEFERRED_GROUPS,
  DEFERRED_GROUPS,
  ERRORS_DEFERRED_GROUPS,
  UI_DEFERRED_GROUPS,
  type DeferredNamespace,
  type EagerNamespace,
  type Namespace,
  type ResourceBundle,
  type SplitNamespace,
} from './namespaces.js';
export { EN_US_EAGER } from './eager.js';

export const EN_US_RESOURCES: Record<Namespace, ResourceBundle> = {
  ...EN_US_EAGER,
  // The whole `ui`: the eager part and the widget and template groups the runtime loads later.
  ui: { ...EN_US_EAGER.ui, ...uiDeferred },
  // And the whole `common`: the eager part and the four screens' groups.
  common: { ...EN_US_EAGER.common, ...commonDeferred },
  // And the whole `errors`: the eager part and the reasons an add-on refuses with.
  errors: { ...EN_US_EAGER.errors, ...errorsDeferred },
  assistant,
  addOns,
  apiDocs,
  studio,
  email,
  automations,
  dataio,
  files,
  reportBuilder,
  onboarding,
  project,
  roles,
  designer,
  desktop,
  pay,
  payments,
  mailDoor,
  x,
  xChat,
  xConnect,
  xStatus,
  xPin,
  tracking,
  analytics,
};
