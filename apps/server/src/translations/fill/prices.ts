// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE "ABOUT" PRICE OF A FILL: a provider's list price for the few models it
 * is shown for, with the day the list was read.
 *
 * A fill's estimate is in tokens first. For a model in this table it also
 * says what the tokens would cost at list price, "about", and on which day
 * that was the list price: a price changes, and a business on a discount, a
 * cloud's own rates or a gateway pays something else. Any other model shows
 * tokens only — never a guess.
 *
 * Read on {@link LIST_PRICES_ON} from the provider's published model table.
 * A model is added here by hand, with its price and that day; nothing fetches
 * a price.
 */

/** The day the prices below were read. */
export const LIST_PRICES_ON = '2026-12-12';

export interface ListPrice {
  provider: 'anthropic';
  /** The model id as a connection names it. */
  model: string;
  /** The model's name as a person reads it. */
  name: string;
  /** US dollars per million input tokens. */
  inPerMillion: number;
  /** US dollars per million output tokens (thinking is billed as output). */
  outPerMillion: number;
}

/**
 * Haiku 5.5's price is for prompts up to 100K tokens; a fill's batch prompt
 * stays far below that, so the higher rate past it never applies.
 */
export const LIST_PRICES: readonly ListPrice[] = [
  { provider: 'anthropic', model: 'claude-fable-5-2', name: 'Claude Fable 5.2', inPerMillion: 8, outPerMillion: 40 },
  { provider: 'anthropic', model: 'claude-opus-5-5', name: 'Claude Opus 5.5', inPerMillion: 4, outPerMillion: 20 },
  { provider: 'anthropic', model: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', inPerMillion: 2, outPerMillion: 10 },
  { provider: 'anthropic', model: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', inPerMillion: 0.1, outPerMillion: 0.5 },
];

/** The list price of a provider's model, or null when it has none here. A dated snapshot id counts as its model. */
export function listPriceOf(provider: string, model: string): ListPrice | null {
  return LIST_PRICES.find((one) => one.provider === provider && (model === one.model || model.startsWith(`${one.model}-`))) ?? null;
}

export interface AboutPrice {
  /** US dollars, to the cent. */
  usd: number;
  model: string;
  name: string;
  inPerMillion: number;
  outPerMillion: number;
  /** "list price on <date>". */
  listPriceOn: string;
}

/** What `tokensIn` and `tokensOut` would cost at list price, or null for a model with no price here. */
export function aboutPrice(provider: string, model: string, tokensIn: number, tokensOut: number): AboutPrice | null {
  const price = listPriceOf(provider, model);
  if (price === null) return null;
  const usd = (tokensIn * price.inPerMillion + tokensOut * price.outPerMillion) / 1_000_000;
  return { usd: Math.round(usd * 100) / 100, model: price.model, name: price.name, inPerMillion: price.inPerMillion, outPerMillion: price.outPerMillion, listPriceOn: LIST_PRICES_ON };
}
