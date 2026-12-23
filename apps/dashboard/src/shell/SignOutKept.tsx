// SPDX-License-Identifier: MIT
/**
 * Signing out while an add-on's page still has saves on this device that the
 * server never got: they go with the sign-out, so it is asked first. Loaded
 * only then.
 */
import { Button, Modal, ModalBody, ModalFooter, ModalHeader } from '@adminium/ui';
import type { ReactNode } from 'react';

import { useCommonWords } from '../i18n/commonWords.js';
import { t } from '../i18n/t.js';

export default function SignOutKept({ count, onStay, onSignOut }: { count: number; onStay: () => void; onSignOut: () => void }): ReactNode {
  useCommonWords();
  return (
    <Modal open size="sm" onOpenChange={(open) => (open ? undefined : onStay())}>
      <ModalHeader title={t('signOutKept.title', 'Sign out and lose what was not sent?')} closeLabel={t('common.close', 'Close')} />
      <ModalBody className="text-body-sm text-fg-muted">
        {t(
          'signOutKept.body',
          '{count, plural, one {# save was} other {# saves were}} made without a signal and never sent, or refused. Signing out deletes them from this device, with their photos. To keep them, stay signed in and open the page they were made on.',
          { count },
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onStay}>
          {t('signOutKept.stay', 'Stay signed in')}
        </Button>
        <Button variant="destructive" onClick={onSignOut}>
          {t('signOutKept.confirm', 'Sign out and delete them')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
