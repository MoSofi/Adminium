# The verbs, as commands

This skill's verbs are `adminium template` commands, run in the project folder (the one holding
`adminium.config.ts`). `<app>` is a site app's key; `[name]` is a template folder under
`templates/`, or a path to one. The server and the commands need sites, on unless `ADMINIUM_EXPERIMENTAL_SITES=off`.

| Verb | Command |
|---|---|
| version | `npx @adminiumjs/adminium --version` |
| list | `npx @adminiumjs/adminium template list` (`--json` for data) |
| new | `npx @adminiumjs/adminium template new <app> [folder]` (`--key`, `--name "<Name>"`, `--author "<Name>"`, `--version <x.y.z>`) |
| new, from a template | `npx @adminiumjs/adminium template new <app> --from <key\|file>` (it asks first; `--yes` only after the person said yes) |
| check | `npx @adminiumjs/adminium template check [name]` |
| check, as data | `npx @adminiumjs/adminium template check [name] --json` |
| check, for the catalog | `npx @adminiumjs/adminium template check [name] --catalog` |
| preview | `npx @adminiumjs/adminium template preview [name]` (`--port <n>`). It does not end: run it in the background and stop it with Ctrl-C or by killing its process. It prints the address to open |
| pack | `npx @adminiumjs/adminium template pack [name]` (`--out <dir>`) |
| pack, for the catalog | `npx @adminiumjs/adminium template pack [name] --catalog` |
| help | `npx @adminiumjs/adminium template <command> --help` |

The commands are documented in `references/cli/template.md`.

Always write the package name in full, `@adminiumjs/adminium`. The bare name `adminium` on npm is
somebody else's package.

Exit codes: `0` passed, `2` the check found something to fix (read the `✗` lines), `1` anything
else.

In a tool without a shell, the same verbs are that tool's own actions with the same names.
