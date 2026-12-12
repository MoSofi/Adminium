// SPDX-License-Identifier: AGPL-3.0-only
import tailwindcss from '@tailwindcss/vite';
import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  framework: { name: '@storybook/react-vite', options: {} },
  stories: [
    '../src/**/*.mdx',
    '../src/**/*.stories.tsx',
    // The QA harness: the charts + widgets stories (incl.
    // widgets/src/qa/qa-widgets.stories.tsx — every widget × four WidgetFrame
    // states, tagged `vrt`) are part of the workspace Storybook + VRT matrix
    // (acceptance #9). The @adminium/charts barrel is now assembled and its
    // built `dist` exports every primitive these stories consume, so the glob
    // resolves. See packages/widgets/src/qa/README.md.
    '../../charts/src/**/*.stories.tsx',
    '../../widgets/src/**/*.stories.tsx',
    // Adminium Designer's presentational pieces: pure components with their data as props.
    '../../../apps/dashboard/src/designer/**/*.stories.tsx',
    // The assistant's panel: a view fed by props, in the states the comp draws.
    '../../../apps/dashboard/src/assistant/**/*.stories.tsx',
    // What the assistant drafts on Automations: its card is the builder's own preview.
    '../../../apps/dashboard/src/automations/**/*.stories.tsx',
    // A person's own pages: the Security page's Figma card, in the states its connection draws.
    '../../../apps/dashboard/src/account/**/*.stories.tsx',
    // Workspaces: the rail grouped by workspace, and the Workspaces card and dialogs of Data connections.
    '../../../apps/dashboard/src/shell/workspaces/**/*.stories.tsx',
    '../../../apps/dashboard/src/studio/hub/**/*.stories.tsx',
    // A workspace's mail sender, and "Send as" on the email editor: self-contained pieces fed by the page's cache.
    '../../../apps/dashboard/src/studio/workspace-sender/**/*.stories.tsx',
    '../../../apps/dashboard/src/email/editor/inspector/panels/*.stories.tsx',
    // Installing an app file (the review's cards, the upload's choice) and saving one (Save as app's steps drawn from notes), fed by props.
    '../../../apps/dashboard/src/studio/apps/**/*.stories.tsx',
    // Studio › Templates: the template cards, where the Designer runs (Remix) and where it does not.
    '../../../apps/dashboard/src/studio/templates/**/*.stories.tsx',
    // "Shown in": where an email template or a layout is listed, by workspace.
    '../../../apps/dashboard/src/shown-in/**/*.stories.tsx',
    // The Analytics place: its tab band, the period control and its menus, and the states where visitors cannot come.
    '../../../apps/dashboard/src/analytics/**/*.stories.tsx',
    // Studio › Privacy › Tracking: what is counted, where, and how visitors are asked.
    '../../../apps/dashboard/src/studio/privacy/tracking/**/*.stories.tsx',
    // An app's customer side: the visit banner, its Choose sheet and the "Visit counting" panel, in a sample shop.
    '../../skin-kit/stories/*.stories.tsx',
  ],
  addons: ['@storybook/addon-a11y'],
  async viteFinal(viteConfig) {
    // Tailwind v4 compiles src/styles/storybook.css (tokens + @source globs).
    viteConfig.plugins = [...(viteConfig.plugins ?? []), tailwindcss()];
    return viteConfig;
  },
};

export default config;
