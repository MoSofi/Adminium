---
'@adminium/manifest': patch
'@adminium/server': patch
---

An app update can bring a total that goes by a column the same update adds (`where`, `capUnless`), when that column has a fixed default or Adminium works it out. Before, the update stopped at the step "pages" although the check had said nothing. Where rows already there would have no value in the column, the check now refuses the update and names the total and the column, before anything is changed. A save can no longer leave such a column empty, so no row drops out of the total unseen.
