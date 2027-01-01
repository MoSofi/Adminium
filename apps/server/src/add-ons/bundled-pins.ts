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
  { key: 'barcode-labels', version: '1.0.70', integrity: 'sha512-XoqZvgnYr7ti758V42H1yXJ0egl4/gZJRcd2YKhibdx0r0I+sp4qMa6J8e34Xck6DDhDt1lyLH98Tc4auuGh/A==' },
  { key: 'customiser', version: '1.0.70', integrity: 'sha512-d8f7/55ENEa5mxaLuM33XwyY2ya1D7q5tHr//UkjBbrr1Vanv7TRai7zcsAop551yZHs3x6pvTckuQpbgdpSzw==' },
  { key: 'design-studio', version: '1.0.70', integrity: 'sha512-tAVF2rPsr5n1Xxdafdnt9gqt/pyRR2e2/Fm06mXXGukdd5NQwZG14H+/DO/1U5UYyU/7BOT4rmYXUH4gshgCCw==' },
  { key: 'earnings', version: '1.0.70', integrity: 'sha512-MlyrUaKGjNsEambWaU/D0JTw5TRXN5rsfD4pL7SKvzQSMFcc3Qn3J1cumdrDZg9pSET5NEp6U54Zn6t/aoObTg==' },
  { key: 'forms', version: '1.0.70', integrity: 'sha512-MoL609NoCzr48YbnpGyEN77EkXKenqbnu1g7tupcfTVTpUhMKRGYd2O/JeED2dJaO4S1DjsBwQtfhKiPPa9GzA==' },
  { key: 'holiday-calendars', version: '1.0.70', integrity: 'sha512-KjrY8hTo758W7PolQrLSae0nq/IK36672wu5m5RkJa+pB1GSNdozrQvx1eqmoHNTI+SaBgVW/7eZdU6N3Rydng==' },
  { key: 'import-canva', version: '1.0.70', integrity: 'sha512-To6mMO6wMMn68ZAnZFDu0ZVLEoKMkT/hj9mZGh7j26apKsPtBH9g7oX6liVY9qsT/cSsCCnhKX5I2VIBvU2+HQ==' },
  { key: 'inventory', version: '1.0.70', integrity: 'sha512-KcCMAoi4khETUbjhO5PaEXwqKv0UEKMuRA+5lzkI8vPCXXuLtXPEHmJRm3VRo9sgJ6s1NGsZ0iWgWxl0TXbZig==' },
  { key: 'invoices', version: '1.0.70', integrity: 'sha512-XYse2Uc64XkrsPMiXdvZahRHOW2uhkFRFWbuk+PC9SsAIQep0KU6HxTUXhVbG9+jsw++vQrUgS/wyHLN9ed6Xg==' },
  { key: 'live-chat', version: '1.0.70', integrity: 'sha512-5ebn/bxq/k7bH1l2Q3CNEcMAnOHa+XlPP4a3U2Q+GXtJFcFF4eaeva4i6t+0052Y9NRWsiYXZ7rSenTFc/b6NQ==' },
  { key: 'offers', version: '1.0.70', integrity: 'sha512-vlWK49k0x94ibv4pX04OSFqFVvtldmUHGgVlt4HrpCNso0cXBBEjihdMNiBnTMu3NyGx6X+22KoDMsafeHVtPw==' },
  { key: 'pages', version: '1.0.70', integrity: 'sha512-tEfyfy1z/t+TShLI4t2Nk5HuroMY21BGX8nLrTgtFiUkoKNpof4GfOj2xjfWVnzyJ4BWTP69reY2fJl70H8N6w==' },
  { key: 'payments-paypal', version: '1.0.70', integrity: 'sha512-atpGihCX7yHfeP+evje5o62PradCkuhS0U9zH21bjyBntIKLBUPDDfr8kMv/b/lGc1lxw6qke33bkVMIClLKJQ==' },
  { key: 'payments-square', version: '1.0.70', integrity: 'sha512-pOi8+pN7lO88tTd2lfwQ8A6lNkg5rT+wtKHVVIGeeqswzCPEsF6iu6jiqnqU5p34/xt8V88ueCveT6VPFdEqVg==' },
  { key: 'payments-stripe', version: '1.0.70', integrity: 'sha512-QVzNexAcj89aMCmQmSjf+r/JvGBVS1T/MQI7CnBaBJ6LuNH9DUrggdFvHAGlfGvcB0PW11gXCGkoD2Jpn4Zolg==' },
  { key: 'personalizer', version: '1.0.70', integrity: 'sha512-u7fC6IJwWlA6Q/5l8MYgsYCHdyfI7mueC3/G/NLa+WrWAp85eyVB5wQbFcpOCuYFCsDfUVDGOjBimsnSXtFsIA==' },
  { key: 'shipping-dhl', version: '1.0.70', integrity: 'sha512-/Og1wS5g+0AoexkkrlstuMwlNUJ/wKh2398CRLAFVj7DHygLb/l+s25arKmb6voRX0QsH84+a7ChA0/LwP7w8Q==' },
];
