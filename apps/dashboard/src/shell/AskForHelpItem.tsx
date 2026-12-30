// SPDX-License-Identifier: MIT
/**
 * The user menu's "Ask for help": a Super Admin of a server somebody operates
 * asks them, on their own site (`operated.helpUrl` in the bootstrap). Loaded
 * only there, so its icon weighs on nobody else's first load.
 */
import { LifeBuoy } from 'lucide-react';
import type { ReactNode } from 'react';
import { DropdownMenuItem } from '@adminium/ui';

import { t } from '../i18n/t.js';

export default function AskForHelpItem({ url }: { url: string }): ReactNode {
  return (
    <DropdownMenuItem icon={<LifeBuoy />} onSelect={() => window.open(url, '_blank', 'noopener')} data-testid="topbar-ask-for-help">
      {t('topbar.askForHelp', 'Ask for help')}
    </DropdownMenuItem>
  );
}
