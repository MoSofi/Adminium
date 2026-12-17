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
  { key: 'barcode-labels', version: '1.0.47', integrity: 'sha512-ztephCMc4F0b8nM+BCdLm1vsFhoa4lA7Q0syzFgfYfwqD42gJFBkQp6rqtHaDP8VWhrqXU+4Gs6jULyS3TzH0A==' },
  { key: 'customiser', version: '1.0.47', integrity: 'sha512-C6DmPlwd7DRzfBwLtEDS2fIBvq5u1KVGeAdCCkyi/kZbFUWghv+avtEJOGUP6a0BL4nxO5Pdox+qBhVtTi1P4Q==' },
  { key: 'design-studio', version: '1.0.47', integrity: 'sha512-xkLWd3GQp0JvF2yF9ZAErhf+VVFXvhlJaJnSU8+I5szRPOxoB+urZTL/2j1DZ+/7vWUAxR8ITiJuzme9JLwYbw==' },
  { key: 'forms', version: '1.0.47', integrity: 'sha512-qtpnykXH1I/6m+02XO+E8NhC63PzWBhMVu9f/gRmqwyA6PEppnX64JGcvzU6El40ozyL32ICYrE8iZv0StYe6Q==' },
  { key: 'holiday-calendars', version: '1.0.47', integrity: 'sha512-FhSZK51KPfGRnLv+iLNVX3FdGeJCHTzMYhcA4JUkXAQau6PfYKmaW1oyUwRChnV6PplgUe+ggeuKe/oVm4Q0Yg==' },
  { key: 'import-canva', version: '1.0.47', integrity: 'sha512-LnvE6yE4VBzUCIm64WBLR/erGiX5Vw7WPaT3q8OG54MFJOaLMX/ecZwwlOBf7sTYadFBDz9rxl6mOjvqEX1iYA==' },
  { key: 'inventory', version: '1.0.47', integrity: 'sha512-7Ut2pJe+0wvj3ImHVbxPWbakcBaOdib5K+aQvpf36s652GGeBiKlN9SMOp5vhTWJ7VJ0JlhhjSqZwesp20gXxw==' },
  { key: 'invoices', version: '1.0.47', integrity: 'sha512-Cpeh6DfqOqoUqjvx9f+ire0WxMf3DIIv95KHbu1vRnN490SuekNW4vB+ChehUpT5G1WWiuI98vcgKMW6QMt/1g==' },
  { key: 'live-chat', version: '1.0.47', integrity: 'sha512-XDY3wqD36T8URun7RuiyRGloGgeEAi4d42BwyQ4hvDPgAMuEixgR3nOvb/bHIlgenlQDDmbIL7DWX+Bu/LRy7w==' },
  { key: 'offers', version: '1.0.47', integrity: 'sha512-gHlUNlgwF2IHZ1QmWoNu6LTLWulFOoa+xsIU3IEeQH459JXZcqF+fjmhFq91BQaiGvJ/FCPD+z+TP609dIY4hw==' },
  { key: 'pages', version: '1.0.47', integrity: 'sha512-QzPtgOiyhaO2OsK7YgEbgflxrCdXl2+9IiaBB1nK3d5IRSwaO3k5ltoeYtnGWXf8YMSCK9mDYBEmbLA2EWWPpA==' },
  { key: 'payments-paypal', version: '1.0.47', integrity: 'sha512-oQOm7ti1giJy0UqXRmnvNPp2oKDfBxs/06qEVsWhjWbLzvGY5T00cmoc7sxrIFeWXHjQkpccp4PG8OanAkfchg==' },
  { key: 'payments-square', version: '1.0.47', integrity: 'sha512-qidXe1uSo5NwVuw7qxkHyWWAe7ZZrzqPWFsvnkBQ3lt+Ir+7iXpp+8aOd+sFCpYFs1UJxSuWUk1YBlJlGODZ5g==' },
  { key: 'payments-stripe', version: '1.0.47', integrity: 'sha512-O1EPHLPv/aqqlwWGYsv6qQjS6/766UYVkKatLZ7xr3NU5U8MWSQTBSzTFxiCrfcJ3q04zgSGZgKPh6Xk7ElAdA==' },
  { key: 'personalizer', version: '1.0.47', integrity: 'sha512-5fKXjIYg+7MQCDFgVw5BmUEDhHTkV0xLnix7uvIn+BvGNCAKg3YewVYQapB2sBgULrDG93/pMOXDqNCtrDXk7Q==' },
  { key: 'shipping-dhl', version: '1.0.47', integrity: 'sha512-GUgU/ngkSqA0E+6YiPwcmXRedc/NlLz7Pe0DHayvR0ygx4mJLMolZHp4EppI1vnW2EflyAJnap4Grpuc3GMFWg==' },
];
