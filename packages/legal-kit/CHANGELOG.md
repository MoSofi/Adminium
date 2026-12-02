# @adminium/legal-kit

## 0.3.86

### Patch Changes

- a5d0aec: **A new MIT package, `@adminiumjs/legal-kit`: the EU consumer-law parts every app with a customer side shares.** Maker Shop and the Online Shop each carried their own copy of these, and the copies had already drifted. The package holds them once, in the eight languages the apps ship:
  
  - the EU model withdrawal form and the legal-guarantee words, the same as both apps carried;
  - the contract button's words per kind of contract ("Zahlungspflichtig bestellen", "Zahlungspflichtig buchen", "Angebot zahlungspflichtig annehmen", and their English "Order and pay", "Book and pay", "Accept and pay"), the two withdrawal buttons, a "no right of withdrawal" line for each exception (made to the customer's design, perishable, food, a stay, an event or a leisure booking on a set date), the request to start a service early, the information on how the contract is made, and the lines at the start of a checkout and above its button. Apps place these lines and never word them;
  - the small Markdown the legal texts are written in, read as text and never as HTML;
  - the EU switch: the parts show while the owner says yes, or while the business's country is in the EU or not set yet;
  - the withdrawal form's rules (at most 8 digits in the order number and 6 in "which items", so a receipt never quotes a phone number);
  - manifest builders for "Cancel a contract": the `withdrawals` table, its public entry (open on every customer surface, 2 a day per address, 3 an hour per visitor, 30 an hour per install), its name and address as a person's copies so a privacy request finds them, the receipt's producer (at most 50 receipts a day per install by default, which needs Adminium 0.3.86; `dailyCap: null` leaves the cap out for an older one) and its template (with no link in it), and the legal parts of an order e-mail.
  
  Every fixed line is product research, not legal advice, and waits for a legal review.

## 0.3.86-rc.0

### Patch Changes

- a5d0aec: **A new MIT package, `@adminiumjs/legal-kit`: the EU consumer-law parts every app with a customer side shares.** Maker Shop and the Online Shop each carried their own copy of these, and the copies had already drifted. The package holds them once, in the eight languages the apps ship:
  
  - the EU model withdrawal form and the legal-guarantee words, the same as both apps carried;
  - the contract button's words per kind of contract ("Zahlungspflichtig bestellen", "Zahlungspflichtig buchen", "Angebot zahlungspflichtig annehmen", and their English "Order and pay", "Book and pay", "Accept and pay"), the two withdrawal buttons, a "no right of withdrawal" line for each exception (made to the customer's design, perishable, food, a stay, an event or a leisure booking on a set date), the request to start a service early, the information on how the contract is made, and the lines at the start of a checkout and above its button. Apps place these lines and never word them;
  - the small Markdown the legal texts are written in, read as text and never as HTML;
  - the EU switch: the parts show while the owner says yes, or while the business's country is in the EU or not set yet;
  - the withdrawal form's rules (at most 8 digits in the order number and 6 in "which items", so a receipt never quotes a phone number);
  - manifest builders for "Cancel a contract": the `withdrawals` table, its public entry (open on every customer surface, 2 a day per address, 3 an hour per visitor, 30 an hour per install), its name and address as a person's copies so a privacy request finds them, the receipt's producer (at most 50 receipts a day per install by default, which needs Adminium 0.3.86; `dailyCap: null` leaves the cap out for an older one) and its template (with no link in it), and the legal parts of an order e-mail.
  
  Every fixed line is product research, not legal advice, and waits for a legal review.
