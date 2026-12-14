---
'@adminium/app-kit': patch
---

`@adminiumjs/app-kit/testing` gives a contract harness its ports through `fetchablePorts(base, count)`, which refuses a
range that holds a port Node's `fetch` will not reach (the Fetch standard's bad ports, such as 5060 and 5061), naming
it, so a contract fails at once instead of waiting out its deadline. `FETCH_BAD_PORTS` and `isFetchBadPort` are
exported too.
