<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts — The contract button; do not edit -->

# A shop's own skin: For an app: the kit's shared parts — The contract button

### The contract button

Draw every press that creates a payment duty as `<ContractButton>Order and pay</ContractButton>`,
outside every slot, with the total shown above it. Its words never carry a figure or a currency sign.
It carries the class `kit-contract`, drops any skin class passed in, and takes no `style`. Set its
colours with the app's own `--app-contract-bg`, `-fg`, `-edge`, `-ring` and `-radius` tokens, in the
app's own stylesheet. Import `@adminiumjs/skin-kit/contract.css` once for its look with no skin on.

From kit 0.3.87 it is never natively disabled, so a keyboard or screen-reader user never loses their
place:

- `busy` while a press runs: it keeps focus, says it is busy, and takes no second press. When the
  press fails, focus is still on it.
- `unavailable` while it can't be pressed yet (artwork missing, a field to fill): it stays in the tab
  order, is announced as unavailable, and neither a press nor Enter sends its form. `reasonId` names
  the app's own words that say why; they become its description while it is unavailable.
  `disabled` means the same.
- Draw both states with the `--app-contract-*` tokens on `.kit-contract[aria-disabled="true"]`.
- `icon` puts a small decorative picture before the words. Screen readers skip it, and the skin
  guard pins it with the rest of the button.

The skin guard pins the button only for a skin package. An app that wears a built-in look of its
own (its own themes, no package) and has button rules of its own (`.my-btn`) that reach the contract
button puts the same pinned rules under its own selector, in a sheet loaded after its own, from kit
0.3.92: `contractButtonCss(true, ':root[data-skin]')`, written into a `<style>` once.
