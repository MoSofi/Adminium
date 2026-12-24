// SPDX-License-Identifier: MIT
/**
 * The add-on packages this build bundles, by key, version and the hash of
 * each tarball: a copy of `scripts/release/add-ons-bundle.json`, written with
 * it by `scripts/release/update-add-ons-pins.mjs` and held equal to it by a
 * test (`add-on-decide-trust.test.ts`). A package whose bytes are listed here
 * may run code that decides inside a save (`decide.ts`).
 *
 * It is a module, not a read of that file, because the server that runs is
 * built and packed without the repository's `scripts/` folder.
 */
import type { TrustedPackage } from './decide.js';

export const BUNDLED_PINS: readonly TrustedPackage[] = [
  { key: 'barcode-labels', version: '1.0.57', integrity: 'sha512-xtMzgLex3UlRuANHissBbDtTud/Ym88O+7/f4Lv/DegPjA27UogT7F88skXwT9z7ID8ZHsPvTFlfhI8jQ6nsfg==' },
  { key: 'customiser', version: '1.0.57', integrity: 'sha512-4DAH6ZJHqqKQuPFTECmKl0M6Izr7lJwgv1ZQmCck0c3vcj4+XdxxRROo5NmDXk2m+9uHqQ+11HUZY8Ak8u5luA==' },
  { key: 'design-studio', version: '1.0.57', integrity: 'sha512-2yaOfpr3ZR2kHCO34mVaXMo5tuyL/0D20BMa1cnmM7kLHArCPMFIUUcMXHrQ3j9/gumGdzz46g7QGiaCOvDwGg==' },
  { key: 'earnings', version: '1.0.57', integrity: 'sha512-2jZ/P2ClKVyN4TzCqHTPotMnPnROOpjqqj/HXYwnLct9bKzCznP5dEKVQwjQw7LZr38PlK2sFJwLlFH7Uv/2dg==' },
  { key: 'forms', version: '1.0.57', integrity: 'sha512-3G0bahZ3uOChXZGnjtsmysYLiI0S2q7lMiSZ7iy4v8w6BRDwI9uCjefyHwqr1Cfq6EnoCOD46M5jrRu8NNGKRw==' },
  { key: 'holiday-calendars', version: '1.0.57', integrity: 'sha512-Elz8F2pUCrpXaOchsJinNfD9nvQQB3ciczbnwdKRPhBl94Y5lL6m1dthrKwmZt26IRlTfFHLbbn3KD2NKqPf4Q==' },
  { key: 'import-canva', version: '1.0.57', integrity: 'sha512-UWQxKsSeiNXIxGdkgjfRI4QryHdBAc05Y48Lq5R/YUGrrRcG3MEJO3uVaQUbAKJUtRkEeHe4RrK5noKDhB+J4w==' },
  { key: 'inventory', version: '1.0.57', integrity: 'sha512-GXdMOX7ib3iYrfdyIt0uskoAFpHn8noiR63+rEWQ7sHVrS8Tt0KFdcgD3r7LGcAp+NQZ2KwOIDOaKBxjOYbGVA==' },
  { key: 'invoices', version: '1.0.57', integrity: 'sha512-c3jU2v/caEI/0a3xG4tBjoZPVrqIgWkXEeuUZ5OsyrcFjaaCuduYvrTYdXDVrwvsnMeG2JOHib4llE+7CrielA==' },
  { key: 'live-chat', version: '1.0.57', integrity: 'sha512-RCOOOodAHkzsnt/2XqyvRGPMRg/Agi2tP7uVj7idecQpLEK9oc/ZXZC7PiaNwRaFl9HWIhq8NJn2d9bmUK5GjA==' },
  { key: 'offers', version: '1.0.57', integrity: 'sha512-UHBwZd2wZ0vNrkWuYSsGxtbHGxtZWfiZSuhgH8+RKHAxEMsC0Q1wasx6KI7pu8icWNAdDzNQljKeBkusDbT82w==' },
  { key: 'pages', version: '1.0.57', integrity: 'sha512-pNL10P82eh7+inXHH+peBT6f6vuWcKV9TE63r1SoylbUd4sQ6pQP7cCSjOmcGixv1Veryq8Kl074eEALsvGkqg==' },
  { key: 'payments-paypal', version: '1.0.57', integrity: 'sha512-EauS9Jdsm0SBRpwx1Zivf1/JapS4pCRCnBtd3rZkLSFmZeR6ruQrH8A/sPcLrns+CP/sU20Yl9BO9rsWKQi8vQ==' },
  { key: 'payments-square', version: '1.0.57', integrity: 'sha512-gApDQY9Uo95Ihe/fwtB8aCRPAxO/uPSiFglzxjfntxNp7t7QlUV9UEkHvet2cc8Fl3bBC0f+c9W/oyN7Cca1uQ==' },
  { key: 'payments-stripe', version: '1.0.57', integrity: 'sha512-c4KNKApnhutQnrAY0yiEnwjVF2YVZvAmQ8/RTICsubiXH20lkPomdld/SeV8AJ1xZNUZY7l9idkbRLi5GRLyrA==' },
  { key: 'personalizer', version: '1.0.57', integrity: 'sha512-aXEOSR4ej+lQYRjuByU/voBJMd44qxL9gbcgWLFznSS0sO9TUKke5SKNjQmWdGEzrWExTK2HgRWstJVjAkJtDg==' },
  { key: 'shipping-dhl', version: '1.0.57', integrity: 'sha512-/zyjSHuY4PG9QIxOOJ6vXHk2r1jThtv0Okz7YXVaq7PLGAskGpK0JOq0ldTD7EfHGsTMV8TT04pbrzXOvVGwqA==' },
];
