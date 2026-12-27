---
title: An app surface on its own domain
description: Attach shop.example.com or staff.example.com to a hosted app surface — DNS and TLS stay on your proxy; Adminium routes by Host.
sidebar:
  order: 6
---

An app surface Adminium hosts at `/apps/<app>/<side>/` can also answer on a domain of its own —
`shop.example.com` for a customer surface, `staff.example.com` for a staff one — with **zero
rebuilds and zero rewrite rules**. Adminium reads the `Host` header and serves the mapped surface's
pages itself; the dashboard keeps working on every host you did not map.

## How the pieces divide

- **Your DNS** points the domain at your reverse proxy.
- **Your proxy** terminates TLS and passes the request through **with the `Host` header intact**.
  Certificates never involve Adminium.
- **Adminium** serves the surface for that host: every path renders the surface (deep links
  included). What else the host answers depends on the side:

| On a mapped… | Also served | Everything else |
|---|---|---|
| **staff** domain | `/api/*`, `/apps/*`, and the dashboard's sign-in pages with the files they load | the surface |
| **customer** domain | the public API (`/api/v1/public/*`) and this app's own `/apps/<app>/customer/…` files | `404` — a browser gets a plain "not found" page |

A customer domain is your shop's own address, so it serves no part of the admin panel: not its
sign-in pages, not its API, not another app's files.

With Caddy the site block is two lines, because `reverse_proxy` preserves `Host` by default:

```text
staff.example.com {
  reverse_proxy adminium:4600
}
```

For nginx, set `proxy_set_header Host $host;` — the pass-through is the whole requirement.

## Setting it up

1. **Let the surfaces call the API.** A page served by Adminium itself is *same-origin*, which no
   cross-origin allow-list can express, so the origins variable has a sentinel for it:

   ```bash
   ADMINIUM_PUBLIC_API_ORIGINS=self
   ```

   That is the entire posture for an instance whose only public consumers are the surfaces it
   hosts. Append real origins beside it only for standalone pages deployed elsewhere.
   → [Environment variables](/self-hosting/env-vars/#adminium_public_api_origins)

2. **Attach the domain in Admin.** The **Domains** card on *Admin → Hosted apps* maps any
   surface: enter the host, pick the surface, save. For staff screens there is a shortcut on the
   app's own page: **Add a domain** beside them. The mapping takes effect within a few
   seconds. Adminium refuses the host you are using to reach Admin — mapping it would take the
   dashboard away from you. It also never gives the host of this server's public address (the
   **Address in email links**) to an app's side or to the add-on pages: the links in its mail, the
   pay page and staff's own screens need the dashboard there.

3. **Point DNS at this server.** Add the record for the new host with the same type and target as
   the address you already use for the dashboard — if `admin.example.com` is an `A` record at your
   server's IP, `staff.example.com` is the same `A` record at the same IP. Check it from a public
   resolver rather than the machine you are working on, because a local or router cache holds a
   negative answer for a long time after the record exists:

   ```bash
   dig @1.1.1.1 +short staff.example.com
   ```

4. **Add the site block, then reload the proxy.** A running proxy does not re-read its
   configuration on its own, so an edited file changes nothing until you reload it. With Caddy in
   Docker:

   ```bash
   docker exec <caddy-container> caddy validate --config /etc/caddy/Caddyfile
   docker exec <caddy-container> caddy reload --config /etc/caddy/Caddyfile
   ```

   Do this **after** DNS resolves: a certificate authority validates the name over the public
   internet, so a proxy reloaded first simply fails the challenge and retries.

The mapping itself is inert until traffic actually arrives carrying that `Host` — Adminium states
the prerequisite rather than probing it.

A **customer** surface also needs a browser key for the public API. Installing the app makes it
when you leave **Allow this public access** ticked — see
[An app's public access](/guides/apps/public-access/). If you unticked it, the surface has no key
and its `surface-config.json` answers `404`; mint one on the API keys page and bind it to the app's
customer surface. The surface fetches its key from the server at load time, so rotating it later is
Admin + reload — no rebuild.

## What a mapped staff domain does about sign-in

Sessions are cookies, and cookies are per-host: a session on `admin.example.com` does not ride to
`staff.example.com`. So on a mapped **staff** host a short reserved set still serves the dashboard —
the sign-in pages (`/login`, `/otp`, `/forgot`, `/reset`) plus `/api/*` and `/apps/*`. Opening a
staff domain anonymously redirects to the login page *on that domain*; signing in (same
credentials) sets the cookie *for that domain* and returns you to the page you asked for. A bare
`/login` there returns you to the surface, never to a dashboard page. One extra sign-in per domain
is the cost of the placement.

Everything else about the dashboard is deliberately **not** reachable on a mapped host — server
management happens on the admin host. A customer domain has no sign-in at all: its guests use the
public API. And because the dashboard still serves normally on every unmapped host, a mistaken
mapping is always recoverable from the host you did not map.

## Several customer surfaces

One install of a shop can answer as several shops: the open shop on `shop.example.com`, a trade
shop on `trade.example.com` for invited buyers, a members' shop for signed-in customers. They
share the app, its data and its one key; each has its own domains, its own audience and its own
skin. Set them up on the app's page in Admin, on the **Customer surfaces** card:

1. **Add a surface** and name it. Surface one (the shop as it always was) is always there.
2. Attach its domain here on **Hosted apps** as usual, then move it to the surface with the
   domain's **Surface** select. **Make primary** picks the host its e-mail links use (sign-in
   links, an order's link). With no primary marked, the first host of the surface is used.
3. **Who can open it**: everyone, signed-in customers, or invited customers. Invite by e-mail
   address: the person gets an invitation in your language, with a link to the surface's primary
   domain that works once, for seven days. Continuing it signs them in there, and makes their
   customer record when the shop has none yet. Taking someone off shuts the surface to them on
   their very next request, and their unused invitation stops working.
   From Adminium 0.3.91 a surface for signed-in or invited customers shows none of the install's
   Landing pages inside the shop (the page list is read before anyone signs in); they stay on the
   open surface and at `/x/pages/<address>`.
4. Mail about a row a customer made on a surface (an order on the trade shop) links to that
   surface's primary domain.
5. **Skin**: one of the skin packages attached to this install, the shop's own look, or the same
   as the install. The looks an app brings itself are picked on its own staff screens: **Change the
   look** opens them, where the app has such a screen and you may use it.
6. **State**: live, coming soon, or closed. Closed shuts a surface: its legal pages and "Cancel a
   contract" stay open on every surface, closed or not, when the app marks them so. Coming soon
   is described below.

A domain belongs to one surface of one install, so two databases on one server never share a
surface or a skin. A domain whose surface is removed by hand serves the "not available" page,
never another surface's shop. Removing a surface that still has a domain is refused.

## Coming soon

Set a surface's **State** to **Coming soon** before the shop opens. Every visitor of that address
then gets a plain page drawn by Adminium, not the app: the business's name (from Admin ›
Legal texts, else the app's own settings) and the server's logo, your short message (up to 280
characters), the opening day if you give one, and links to the legal notice and privacy texts
you published for the install. The app's own pages are not loaded at all.

- **Every public door of the address** shows it: its domains (deep links included, and `/x/…`
  pages asked there), its `/apps/<key>/customer/` address on any host, the pay pages of the
  install's records, and the public API from anywhere else (`404 SURFACE_COMING_SOON`, except the
  legal texts). Anything that is not a page load gets the `404` envelope. Every answer is
  `no-store` and `noindex`, and the domain's `robots.txt` asks robots to stay away.
- **What keeps working:** inbound payment webhooks, a checkout already begun, staff test
  payments, the mail door (unsubscribe and click links), mail-service notices and sign-in
  callbacks. Another surface of the same install that is live stays live.
- **A hold wins:** an app or side switched off, a closed surface, the operator's hold on every
  public page and a trial's end answer as they always did.
- **Preview the site** opens the shop as it will be, in a new tab, on the surface's primary domain
  (surface one with no domain: its `/apps/…` address here). It is a one-use link, good for two
  minutes, that sets a cookie for that one domain and that one surface only, for at most four
  hours. Only people with the app's staff access may preview, and the preview ends when they sign
  out or lose that access. A bar at the foot of each page says it is a preview. **Orders placed
  while previewing are real**: a live payment provider really charges.
- Back to **Live**, and the address is the shop again for everyone within seconds.

Servers older than 0.3.90 do not know this state: on a downgrade every coming-soon address goes
live. Set it back to live or closed before you downgrade.

## When the app is switched off or removed

A mapped domain never falls back to the dashboard:

- **The app is disabled, or that side is switched off** in the app's settings: the domain answers
  `503` with a plain page saying the screens are not available. Nothing is deleted; switching it
  back on brings the domain back.
- **A signed-in person without access to the staff screens** gets `403` and the same kind of page,
  with a way to sign out.
- **The app was uninstalled, or the surface no longer exists:** every request answers `503` with
  the code `SURFACE_UNAVAILABLE` until you attach the host to an app again.

## When the domain serves nothing

Three layers have to line up, and each one fails differently. Check them in this order — the answer
from a later layer is meaningless while an earlier one is wrong.

### 1. Does the name resolve?

```bash
dig @1.1.1.1 +short staff.example.com
```

Name the resolver explicitly. Your machine's own resolver can keep answering `NXDOMAIN` for hours
after you add the record, so `dig` and a browser on the same laptop will disagree — and the browser
is the one that is wrong. To test HTTPS before your resolver catches up, skip it:
`curl --resolve staff.example.com:443:<ip> https://staff.example.com/`.

### 2. Is Adminium routing that host?

Ask the server directly, from inside its own container, which takes DNS and TLS out of the picture.
The official image is Debian-slim with no `curl`, so use node — the same reason the image's own
health check does:

```bash
docker exec <adminium-container> node -e "require('http').get({host:'127.0.0.1',port:4600,path:'/',headers:{Host:'staff.example.com',Accept:'text/html'}},r=>{console.log(r.statusCode,r.headers.location||'');process.exit(0)})"
```

**Read this one carefully, because the obvious reading is backwards:**

| Response | Meaning |
|---|---|
| `302 /login?next=%2F` | The mapping works. A staff surface with no session redirects to its own login page. |
| `401` | **Also the mapping working.** The gate only redirects for a browser navigation — a request carrying `sec-fetch-mode: navigate`, or an `Accept` holding `text/html`. Anything else gets the API envelope instead. Drop the `Accept` header above and you will see this. |
| `200` | **This is the failure** for a staff domain. The host matched no mapping, so it fell through to the dashboard. Check the host spelling in Admin. |
| `503` | The host is mapped, but to an app that is switched off, uninstalled or missing. See [above](#when-the-app-is-switched-off-or-removed). |

A **customer** domain answers `/` with its own page, `200`, so ask it for `/login` instead: a mapped
customer host answers `404` there, and an unmapped one serves the dashboard's login page with a
`200`.

A `curl` to `localhost:4600` on the host machine usually answers `Connection refused`, and that is
correct rather than broken: with a proxy in the same Docker network, Adminium's port is not
published to the host at all.

### 3. Does the proxy have a certificate?

From outside:

```bash
curl -sS -o /dev/null -D - --resolve staff.example.com:443:<ip> https://staff.example.com/
```

A TLS error such as `tlsv1 alert internal error` — rather than any HTTP status — means the proxy has
no certificate for that name, which almost always means its site block is not loaded. Confirm the
running process can see the block, then reload it:

```bash
docker exec <caddy-container> cat /etc/caddy/Caddyfile
docker exec <caddy-container> caddy reload --config /etc/caddy/Caddyfile
```

If the block is missing from that output, the file you edited is not the one the container has
mounted. If it is present and the reload still does not produce a certificate, watch the challenge:
`docker logs -f <caddy-container>` should show `obtaining certificate` then `certificate obtained
successfully`. Failures there are usually port 80 not reaching the proxy from the internet — the
HTTP-01 challenge needs it even though your own traffic is HTTPS.
