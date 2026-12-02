// SPDX-License-Identifier: MIT
/**
 * Whether a business shows its EU consumer parts: the withdrawal button and
 * page, the legal-guarantee box, the no-withdrawal lines and the withdrawal
 * parts of its order e-mails.
 *
 * The owner says yes or no ("Sells to consumers in the EU", a nullable bool).
 * Left unsaid, it follows the business's country: on in the EU, off outside
 * it, and ON while no country is set yet, so a business that has not filled
 * its country in never loses a duty it may have. An app keeps the answer in a
 * formula column Adminium works out on every write of its settings row
 * (`euOnFormula`), and reads that column everywhere; `euOn` is the same rule
 * for a browser or a test.
 *
 * Product research, not legal advice.
 */

/** The EU's member states (ISO 3166-1 alpha-2). */
export const EU_COUNTRIES = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU',
  'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
] as const;
export type EuCountry = (typeof EU_COUNTRIES)[number];

/** Whether a two-letter code (any case) is an EU member state. */
export const isEuCountry = (code: string | null | undefined): boolean =>
  typeof code === 'string' && (EU_COUNTRIES as readonly string[]).includes(code.trim().toUpperCase());

/** The settings columns the rule reads. `country: null` for an app whose settings keep no country. */
export interface EuColumns {
  /** The owner's yes or no (a nullable bool). */
  switch: string;
  /** The business's country as a two-letter code (a nullable text column), or null when the app keeps none. */
  country: string | null;
}

/** The columns the reference apps use. */
export const EU_COLUMNS: EuColumns = { switch: 'sells_eu', country: 'home_country' };

/** How many codes one `or` holds, so no list of conditions grows long. */
const CHUNK = 8;

/**
 * The `eu_on` formula: 1 while the EU parts show, empty (`div` by zero is
 * empty) while they do not. On while the owner says yes, or while they said
 * nothing and the country is in the EU or not set.
 *
 * Adminium stores codes as typed, so the formula matches the upper-case codes
 * an app's country list offers.
 */
export function euOnFormula(columns: EuColumns = EU_COLUMNS): Record<string, unknown> {
  const unsaid = { isNull: columns.switch };
  let followsCountry: Record<string, unknown> = unsaid;
  if (columns.country !== null) {
    const country = columns.country;
    const chunks: string[][] = [];
    for (let i = 0; i < EU_COUNTRIES.length; i += CHUNK) chunks.push(EU_COUNTRIES.slice(i, i + CHUNK));
    const inTheEu = { or: chunks.map((chunk) => ({ or: chunk.map((code) => ({ eq: [country, code] })) })) };
    followsCountry = { and: [unsaid, { or: [{ isNull: country }, inTheEu] }] };
  }
  const yes = { or: [{ eq: [columns.switch, true] }, followsCountry] };
  return { if: [yes, 1, { div: [0, 0] }] };
}

/** The same rule as `euOnFormula`, for a browser or a test: whether the EU parts show. */
export function euOn(sellsEu: boolean | null | undefined, country: string | null | undefined): boolean {
  if (sellsEu === true) return true;
  if (sellsEu === false) return false;
  if (country === null || country === undefined || country.trim() === '') return true;
  return (EU_COUNTRIES as readonly string[]).includes(country.trim());
}
