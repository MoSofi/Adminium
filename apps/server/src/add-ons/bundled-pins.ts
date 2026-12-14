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
  { key: 'barcode-labels', version: '1.0.45', integrity: 'sha512-QZfh4E8SjFVebXmPPZYnGOhMbHiLge+qiDBxfSZX2U1TVnHEZfjdDfp+6O0Ys5wWMl2QDr4JM/FuqUs2uly5TQ==' },
  { key: 'customiser', version: '1.0.45', integrity: 'sha512-UN0AipVhdy+SNJ2MUctiE4nvRRNWJnbYdXpCi0IA1GU7zHSE7DmWAWnaqflGxLQeiKge0f/QT3Mv/nxv6SIOSQ==' },
  { key: 'design-studio', version: '1.0.45', integrity: 'sha512-QMgB/xJCqO59y+3pIDGNpFT1hlhcAWMztlYluy1mKtSkxMRroM4sR3oEYlOLLhKdy57RfC5Cw84ioleundkOFg==' },
  { key: 'forms', version: '1.0.45', integrity: 'sha512-avi5ojHZCP5gbxR9J/9Yg0I3rSHXoYziLrN35q9OVPETva5aUYEbYNDpPweKXImiCUBpW17kfAvdj8jgpIJcUg==' },
  { key: 'holiday-calendars', version: '1.0.45', integrity: 'sha512-//BRefV00PA/uUOg7QJG34LXT1zgRJtBe2arbJgdwJFhIZfDPwjEH5W7YdPZtx661OwGgGgwx/bfnFfKjniEgA==' },
  { key: 'import-canva', version: '1.0.45', integrity: 'sha512-3lx6bfX1wFFzr9bCqvBkJr4IsnnWInuIEeVsXF8ZOjhgBcWt0CjQ5Mv/QRPsn7HL+NjjREW2msaR/jrrt4hzsA==' },
  { key: 'inventory', version: '1.0.45', integrity: 'sha512-u8Glf6S8YPIaRfPHbDaRrfDcglePHpj3PvfdfYOb8HQ8fcs+ca17oW4+/B0J7Ssu9QGwYuP5ez+FpwtXNKU9ZQ==' },
  { key: 'invoices', version: '1.0.45', integrity: 'sha512-bSAkKVNbxqziim5xPtx+KvfO1PIo7JSA723vslFRT/zWskFZ+m/aodZ12dxWHwe1/+F0ZBCovBkfWmv6W1+Jvw==' },
  { key: 'live-chat', version: '1.0.45', integrity: 'sha512-GZkedpFqpi1tFKJ8KO4fzwmxnSF6TZRhgvWWgS+LXFqff5iEUCpHfE5B1oJChKBaVxjr+E7bcDNC4zsiMtZePw==' },
  { key: 'offers', version: '1.0.45', integrity: 'sha512-J87a2CIWBKS4p5b84jzKCA6EhceI6fOj8KRGnbcIktAByuiQaC1um0QzfD4UTEJqZH4EBzyQbE1UYwCtIWh5IA==' },
  { key: 'pages', version: '1.0.45', integrity: 'sha512-dPG1EILO6JBRzuOkTKXgm/nbhdVKn6KI1oUNn/jGtfwB5YTAwdA5+D2oeS0Gd5ASrebMtNTTMgWcW/inzdmaUQ==' },
  { key: 'payments-paypal', version: '1.0.45', integrity: 'sha512-zqcObFPbMeEVdEn4LaVdApxNtflMM/+XWWYtq6lK5zYzvHPv7pBAhV87eQ2ZHr02vG2ZtJ9lZu2H5zxFGH4MVg==' },
  { key: 'payments-square', version: '1.0.45', integrity: 'sha512-b/vVm6j3N0LENsjh3rBi8JCV+zDVK5+VwWwtIyVmbr1+o9be2eC3IaHJdo6SiZLvVcnYPGLDf5QgsNR3IboC8Q==' },
  { key: 'payments-stripe', version: '1.0.45', integrity: 'sha512-2NKs1gzMqzaARrvr9dgtrekMZsoxf3XHEQ6Ew+Hlwme2ix5SnneEHetr8Enx8RT6yjrE3XklVuIo4sWmDPLz/w==' },
  { key: 'personalizer', version: '1.0.45', integrity: 'sha512-gRKzcftc6L3nVKh9P4J1OmSGdVmaiVda4yYJrdf/9CNQWIOVJcB/sR1PEuLdhPjprGv7xcdU9YKV7z60rNIkaw==' },
  { key: 'shipping-dhl', version: '1.0.45', integrity: 'sha512-kv6vfgwVkK+JPeD5iTSxzLP+LZZoYckg6P2xA8jdxyh+inZqzl+BQvPLPcYNcRLiEWJH1pUec2Mq8dBn1yI7vw==' },
];
