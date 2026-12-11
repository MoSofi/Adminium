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
  { key: 'barcode-labels', version: '1.0.42', integrity: 'sha512-reUPaiGq+EyBbLCwEjV+qdqdm58DQ15Uqq7Yz0OWGcO25IdNvbyvFK4eqLNCCxaOhcqOXMKiWNBUW1Ie7FpRPA==' },
  { key: 'customiser', version: '1.0.42', integrity: 'sha512-3WT3dZsxhpn1TzM7+9M3K5gLUtIUK9wM6ppyXquBPl9X5OE2HjymDLIWk8J6Ja4CmNOR8PUbI0Q+Owxie9pjhg==' },
  { key: 'design-studio', version: '1.0.42', integrity: 'sha512-tQi1HGbpGOEAxCoPay7aUnBsJUoroeeGq1EOFbqdBVF9XalXCnjl3w6D9Tz0ScIZbTtlI6AvJAw3dDGvlJRrgw==' },
  { key: 'forms', version: '1.0.42', integrity: 'sha512-ClTF3ZOnxSsS6FwCktkPxqNTbviS9/hIoSNrvl/GbZwft0qU1dDq9TU5lSK4y0FMSDKy7WKKQ2EcZ8cckeHZcw==' },
  { key: 'holiday-calendars', version: '1.0.42', integrity: 'sha512-xugrBCbNo6lH1KSlL5CvO7/+hBGebC1MJiuZ0fGZjkAEIwfGZimC1vAcLnbRGnxbsJOTOXPP0cZossY2cedf1g==' },
  { key: 'import-canva', version: '1.0.42', integrity: 'sha512-PnF9vqrpvjCl+ypX8cEf7wm/03JrzGgXxPsXDPlv6fwOjxYf8BTden+8qbg55PxVBsDuvu59211snXwCAhzurg==' },
  { key: 'inventory', version: '1.0.42', integrity: 'sha512-PxO4tNewKN8iQ+Sy8X1apVqb+prBc73xiZJDHbpoXJjpz+zjxYr6GQnYeiwDL0bUnaJ0TS4e+lqui1K3bHuRrQ==' },
  { key: 'invoices', version: '1.0.42', integrity: 'sha512-d23QR1qdFpy0hNMUiXNWvfnRX2NOOuT80HVvSuqeXUZYN2qhT5jJiH9pkW6UnV9djAlokvQ5+xyQ64TKhfjdYw==' },
  { key: 'live-chat', version: '1.0.42', integrity: 'sha512-Py49v6zbZxMn+cVyKMWw4NJzKJ1AQ/WePag2/siW1cNVplSd5rNAjtVZBMYMI/ZSAlVdaNeLyOMuyo84Qc8kYw==' },
  { key: 'offers', version: '1.0.42', integrity: 'sha512-JfP4HS8VDy1rr9o7HEEEezeeKB+b2L9D+F2QOwcPSeaKU5foALDQv5JWxDDpwSrC1z6AbFLuhw3wW1pZAP1dxQ==' },
  { key: 'pages', version: '1.0.42', integrity: 'sha512-H7TrpNaiffipY0qB+g/pE30nmqHa3cXjLWlrM1agDMetIR91kuk+VzcvAv+NiGEpQG6UmybIwF6/ulm0t2NyTA==' },
  { key: 'payments-paypal', version: '1.0.42', integrity: 'sha512-KWyx1HSo4NdeyDUKyPSLRL2e5teXxAzsaCBtf0Dth6iaWX2F7IWRqjCwmwSYk/ReQE/adr7KsbllUuKLWfDB9w==' },
  { key: 'payments-square', version: '1.0.42', integrity: 'sha512-yag/Ooz1uiXP4Cv9kjk+a80h1vyx7n9cMZpYaOkLtqV5aCdsfeuHpYiTCYBG2BjK+c6jA0y1f1G/cfmOTGr1xg==' },
  { key: 'payments-stripe', version: '1.0.42', integrity: 'sha512-gwmHSKs6AXMtj2SBrn4dj1Yw0xhvte0SWt6MyvJGGY3Gh5Qxwnt6PIDoVxSVZ1qq05W4RGfJgpn2hPUeWUfDsg==' },
  { key: 'personalizer', version: '1.0.42', integrity: 'sha512-MFkdo66iIoKKvGOzDB22PrOGmoToTRjULRmt7VKyqerbrRV7nrjOSUSenpWoqpF5bUzRLdPzqzZu0dNe6j826A==' },
  { key: 'shipping-dhl', version: '1.0.42', integrity: 'sha512-RtRX8swT/QVQHzSKdsAUCx0dRD3Csj6rPc90sL/+FBfHeEKyhjRHW7KOmuAEj3rK/G5WpNNFXByv81pwdnsNDg==' },
];
