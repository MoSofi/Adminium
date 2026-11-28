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
  { key: 'barcode-labels', version: '1.0.38', integrity: 'sha512-Okzm5BjgREK2p2Q7GINKEvvg1/OMWmmfmZkqQfVSIx6vYfxLUp/tU5j0u6xiz/xVh6XHVsww+Lvz9oRbTkZdlQ==' },
  { key: 'customiser', version: '1.0.38', integrity: 'sha512-mH4nrdGPw2OgM0mdPuMVgKkiIL28UKVoPoQcFK6k1jXEE8vmtlAJzudrD5aTjvucorBI+91inv9nghBgPacdEg==' },
  { key: 'design-studio', version: '1.0.38', integrity: 'sha512-pA8cmqVnbSM2ZVTVuIGhoUpGtueV+Dmoi3Oes/Qyjg4EnfawrbDvijaPiGlu66O4Yq5qsfIkGil4njgmuzJNLg==' },
  { key: 'forms', version: '1.0.38', integrity: 'sha512-17TREdh9V0UMK8xCsrD61LhPYPoMmLmFVIjI7b6dcp0QWygb/GXqD4x5TzUPMxtdLJZLKN9qJS+iV5TXdxgSwA==' },
  { key: 'holiday-calendars', version: '1.0.38', integrity: 'sha512-6kET402Cgri8sB5y8THNi052k0Wq465d2/nzeBsXXCoAt8xQ3w4BhbBdayzt3yYdCJkiof4EtR2xY3qel2r7uw==' },
  { key: 'import-canva', version: '1.0.38', integrity: 'sha512-GD+HIej4tpabFjnyJ+JqJfOUQw7R2fkLbfBVxBtGgdtEUS+dH+vl8ZmUJajWOZjpvfvkVC7Zt6W//99KId0FEg==' },
  { key: 'inventory', version: '1.0.38', integrity: 'sha512-+la3ZAMOIysChbpZzA6OW2uC9nDw85zSpzkQBkStQKtp9AzFb/56wOrocygNhhKZVto9Vo6rn8TLfvulNmrmbA==' },
  { key: 'invoices', version: '1.0.38', integrity: 'sha512-/6svWL85OWD/aGxTXMhl5/AqLCmOLWplSvAYvswy2Bss0MNcmMUL4XEKAbD9+pPTQQ10niPCvFOu5aterN6QPA==' },
  { key: 'live-chat', version: '1.0.38', integrity: 'sha512-fSm3M1I11Kzef7AeWhdBmB9h5pjoseDZc4DsvtFsmTP6FsdCc2Cgcg46yxhu1HW777Z4JHjOOJTHRsrMm+z3yQ==' },
  { key: 'offers', version: '1.0.38', integrity: 'sha512-bhH+uzS2B4X5j26w+OxTMRmss2nMEdiu8k3jEcgjKLMgR2wwPwVERgbrB+rCpjupPSubktpriJCoET/eXidRJQ==' },
  { key: 'pages', version: '1.0.38', integrity: 'sha512-I9ozdD684P/FBQmIOhiSMSkBGpQtpnTNI+YwJdokoMTi2teS9vgrRKCT20HS8okE3ygtMJa4z3uc2Asbkhst8A==' },
  { key: 'payments-paypal', version: '1.0.38', integrity: 'sha512-+juV5xSlwQaoSqXq+nhLtI356R/YSdxJ9WwIDZg/t2QJPfTDkaq7s7q8dmLRpxn5Y23kb2FtscZ3UUvjOsPB6w==' },
  { key: 'payments-square', version: '1.0.38', integrity: 'sha512-ruuSR2GGiS/DxQ7epuYuMVgKy5kkS3rxRNTxfymZe0NWXZ8UB/Z+rvr+HqNYKoNJm7Zv1WKJL3QjKjL7BflIhA==' },
  { key: 'payments-stripe', version: '1.0.38', integrity: 'sha512-vCbEf2E5pGwIi6BRHYo9a8TNu0fdIHHrveADXunRNeGsbbpvZaYEDVLEFJMH7rQ8uOY2bkQQYXubAC9jsIrfwg==' },
  { key: 'personalizer', version: '1.0.38', integrity: 'sha512-w+6P/1JTEkwYBoj+BK6lwt4Mzt8u5MwTt+nLI7nvGzCLxfBGKx600prUl3c4Nj0hzESQY9CAOLf+2DgRB4e7Xw==' },
  { key: 'shipping-dhl', version: '1.0.38', integrity: 'sha512-axA6LfK50XedZadErUUT1CZGxXGxVJaYPe/Jc44ld8toyybZne6pd5OhbGFcGfGXLWYXpAT9sJLtxYS+dNCmeg==' },
];
