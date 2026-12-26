<!-- produced from apps/docs/src/content/docs/guides/apps/roles-and-staff-access.md § People who only use the app; do not edit -->

# App roles and staff access: People who only use the app

An app can mark a role as **screens only**: for someone who works in the app and never in the
dashboard, like a cashier. When **every** role a person holds is a screens-only role, that person
is sent to the app instead of the dashboard:

- opening the dashboard takes them to the app's staff screens, on the app's staff domain when one is
  attached, otherwise at `/apps/<key>/staff/`;
- the dashboard's API refuses them with `403` and the code `APP_SCREENS_ONLY`, except for what the
  app's screens need: signing in and out, their own account, the records their roles grant, live
  updates, translations, the server's name and logo (`GET /api/v1/branding` and
  `/api/v1/branding/logo`, from 0.3.50), their own app's documents (drawn for a record, then shown and printed,
  as a front desk prints a folio), and the stock words of an add-on connected to their app
  (`GET /api/v1/words/<add-on>/<words>`: "low", "3 left", the batch about to expire). A document
  still needs every table and column it prints to be one their roles read, and the stock words
  still need a read of the table asked about. They may also bring a file in to a table their
  role may import, from a screen of their app ([the import part](https://docs.adminium.dev/guides/apps/kit-parts/#the-import-wizard)):
  the routes of one import and its progress, each of which still asks the table's own rights. And
  they may upload a file for a [file column](https://docs.adminium.dev/reference/manifest/#files-in-a-column) of a table
  their role creates or changes rows of (a crew's signature and photos), copy a file they may read
  into such a column (`POST /api/v1/files/<id>/copy`: a photo a past order has, chosen again; judged
  by the target table's own create or update, never by a files-wide right), read a file back with
  the record that holds it, and throw away one of their own uploads no record holds yet; the list of
  files and the rest of the file routes stay the dashboard's. A screen of their app may show an
  add-on's [record panel](https://docs.adminium.dev/reference/manifest/#a-panel-on-another-tables-record) too (a design kit's panel on an order
  line): its code (`GET /api/v1/add-ons/<add-on>/panels/<panel>/bundle`) is served for an add-on
  connected to their app, and still only for a row they reach, with a grant on the panel's table
  and the panel's own permission (`page:@<panel>:view` in the app's role). Needs Adminium 0.3.45.
  The files such an add-on ships beside one of its pages (a starter font the panel draws a proof
  with: `GET /api/v1/add-ons/<add-on>/pages/<page>/files/…`) are served to them too, while the
  add-on is connected to their app and their role holds that page's permission
  (`page:@<page>:view`). Needs Adminium 0.3.47.
  They may also ask which add-ons their app has (`GET /api/v1/add-ons`), so a screen offers what
  an add-on adds once it is there ("Book a collection" when a carrier add-on is connected). The
  answer names only the add-ons connected to their own apps, and of each only those apps; it never
  carries an add-on's settings values, whatever their role may change. Needs Adminium 0.3.52.
  And they are served the code with which such an add-on fills a place on their app's staff screens
  (`GET /api/v1/add-ons/<add-on>/bundle/<file>`, a fill of a staff-side slot). The add-ons list
  names only those files, each at an address that ends in `?v=` and a pin of its bytes, so a new
  version is a new address and the browser may keep the file. An add-on's page, or a file that
  fills nothing on their screens, is refused `403`. Needs Adminium 0.3.53.
  And they may take a payment at their app's counter (Adminium 0.3.62): the card readers
  (`GET /api/v1/payments/terminal/readers`), a charge on one (`POST …/terminal/charge`, followed at
  `GET …/terminal/charges/<id>` and taken off with `POST …/charges/<id>/cancel`), a record's pay link
  (`POST /api/v1/payments/links` and `…/links/current`), closing one, such as a QR code shown at the
  counter that should not be paid any more (`POST /api/v1/payments/links/<id>/revoke`, Adminium
  0.3.63), what a record's payments are (`POST /api/v1/payments/panel` and `…/panel/rows`), and a
  refund (`GET /api/v1/payments/attempts/<id>/refund`, `POST /api/v1/payments/refunds`), and a payment taken by hand, such as cash
  (`POST /api/v1/payments/record-payment`, Adminium 0.4.17). Each still
  asks their own rights on the record, under their row limits: reading it, adding a row to its payments table for a charge,
  changing it for a payment by hand and for a pay link, made or closed; a refund asks the refund right besides (`payments:@:refund` in their app's
  role, or the install's). Pairing readers, the pay address, the ways to pay and the rest of
  Payments stay the dashboard's.
- one member at their app's front desk, when their role holds `memberships:@:manage`: the membership
  (`GET /api/v1/payments/memberships/member`) and what the desk does with it, such as a pause or a due
  period paid at the desk (`POST /api/v1/payments/memberships/action`, Adminium 0.4.17). Each asks that
  they reach the member's row; the lists, the settings and a payment manager's actions stay refused.
- getting a carrier's services for an order at their app's packing bench and buying its label, when
  their role holds `shipping:@:book` (`GET /api/v1/apps/<key>/shipping/access`,
  `POST /api/v1/apps/<key>/shipping/quotes`, `GET` and `POST /api/v1/apps/<key>/shipping/bookings`, and
  `POST …/bookings/<id>/check`, Adminium 0.3.72). The owner's limits apply, and a role that cannot read
  the order's money sees no price. Carrier keys, limits, releasing a purchase with no known result and
  the rest of shipping's setup stay the dashboard's.
- the [assistant](https://docs.adminium.dev/guides/llm-assist/milo/#on-an-apps-own-staff-address), when an administrator
  has given their role the assistant permission: its button is on the app's staff screens, and it
  answers about their app's data within what their roles read. An app's manifest cannot grant
  that permission.

Give that person any ordinary role as well, or make them Super Admin, and the dashboard opens for
them again.
