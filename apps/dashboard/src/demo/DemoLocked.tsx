// SPDX-License-Identifier: MIT
/**
 * A setup screen on a public demo: it says that the setup is locked there and
 * what can be tried instead, in place of the "no access" screen (never hide,
 * always explain). Fetched on a demo only.
 */
import { useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Lock } from 'lucide-react';

import { useCommonWords } from '../i18n/commonWords.js';
import { StateHero } from '../states/StateHero.js';

export function DemoLocked() {
  useCommonWords();
  const navigate = useNavigate();
  return (
    <StateHero
      fullPage={false}
      spec={{
        id: 'demo-locked',
        icon: Lock,
        tone: 'accent',
        title: { key: 'demo.locked.title', en: 'The setup is locked in this demo' },
        body: { key: 'demo.locked.body', en: 'Everyone who tries this demo starts from the same setup, so it cannot be changed here. Records can: add, edit and delete as you like. Your own Adminium has all of this open.' },
        primary: { label: { key: 'demo.locked.primary', en: 'Back to the app' }, icon: ArrowLeft },
      }}
      onPrimary={() => void navigate({ to: '/' })}
    />
  );
}
