// SPDX-License-Identifier: MIT
/** A sale somebody withdraws from, held while they do. */
export interface HeldSale {
  /** How many of its classes are used, written on the order as it is now. */
  settle(): Promise<void>;
  /** What is booked ahead with its packs, given back: after it nobody can be let in with one, and `settle` is the last word. */
  clear(): Promise<void>;
}
