<!-- produced from apps/docs/src/content/docs/reference/manifest.md § What an app keeps, and for how long — What the nightly deletion costs; do not edit -->

# Manifest spec: What an app keeps, and for how long — What the nightly deletion costs

### What the nightly deletion costs

Rows go a few at a time, with a pause after each few, so the server goes on answering. A night deletes
for an hour at most, and the next one goes on where it stopped. Of a class too large for one night,
each night says the part it found, still at most once a week. For each row the database looks up
what points at it, so the first night makes an index on each link to a table of a class where there is
none, on the tables Adminium made for the app. PostgreSQL makes it while others go on writing. SQLite
answers nobody for about a tenth of a second for each hundred thousand rows, and on a table with more
than 300,000 rows it makes none, and rows that table points at go more slowly. MySQL has these
indexes already.
