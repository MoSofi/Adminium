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
  { key: 'barcode-labels', version: '1.0.43', integrity: 'sha512-BIAzGorwRZTQfTg/MOKFMKQev2vrNxPCP+8VMayOW1EOJA9AKthdGkaNOLqoULCnyWfHJw7dX8cyOMBOQImxMQ==' },
  { key: 'customiser', version: '1.0.43', integrity: 'sha512-GzPlINSy2rXt1Q0Q/dNY+eUP3JAH7RxXbCX2fD265R8pFPg30qAn1DCFEDckQiBF55Who1KLDdTDyY9m9RINTg==' },
  { key: 'design-studio', version: '1.0.43', integrity: 'sha512-ebExhoO2FSZ5k2Ve2kgROva75i4+KEIfnDSa9jjTi+txunEVH/vNXC99iGCqa+sOBWVX+cGkP+VGeKaq/1Gs/g==' },
  { key: 'forms', version: '1.0.43', integrity: 'sha512-WytjeyCSEMzGEdQfckpmk/Gisykbvb/GBZnPfoIo5XO//nwi7E7mFSD9GAaitJkbJfISEWOOw+I2EMPvz3onSQ==' },
  { key: 'holiday-calendars', version: '1.0.43', integrity: 'sha512-NXA7Q4yqXPNcbMYS0vvxNWr5UbDeAQTzxio75BBfCNwVOOFH4zl8u+XIMRwx/wnn6Ro7/wrnRJRXK39I1ett1w==' },
  { key: 'import-canva', version: '1.0.43', integrity: 'sha512-e7jp2kWHWAL+Lk5sDmowef9niL71kpKls8muaBkP4YtU7lw9rqVjJXyOimh459o0Qa3VrXWn8jFFUuNFv/0nuQ==' },
  { key: 'inventory', version: '1.0.43', integrity: 'sha512-riTPBS5LFtMtEC22ULFB/NR+GZqKRv7t9zGMYMRvJBXOFFTa/pcKsP5ljYyV8T3z12KCJqq9suP84ZOtvghVBA==' },
  { key: 'invoices', version: '1.0.43', integrity: 'sha512-NcyCAhjnCfi6mXqzMLaHVZoLrTVSyBopXnzMacSYcLSDjcD7GN/AFqf3BbTEJtnwoU5QaQzgERz/U5Wu/uiWuQ==' },
  { key: 'live-chat', version: '1.0.43', integrity: 'sha512-nXiruwlKOOOx5NlZGcYz1su/LDL8Jw7gT29XT0DIIHZdZUO6nV28fbZ8OHp7A99hWAoJeJBEs6o2q9+lN8QboQ==' },
  { key: 'offers', version: '1.0.43', integrity: 'sha512-ZmwW9L8vf+/yRFHDltvC2lXaiZf5Rd3MITNVjgF9uNEysJ1uoDrkq1fVTLo0KTtuVqp0bRH6BgJ6PbGK2xuldQ==' },
  { key: 'pages', version: '1.0.43', integrity: 'sha512-jk78S+zOQc7LhX2YRQfRf9hP1AKOum50a5KkT+Hs3wC3b/0RZxunpaEiD2RYHfB1mfBsAMaOOeG951jsf8enUA==' },
  { key: 'payments-paypal', version: '1.0.43', integrity: 'sha512-oJDSyua+pSa6WB3gmGDRHP1mn5emaZxQ/Br6owROtOZtNcLGioeI9WjRkVdadA6ni4xD7/Qn6mrXH+ndqwfqvg==' },
  { key: 'payments-square', version: '1.0.43', integrity: 'sha512-jL9PKOqc7rxBZcdPU7OWzT11WPV+m9SlrVv/+hl5cgymPScRTs3P3aNSOMfmci/SfIZHJiXVVJFZ5DfzvuM+EQ==' },
  { key: 'payments-stripe', version: '1.0.43', integrity: 'sha512-MYpVCyA7dVX7FfHRjN/v96YemYZo2vnl+FInd3GhPp4CX46J8RRNIgV+D1lj+sydOLo3pblR5qg43qflYaA5sQ==' },
  { key: 'personalizer', version: '1.0.43', integrity: 'sha512-J7HwoYD0tjSjj+b30WnJ99M+/PC+GXOc4kVyrqgPJnmrDU9c5HnY2tJkskCptaKhukNqMaqaCrJ9ZjGbzicRYg==' },
  { key: 'shipping-dhl', version: '1.0.43', integrity: 'sha512-+Mxe+IivP4+mCRcdbEYQutjgG36VuvJzxgWZIapCeK3T3efvUxLEQe00w/FlWQwqUymk/MkvTwCXrx/L1RGsbQ==' },
];
