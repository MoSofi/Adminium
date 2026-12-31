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
  { key: 'barcode-labels', version: '1.0.69', integrity: 'sha512-FnveF2RxdX1fKksCkRp5BHb+ZoSKjZ4JJt107fi/tMnTmEUi4/ypSh9gynWLihyCXXzgC+PTYTyuYT8QWhJuCg==' },
  { key: 'customiser', version: '1.0.69', integrity: 'sha512-dFHcdB85BVf3UYvngx9CPQWN+7tv2QKz/G2V0XSs8ri7e42Bz/CBCNzQRjmJYihfAZyTfwiT5t0ZV3yyooemVg==' },
  { key: 'design-studio', version: '1.0.69', integrity: 'sha512-jrJboaQtzlrGulJkhIXuzaH/yuzBY+G+la2ZGAPAPlC1YB9Hj40HxIEERJx6rcELTYC8KkHoz0smx9govkom9g==' },
  { key: 'earnings', version: '1.0.69', integrity: 'sha512-LTElVkXp8lMs2tiB9kpDJsS/oRfYemR2Mzddv9heT6F270AoOf1WSttQpLb5b6ktygsSTdlYRl6l6U/E3imZoA==' },
  { key: 'forms', version: '1.0.69', integrity: 'sha512-25/ZBuxYkPjMhEF6FfiqkKmAfLgSpOEEYzamXy8pUCIx28MqCB7kKpU5t80/NwCv1G/NCXcNJ5c5LvQDtSS7Aw==' },
  { key: 'holiday-calendars', version: '1.0.69', integrity: 'sha512-5Pl5F4FmnmJnSkxzPtb0Ux+HGqfvVu6pWo1WY+fuYhxehTYgx4VzguA2NTNUGtUhZ8Rj3gpum9SWf75uB+LdOw==' },
  { key: 'import-canva', version: '1.0.69', integrity: 'sha512-gLSVVVh3ljonLAWT4YDzMYQNKR0mppfPZOHjFlW9xjqM6nUnsvopW8TBypc1bCY5+kgVMgXV/HkG5BcDAysQag==' },
  { key: 'inventory', version: '1.0.69', integrity: 'sha512-wqjJJujikW8HyWHfN7kbR/Koj6prpSxSTc4oLopSdJswtfhInugqS7BgzaDtNdysnQZvvL2Ghc17gGPbgoALWQ==' },
  { key: 'invoices', version: '1.0.69', integrity: 'sha512-jxvuO8O/aqsQOJjMNTwyHUf+k4iEDvwmfv2+tp5UiFdB96UOi+YvEtxmu5hz+VObhcfVJeXmyDe229EkS59MFA==' },
  { key: 'live-chat', version: '1.0.69', integrity: 'sha512-e9LVA60aHFnfEsXcY1RsLYBGR8LhAMC/SGkhRHUG6EmT4XRMYd4zLkiQbP6I6pVW+VP5NuiFDaBpUCuMBZFUIQ==' },
  { key: 'offers', version: '1.0.69', integrity: 'sha512-PgK0p88/Ep/IWi1MyaSuVqcH0e6h1LlgKEexuykaVtgONQQTu7TfTdsuk3BPBI6hpQafWFJ50boFQLVdgWjT6g==' },
  { key: 'pages', version: '1.0.69', integrity: 'sha512-BI1+CvtiWEHB8HZWKKFiz95R+DFxyfy3MgC4/Cm1e+ifiAEYJdhragVRwWVf3hj9yhOn3cJk4MhYj4i0B0/idQ==' },
  { key: 'payments-paypal', version: '1.0.69', integrity: 'sha512-biFGQ0tMh9MFPjslPetIkZ9HybXEgfaucS2CKiTE8BOxmiu++TO+DUxNrJ2aJtEmrRlncu93FGP/yIy9Bfp5qw==' },
  { key: 'payments-square', version: '1.0.69', integrity: 'sha512-/xA3ovR64NJNQLvaWa1O4rn6blvUJlVJ+9PT3UOL/fNIu1bfscUMHWWjtuiFEQJQELA34Rb6QfAwcub3OwXTrQ==' },
  { key: 'payments-stripe', version: '1.0.69', integrity: 'sha512-TnlcIz1aTHjciom9bNL8a2NzNLz57F7F3KiWx/br5ZayEfuRS2dKBKWssOneqEst2pkzA7INTEJtTw0VYVMSHQ==' },
  { key: 'personalizer', version: '1.0.69', integrity: 'sha512-AlyKUtcrM8avZeWAmS49jQV3fPYTKq+khhJSvtHtusQfNrukVj+EgjahnN1bAB740mdAxxsKZPP1JvBqvAFN/g==' },
  { key: 'shipping-dhl', version: '1.0.69', integrity: 'sha512-a6Ub9GatNexmgf8KFJlD1Cja1FSjG3JIruUsl1JM5YJVfFuH6OosE8bm9GhSyognjuymsmaKk4NpbRnmmqyksg==' },
];
