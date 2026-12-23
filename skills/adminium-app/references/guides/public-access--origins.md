<!-- produced from apps/docs/src/content/docs/guides/apps/public-access.md § Origins; do not edit -->

# An app's public access: Origins

The public API exists only when `ADMINIUM_PUBLIC_API_ORIGINS` is set; unset, its routes are not
there at all. A browser key is accepted only from the origins that variable allows:

- **`self`** allows pages this server serves itself: the customer screens at `/apps/<key>/customer/`
  and on a domain attached to them. Without `self`, the app's own pages cannot call the API.
- **Other origins**, listed exactly, allow pages hosted somewhere else.

```bash
ADMINIUM_PUBLIC_API_ORIGINS='self,https://shop.example.com'
```

It also needs `ADMINIUM_TRUST_PROXY=on` behind a reverse proxy, or `HOST=127.0.0.1` on a server
only this computer uses. Until then the public API switch alone changes nothing for customers: they
get "This page could not start", and the app's page in the dashboard names what is missing, before
the switch is pressed and after it. Set it (in a project, in the `.env` file of its folder), then
restart Adminium.

See [`ADMINIUM_PUBLIC_API_ORIGINS`](https://docs.adminium.dev/self-hosting/env-vars/#adminium_public_api_origins) for the
rules that come with it.
