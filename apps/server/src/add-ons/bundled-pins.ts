// SPDX-License-Identifier: MIT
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
  { key: 'barcode-labels', version: '1.0.56', integrity: 'sha512-NNtdQp54QJAlwYaHqwuGq4GfcN2+nK43n1tiqTYW3pteVFzv3kM80qWhfsCVEOJqAPHKFtflkHL3ryQWRqRzlA==' },
  { key: 'customiser', version: '1.0.56', integrity: 'sha512-ALIy5ImYzzwFW4yi99iPMqtvyg/F6rB68eoFNyBJVTfmydlyje3I4Sni2cZTFurlyOocfVUgD+f9pscvpo3QOg==' },
  { key: 'design-studio', version: '1.0.56', integrity: 'sha512-ooDTBc55a7/x0uLUGEz1SGliC8mgnnlIzWJibcgJz1lgVUr3qdD67NnCMNfnm09Zqn9Q0MHQDrEtwjQY+gaWwg==' },
  { key: 'forms', version: '1.0.56', integrity: 'sha512-47D7QkJuelYseHK01q0aXu8arNgGVE0phH2VGfjOQailesKR9IRgBXA6ZGZuBvH+xPnUkD43XvgC4sy+lauhqg==' },
  { key: 'holiday-calendars', version: '1.0.56', integrity: 'sha512-+m8361/GIRz4hGCZaQlKvDMYe554PFG0xKyESwYbWbRSfzAmB6dkjfBhM3FjpE3XCn/tOdIVr3Q3uAve3UBKug==' },
  { key: 'import-canva', version: '1.0.56', integrity: 'sha512-WkQ3xH7XQq4/YBdFy8ZR5H0ry18GP6nX1zis1//eQLH4sxWI29Vm1bhzNCpRsjBkK5yaQUEkMghxFPv/s9f+BA==' },
  { key: 'inventory', version: '1.0.56', integrity: 'sha512-FWWKNq1+OAXp5rwDJDWbiV7KQHDC152PPn1k5qTBHF8mar+V5f7xbvUAY1P+4B5T51/5zB4hqDUkibtjEAsqsw==' },
  { key: 'invoices', version: '1.0.56', integrity: 'sha512-lyA6Bf6g4tiB6XLNbDQKA6oajMKqADV/QA8gSDB+QUs1vbW9wWC3eagGyVu1MC6NR5iq7pqfltApoN+1FxGnPQ==' },
  { key: 'live-chat', version: '1.0.56', integrity: 'sha512-+C69fdJDU68eOirWxVTJG+joAjXQ0c17fzsucnHYjGafGckyy3zEbp4AeTSwR8qo8TSPgQ0pRsbjWho7jQrN6Q==' },
  { key: 'offers', version: '1.0.56', integrity: 'sha512-55WkWz16AA16/oECrD4+YCUyHMV/wGsNYFxnaQDZOZxhsaGSDouylI+uk8MfOBBTzvVMgqRHQx03s2EPiststQ==' },
  { key: 'pages', version: '1.0.56', integrity: 'sha512-yZ+cbo3X8PzkVIYr82hu3toAY4TAUN6INWcIZJSuxTKC5+COEj3a43U6J/T8peISoERRXid6qolo8OXTkUFI8g==' },
  { key: 'payments-paypal', version: '1.0.56', integrity: 'sha512-nsYkDTm0UpWUejWMoiRFAwck9PLUCpvV+54cvUXBaW7Zl13gbXOybt/7qls1q7tqYZy2Wv6dUTJ/rSamuYqogQ==' },
  { key: 'payments-square', version: '1.0.56', integrity: 'sha512-cTmbaoYI9vbfLhxQqJyFaeFA7lhF1hdHo4YRxXrWCLezohuiPZzhpxVAhmFTJrF2O8YCjKjxX7Y7JTj6OteBpw==' },
  { key: 'payments-stripe', version: '1.0.56', integrity: 'sha512-zLNiMVSmWYtASmN5KDoEkBUAm+MlePtLkAiI0PKIc2Or6HgcisG09//oiioQQf2JSJ0Kg0STrH8IjpjEVXczfg==' },
  { key: 'personalizer', version: '1.0.56', integrity: 'sha512-KSCAXG5t4AzY1+Th8rlK06hwXvtMYaWlxnJIOdkfZGZuRdnDwqK4qu+fGwDgrio/MRQySlubwLc+hHYTQt7a2w==' },
  { key: 'shipping-dhl', version: '1.0.56', integrity: 'sha512-mDC4Q+R0YSDkSI2AZ1pXMk0XGaJr4lk4JbLPIYYKOIG00FY5g5yMrUzlvBUULQWDFioMBQLWAxgJN3scKZm3cg==' },
];
