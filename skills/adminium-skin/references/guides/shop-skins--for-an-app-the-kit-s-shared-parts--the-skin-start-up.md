<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts — The skin start-up; do not edit -->

# A shop's own skin: For an app: the kit's shared parts — The skin start-up

### The skin start-up

`createSkinBoot(contract, options)` loads the shop's skin within its budget or not at all, applies it,
drops it, asks again when the tab is shown again (at most every five minutes: a skin taken away drops at
once, a new one waits for the next screen), gives every slot the loaded skin through its `Provider`, and
draws a skin's links (`renderLink`). It needs React only. `options.free` lists the views a skin may
dress; `screenOf(view)` and `isRulesScreen(view)` read every other view the contract doesn't list as a
rules screen.

`hosts` names the app's own controls a skin may place, each a function that draws it. Where the app draws
nothing (the nav on a phone, the account button with accounts switched off), the function returns `HOST_OFF`,
never an empty element: the kit measures an empty element as a box that is hidden, and the slot falls back to
the app's own drawing. Only a host the contract marks `mayBeOff` may be handed as `HOST_OFF`; an off host then
counts for its slot's required group. From 0.3.91 `hosts` may also be a function that returns them
(`hosts: () => HOSTS`), read when a screen is drawn rather than when the module loads: an app whose nav host
names the skin's pages through this very `skin` object has no import cycle that breaks in one load order.
