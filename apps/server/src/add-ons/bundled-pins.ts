// SPDX-License-Identifier: MIT
/**
 * The add-on packages this build bundles, by key, version and the hash of
 * each tarball: a copy of `scripts/release/add-ons-bundle.json`, held equal
 * to it by a test (`add-on-decide-trust.test.ts`). A package whose bytes are
 * listed here may run code that decides inside a save (`decide.ts`).
 *
 * It is a module, not a read of that file, because the server that runs is
 * built and packed without the repository's `scripts/` folder.
 */
import type { TrustedPackage } from './decide.js';

export const BUNDLED_PINS: readonly TrustedPackage[] = [
  { key: 'barcode-labels', version: '1.0.54', integrity: 'sha512-OVk3h4XykAwp+ze5I/2O/NAiOZP2wG3gqr2Cl5uvCgPS7lBC+zWPGeZUoUrGpVKUcJDJ0D4obUfqE9aH7Yi2KA==' },
  { key: 'customiser', version: '1.0.54', integrity: 'sha512-N6KZTUMQMTlOtkf68DVFYatTpfV2jlBjLVb767P0wx4BJQ7s/xmcELI+vW2U0mqT+EiLIFV3IAj5JgG7UzrXOw==' },
  { key: 'design-studio', version: '1.0.54', integrity: 'sha512-0l+juu9nceWmSpPF/cuIXOCiZ5KbyCpYpxUh7tzT0KJMAiRHxMiKzZAWAktx1i5Uhd/3fOeBxU/ReeY2IKNLOQ==' },
  { key: 'forms', version: '1.0.54', integrity: 'sha512-67SFq1ktA5dE0DL9cev8ZnhTvmRFK4Y5IMiA/qxPzXxGCk9XIkmjpehnecLMMrVTUbHAWw/T/C4Gs6Gc5FSXrg==' },
  { key: 'holiday-calendars', version: '1.0.54', integrity: 'sha512-5QF19yuQ7ItOZ2falWIl6Q9oZ+ZcVk+vp2sZNUMpdHJbWAd8Qs0o9EaYiXqOxdMkDt8zW4ljzqbWdBMPuoBbkg==' },
  { key: 'import-canva', version: '1.0.54', integrity: 'sha512-WWs2qTH50Ykt25NDvIZVI47zsBJO6DKaOINEViVGXl1wPshoK/yCHgB8e1i+4qF6ulaaAMFAkUWEPD0O9tI/jg==' },
  { key: 'inventory', version: '1.0.54', integrity: 'sha512-zBeZNzqrlLGjuBFvUkYLYWO+RuEejg0PbIgdJxjVWQB2zHc2ZcQQT+uSzCYL0hDginHfCmsr1/pF5yBsRZ5SWw==' },
  { key: 'invoices', version: '1.0.54', integrity: 'sha512-bqZpybkLdTmGVXoZrGUsTKKoWze0c+hUky2wk0K9lOSCSQPVvevwS/hzDMZDlJtgyK0raw+ylxn49b8x9GZPFQ==' },
  { key: 'live-chat', version: '1.0.54', integrity: 'sha512-2xMhzinLdwE6oNNf71+5UC9slCuej1H0wXAdZzS8T7l9oE4UFBTi4zHKP+yN1UGvHXVRE0mZoSlkFyi+ra56fQ==' },
  { key: 'offers', version: '1.0.54', integrity: 'sha512-V/wxKLkWaL44POW1aM0lkrh93tSYZnkIF9mperi1YZxfF68NdRi2m9Ha0GOW9K6vtd6nBg2ORmpZgE3KBiYsbA==' },
  { key: 'pages', version: '1.0.54', integrity: 'sha512-ourH2GVTDTKNxlY0C+qWyjoHCLenVO84WEa6hSemUebrPuc/M1JbSLJTQtEuTeRMfalbt81GzECxJLbS3TazoA==' },
  { key: 'payments-paypal', version: '1.0.54', integrity: 'sha512-bNprrGrvLTClLFN60cq+Ijf1ynNkVs65Rc0oFxNWRnVt0iY0DsppSeTF3jt/S6PwhkZZRyOoPrLERFI9mHxaxg==' },
  { key: 'payments-square', version: '1.0.54', integrity: 'sha512-f+K9eZEsAq3GjWyMMwF/w7xVarV2h6SIb3T7ZZUzVUWTV0W5wqPrJn+3q7hWfFxmthdhQVJDuB4KFnQGkkGe5w==' },
  { key: 'payments-stripe', version: '1.0.54', integrity: 'sha512-UqAkFaQx6orLE5MTcBhfiak302s7Rs1MokMyASZW1Sops+Lnar1K/9uUpfSZjJxt+blqgKPtwW/KD+O6rwH9fQ==' },
  { key: 'personalizer', version: '1.0.54', integrity: 'sha512-WlkB8n4voTPqlTQQzwNP5hZM0GRiUZbNidwWVjvUysj3Vn2hArJ6AHD2OYWsFDy8w7kU+0HSjEGmezZgh/78vw==' },
  { key: 'shipping-dhl', version: '1.0.54', integrity: 'sha512-GwmEQ3aH3VqsGyGoTROzQYcXxRwcIFOsu7uyaOB+ILklnBFjYUuUdE1USjSPKIyeo1KXF44e4Zf5a6WXiozTSg==' },
];
