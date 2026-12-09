# The verbs, as commands

This skill's verbs are `adminium skin` commands. With a shell, run them in the folder that holds
the skin's folder (or anywhere: the folder is an argument). `<app>` is the app's key, such as
`online-shop`; `[folder]` defaults to the current folder.

| Verb | Command |
|---|---|
| version | `npx @adminiumjs/adminium --version` |
| list | `npx @adminiumjs/adminium skin list --app <app>` (`--json` for data) |
| new | `npx @adminiumjs/adminium skin new <app> [folder]` (`--from <folder\|key\|look>` to start from a copy, `--name "<Name>"`) |
| check | `npx @adminiumjs/adminium skin check [folder]` |
| check, and repair | `npx @adminiumjs/adminium skin check [folder] --fix` |
| check, as data | `npx @adminiumjs/adminium skin check [folder] --json` |
| check, for the catalog | `npx @adminiumjs/adminium skin check [folder] --catalog` |
| preview | `npx @adminiumjs/adminium skin preview [folder]` (`--port <n>`). It does not end: run it in the background and stop it with Ctrl-C or by killing its process. It prints the address to open |
| review, drawn | `npx @adminiumjs/adminium skin preview [folder] --review` (needs Playwright: `npm i -D playwright && npx playwright install chromium`) |
| shots | `npx @adminiumjs/adminium skin preview [folder] --shots <dir>` |
| pack | `npx @adminiumjs/adminium skin pack [folder]` |
| pack, for the catalog | `npx @adminiumjs/adminium skin pack [folder] --catalog` |
| help | `npx @adminiumjs/adminium skin <command> --help` |

The commands are documented in `references/cli/skin.md`.

Always write the package name in full, `@adminiumjs/adminium`. The bare name `adminium` on npm is
somebody else's package.

Exit codes: `0` passed, `2` the check or the review found something to fix (read the `✗` lines),
`1` anything else.

In a tool without a shell, the same verbs are that tool's own actions with the same names.
