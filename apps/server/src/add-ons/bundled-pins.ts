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
  { key: 'barcode-labels', version: '1.0.46', integrity: 'sha512-TZVXxkdI9zx11FCYppkJPslnHXNPGjRV4TrSguc0FvykFyVPFhNVGV7Eur3nSF693JISBdLHH8KrxQvP3gfp+Q==' },
  { key: 'customiser', version: '1.0.46', integrity: 'sha512-x7VEQHrNduI2e6tuebRc26y4f8XnDaOKkp4MKI9+yL29SFX/6KvTxg/dODkjO7U7TWZYrReimU8Ju68/jfu8+w==' },
  { key: 'design-studio', version: '1.0.46', integrity: 'sha512-nd1oqABWoFZq3hQmvU37n0ZWsruLe1eYtXNMbiur9uecl02/6hfcnoBKZ9TEtiIHbCYPqszTlS0ZSgEAeZwxsw==' },
  { key: 'forms', version: '1.0.46', integrity: 'sha512-Gxvo+693yeCoSv6NGb9bAC6ixC3scbG/L+zt2m+Qx4hRuDktuMjOH6hMbr0k2uS9QsprS/fBPAz4rwkDJfTzxQ==' },
  { key: 'holiday-calendars', version: '1.0.46', integrity: 'sha512-7p6RRqn2JDAzSh6v0iJeL3RNhxZ7m406u8KgejL1oj1XcRD6MP1mcvTSlQ/hc5nFOhZ9+uPlQI2+iPUghnDRdQ==' },
  { key: 'import-canva', version: '1.0.46', integrity: 'sha512-2qPL3URm10hwsaxuV5Tg/wUT8COyAIZVR4wbeyV6610JObpOukTC8Eq3k+Zpk/j8jODOFIycshe9SRDS08OqRA==' },
  { key: 'inventory', version: '1.0.46', integrity: 'sha512-Q6HT8DEEZDomubxjnmgVxFCbz2ksiYNg9zZIEdgDi41BcwAbxsTIigpZhaCqceIGLzxrvJK1OlAIZx1YPRTsHQ==' },
  { key: 'invoices', version: '1.0.46', integrity: 'sha512-2aVpld42xNY9zHoU/77JxJcbyIXhD6MJhBiCw8zT69Xwd94nRjDHTUaf9bSf84/74fGsCR5xQaYZg1b4Il6xLw==' },
  { key: 'live-chat', version: '1.0.46', integrity: 'sha512-7wqzKoPOc4sGNa6pc0XJDyi5Ds7h4w6upPP4jTfTW0NafuqN1ZLX//Au249w/jLRXTIPycE6dCi/mfpaBTXGRw==' },
  { key: 'offers', version: '1.0.46', integrity: 'sha512-wAbFghm5cBqQNok0bJuo5jtsnte5h2hl0gdQPppRNPefh4hyAZh0HLJRu8aoVszJcCZevX8osZMTQN10Hg9NHw==' },
  { key: 'pages', version: '1.0.46', integrity: 'sha512-w6d+A70uH1Xz9Wvsz7U8O7QUHk8bOF61MnQomAgVN2Oas/Ou6x/b+WIIFY8wrKRJqUcYnEuN2Twg+QFxzRRRNQ==' },
  { key: 'payments-paypal', version: '1.0.46', integrity: 'sha512-UI0oKZSV2N5pgMHTExCylKRTk5x0y4au4NhQ91OGrQSXrHCyU5EkCJRRB0vBvEZX3KgShTtJngxQSAVYGxZoiQ==' },
  { key: 'payments-square', version: '1.0.46', integrity: 'sha512-RnYF1yIBt4pj7QVCX0+33qgydF2I66Jf0CH5DFFkGM/RFV9Tpweubux4a8o7r4mH/fkcztNC7B6GOvzEJIunJw==' },
  { key: 'payments-stripe', version: '1.0.46', integrity: 'sha512-o7T7EqlOn9fWKvov4zkP96MZM/b0OBkkKVMm8T1ZYY0ZUT80UdC/LNSf2ddMb5jvPzjpTAloETeYSkLF0gxIvg==' },
  { key: 'personalizer', version: '1.0.46', integrity: 'sha512-zYDl4mrSnUSMsi6bJx3m1pn3ScMK3T2Ag3/B8NlNt+2arFTiOC/fLckIEoyUBQxF1HrLJAVsirsmgYRxWmfOXQ==' },
  { key: 'shipping-dhl', version: '1.0.46', integrity: 'sha512-c7Ph/Dkb0mCV4RfRj0+ayDULJoowNF2vIWMmkG91PvKAJOriXVor/sx8GdkapQyy+frTAMgS5+0TntuLhk/wVg==' },
];
