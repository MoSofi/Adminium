<!-- produced from apps/docs/src/content/docs/guides/package-words.md; do not edit -->

# A package's words

An app or an add-on keeps the words it shows in a `translations/` folder beside its manifest. Every package
writes it the same way, so a server reads every package's words the same way, and the people who run that
server can change them where they are.

How the people who run a server change those words, fill them with AI and send them back is in
[Translations on your server](https://docs.adminium.dev/guides/translations/).

A package without the folder has no words of its own, exactly as before. There is no manifest field for the
folder and no oldest Adminium for it: every server takes a package that has one.
