---
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

The website loader takes a provider from a site whose visitors sign in: `adminium.chat.identity(provider)`, where the provider fetches a short-lived signed token from the site itself, and `adminium.chat.forget()` on sign-out. The loader asks it only when the chat frame asks, one call at a time and six a minute, posts the token to the chat frame alone, and asks nothing while a form or an app of the same server is drawn on the page. The chat window says "Signed in as" the address the site proved, never asks for one, and drops a kept chat when another person, or nobody, is signed in now. Privacy and public pages shows each website's key by its fingerprint, with Add a key, Replace and Remove key, in all eight languages.
