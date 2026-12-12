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
  { key: 'barcode-labels', version: '1.0.44', integrity: 'sha512-tqmx4a+aDTbgeyTH+D+IfcN0/c3OwjiBh0rU7iPESG5Th4nSFx9XseINOtY+8H9qUSp1Jpz0jmauv8fLzCTWZA==' },
  { key: 'customiser', version: '1.0.44', integrity: 'sha512-ss9fFDm3zMd1OXvjGhO64mOW2TjGyuNkenVcUMoUIS91jkM5M5/zg0anTOu4RarQnwU/DCKn0u4zUuTc+lDk/w==' },
  { key: 'design-studio', version: '1.0.44', integrity: 'sha512-9buo9hxQOpi2jry8bi8R+49tgAhU5gTsecZBSNWs1WmmR7PIj54O1KiaYUwxYzevSpkyhGN0yAlkB4XfOBdTEw==' },
  { key: 'forms', version: '1.0.44', integrity: 'sha512-/Ewkml7CCgR169eN+0DXDlzYHA52akUV+ZNALntK1dTWcwiIkjUKH7K5Rjf2ihkpkHtyRocJWGp0aSQLOt/4RA==' },
  { key: 'holiday-calendars', version: '1.0.44', integrity: 'sha512-reuq4VAkb0rmQa+rlpaciAfC8T8vwbVO+90rIBcGMGEr4mrEKkS1pxu1f2jbmgNHAMN1BHcvuaQcopyDQGZG/g==' },
  { key: 'import-canva', version: '1.0.44', integrity: 'sha512-DWTD9dmySvbUpvv9YZO4u9SI8uUn/Ib/S5ivJVsrNFUH4FKX0T1Tr3vH8oqio4G2hK6oYnWoBr2ADURvTENi6w==' },
  { key: 'inventory', version: '1.0.44', integrity: 'sha512-guEPjRij90pjXWmnnSBS8VtP7A7R+mMYDbXMqakyapiLFHASVzmIAszZ18Zh20zM5T6eMsiGgjx8E6WM4krp9Q==' },
  { key: 'invoices', version: '1.0.44', integrity: 'sha512-ejznvNrfjq2+VPnH4/tJ5T+VSaAJtVWUM99KnnghRBi4cLnBFuLLchAiwc7985i+CFvirGlmTiCHLDodwb53og==' },
  { key: 'live-chat', version: '1.0.44', integrity: 'sha512-jFjkFrHkqsZsvw/I5h9tGluGKcnWfo2DsnQE9WbIUSBIK0ZkHu5pSteY0znYHITBCCOlcnOt3ORUS37VDoLsSw==' },
  { key: 'offers', version: '1.0.44', integrity: 'sha512-MlP6eBkyfCtkZBsxz+8j97MmBFC6ZPXzQi8ZcSqDTxd/hlpYU0BU60tQ6chHBbAMNcezBEG6girobrIB4Okf+g==' },
  { key: 'pages', version: '1.0.44', integrity: 'sha512-vynCGnYCcTR+pzi1Bz6+x9DLUJ0i4qy/O6jG+cFZgf2919qejCd5exg6D32C4Zmn3lqO1Ty/ANnWMG0qaV2Gyg==' },
  { key: 'payments-paypal', version: '1.0.44', integrity: 'sha512-55fQJcB7O5CGx3/yOeb5w0WU6hlV1ota3xQxsQ8yqwYfCt++Cv2w13SMwKT1Ypbs501Hg2anitVPCvX1eEZ8Iw==' },
  { key: 'payments-square', version: '1.0.44', integrity: 'sha512-JOdi1yM55nVmc0oMebjJySlOaZELDu1ecAJS74fJ2x3fL9qrGPVcSZ6yJwxCAj0GWDypTz77ITcLMC7S5Kgp+A==' },
  { key: 'payments-stripe', version: '1.0.44', integrity: 'sha512-6KvbuntMhQLOBQCYCxiU09YNcc3JJIs/wye1b15FUR6+FSzOdwQ03V9/PnCGK/hCHLHRc+uoSrJvn4gSp8TQ/Q==' },
  { key: 'personalizer', version: '1.0.44', integrity: 'sha512-DMreJcmcxhKpRejYoRZiKVhdTmtXU5fmswO0I6+IIuD4sLX579JDDG62iGunVVO/hybpr2x626gX3NLwz1ahtQ==' },
  { key: 'shipping-dhl', version: '1.0.44', integrity: 'sha512-IQvWX+7lBVNG/ZQ+YvT/r+Ayu7ipb+ddT1pnctMbwVzIAF3tx2ImESF+IrT6lw60Sga/tluYJj6ssi51+EsSWw==' },
];
