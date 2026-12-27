// SPDX-License-Identifier: MIT
/**
 * Why a document has amounts without a currency, told to whoever made it and
 * never on the customer's paper: the connection has none, and here is where
 * to set it.
 */
import { Alert, Button } from '@adminium/ui';
import { useQuery } from '@tanstack/react-query';

import { bootstrapQuery, holdsSystemAction } from '../app/bootstrap.js';
import { t } from '../i18n/t.js';

export function NoCurrencyNote() {
  const bootstrap = useQuery(bootstrapQuery()).data;
  const may = bootstrap !== undefined && holdsSystemAction(bootstrap, 'connections.manage');
  return (
    <Alert
      tone="warn"
      role="status"
      data-testid="documents-no-currency"
      title={t('ui:documents.noCurrency.title', 'No currency is set for this connection')}
      body={
        bootstrap === undefined || may
          ? t('ui:documents.noCurrency.body', 'Its documents cannot show amounts in your currency. Set it in the connection’s regional settings, then make the document again.')
          : t('ui:documents.noCurrency.ask', 'Its documents cannot show amounts in your currency. Ask somebody who manages data connections to set it, then make the document again.')
      }
      action={
        may ? (
          <Button asChild size="sm" variant="secondary">
            <a href="/studio">{t('ui:documents.noCurrency.open', 'Open Data connections')}</a>
          </Button>
        ) : undefined
      }
    />
  );
}
