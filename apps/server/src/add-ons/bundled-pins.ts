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
  { key: 'barcode-labels', version: '1.0.40', integrity: 'sha512-NtbuW1AfRZUxoXT1U3J60u8a98bZUr0rjDDREwSbmGRNGzMmKt15NkixcVUqeFvVxhKJ1PLLzgLtmNGoQRorxw==' },
  { key: 'customiser', version: '1.0.40', integrity: 'sha512-hqDK1O296jS10vUq01KrylUwsqTolAK1dApzwnkdrTz4irDOJ+KpXhYIDtHuTaKAi1lIn95NLO0ff0tX+RJLKw==' },
  { key: 'design-studio', version: '1.0.40', integrity: 'sha512-VO9VGW83U/lTd2vzo7o5Drk4Y38uYW+ud8quRxTHV9p9go3SM4F4Bge6ji3w84UX+W3PtpegQqDnYkS9nMchkg==' },
  { key: 'forms', version: '1.0.40', integrity: 'sha512-5dp5u/hmnuMYc/E6X70i4/kLgXizc4jbYmf5OEzH/OYlQwStzhrT1GZr7zKmvJNcaJVnPkROlBTl2MdFOKXmcg==' },
  { key: 'holiday-calendars', version: '1.0.40', integrity: 'sha512-iQOyec7rGGAytIwgesi0z8MAFwnxqa8zrRcRHbnJ0VNmEcN2WQLUynhjcXuTtP9+ZiVrOdFEPgWVJA92cVvbsA==' },
  { key: 'import-canva', version: '1.0.40', integrity: 'sha512-/uApA3PHu2Nynqo2sRVAyab/rzFxEFC10WQHsU78vEEatlGAIleGlI6+Rb3VCwvb09addEs7oJsBnFCoiM4KIg==' },
  { key: 'inventory', version: '1.0.40', integrity: 'sha512-Hdl3vEDWXAw8eI1Z28wmRzAkZdYSvL6oVVnoTHLr/jCbmDzEq4uklwh8/etg7ZU/uJdmrUbMG7ARWwU+epMrLg==' },
  { key: 'invoices', version: '1.0.40', integrity: 'sha512-fLfzQGgVXUtWuyucnVXJKqBCWJXQGcUTeCCaTeShv2J46WdoNkp8j6WREkBK4O3hVe19fgf+OcuqdOISmV+UkQ==' },
  { key: 'live-chat', version: '1.0.40', integrity: 'sha512-vpHNUM90knho/zYwvWO4XrsQ32tULD5M3RBYeU59ZN/aQHDoSLcYLpU/jkMJEM/sRW2zA+ISiOLq9WdVUrNLPw==' },
  { key: 'offers', version: '1.0.40', integrity: 'sha512-qKqh1Bf86QZBB8RbuN+TvjIHVzIxjYLR7UbMrBwb8nS/gY3X0MAUM/YdhT5kGYf70n+pk/Y10KT57zjTXOPAug==' },
  { key: 'pages', version: '1.0.40', integrity: 'sha512-CBqVBvquMJkF731cqEeLXz5wYhJWEvrT4hZXUtzJME9r0z8ORohT+BPtw+l1t5mAcJ+vtCqrFDnn+1ZSU4HT4w==' },
  { key: 'payments-paypal', version: '1.0.40', integrity: 'sha512-YZKMDKyvE4meSahqCudH0JGVyHbld98jP0bGgxqd/ASXFvgFSN0mSkFp09+l+0zcsCdN23BdbaiAD2p/qpm1PA==' },
  { key: 'payments-square', version: '1.0.40', integrity: 'sha512-JghV05Vk23jsF3hCkCqb6x/dO/vlW89Ey+w6yHX+0bShIYtGzM1dmWHLQYNzLSupOxeA7q7/Buu0BrcxnQopHQ==' },
  { key: 'payments-stripe', version: '1.0.40', integrity: 'sha512-zGYwke8qb8G5DC10F2Vm+u5I1n26qmWou/pbqpeMLtgvwH00hn1+3I06knEixEKyPpX/Te2OdR5piUDL/rhZRQ==' },
  { key: 'personalizer', version: '1.0.40', integrity: 'sha512-1pAY+tJB4zqnZeUCdWa6aAC6wu/1aePw5pNzj4LFhWRvaoE4/6gb9/gjvZdGSwIje4Ag+ayPWFJPlcFn8GtfwA==' },
  { key: 'shipping-dhl', version: '1.0.40', integrity: 'sha512-SuxgGE9MgUrl8BYkKbtrsWqBzV5ccVuwabn8ue1xoWwFgyOTA/GID9Dn8VnpWeaFGymivZLN89PcTLamgNL26g==' },
];
