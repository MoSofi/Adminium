// SPDX-License-Identifier: AGPL-3.0-only
/** "Open the audit log" after an erasure: it is the log's newest entry. Only for a reader of the log. */
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Button } from '@adminium/ui';

import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { t } from '../../i18n/t.js';

export function AuditLink(): ReactNode {
  const navigate = useNavigate();
  const bootstrap = useQuery(bootstrapQuery());
  if (bootstrap.data === undefined || !holdsSystemAction(bootstrap.data, 'audit.read')) return null;
  return (
    <Button variant="link" className="min-h-[34px] text-body-sm font-bold" onClick={() => void navigate({ to: '/audit' })}>
      {t('studio:privacy.person.audit', 'Open the audit log')}
    </Button>
  );
}
