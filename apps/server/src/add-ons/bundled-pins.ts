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
  { key: 'barcode-labels', version: '1.0.55', integrity: 'sha512-Do3WfN6plETr4Ww1ug6yLvjj4xhI4l5i6RaLvGnUB0hLOO0pWiH0XgoR4qxC6XnFtuUe6uyYiRwxtO44uYryRQ==' },
  { key: 'customiser', version: '1.0.55', integrity: 'sha512-/z4z1pXjiIJ3boKJauh1MT+OwmDqwfmLCBZY57GD+Bja5KiOJOUUQut2bK/MoqONp6qft/aguPFLa/pOAUYzdA==' },
  { key: 'design-studio', version: '1.0.55', integrity: 'sha512-c/SNcg5Vs/TkOAoDt+/vwyiCDMN0cs7+QpRI3U80UPRm1A/+B9CRqBPUctHuqS2bDwsdCyUepVEC9oOcALlVzg==' },
  { key: 'forms', version: '1.0.55', integrity: 'sha512-emmmirViXxVe32KLW1HCdSZlWn6b1zaBDbffgBrHLZp5goPiXWEApRaGWkcuZ46cnvCDn7HLFd989CL0QmUvFw==' },
  { key: 'holiday-calendars', version: '1.0.55', integrity: 'sha512-upHCABLnm8X4ejDgMrNT/PjqYYBO0f70N4JRpCQ61bG+R4djWPdmwfBzTTFsBFxW193epdHNLZKDpf8gBXjrHg==' },
  { key: 'import-canva', version: '1.0.55', integrity: 'sha512-c8BvUdZHlM8qBd5XiuFtQZzO48ndUwjDWNP2ye04bJI8UN8v6RzJFP8KAt/8c0qOqGBUVnbxQlyJps4V1rsdbg==' },
  { key: 'inventory', version: '1.0.55', integrity: 'sha512-4PXSvUk0QCRO0qIGQ4zjDOrNZ3oUsw84KtI9wcBmM0J95GQI4EHQ+IM2NUSN55Le0rjyfXgY32LLr7yExPuK8Q==' },
  { key: 'invoices', version: '1.0.55', integrity: 'sha512-SRRQaystpIKwdIfiXFf7wT8k/MZ23Yy1XUxhUVMp9eyAIYRlWHabSO+WWkhQtxaOmyvFdTw3cW1eVQdr6oLPQw==' },
  { key: 'live-chat', version: '1.0.55', integrity: 'sha512-537fHbUCg6xNCksVyILllHfaLIZ2PScRhejdM2P0FR3PqRKRIYOXFCDsJYc3XpWl44i7/Gam73KUkfDBOEPDkw==' },
  { key: 'offers', version: '1.0.55', integrity: 'sha512-yWlhX42WUruZke0gwxr1Znv/aK8b856Ihx/2vBNxLgKEbA1GK7pqVPYUnVsLReVqmNlObNYZ23SSsfokVO37Iw==' },
  { key: 'pages', version: '1.0.55', integrity: 'sha512-jnet6OOTbmVD3RL7oCR2gU3BrorQKRGeTeVx4DAqcxiIHO2jisCEepqT+ENazwceVp6w3uAXvwSokBk4ugknMA==' },
  { key: 'payments-paypal', version: '1.0.55', integrity: 'sha512-XDojDgmWVz91+rrvdF16KwSdlPvz/QORj5Ok+XsUeNM9TNOg5VxUnq+9IHU/1Q4YtDi81iH6rHfiZlLaGXY2QQ==' },
  { key: 'payments-square', version: '1.0.55', integrity: 'sha512-zUyyz0/r2VLF+fJtbwJLxwFQplBIgxRWyAotPRkjRrcGUlO6unXcNkYrw/wapo28oZveQxTNV+iALH/wt50igg==' },
  { key: 'payments-stripe', version: '1.0.55', integrity: 'sha512-i0mLwasdLdNo6odBSL19d3Vc4zgczysLEBDGFy08m+N7/i7hg/4fSNyMxg+BgCoqLEe8vkU2AWr6U4TPz9nB4w==' },
  { key: 'personalizer', version: '1.0.55', integrity: 'sha512-t/gdJesfBxnkEiHNC4aKFZZxwVVt/S3iNA22wzMecmVchPXtgcOuQi49Uh0YqWeK7qtNGfnV0Qvzk+ofH1c+Fg==' },
  { key: 'shipping-dhl', version: '1.0.55', integrity: 'sha512-76rDYpvcsl8BICSDAioxPjtpn0JWCvyraGBqHVcU1JwIAlIUoKwsbwyZThUPrUbqsDLcoG/tRdkDGL6zLZ6naw==' },
];
