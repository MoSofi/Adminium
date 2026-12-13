---
"@adminium/meta": patch
"@adminium/server": patch
---

**The files that come with a received mail are kept safely.** Each attachment is judged by its bytes, never its name: pictures, PDFs, office files, text, archives and short clips are kept (at most 20 a mail, each at most 20 MB and never past the install's own upload limit); an SVG, a program or anything else is refused and the reason is kept. A photo is written again without its camera notes, small logos inside a mail's own design are passed over, and when a mail's text is too long to keep whole, the whole text is kept as `message.txt`. A virus scanner can be plugged in: what it finds is not kept, and a file it could not check is never shown, only downloaded. A mail's file is nobody's until an app's row takes it. From then on it goes with that row (its bin, its erasure), and staff and the customer can open it: a checked picture is shown, and every other file, a PDF included, is downloaded as bytes to save and never opened in the browser. A file no app took goes when the mail's own 35 days are up, and at once when its sender is erased.
