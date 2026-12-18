// SPDX-License-Identifier: AGPL-3.0-only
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
  { key: 'barcode-labels', version: '1.0.48', integrity: 'sha512-K9CqMsfWQi8AKLCnxKJzcPOlqGbWEj3bAztY2qkB2vjbpZLBbVlDdE0yDGq4UFkhxolYrmkf27G4YlaO+wc5QQ==' },
  { key: 'customiser', version: '1.0.48', integrity: 'sha512-f2sWD4m0g8UJdXD34dFxORjZJO6WFrseAsjBppBCCfHXRJbuhf7TcvAG4n707A+0UTsyiHWjguyHkKWqE2OtLw==' },
  { key: 'design-studio', version: '1.0.48', integrity: 'sha512-ivfAJURX4Q/cFkfxkJZq60c7vZeYbetaDl+LSyaSaTbNTTRTyxKbpo9P+GQlm5DYscid92kggQnTSZBO5M+6Vw==' },
  { key: 'forms', version: '1.0.48', integrity: 'sha512-OeQQ1ACTtX8esyPRk6SI+U7+LmioUWBg0vWVqiSme7ivwJ8kFp+XC59pon+lQibEVNATObdxv9BBmZijn6OmKw==' },
  { key: 'holiday-calendars', version: '1.0.48', integrity: 'sha512-RszGQbiAn2zCCsAi4xNpg8pKWlBSTBEgGGJT9mzvSizSciAd2Y7VT23vemg94GINkfLSlwWJZi7a+iM+wJOCXQ==' },
  { key: 'import-canva', version: '1.0.48', integrity: 'sha512-kV34opezubpkA7QtYInr6e4nlsxrWsGKMbtAwJ7N4oKQk+nfqhktwvSNvgFEyjg1nnSPffvEZibvcIuLh0q/Ew==' },
  { key: 'inventory', version: '1.0.48', integrity: 'sha512-Q6za+W8OuNrfL31xfVOerFhnRRDdfNvOyYNTPphAsBGlKGzF/ttMX2Vsy5jTTfiR0WGZlh2KXtPqWlJveXvaGQ==' },
  { key: 'invoices', version: '1.0.48', integrity: 'sha512-tu8cV8TnaNstdHr+nLLp9jzM7zSr/L29HdM53SuFr5yYHHuke6HxzlHjFPTjVe5rukY0Ghb+J2PPs1VWbsRFlA==' },
  { key: 'live-chat', version: '1.0.48', integrity: 'sha512-963hcITL5C9rdnsNKJMKXNrwZaA+O5l96i3ZrQUaMkcbeHepoQ9DEfjlFJgM2eWpYxfzivtb/GtnRwgDftPw1g==' },
  { key: 'offers', version: '1.0.48', integrity: 'sha512-LKHmn1E2PA+OJM53G5TplEjuvdnpv0A2E8xc5rjzq6PPzSdV4agfW0GbNq8pIrT2HZadFZNcLnY5tRCpAtaTGg==' },
  { key: 'pages', version: '1.0.48', integrity: 'sha512-6dsxCfhRhNKYZJdVNhmbLMFmKGRuHJLBo7FXNeR8ZvmfiJYx9P89EAu5st9pv5hnNr3eP1ipBgiDQ+o4L/5zcQ==' },
  { key: 'payments-paypal', version: '1.0.48', integrity: 'sha512-8mYWR6qFZp18UrsBX3I7ozCH1DY9H7WP0yhqP+bbcG7Fq61KHD8ycUCs6vAAwS4+TThp/Zjc/uWEoucOIaxgOQ==' },
  { key: 'payments-square', version: '1.0.48', integrity: 'sha512-q7LQ//C52WEjcU2GReDBUU4jyNDcRWrAydzBsPseFFbZlyTrYDNJzy/NlqcaqFbAih5HGN0fXnM4fXfh/J2vLA==' },
  { key: 'payments-stripe', version: '1.0.48', integrity: 'sha512-fKLCaEOzTdlEaG9daD0Tq67UH6nXwTievK6fPg0BUiEBOQYsqN6EWv6Aa1o8KbZXRnn1QvRcfz7cZt+f8d0kFw==' },
  { key: 'personalizer', version: '1.0.48', integrity: 'sha512-KODXGK8hAr9H9Lczg5PiElWPIp7iPKLj0FsiRyRcHUcHnrP5kprn51tLdUgcfOKV4bi5fiGiny4qE3ENP10WCw==' },
  { key: 'shipping-dhl', version: '1.0.48', integrity: 'sha512-x14+rTemSqU8jq9GNxU1C5qMu9Z07+tME1oNQJtrvreZd+ndMDuHwW++Jv6d/3Nhoc5aHLYOFxzCtpDqJykekQ==' },
];
