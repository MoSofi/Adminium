<!-- produced from apps/docs/src/content/docs/guides/apps/sample-data.md § While it is loaded; do not edit -->

# Sample data: While it is loaded

The app's own pages in the dashboard show **Sample data is loaded** at the top, with **Remove it**.
Only people who can manage apps see this line.

Adminium keeps a list of every record and image it added, in a table of its own in the app's
database, named after the app's key with `_sample_data` at the end (for example
`pos_sample_data`). The **Data** card lists it as "Adminium's list of sample records". It is made the
first time you add sample data, and it is left out of the app's pages and of the public API.

A help desk does not send its own mails about a sample request (we got your request, it is solved,
did we help, a follow-up was opened). Each stays on the request as **Not sent (stopped)**, and its
text begins with "Sample data (never sent)", so you see what would have gone out. To see a real one
arrive, send the desk a request from your own address. A reply you write yourself is sent, on a
sample request too, and your colleagues are told as on any other. Adminium 0.4.17.
