<!-- produced from apps/docs/src/content/docs/projects/folder.md § `.env`; do not edit -->

# The project folder: `.env`

`new` writes three values:

```bash title=".env"
ADMINIUM_SECRET=…
DATABASE_URL=postgres://user:password@localhost:5432/shop
ADMINIUM_PUBLIC_API_ORIGINS=self
```

`ADMINIUM_SECRET` derives the key that encrypts every stored connection string
and API key. Keep a copy somewhere safe and never change it: without it, those
values cannot be decrypted. Each server keeps its own.

[`ADMINIUM_PUBLIC_API_ORIGINS=self`](https://docs.adminium.dev/self-hosting/env-vars/#adminium_public_api_origins) lets the
customer sides of your apps, served by this server, reach what each app opened for them. A folder
that already holds an instance doesn't get the line, and neither does a project made before 0.4.14:
add it yourself to run an app's customer side with `start`.

`dev`, `start`, `build`, `check` and `pull` all read `.env` from the project
root. A variable already set in the environment wins, and an empty value counts
as unset. `.env` is gitignored; `.env.example` is committed, so whoever clones
the repo knows which keys to fill in.
