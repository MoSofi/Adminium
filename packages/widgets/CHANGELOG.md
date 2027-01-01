# @adminium/widgets

## 0.4.34

### Patch Changes

- Updated dependencies [cd730cf]
  - @adminium/i18n@0.4.34
  - @adminium/charts@0.4.34
  - @adminium/tokens@0.4.34
  - @adminium/ui@0.4.34

## 0.4.33

### Patch Changes

- 987e70c: A record with many related tables no longer makes the page wider than the screen: the row of tabs scrolls by itself, on a desk and on a phone, and the arrow keys bring each tab into view.
- 96ec58d: A save that is refused on a record's page says why in its window: under the field it is about, and above the button for a column the form does not show.
- Updated dependencies [81cf7c2]
- Updated dependencies [bf9f5c9]
- Updated dependencies [3ed086f]
- Updated dependencies [939b221]
- Updated dependencies [eb3811c]
  - @adminium/i18n@0.4.33
  - @adminium/charts@0.4.33
  - @adminium/tokens@0.4.33
  - @adminium/ui@0.4.33

## 0.4.32

### Patch Changes

- Updated dependencies [264a826]
- Updated dependencies [88ac3ca]
- Updated dependencies [f97aa30]
  - @adminium/i18n@0.4.32
  - @adminium/charts@0.4.32
  - @adminium/tokens@0.4.32
  - @adminium/ui@0.4.32

## 0.4.31

### Patch Changes

- Updated dependencies [fba2eb4]
  - @adminium/i18n@0.4.31
  - @adminium/charts@0.4.31
  - @adminium/tokens@0.4.31
  - @adminium/ui@0.4.31

## 0.4.30

### Patch Changes

- Updated dependencies
  - @adminium/i18n@0.4.30
  - @adminium/charts@0.4.30
  - @adminium/tokens@0.4.30
  - @adminium/ui@0.4.30

## 0.4.29

### Patch Changes

- e8ea6fb: An app can say which values a role, or a visitor's page, may give a column of a new row. Such a column that is left out is now judged as if its default had been sent: when the default is not one of the allowed values, the save is refused, and the form says at the field that a choice is needed. Until now the default was taken, although it could not have been sent. A column without a default, and a record's first state, are left out as before. A price can still be asked for before every choice is made: only the save asks for it. Forms you have published go on taking answers: one that has no question for such a column writes the default as before, and the form's page says that a question is missing.
  
  If you built a website of your own on an app's public access, check that it sends these columns. Two apps have one that a page could leave out until now, and is refused without it from this release on: Bookings, where a new booking must say its `channel` (`page` or `embed`), and Clubs & Associations, where somebody who puts their name down for a duty must send `state` (`coming`). The apps' own pages send both already.
  
  An import into a table is refused before it starts when the person's role may not give the default of a column it cannot bring in. And a new app that limits the values of a column Adminium works out itself is refused when it is installed or updated, because that limit would not be kept; apps installed already go on running.
- Updated dependencies [508db9a]
- Updated dependencies [6da7951]
- Updated dependencies [e8ea6fb]
- Updated dependencies [508db9a]
- Updated dependencies [738c1cb]
- Updated dependencies [600547c]
- Updated dependencies [6969eec]
- Updated dependencies [1272037]
- Updated dependencies [9e2cac6]
  - @adminium/i18n@0.4.29
  - @adminium/charts@0.4.29
  - @adminium/tokens@0.4.29
  - @adminium/ui@0.4.29

## 0.4.28

### Patch Changes

- @adminium/charts@0.4.28
  - @adminium/i18n@0.4.28
  - @adminium/tokens@0.4.28
  - @adminium/ui@0.4.28

## 0.4.27

### Patch Changes

- Updated dependencies [0e4d957]
  - @adminium/i18n@0.4.27
  - @adminium/charts@0.4.27
  - @adminium/tokens@0.4.27
  - @adminium/ui@0.4.27

## 0.4.26

### Patch Changes

- Updated dependencies [565c0db]
  - @adminium/i18n@0.4.26
  - @adminium/charts@0.4.26
  - @adminium/tokens@0.4.26
  - @adminium/ui@0.4.26

## 0.4.25

### Patch Changes

- 56bc53f: A column marked hidden, by its app or in the schema settings, stays off the lists Adminium makes, off lists of related rows, off a record's own page and off forms that were not designed. A page that names the column still shows it, and a form asks for it where a new row needs it. Pages that exist already change with the app's next update.
- 5c10243: An app can refuse a range of numbers in a column and say why in its own words, in every language it speaks (`validation.not`): a tax rate kept in hundredths of a percent refuses 1 to 99. A value a row already holds is not judged again, only a new or a changed one.
- Updated dependencies [dd26cc0]
- Updated dependencies [86818eb]
- Updated dependencies [25f9b2d]
  - @adminium/i18n@0.4.25
  - @adminium/charts@0.4.25
  - @adminium/tokens@0.4.25
  - @adminium/ui@0.4.25

## 0.4.24

### Patch Changes

- Updated dependencies [ab8d742]
- Updated dependencies [9b2fffd]
- Updated dependencies [748beaa]
- Updated dependencies [868d839]
- Updated dependencies [e4750bd]
- Updated dependencies [b76adf9]
  - @adminium/i18n@0.4.24
  - @adminium/charts@0.4.24
  - @adminium/tokens@0.4.24
  - @adminium/ui@0.4.24

## 0.4.23

### Patch Changes

- Updated dependencies [9d23292]
- Updated dependencies [6e05a31]
- Updated dependencies [6e05a31]
  - @adminium/i18n@0.4.23
  - @adminium/charts@0.4.23
  - @adminium/tokens@0.4.23
  - @adminium/ui@0.4.23

## 0.4.22

### Patch Changes

- 82d2e2a: The delete window names the tables a row is linked from as people know them ("Order lines", not a technical name), and "0 rows" is no longer cut off. A line in a form, such as a line of a purchase order, now asks for the item by its name instead of its number.
- Updated dependencies [5548c28]
- Updated dependencies [f9b48ac]
- Updated dependencies [631f7a3]
- Updated dependencies [82d2e2a]
- Updated dependencies [cd5ea96]
- Updated dependencies [abb4469]
- Updated dependencies [ab2d04c]
- Updated dependencies [6ef548c]
- Updated dependencies [771432e]
  - @adminium/i18n@0.4.22
  - @adminium/ui@0.4.22
  - @adminium/charts@0.4.22
  - @adminium/tokens@0.4.22

## 0.4.21

### Patch Changes

- Updated dependencies [8d2847f]
  - @adminium/i18n@0.4.21
  - @adminium/charts@0.4.21
  - @adminium/tokens@0.4.21
  - @adminium/ui@0.4.21

## 0.4.20

### Patch Changes

- Updated dependencies [1a94fee]
- Updated dependencies [1c14869]
  - @adminium/i18n@0.4.20
  - @adminium/charts@0.4.20
  - @adminium/tokens@0.4.20
  - @adminium/ui@0.4.20

## 0.4.19

### Patch Changes

- Updated dependencies [63599a9]
- Updated dependencies [643f04e]
- Updated dependencies [07a51da]
- Updated dependencies [89b5439]
  - @adminium/i18n@0.4.19
  - @adminium/charts@0.4.19
  - @adminium/tokens@0.4.19
  - @adminium/ui@0.4.19

## 0.4.18

### Patch Changes

- Updated dependencies [7c6949b]
- Updated dependencies [fa3cc1d]
  - @adminium/i18n@0.4.18
  - @adminium/charts@0.4.18
  - @adminium/tokens@0.4.18
  - @adminium/ui@0.4.18

## 0.4.17

### Patch Changes

- Updated dependencies [02adc4a]
- Updated dependencies [c4d2504]
- Updated dependencies [59693a9]
- Updated dependencies [f69c3df]
- Updated dependencies [305c220]
- Updated dependencies [286ba04]
- Updated dependencies [7e850dd]
- Updated dependencies [f69c3df]
- Updated dependencies [6cd6ea5]
- Updated dependencies [881d2d4]
- Updated dependencies [6235301]
- Updated dependencies [3ca9eca]
- Updated dependencies [989c9bd]
- Updated dependencies [f29d858]
- Updated dependencies [e6ab66a]
- Updated dependencies [0185d22]
- Updated dependencies [286a9d0]
- Updated dependencies [16e00b4]
- Updated dependencies [1b4ce13]
- Updated dependencies [4afeda0]
  - @adminium/i18n@0.4.17
  - @adminium/ui@0.4.17
  - @adminium/charts@0.4.17
  - @adminium/tokens@0.4.17

## 0.4.16

### Patch Changes

- Updated dependencies [7908ebf]
- Updated dependencies [ee53f2b]
- Updated dependencies [a3a0f62]
- Updated dependencies [6ee9b46]
  - @adminium/i18n@0.4.16
  - @adminium/charts@0.4.16
  - @adminium/tokens@0.4.16
  - @adminium/ui@0.4.16

## 0.4.15

### Patch Changes

- Updated dependencies [3094b5d]
- Updated dependencies [584a225]
- Updated dependencies [d5f413e]
- Updated dependencies [a8c8c93]
  - @adminium/i18n@0.4.15
  - @adminium/charts@0.4.15
  - @adminium/tokens@0.4.15
  - @adminium/ui@0.4.15

## 0.4.14

### Patch Changes

- Updated dependencies [214dc78]
- Updated dependencies [2a15d60]
- Updated dependencies [5995d84]
- Updated dependencies [2d9b6ee]
- Updated dependencies [6886ef4]
- Updated dependencies [60fd337]
- Updated dependencies [ba2ca2e]
- Updated dependencies [3261d01]
- Updated dependencies [f204fa9]
- Updated dependencies [2f65237]
- Updated dependencies [68613ae]
- Updated dependencies [e83f7d9]
- Updated dependencies [3d6e094]
- Updated dependencies [ae8fc77]
- Updated dependencies [3cc3339]
- Updated dependencies [6ab16f0]
- Updated dependencies [a66cf6a]
- Updated dependencies [59c8013]
  - @adminium/i18n@0.4.14
  - @adminium/charts@0.4.14
  - @adminium/tokens@0.4.14
  - @adminium/ui@0.4.14

## 0.4.13

### Patch Changes

- 0cee976: Editing a record saves only the lists its form shows, and in them only what was changed. It used to send back every row that points at the record: a product with orders could not be saved ("These rows are saved one at a time."), and a changed price did not reach the product's variants.
- @adminium/charts@0.4.13
  - @adminium/i18n@0.4.13
  - @adminium/tokens@0.4.13
  - @adminium/ui@0.4.13

## 0.4.12

### Patch Changes

- Updated dependencies [a2da0a5]
  - @adminium/i18n@0.4.12
  - @adminium/charts@0.4.12
  - @adminium/tokens@0.4.12
  - @adminium/ui@0.4.12

## 0.4.11

### Patch Changes

- 5261b55: A column that holds a member of staff is filled by picking the person by name, and lists show the name instead of an id. When somebody cannot be listed on records because they have not set up the second factor their role asks for, a person who manages people is told so; anybody else is told what is needed in general.
- Updated dependencies [def9c72]
- Updated dependencies [0e77324]
- Updated dependencies [5261b55]
  - @adminium/i18n@0.4.11
  - @adminium/charts@0.4.11
  - @adminium/tokens@0.4.11
  - @adminium/ui@0.4.11

## 0.4.10

### Patch Changes

- Updated dependencies [0fcf556]
  - @adminium/i18n@0.4.10
  - @adminium/charts@0.4.10
  - @adminium/tokens@0.4.10
  - @adminium/ui@0.4.10

## 0.4.9

### Patch Changes

- Updated dependencies [2755ba7]
- Updated dependencies [bf77b11]
- Updated dependencies [eb1cb89]
- Updated dependencies [ec72d86]
- Updated dependencies [31bf439]
- Updated dependencies [d544a98]
- Updated dependencies [e0f7ed1]
- Updated dependencies [442eb59]
  - @adminium/i18n@0.4.9
  - @adminium/charts@0.4.9
  - @adminium/tokens@0.4.9
  - @adminium/ui@0.4.9

## 0.4.8

### Patch Changes

- Updated dependencies [939ed25]
- Updated dependencies [a17a1b6]
  - @adminium/i18n@0.4.8
  - @adminium/charts@0.4.8
  - @adminium/tokens@0.4.8
  - @adminium/ui@0.4.8

## 0.4.7

### Patch Changes

- Updated dependencies [0a81909]
- Updated dependencies [6bb14f4]
- Updated dependencies [a1e0be0]
  - @adminium/i18n@0.4.7
  - @adminium/charts@0.4.7
  - @adminium/tokens@0.4.7
  - @adminium/ui@0.4.7

## 0.4.6

### Patch Changes

- @adminium/charts@0.4.6
  - @adminium/i18n@0.4.6
  - @adminium/tokens@0.4.6
  - @adminium/ui@0.4.6

## 0.4.5

### Patch Changes

- Updated dependencies [8e42ddb]
- Updated dependencies [f22aabe]
- Updated dependencies [6def1ba]
- Updated dependencies [fd887d4]
- Updated dependencies [15597f1]
- Updated dependencies [586e44b]
  - @adminium/i18n@0.4.5
  - @adminium/charts@0.4.5
  - @adminium/tokens@0.4.5
  - @adminium/ui@0.4.5

## 0.4.4

### Patch Changes

- @adminium/charts@0.4.4
  - @adminium/i18n@0.4.4
  - @adminium/tokens@0.4.4
  - @adminium/ui@0.4.4

## 0.4.3

### Patch Changes

- @adminium/charts@0.4.3
  - @adminium/i18n@0.4.3
  - @adminium/tokens@0.4.3
  - @adminium/ui@0.4.3

## 0.4.2

### Patch Changes

- @adminium/charts@0.4.2
  - @adminium/i18n@0.4.2
  - @adminium/tokens@0.4.2
  - @adminium/ui@0.4.2

## 0.4.1

### Patch Changes

- @adminium/charts@0.4.1
  - @adminium/i18n@0.4.1
  - @adminium/tokens@0.4.1
  - @adminium/ui@0.4.1

## 0.4.0

### Patch Changes

- d1995f3: **A support desk's queue, clocks and figures.** The desk keeps each round of a ticket's first-reply, next-reply and resolution clocks, and stamps on the ticket when its live rounds reach at risk, missed and due. A clock is at risk in the last quarter of its target, and a data-protection request in the last seven days of its month. A stopped round keeps its result for good. When someone edits the desk's hours, closed days or targets, running clocks follow the edit from that moment, and the time already counted stays as it was. The queue (`GET /api/v1/desk/:connectionId/:table/queue`) bands and orders the open tickets a person reaches by the server's own time, with each view's count. It leaves out merged tickets, and keeps tickets still waiting for a guest to confirm their address under "Waiting to confirm" only. Reports (`GET /api/v1/desk/:connectionId/:table/reports`) need the desk's reports right. They count only the tickets the reader reaches, and split by team only where a team has three active people. When a desk has fewer than three people, Reports say that its figures describe individuals. They list each person's open tickets, in name order, only while the desk's per-person switch is on. A new card binding, `desk-figures`, gives the Support Overview the same figures from the same function: its tiles, eight weeks of created and solved tickets, topics, and what needs the desk. It shows the whole desk or nothing. An app can name more person columns for its desk (`desk.workload`), and the desk names a ticket's own: its assignee, and who wrote each reply, note or history line. Boards, figure alerts, board emails and Milo refuse to group, filter or count by a person column while the per-person switch is off, and the card says so in the reader's language. A desk also names its ratings table (`tables.ratings`). The check now holds a clock's and a rating's fixed words. A ticket's delete is refused before anyone is asked to confirm it.
- a96b0ce: Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".
  
  An rc version now orders below its release, so a floor of `0.4.0-rc.5` refuses `0.4.0-rc.4`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.
- Updated dependencies [551fc9a]
- Updated dependencies [99f54cd]
- Updated dependencies [09d540e]
- Updated dependencies [73462c3]
- Updated dependencies [d1995f3]
- Updated dependencies [cdca476]
- Updated dependencies [b206952]
- Updated dependencies [cdfc685]
- Updated dependencies [465156f]
- Updated dependencies [069c2ba]
- Updated dependencies [266562a]
- Updated dependencies [aa95bac]
- Updated dependencies [3cce754]
- Updated dependencies [1e54dc0]
- Updated dependencies [6c060a1]
- Updated dependencies [ba389df]
  - @adminium/i18n@0.4.0
  - @adminium/charts@0.4.0
  - @adminium/tokens@0.4.0
  - @adminium/ui@0.4.0

## 0.4.0-rc.20

### Patch Changes

- Updated dependencies [b206952]
  - @adminium/i18n@0.4.0-rc.20
  - @adminium/charts@0.4.0-rc.20
  - @adminium/tokens@0.4.0-rc.20
  - @adminium/ui@0.4.0-rc.20

## 0.4.0-rc.19

### Patch Changes

- @adminium/charts@0.4.0-rc.19
  - @adminium/i18n@0.4.0-rc.19
  - @adminium/tokens@0.4.0-rc.19
  - @adminium/ui@0.4.0-rc.19

## 0.4.0-rc.18

### Patch Changes

- @adminium/charts@0.4.0-rc.18
  - @adminium/i18n@0.4.0-rc.18
  - @adminium/tokens@0.4.0-rc.18
  - @adminium/ui@0.4.0-rc.18

## 0.4.0-rc.17

### Patch Changes

- @adminium/charts@0.4.0-rc.17
  - @adminium/i18n@0.4.0-rc.17
  - @adminium/tokens@0.4.0-rc.17
  - @adminium/ui@0.4.0-rc.17

## 0.4.0-rc.16

### Patch Changes

- @adminium/charts@0.4.0-rc.16
  - @adminium/i18n@0.4.0-rc.16
  - @adminium/tokens@0.4.0-rc.16
  - @adminium/ui@0.4.0-rc.16

## 0.4.0-rc.15

### Patch Changes

- @adminium/charts@0.4.0-rc.15
  - @adminium/i18n@0.4.0-rc.15
  - @adminium/tokens@0.4.0-rc.15
  - @adminium/ui@0.4.0-rc.15

## 0.4.0-rc.14

### Patch Changes

- @adminium/charts@0.4.0-rc.14
  - @adminium/i18n@0.4.0-rc.14
  - @adminium/tokens@0.4.0-rc.14
  - @adminium/ui@0.4.0-rc.14

## 0.4.0-rc.13

### Patch Changes

- Updated dependencies [1e54dc0]
  - @adminium/i18n@0.4.0-rc.13
  - @adminium/charts@0.4.0-rc.13
  - @adminium/tokens@0.4.0-rc.13
  - @adminium/ui@0.4.0-rc.13

## 0.4.0-rc.12

### Patch Changes

- @adminium/charts@0.4.0-rc.12
  - @adminium/i18n@0.4.0-rc.12
  - @adminium/tokens@0.4.0-rc.12
  - @adminium/ui@0.4.0-rc.12

## 0.4.0-rc.11

### Patch Changes

- @adminium/charts@0.4.0-rc.11
  - @adminium/i18n@0.4.0-rc.11
  - @adminium/tokens@0.4.0-rc.11
  - @adminium/ui@0.4.0-rc.11

## 0.4.0-rc.10

### Patch Changes

- @adminium/charts@0.4.0-rc.10
  - @adminium/i18n@0.4.0-rc.10
  - @adminium/tokens@0.4.0-rc.10
  - @adminium/ui@0.4.0-rc.10

## 0.4.0-rc.9

### Patch Changes

- @adminium/charts@0.4.0-rc.9
  - @adminium/i18n@0.4.0-rc.9
  - @adminium/tokens@0.4.0-rc.9
  - @adminium/ui@0.4.0-rc.9

## 0.4.0-rc.8

### Patch Changes

- @adminium/charts@0.4.0-rc.8
  - @adminium/i18n@0.4.0-rc.8
  - @adminium/tokens@0.4.0-rc.8
  - @adminium/ui@0.4.0-rc.8

## 0.4.0-rc.7

### Patch Changes

- @adminium/charts@0.4.0-rc.7
  - @adminium/i18n@0.4.0-rc.7
  - @adminium/tokens@0.4.0-rc.7
  - @adminium/ui@0.4.0-rc.7

## 0.4.0-rc.6

### Patch Changes

- @adminium/charts@0.4.0-rc.6
  - @adminium/i18n@0.4.0-rc.6
  - @adminium/tokens@0.4.0-rc.6
  - @adminium/ui@0.4.0-rc.6

## 0.4.0-rc.5

### Patch Changes

- a96b0ce: Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".
  
  An rc version now orders below its release, so a floor of `0.4.0-rc.5` refuses `0.4.0-rc.4`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.
- @adminium/charts@0.4.0-rc.5
  - @adminium/i18n@0.4.0-rc.5
  - @adminium/tokens@0.4.0-rc.5
  - @adminium/ui@0.4.0-rc.5

## 0.4.0-rc.4

### Patch Changes

- Updated dependencies [551fc9a]
- Updated dependencies [99f54cd]
- Updated dependencies [09d540e]
- Updated dependencies [73462c3]
- Updated dependencies [cdca476]
- Updated dependencies [aa95bac]
- Updated dependencies [3cce754]
- Updated dependencies [ba389df]
  - @adminium/i18n@0.4.0-rc.4
  - @adminium/charts@0.4.0-rc.4
  - @adminium/tokens@0.4.0-rc.4
  - @adminium/ui@0.4.0-rc.4

## 0.4.0-rc.3

### Patch Changes

- d1995f3: **A support desk's queue, clocks and figures.** The desk keeps each round of a ticket's first-reply, next-reply and resolution clocks, and stamps on the ticket when its live rounds reach at risk, missed and due. A clock is at risk in the last quarter of its target, and a data-protection request in the last seven days of its month. A stopped round keeps its result for good. When someone edits the desk's hours, closed days or targets, running clocks follow the edit from that moment, and the time already counted stays as it was. The queue (`GET /api/v1/desk/:connectionId/:table/queue`) bands and orders the open tickets a person reaches by the server's own time, with each view's count. It leaves out merged tickets, and keeps tickets still waiting for a guest to confirm their address under "Waiting to confirm" only. Reports (`GET /api/v1/desk/:connectionId/:table/reports`) need the desk's reports right. They count only the tickets the reader reaches, and split by team only where a team has three active people. When a desk has fewer than three people, Reports say that its figures describe individuals. They list each person's open tickets, in name order, only while the desk's per-person switch is on. A new card binding, `desk-figures`, gives the Support Overview the same figures from the same function: its tiles, eight weeks of created and solved tickets, topics, and what needs the desk. It shows the whole desk or nothing. An app can name more person columns for its desk (`desk.workload`), and the desk names a ticket's own: its assignee, and who wrote each reply, note or history line. Boards, figure alerts, board emails and Milo refuse to group, filter or count by a person column while the per-person switch is off, and the card says so in the reader's language. A desk also names its ratings table (`tables.ratings`). The check now holds a clock's and a rating's fixed words. A ticket's delete is refused before anyone is asked to confirm it.
- Updated dependencies [d1995f3]
- Updated dependencies [cdfc685]
- Updated dependencies [465156f]
- Updated dependencies [069c2ba]
- Updated dependencies [266562a]
- Updated dependencies [6c060a1]
  - @adminium/i18n@0.4.0-rc.3
  - @adminium/charts@0.4.0-rc.3
  - @adminium/tokens@0.4.0-rc.3
  - @adminium/ui@0.4.0-rc.3

## 0.4.0-rc.2

### Patch Changes

- @adminium/charts@0.4.0-rc.2
  - @adminium/i18n@0.4.0-rc.2
  - @adminium/tokens@0.4.0-rc.2
  - @adminium/ui@0.4.0-rc.2

## 0.4.0-rc.1

### Patch Changes

- @adminium/charts@0.4.0-rc.1
  - @adminium/i18n@0.4.0-rc.1
  - @adminium/tokens@0.4.0-rc.1
  - @adminium/ui@0.4.0-rc.1

## 0.4.0-rc.0

### Patch Changes

- @adminium/charts@0.4.0-rc.0
  - @adminium/i18n@0.4.0-rc.0
  - @adminium/tokens@0.4.0-rc.0
  - @adminium/ui@0.4.0-rc.0

## 0.3.99

### Patch Changes

- @adminium/charts@0.3.99
  - @adminium/i18n@0.3.99
  - @adminium/tokens@0.3.99
  - @adminium/ui@0.3.99

## 0.3.98

### Patch Changes

- @adminium/charts@0.3.98
  - @adminium/i18n@0.3.98
  - @adminium/tokens@0.3.98
  - @adminium/ui@0.3.98

## 0.3.97

### Patch Changes

- @adminium/charts@0.3.97
  - @adminium/i18n@0.3.97
  - @adminium/tokens@0.3.97
  - @adminium/ui@0.3.97

## 0.3.96

### Patch Changes

- Updated dependencies [2ba2300]
  - @adminium/i18n@0.3.96
  - @adminium/charts@0.3.96
  - @adminium/tokens@0.3.96
  - @adminium/ui@0.3.96

## 0.3.95

### Patch Changes

- Updated dependencies [169a527]
  - @adminium/i18n@0.3.95
  - @adminium/charts@0.3.95
  - @adminium/tokens@0.3.95
  - @adminium/ui@0.3.95

## 0.3.94

### Patch Changes

- @adminium/charts@0.3.94
  - @adminium/i18n@0.3.94
  - @adminium/tokens@0.3.94
  - @adminium/ui@0.3.94

## 0.3.93

### Patch Changes

- Updated dependencies [2d5a0dc]
- Updated dependencies [7b82525]
- Updated dependencies [4520bd8]
  - @adminium/i18n@0.3.93
  - @adminium/charts@0.3.93
  - @adminium/tokens@0.3.93
  - @adminium/ui@0.3.93

## 0.3.93-rc.1

### Patch Changes

- Updated dependencies [2d5a0dc]
- Updated dependencies [7b82525]
  - @adminium/i18n@0.3.93-rc.1
  - @adminium/charts@0.3.93-rc.1
  - @adminium/tokens@0.3.93-rc.1
  - @adminium/ui@0.3.93-rc.1

## 0.3.93-rc.0

### Patch Changes

- Updated dependencies [4520bd8]
  - @adminium/i18n@0.3.93-rc.0
  - @adminium/charts@0.3.93-rc.0
  - @adminium/tokens@0.3.93-rc.0
  - @adminium/ui@0.3.93-rc.0

## 0.3.92

### Patch Changes

- @adminium/charts@0.3.92
  - @adminium/i18n@0.3.92
  - @adminium/tokens@0.3.92
  - @adminium/ui@0.3.92

## 0.3.91

### Patch Changes

- @adminium/charts@0.3.91
  - @adminium/i18n@0.3.91
  - @adminium/tokens@0.3.91
  - @adminium/ui@0.3.91

## 0.3.90

### Patch Changes

- Updated dependencies [d5d8675]
  - @adminium/i18n@0.3.90
  - @adminium/charts@0.3.90
  - @adminium/tokens@0.3.90
  - @adminium/ui@0.3.90

## 0.3.89

### Patch Changes

- @adminium/charts@0.3.89
  - @adminium/i18n@0.3.89
  - @adminium/tokens@0.3.89
  - @adminium/ui@0.3.89

## 0.3.88

### Patch Changes

- @adminium/charts@0.3.88
  - @adminium/i18n@0.3.88
  - @adminium/tokens@0.3.88
  - @adminium/ui@0.3.88

## 0.3.87

### Patch Changes

- Updated dependencies [65f3972]
  - @adminium/i18n@0.3.87
  - @adminium/charts@0.3.87
  - @adminium/tokens@0.3.87
  - @adminium/ui@0.3.87

## 0.3.86

### Patch Changes

- Updated dependencies [772990b]
  - @adminium/i18n@0.3.86
  - @adminium/charts@0.3.86
  - @adminium/tokens@0.3.86
  - @adminium/ui@0.3.86

## 0.3.86-rc.0

### Patch Changes

- Updated dependencies [772990b]
  - @adminium/i18n@0.3.86-rc.0
  - @adminium/charts@0.3.86-rc.0
  - @adminium/tokens@0.3.86-rc.0
  - @adminium/ui@0.3.86-rc.0

## 0.3.85

### Patch Changes

- @adminium/charts@0.3.85
  - @adminium/i18n@0.3.85
  - @adminium/tokens@0.3.85
  - @adminium/ui@0.3.85

## 0.3.84

### Patch Changes

- @adminium/charts@0.3.84
  - @adminium/i18n@0.3.84
  - @adminium/tokens@0.3.84
  - @adminium/ui@0.3.84

## 0.3.83

### Patch Changes

- Updated dependencies [59601f8]
- Updated dependencies [fda3413]
- Updated dependencies [1994601]
- Updated dependencies [3a89173]
- Updated dependencies [6f611ad]
  - @adminium/i18n@0.3.83
  - @adminium/charts@0.3.83
  - @adminium/tokens@0.3.83
  - @adminium/ui@0.3.83

## 0.3.82

### Patch Changes

- Updated dependencies [a9a1a05]
- Updated dependencies [e006d3c]
  - @adminium/i18n@0.3.82
  - @adminium/charts@0.3.82
  - @adminium/tokens@0.3.82
  - @adminium/ui@0.3.82

## 0.3.81

### Patch Changes

- 012fd52: **HR's absence-by-team report, behind the app's own switch.** The leave word can name a yes-or-no setting (`absenceByTeam`): while it is on, HR can read the days taken by each team over a period of up to a year. While it is off, or when no setting is named, the report is refused, and the Overview's figure by team says "Switched off" instead of a number. A manifest that names the setting needs Adminium 0.3.81 or later.
- Updated dependencies [012fd52]
- Updated dependencies [012fd52]
- Updated dependencies [012fd52]
- Updated dependencies [012fd52]
  - @adminium/i18n@0.3.81
  - @adminium/charts@0.3.81
  - @adminium/tokens@0.3.81
  - @adminium/ui@0.3.81

## 0.3.80

### Patch Changes

- 4ee909a: **Three smaller changes.** Installs that set `retention.documentsDays` will see issued documents older than that period lose their stored file in the nightly sweep; the document's row and number stay, a held person's documents keep their file, and the default keeps everything. A refused undo, of a record or of an assistant run, no longer uses up its token: the owner and permission are checked first. And thirteen chart widgets keep their labels and figures on the card in right-to-left languages.
- 4ee909a: **What a staff app like People needs, in the engine.** An app can now declare a leave table (`table.leave`) and get one door for it: requests, two-step decisions, covers, changes, cancelling, coming back early, sickness reported a day at a time, past days recorded, and a manager's queue, team and away answers, each reader seeing only what their part in a request allows. Balances are dated lots worked out by one pure core shared with the app's demo, with presets for England and Wales, Germany and the US that state what they don't model, and HR's period runs (year close with proved notices, recounts, changes of terms, a leaver's statement, a company closure, opening balances), each previewed, applied a person at a time and undone newest first.
  
  Staff accounts can follow an app's people (`staffAccounts`): HR invites, suspends and ends access on a set day; a role can follow the data (`followsFrom`), a Starter becomes an Employee on their first day, and people can be brought in from a file (`personImport`). A table can be named-access only (`access`) and read-logged (`readLog`); record classes (`recordClasses`) keep and sweep records by their own rules, with holds; Record keeping in the console shows what's kept, held and who opened what; an accountant's leave report has its own grant and logs every download; and a staff person can be found, exported and erased by their account.
  
  New opt-in words, each with no effect until a manifest uses it: `stamp.follows`, `fromTemplate`, `expiryNotice`, `clearsWithLink`, `notLoop`, `identity`, and the `leave-figures` widget binding.
- c5354f8: The Settings template (`page-settings`) can be bound to a table, and then draws that table as one record: its row's form, with Save, and no list, search, New or Delete. It is meant for an app's one-row settings table. The form is the one a records page edits the row with (its sections, controls, files and pictures, and saves of changed fields only). With no row yet the form makes the first one; with more than one it edits the first and says the others are not read. A reader who may not change it sees the values. An app names it in its manifest as `"template": "page-settings"` with `bindings`, and Studio composes it from a table as it composes a records page. With no table, the template is the notification settings, as before.
- Updated dependencies [305a3e5]
- Updated dependencies [dcc5717]
- Updated dependencies [4ee909a]
- Updated dependencies [c5354f8]
  - @adminium/i18n@0.3.80
  - @adminium/charts@0.3.80
  - @adminium/tokens@0.3.80
  - @adminium/ui@0.3.80

## 0.3.79

### Patch Changes

- Updated dependencies [56ece22]
- Updated dependencies [befd12d]
- Updated dependencies [60a447f]
- Updated dependencies [0f7049b]
  - @adminium/i18n@0.3.79
  - @adminium/ui@0.3.79
  - @adminium/charts@0.3.79
  - @adminium/tokens@0.3.79

## 0.3.78

### Patch Changes

- @adminium/charts@0.3.78
  - @adminium/i18n@0.3.78
  - @adminium/tokens@0.3.78
  - @adminium/ui@0.3.78

## 0.3.77

### Patch Changes

- @adminium/charts@0.3.77
  - @adminium/i18n@0.3.77
  - @adminium/tokens@0.3.77
  - @adminium/ui@0.3.77

## 0.3.76

### Patch Changes

- Updated dependencies [3298b15]
  - @adminium/i18n@0.3.76
  - @adminium/charts@0.3.76
  - @adminium/tokens@0.3.76
  - @adminium/ui@0.3.76

## 0.3.75

### Patch Changes

- @adminium/charts@0.3.75
  - @adminium/i18n@0.3.75
  - @adminium/tokens@0.3.75
  - @adminium/ui@0.3.75

## 0.3.74

### Patch Changes

- @adminium/charts@0.3.74
  - @adminium/i18n@0.3.74
  - @adminium/tokens@0.3.74
  - @adminium/ui@0.3.74

## 0.3.73

### Patch Changes

- @adminium/charts@0.3.73
  - @adminium/i18n@0.3.73
  - @adminium/tokens@0.3.73
  - @adminium/ui@0.3.73

## 0.3.72

### Patch Changes

- @adminium/charts@0.3.72
  - @adminium/i18n@0.3.72
  - @adminium/tokens@0.3.72
  - @adminium/ui@0.3.72

## 0.3.71

### Patch Changes

- f76920f: A booking rule can now keep a buffer after each visit, block the times a person is away (time off, or a calendar table only Adminium writes), share "anyone" evenly and flag who it picked, cap a person's hours by the studio's, and hold only guests to the booking window. A strip of days reads its days once, and names the window's last day. Hours a booking rule reads must be a time of day. A guest may not change who they see inside the cancellation window. A dashboard can ask how booked each person is (`booking-occupancy`).
- c053149: A booking rule can sync each person's calendar (`booking.sync`): bookings go out to their own calendar and their busy times block new ones, by push or a regular read. A new `calendar-provider` contract, a built-in demo calendar and a conformance kit carry it. The desk reads a person's calendar state, busy times and clashes, and can keep a clash. A dashboard card can read a table of an add-on the app names, and count calendar connections (`calendar-connections`).
- Updated dependencies [1c983d2]
- Updated dependencies [ad4c4fc]
- Updated dependencies [f90538f]
- Updated dependencies [ad4c4fc]
  - @adminium/i18n@0.3.71
  - @adminium/ui@0.3.71
  - @adminium/charts@0.3.71
  - @adminium/tokens@0.3.71

## 0.3.70

### Patch Changes

- @adminium/charts@0.3.70
  - @adminium/i18n@0.3.70
  - @adminium/tokens@0.3.70
  - @adminium/ui@0.3.70

## 0.3.69

### Patch Changes

- @adminium/charts@0.3.69
  - @adminium/i18n@0.3.69
  - @adminium/tokens@0.3.69
  - @adminium/ui@0.3.69

## 0.3.68

### Patch Changes

- @adminium/charts@0.3.68
  - @adminium/i18n@0.3.68
  - @adminium/tokens@0.3.68
  - @adminium/ui@0.3.68

## 0.3.67

### Patch Changes

- @adminium/charts@0.3.67
  - @adminium/i18n@0.3.67
  - @adminium/tokens@0.3.67
  - @adminium/ui@0.3.67

## 0.3.66

### Patch Changes

- 949f8a1: A company's own page can now show an add-on's action beside Edit. On a table an app declares as companies, an add-on that fills in companies' details (and whose code Adminium loaded) adds its button, in its own words, to the record page; it opens a side sheet with the add-on's screen for that company, full width on a phone. Only someone who may change companies sees the button. Each field a source filled now says where it came from under its value ("From Companies House · 28 Jul"), for anyone who can read the record, until somebody changes that field: then its note goes and the others stay. When a fill is refused because somebody changed a field after the details were looked up, the refusal now names who changed it.
- 8607fc5: A web address column in a table shows a link only to a web address (`https://`, `http://`), a page of this site, an e-mail address (`mailto:`) or a phone number (`tel:`). A bare address such as `www.example.com` links to it over `https://`. A value such as `javascript:` or `data:` is shown as plain text and never becomes something to click.
- Updated dependencies [889261b]
- Updated dependencies [ddd91f1]
  - @adminium/i18n@0.3.66
  - @adminium/charts@0.3.66
  - @adminium/tokens@0.3.66
  - @adminium/ui@0.3.66

## 0.3.65

### Patch Changes

- Updated dependencies [001701e]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
- Updated dependencies [79a1724]
  - @adminium/ui@0.3.65
  - @adminium/i18n@0.3.65
  - @adminium/charts@0.3.65
  - @adminium/tokens@0.3.65

## 0.3.64

### Patch Changes

- @adminium/charts@0.3.64
  - @adminium/i18n@0.3.64
  - @adminium/tokens@0.3.64
  - @adminium/ui@0.3.64

## 0.3.63

### Patch Changes

- @adminium/charts@0.3.63
  - @adminium/i18n@0.3.63
  - @adminium/tokens@0.3.63
  - @adminium/ui@0.3.63

## 0.3.62

### Patch Changes

- Updated dependencies [6faba3d]
  - @adminium/i18n@0.3.62
  - @adminium/charts@0.3.62
  - @adminium/tokens@0.3.62
  - @adminium/ui@0.3.62

## 0.3.61

### Patch Changes

- @adminium/charts@0.3.61
  - @adminium/i18n@0.3.61
  - @adminium/tokens@0.3.61
  - @adminium/ui@0.3.61

## 0.3.60

### Patch Changes

- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
- Updated dependencies [8a64589]
  - @adminium/i18n@0.3.60
  - @adminium/charts@0.3.60
  - @adminium/tokens@0.3.60
  - @adminium/ui@0.3.60

## 0.3.59

### Patch Changes

- @adminium/charts@0.3.59
  - @adminium/i18n@0.3.59
  - @adminium/tokens@0.3.59
  - @adminium/ui@0.3.59

## 0.3.58

### Patch Changes

- Updated dependencies [9d8ac4c]
  - @adminium/i18n@0.3.58
  - @adminium/ui@0.3.58
  - @adminium/charts@0.3.58
  - @adminium/tokens@0.3.58

## 0.3.57

### Patch Changes

- 109aa85: A trial installation now says so on every page. Two strips sit under the top bar, and above the sign-in and setup screens: "This is a test environment. Please don’t put real customer data in." (the whole sentence on every width, wrapping on a phone) and "N days left · Export everything", with "Upgrade" when the operator set `ADMINIUM_TRIAL_UPGRADE_URL`. Neither can be closed. Upgrade opens the operator's page in the same tab, and also sits in the user menu (in one group with "Put this online…", after the Studio group) and on the Export everything page. Once `ADMINIUM_TRIAL_ENDS_AT` has passed, one strip says "This trial has ended." with Export everything and Upgrade, page titles carry a "Read-only" chip, and the create, edit, delete and save buttons of data pages stay reachable but off, with "Read-only: this trial has ended" in their tooltip. The server then refuses every write with 403 `OFF_BY_OPERATOR` except signing in and out, a forgotten password, the first-run setup, the exports and the reads a page sends as a POST; it answers 404 at every public page, the same bare "This page is unavailable." page the operator's hide switch shows (forms, the mail door, pay pages, the public API and its docs, customer sides and the domains mapped to them); and it queues no user mail, while password resets, invitations and sign-in codes still go out. An app's queued emails wait in its outbox. Nothing changes outside trial mode or before the end date.
- b537492: The trial's read-only states now reach every write a page draws. Once a trial has ended, a board's "+" and "New card", its composer and card moves, a calendar's "New event", "Add event" and a click on an empty day, a record page's related "New row" and its attachments' upload and Delete, a project's own actions and an app's row buttons, and a list's bulk actions (Delete included) stay reachable but off, with the reason in their tooltip. A database held by the size cap locks only its creates and edits the same way, and keeps its deletes open; the page's create and edit capabilities no longer fold the hold in, so its buttons show, locked, instead of disappearing. A refusal the operator's switches cause (`OFF_BY_OPERATOR`) and the installation's connection-test limit are said in the person's language on every screen, not in the server's English. A Supabase hand-off the instance refused now says "Supabase connection expired." with "Connect Supabase again", and Figma in a trial says the operator switched it off rather than that network features are off.
- Updated dependencies [f569085]
- Updated dependencies [ccb2441]
- Updated dependencies [33a8289]
- Updated dependencies [929ccf6]
- Updated dependencies [2039698]
- Updated dependencies [e097143]
- Updated dependencies [4664070]
- Updated dependencies [33a8289]
- Updated dependencies [109aa85]
- Updated dependencies [899792d]
- Updated dependencies [b537492]
- Updated dependencies [cad4343]
- Updated dependencies [c97cb7c]
- Updated dependencies [872c447]
- Updated dependencies [44432a0]
- Updated dependencies [c2f8dea]
- Updated dependencies [c49a848]
  - @adminium/i18n@0.3.57
  - @adminium/ui@0.3.57
  - @adminium/charts@0.3.57
  - @adminium/tokens@0.3.57

## 0.3.56

### Patch Changes

- @adminium/charts@0.3.56
  - @adminium/i18n@0.3.56
  - @adminium/tokens@0.3.56
  - @adminium/ui@0.3.56

## 0.3.55

### Patch Changes

- @adminium/charts@0.3.55
  - @adminium/i18n@0.3.55
  - @adminium/tokens@0.3.55
  - @adminium/ui@0.3.55

## 0.3.54

### Patch Changes

- 69a7a8a: A reference picker no longer sends the search you were still typing after its form has closed: closing the form drops a search that was waiting for you to pause.
- @adminium/charts@0.3.54
  - @adminium/i18n@0.3.54
  - @adminium/tokens@0.3.54
  - @adminium/ui@0.3.54

## 0.3.53

### Patch Changes

- 41901c3: An edit form shows a link by its name ("BR-2291"), as a new row's does, instead of its number, and a list's or a record's link chip names the row the way the form's picker does, following the key field its table declares today. A record whose title is a choice shows the choice's word ("The lettering"). A field an app's form marks required is asked for on a new row before anything is sent, with "This field is required." under it. A form's picker can be narrowed by another field of the same form (`reference.scope`, from 0.3.53: an order line among the chosen order's lines).
- 8fc15d0: Lists and record pages no longer ask for project actions on a server that runs no project. A long choice in a list ("The Customiser design") ends in "…" inside its column, with the whole word on hover, instead of running into the next column.
- @adminium/charts@0.3.53
  - @adminium/i18n@0.3.53
  - @adminium/tokens@0.3.53
  - @adminium/ui@0.3.53

## 0.3.52

### Patch Changes

- 9b9cdd6: Editing a row of a table that keeps states offers its state column's moves only: the row's own state and the states its rules let it move to from there stay choosable, the rest are shown and cannot be picked (a won deal's Edit no longer offers every stage the server would refuse). A move only the add-on that keeps the row makes is not offered.
- 9b9cdd6: A link to a row is named by the `keyField` its table declares when that is a name a person reads: a proof's order reads "BR-2276" in its picker and chips, not the customer's name four times over. A key field that is an e-mail address, a phone number, anything personal or secret, or the last digits of a card (anything of four characters or fewer) names nothing, and the link keeps the column it was named by: a customer keyed by their e-mail is still called by their name. The reference picker keeps every row the server found for the words typed, so an order found by its number is listed even when its label is another column, and it asks the server once a query instead of again each time the answer is drawn. A record page's related list makes a new row with the form the table's own page creates with: its designed fields, a column the list leaves out (a proof's note), a choice in the app's words and a file column's upload.
- 872da15: Said here because 0.3.50 and 0.3.51 shipped it without a word. Erasing a person deletes the files their copy rows hold (a proof's picture), and a file such a column held before and let go (a proof made again leaves the first in the bin) when the audit log shows it there; the person-data search, the erase preview and the erase count those files alike. A record page's Edit now opens the form its list edits with (the page's designed form, a choice in its own words), keeps the record's links and line items when it saves or when reading them fails, and holds a locked column even when the page does not show it. A states rule that supersedes earlier rows finds them before the new row is written (a new row is never one of them, whatever key the database gives it), and a supersedes rule saved in Studio is judged as an app's manifest is.
- @adminium/charts@0.3.52
  - @adminium/i18n@0.3.52
  - @adminium/tokens@0.3.52
  - @adminium/ui@0.3.52

## 0.3.51

### Patch Changes

- @adminium/charts@0.3.51
  - @adminium/i18n@0.3.51
  - @adminium/tokens@0.3.51
  - @adminium/ui@0.3.51

## 0.3.50

### Patch Changes

- @adminium/charts@0.3.50
  - @adminium/i18n@0.3.50
  - @adminium/tokens@0.3.50
  - @adminium/ui@0.3.50

## 0.3.49

### Patch Changes

- Updated dependencies [b856b25]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
- Updated dependencies [c68b49c]
  - @adminium/i18n@0.3.49
  - @adminium/charts@0.3.49
  - @adminium/tokens@0.3.49
  - @adminium/ui@0.3.49

## 0.3.48

### Patch Changes

- @adminium/charts@0.3.48
  - @adminium/i18n@0.3.48
  - @adminium/tokens@0.3.48
  - @adminium/ui@0.3.48

## 0.3.47

### Patch Changes

- 0134c78: Record pages and the record panel name each field as the business calls it, without the database's type of it ("varchar", "float").
- 51f2eb1: A choice of several long answers in a form goes onto a second line instead of pushing the dialog sideways.
- @adminium/charts@0.3.47
  - @adminium/i18n@0.3.47
  - @adminium/tokens@0.3.47
  - @adminium/ui@0.3.47

## 0.3.46

### Patch Changes

- @adminium/charts@0.3.46
  - @adminium/i18n@0.3.46
  - @adminium/tokens@0.3.46
  - @adminium/ui@0.3.46

## 0.3.45

### Patch Changes

- @adminium/charts@0.3.45
  - @adminium/i18n@0.3.45
  - @adminium/tokens@0.3.45
  - @adminium/ui@0.3.45

## 0.3.44

### Patch Changes

- @adminium/charts@0.3.44
  - @adminium/i18n@0.3.44
  - @adminium/tokens@0.3.44
  - @adminium/ui@0.3.44

## 0.3.43

### Patch Changes

- Updated dependencies [342b923]
- Updated dependencies [86a86dc]
  - @adminium/i18n@0.3.43
  - @adminium/charts@0.3.43
  - @adminium/tokens@0.3.43
  - @adminium/ui@0.3.43

## 0.3.42

### Patch Changes

- Updated dependencies [2b31457]
  - @adminium/i18n@0.3.42
  - @adminium/charts@0.3.42
  - @adminium/tokens@0.3.42
  - @adminium/ui@0.3.42

## 0.3.41

### Patch Changes

- Updated dependencies [5ea797d]
- Updated dependencies [7ec093c]
  - @adminium/i18n@0.3.41
  - @adminium/charts@0.3.41
  - @adminium/tokens@0.3.41
  - @adminium/ui@0.3.41

## 0.3.40

### Patch Changes

- Updated dependencies [7b18ee9]
- Updated dependencies [7b18ee9]
- Updated dependencies [d6b6056]
- Updated dependencies [c2de5ee]
- Updated dependencies [d292f8a]
- Updated dependencies [2ef212d]
- Updated dependencies [5c1cc31]
  - @adminium/i18n@0.3.40
  - @adminium/charts@0.3.40
  - @adminium/tokens@0.3.40
  - @adminium/ui@0.3.40

## 0.3.39

### Patch Changes

- 0007d6b: A generated dashboard is now built around the right table when the schema has line items. An `order_items` table links to both `orders` and a catalogue (`cakes`), so it won the hub by link count: the dashboard was called "Order Items Dashboard", added up unit prices, counted "New Cakes" and charted cake prices per month. A line-items table is no longer a hub; the table it cascades from is. A money total no longer reads "Total Total": a column already called a total keeps its name, and one called just "Total" is "Total Value", on dashboards and boards alike. Money totals on generated dashboards now show their currency (the card's format was set under a key it does not read).
- 58ba7a9: A generated list now always shows the table's name column, first. A name kept as Postgres `text` with no length (a Lovable or Supabase app's `cakes.name`, `orders.customer_name`, `profiles.full_name`) was classed as long text and left out, so the Cakes list showed prices and no cake names. Other long-text columns stay out of the list as before. Pages generated before and not changed since pick the column up the next time they are regenerated.
- Updated dependencies [e16e2ea]
- Updated dependencies [141f417]
- Updated dependencies [ee1ae7b]
  - @adminium/i18n@0.3.39
  - @adminium/charts@0.3.39
  - @adminium/tokens@0.3.39
  - @adminium/ui@0.3.39

## 0.3.38

### Patch Changes

- 9a4c3ab: E-mail to contacts. An app can now declare which of its tables hold people (`people`: the address, the name, a consent column, an opt-out mark, the copies other tables keep), and a campaign can be sent to such a table, narrowed by a saved view, for a stated purpose (newsletter or surveys). Every marketing mail is checked when it is sent: it goes only to someone who agreed for that purpose, or, where the owner switched it on and the app offers a way to say no, to an existing customer; never to an address on the new do-not-email list. A consent log records every yes and no with who, when and how, and only grows; a first send asks staff to confirm, one person at a time, the people marked yes with no record of when they agreed. Marketing mail carries a locked footer with the postal address and a one-click unsubscribe; the public unsubscribe pages, and the bounce and spam notices from Amazon SES, Mailgun, SendGrid, Postmark and Brevo, put the address on the do-not-email list and mark the campaign's send log. A marketing send is refused before it starts, with the reason and a link to fix it, when the sender has no postal address, sends from a free-mail address, or its domain has no aligned DMARC; Studio's sender settings check DMARC, make a DKIM key, and set up the bounce notices. Campaigns pace themselves (at most 100 an hour by default), can be paused, resumed and stopped, and keep a send log with failures, a search and a CSV. A record of a declared people table shows its consent panel (Replied, Record consent, They said no), also as a kit part for an app's own page; an automation's e-mail step says whether it is marketing or service mail. A new Privacy page (Super Admin) sets the privacy notice address, finds everything kept about one person, downloads it as a .zip, and erases the person in place: their fields and declared copies are blanked, links stay whole, no rule fires, their name and address leave the audit log and the removed-row history, and their address stays stopped as a code only.
- Updated dependencies [9a4c3ab]
  - @adminium/i18n@0.3.38
  - @adminium/charts@0.3.38
  - @adminium/tokens@0.3.38
  - @adminium/ui@0.3.38

## 0.3.37

### Patch Changes

- 79bc56e: Generated boards, shift rotas, calendars, Gantt charts and roadmaps now look like their designs. A board card shows its link, owner, amount, date and priority, with summary figures above the columns and swimlanes when a table has a category or a team link. A rota shows each person's name, role and end time with an add-shift form. A calendar shows a colour legend and reads only the dates on screen. A Gantt chart has week and month views, grouped rows, progress bars and a today line. A roadmap groups its cards by quarter, with a year switcher. Columns named `start_on`, `due_on`, `starts_at` or `ends_at` now count as a start or end date. Generating the pages again changes some pages that were never edited (edited pages are left alone): a table with a start and end time and a percentage but no group link gets a calendar instead of a Gantt chart, under a new page id; a goals, features, epics, themes, objectives or bets table with a date column gets a roadmap in place of its status board, so dragging a card changes its date; and tables with columns such as `starts_at`/`ends_at` or `start_on`/`due_on` are now read as events.
- Updated dependencies [79bc56e]
- Updated dependencies [9eb65ad]
  - @adminium/i18n@0.3.37
  - @adminium/charts@0.3.37
  - @adminium/tokens@0.3.37
  - @adminium/ui@0.3.37

## 0.3.36

### Patch Changes

- Updated dependencies [6af48a5]
  - @adminium/i18n@0.3.36
  - @adminium/charts@0.3.36
  - @adminium/tokens@0.3.36
  - @adminium/ui@0.3.36

## 0.3.35

### Patch Changes

- fe43d32: A table can ask for a removal's reason on every person's door (the delete route, a bulk delete, the add-on kit's `remove`), written into the audit entry with "no reason" on every other door, and can keep its removed rows readable through a row they linked to that the reader reads now (`removal: { reason, history }`).
  A column can keep its earlier values for the audit log alone (`history: "audit"`): record history, a removed row's history, a rule's `{{was.<column>}}` and a removal's live frame leave them out.
- b5eae20: A figure can be the `median` of a column on every engine, beside any other figure, and the earliest, latest and middle of a date column now answer the day itself.
  A route leg between two stops pinned to the same town says why it has no length (`why: "same-town"`), and the map's list says "both stops are pinned to the town; place them to measure".
  A summary's section can keep only the rows of this year, or of the last N days, by a date column on the business's calendar (`within`), and with `orEmpty` the rows whose date is empty count too.
- 19203c8: A board page can draw a toolbar (`config.board.toolbar`): the server's count and totals of every card the reader reaches, and a filter by the person a staff column names that narrows the cards, the columns' figures and the total alike; a card can show a second money line (`card.secondAmount`) and say what its days are (`card.daysSince.label`).
  A role's `readable` list now hides a link column it does not list, as any column, on every read: rows, records, exports, history, live frames, widget data, search and the assistant's schema; a count by such a link answers masked, and a document that lists rows by it is refused.
  The console's delete dialogs, for one row and in bulk, ask why a row is removed where its table takes a reason (`table.removal.reason`), and the assistant's delete proposal carries the person's reason.
- c328447: Money figures with no currency set no longer show a guessed "$". KPI tiles, chart labels, a chart's money figures in its data table, and the grouped summary table now show the plain number in the same shape (`48,210`, `12.50`, `1.3M`) until a currency is set on the widget, as table cells have since 0.3.33. A widget with a currency set looks the same as before, and the grouped summary table now takes its currency from the widget's format settings.
- Updated dependencies [cec1781]
- Updated dependencies [b5eae20]
- Updated dependencies [19203c8]
- Updated dependencies [0b2d274]
- Updated dependencies [7fa7fec]
  - @adminium/i18n@0.3.35
  - @adminium/ui@0.3.35
  - @adminium/charts@0.3.35
  - @adminium/tokens@0.3.35

## 0.3.34

### Patch Changes

- @adminium/charts@0.3.34
  - @adminium/i18n@0.3.34
  - @adminium/tokens@0.3.34
  - @adminium/ui@0.3.34

## 0.3.33

### Patch Changes

- abbb36a: Money kept in minor units reads right. A whole-number column named `*_cents`, or `*_minor` with a money word in the name (`amount_minor`, `price_minor_units`, `charge_minor` — a `version_minor` is not money), is shown divided by its currency's ISO 4217 digits — an `amount_cents` of 4900 is €49.00 on a euro row, ¥4,900 on a yen row, KWD 15.000 for 15000 fils and HUF 4,900.00 for 490000 fillér — in the list, the record page and board totals, and its form field is the plain number it holds. Every money cell takes its currency from the column's own currency when one is set, then the row's currency column (the money column's own `amount_currency`, then `currency` / `currency_code`), then the connection's. Pages already generated for an `amount_cents`-style column pick this up without being regenerated.
  
  **Changed:** a money cell on a connection with no currency set now shows the plain number (`1,234.50`) where it used to show US dollars (`$1,234.50`) by default. Set the connection's currency to get the symbol back. KPI cards and charts keep their own number-format setting and are unchanged.
- Updated dependencies [9f6bff8]
  - @adminium/i18n@0.3.33
  - @adminium/charts@0.3.33
  - @adminium/tokens@0.3.33
  - @adminium/ui@0.3.33

## 0.3.32

### Patch Changes

- 1a2943a: A picture over 2 MB on a customer page no longer shows as a broken image: it is served as a smaller copy. A picture too big for customers to be shown is refused where it is uploaded or chosen, and the field says why, in every language. `adminium app check` warns about a picture column whose file limit is above what customers can be shown, and the Designer no longer writes one.
- Updated dependencies [5adafea]
- Updated dependencies [b1928be]
- Updated dependencies [a2f57e4]
- Updated dependencies [98579cd]
- Updated dependencies [5f45487]
- Updated dependencies [1a2943a]
  - @adminium/i18n@0.3.32
  - @adminium/charts@0.3.32
  - @adminium/tokens@0.3.32
  - @adminium/ui@0.3.32

## 0.3.31

### Patch Changes

- 2922278: Adminium Designer's pictures are spots you fill. Each picture on an app's pages is a named spot (Hero, Team) drawn by `<Picture spot="…" />` from `@adminiumjs/adminium/side`: an empty one is a grey frame with its name, and in the preview it carries "Choose a picture". The picture dialog (the Pictures chip under the reply, the "Choose the pictures" card, or a click on a spot while pointing) lists the page's spots and each table's sample rows, and fills them from a search of Openverse (and Pexels or Unsplash where the server has their keys), from an upload, or from a picture already in the app. Each search result shows its licence as a badge with what it asks; "Credit + same licence" is hidden until you ask for it. Apply writes the pictures with their credits, saves a version, and can be undone; no turn and no model is used. Credits are drawn at the foot of the page that shows them.
  
  The Designer no longer searches for pictures itself (`find_pictures` is gone): it names spots (`add_spots`), puts a picture you attached in one (`fill_spot`), and the first card of a new app asks whether pictures stay placeholders or you choose them after each design. A turn that would take a picture you placed off its screen asks first. An app made before spots keeps its pictures, and "Make them swappable" turns them into spots in one turn.
  
  Fixed: adding an app's sample rows again no longer stops on a row you changed whose key the sample file names; that row is left as yours.
- 74f260e: A column can now hold a **Picture**. In the page editor each column says what it holds — Text, Picture or File — in one choice, and a Picture column's field in the New and Edit dialogs shows the picture with Upload, Choose existing… and Remove. **Choose existing…** picks a picture another record of the table shows or, for someone who can open the Files page, one uploaded there; the record always gets its own copy (`POST /api/v1/files/{id}/copy`), so deleting either never touches the other. The switch that drew initials beside a value now shows the row's picture where the page has a Picture column (still initials on a link column). A record's Files tab counts and lists every file the record holds that the reader may read, and a file one of its columns names has no Delete there. On the Files page, "Not attached" is now "Not used yet", and a new "Uploaded here" shortcut lists the page's own uploads.
  
  Saving a record through a page's file column now names only a file the person uploaded (or copied) that no record holds yet; another person's pending upload, or a file another record or the Files page holds, is refused. A save made from a form whose page settings changed meanwhile is refused with a message, so a picture uploaded into a column that no longer holds files is not lost. An app manifest's picture column is an image column with a file rule that takes pictures only: its sample rows may give it one of the bundle's pictures. The form designer's "Segmented" layout now says it shows a file list, not an attachment list.
- Updated dependencies [1247c3d]
- Updated dependencies [74f260e]
- Updated dependencies [348173e]
  - @adminium/i18n@0.3.31
  - @adminium/charts@0.3.31
  - @adminium/tokens@0.3.31
  - @adminium/ui@0.3.31

## 0.3.30

### Patch Changes

- @adminium/charts@0.3.30
  - @adminium/i18n@0.3.30
  - @adminium/tokens@0.3.30
  - @adminium/ui@0.3.30

## 0.3.29

### Patch Changes

- @adminium/charts@0.3.29
  - @adminium/i18n@0.3.29
  - @adminium/tokens@0.3.29
  - @adminium/ui@0.3.29

## 0.3.28

### Patch Changes

- 96d2faf: Maps come from a map server the operator names (OpenFreeMap by default, `ADMINIUM_MAP_SERVER`), and the page's security policy names it only while maps are on: Settings → Maps, the desktop app and `ADMINIUM_MAP_SERVER=off` each switch them off, and then no outside server is named at all. A column can hold a place (`{ lat, lng, by }`, where a town's position is always the server's own) or an area (a GeoJSON polygon). Towns are found by name from a list of 170,000 places that ships with the server, with no site asked. The way between stops is straight-line estimates until routes along roads are switched on, and a leg inside one town is unknown, never zero.
- 96d2faf: A board page can take its columns from a table. `config.board` on a `page-board` names the column a card is placed by and, with `columnsFrom`, the table whose rows are the board's columns: every row of it in its own order, a row with no card too, so a team adds, renames and reorders its stages with no update of the app. Without `columnsFrom` the column is an enum of the app's choosing, whatever its values. Each column's header shows the count the server made of its cards, and up to two `totals` (a sum or an average of a number or money column, money in the install's currency), over the rows the person may read; the count is no longer the number of cards listed, which stops at 200. A drop that is refused puts the card back and now says why, on the board and aloud, in the server's words: on every board, an enum board included. A link that holds a number places its card (it landed on no column before). The kit's `Board` takes a `count` and a `total` for a column and shows a rejected move's message, and `useRecords` takes `measures` to read such counts and sums with the rows. A board may be of some of its table's rows: `config.board.only` names one to three columns and the value, or the values, each must hold (`"only": { "state": "open" }` is a pipeline of the open deals), and the cards listed and each column's count and totals are of those rows alike. For that a read-time measure (`compute`) takes a `where`, up to three `{ column, in: [values] }` on the table it folds, all of which must hold; a measure whose `where` names a column the reader may not read answers `null` with the `_masked` marker, as a measure over a table they may not read does. The kit's `useRecords` measures take the same `where`. Needs Adminium 0.3.28.
- 33e06bb: A board page says more. Its page's `config.board` may give each heading a badge read from the column's own row (`columnsFrom.badge`: a stage's odds), a card the name of a linked row, a person by name, an amount, the days since a date as the server counts them and a day (`card`), and the board one sentence above its columns (`note`). A heading with two totals shows both in full. A chart grouped by a staff column, and a list that asks (`people`), call a person by name and never by id, by the people list's rule; somebody it does not name is "Unnamed person". A dashboard card may be a whole team's figures (`"kind": "team-figures"`): counts and sums a person, a target and its cover, answered only to somebody no row limit holds on the tables it reads; anybody else is told the figure is the whole team's and is shown none.
- c29f6e6: An app's console and its e-mails say more, in the reader's language and money:
  
  - An app's e-mail may name the person a staff column names: `{{visit.rep_id.name}}`, `{{was.rep_id.name}}` and `{{row.rep_id.name}}` are that person's name as the people list gives it, and nothing else of them. Somebody suspended, only invited or removed reads empty.
  - A dashboard card may belong to a part of its app (`"module"` on its layout entry): it is not drawn while that part is off, and a layout saved meanwhile keeps it. An install that leaves a part out leaves out its cards, and any card over one of its tables, so the page stays whole.
  - A table card's column headings may come in other languages (`columns[].labels`).
  - A page link may open one screen of the app's own staff side: `"@staff/approvals"`. The path stays inside the side.
  - A column an app declares as money (`"semantic": "money"`, a `money` column or `"scale": "currency"`) is money on a board's headings and cards and in a chart's "Show data" table, whatever it is called; a chart's table writes a sum of any money column in the card's currency.
  - Several changes of one row within one second (MySQL keeps whole seconds) are each their own run of a rule, as on the other engines; the oldest of three quick stage moves is no longer lost.
- c29f6e6: A column may now hold files a signed-in person uploads for it: `"rules": { "file": { "accept": ["png"], "maxBytes": 524288 } }` on a text column keeps one (a customer's signature), and with `"maxCount": 6` on a json column a list (a job's photos). The upload takes only the column's kinds and size, judged by the file's bytes, and keeps a picture without the place it was taken or the device. A save may name only a file its writer uploaded and no record holds yet: another record's file, a colleague's upload, or a picture sent unclean through another door is refused `422` (`file-not-here`, `file-type`, `file-too-large`, `too-many-files`), and an import, a rule or the public API names none. A file a record keeps is read with the record and changed only through it (`409 FILE_HELD` on the file routes). The kit gains a signature pad (`signature`) and a photo field (`photos`) for an app's own screens, and somebody whose role opens only an app's screens may now upload, read back and throw away such files. A create sent again under its retry key is now answered with the row the first made before anything of it is judged or hooked again.
- 0c63050: A card on the kit's board can carry actions of its own: `actions` on a card and `onAction` on the board give it a small "more" button, after the card in the Tab order, that opens them as a menu (arrows, Enter or space, Escape back to the button). The button is no part of the card, so it never starts a drag, and the menu is not cut off by a long column. With `onOpen`, Shift+Enter now opens a card that Enter picks up, and a screen reader is told so. A column can carry a `badge` after its heading. A card's "draggable card" is now said in the reader's language, on the dashboard's own boards too.
- d6b1b5f: The import wizard can be mounted on an app's own staff screen: `mount('import', element, props)`. The screen names the table (or a few to pick from), its columns and which of them no two rows share, the modes this person is allowed and the config's `csrfToken`; the part pastes or uploads, maps, shows what each line would do, runs, and tells the screen what the import did. It is the dashboard's own wizard, now one component with two hosts, and it reads nothing of the dashboard. Somebody whose role opens only an app's screens may use the routes of one import, each of which still asks the table's own rights. The wizard now says in words when the right to update is missing, when a paste is too large and when a run is refused, and no longer shows "failed" for a moment before an import's first answer. The words of the setup checklist, the audit log, the desktop app's capabilities card and the command palette are fetched with their screens instead of with the first paint.
- 64ab81f: The project UI kit (`@adminiumjs/adminium/ui`) gains four parts: `TextArea`, and three that are loaded when first drawn — `Board` (cards in columns, moved by drag or by the keyboard, put back when the save fails), `ImportWizard` (the import wizard for one table) and `MapView` (pins with a list beside them).
- 79940bf: The map can be mounted on an app's own staff screen: `mount('map', element, props)`. The screen gives pins and areas as plain data and the `maps` of its side's config; it hears a pick in `onSelect` and saves a dragged pin in `onMovePin`, and a save it answers `{ refused }` (or rejects) puts the pin back and says the reason above the map and to a screen reader. With maps switched off the part shows its list and asks nothing of the map server; when that server cannot be reached it shows the list and says so. A route's legs come from a function the screen gives (`POST /api/v1/geo/route`), and `update` leaves the person's view, the picked pin and a pin being dragged as they were. The map's sheet holds the map library's own styles under the kit's wrapper, so nothing outside it is styled. The dashboard's two-factor step is now fetched when it is needed instead of with the first paint.
- 64ab81f: A text column can be marked for mentions: its box offers the people who sign in after an @, and each person newly named is told who mentioned them and on which record, never what was written.
- 6a447d1: A role's row limits are stored only where they hold. Saving a role refuses a limit for an action the table's own grant does not give, a limit on a table that is not there, is private or does not say whose its rows are, an "only while" on a column that is hidden or missing, and a save that would take a limited table's own grant away while a wider grant still gives it. The preview of how many rows a person would reach is answered only to somebody who reads the table. The Rows dialog no longer gives a role back an action it lost, saves against the grants as they are now, and keeps an app's "only while" when "Every row" is chosen. A live list no longer drops a row when a file is attached to it: a row handed to a colleague arrives marked, and only the mark lets go of it.
- 64ab81f: Rules can tell the person a record belongs to: a notice or an email to a staff column of the record (or of a row it links to), once for each spell a row meets the conditions, a summary for each person of their own rows, and a row one step makes read by the steps after it. Each person can set quiet hours and when their summaries are sent; an urgent notice is not held.
- 96d2faf: The map is drawn by MapLibre from the install's map server, in the light or dark style, and Leaflet and the CARTO tiles are gone: the server's address reaches a signed-in page with the session and is written nowhere in the build. A map is never a blank frame: when the map server cannot be reached the list of places is shown under "The map could not be reached. Here is the list.", and with maps switched off (Settings → Maps, the operator, or the desktop app) the list is shown under "Maps are switched off", with no map code fetched and nothing asked outside. `MapView` also draws pins known only by their town (hollow, "by town", spread in a ring when several share one), a pin dragged to the exact spot (`onPlace`), areas and the drawing of one (`areas`, `onAreaChange`), and a route with each leg's length (`route`, `units`: "about" for a straight line, "unknown" where there is none). A record's place column gets a field of its own (type a town, paste coordinates or a map link, "Where I am", or drag the pin) and an area column the drawing of the shape; a list shows a place by its name and an area by its point count. Settings → Maps has the two switches and says which server learns what.
- 5b917c8: The map draws what a territory screen and a route screen need. An area's name is written on it, where the area is large enough on screen to hold it. A pin or an area can take one of eight colours by number (`colour`), each with an outline of its own so they are told apart without colour, and a pin can say what its colour stands for (`group`). The app can say which pin or area is picked (`selected`, `selectedArea`) and the map goes to it, without flying for somebody who asked for less motion. An app that draws the list itself names it (`hostList`) and the map leaves its own out, only while that list is in the page. A row with no place yet is put on the map by a click, or by Enter under the cross at the map's middle (`placing`, `onPlacePin`); a refused save takes the pin away and says why. "The map could not be reached" has "Try again", in the dashboard too, and so has a route whose legs did not come. A route's legs say their drive time where the routing server gave one, and the whole way is under the list when every leg has a length. On a desk the picked place has "Open on OpenStreetMap (new tab)", a plain link that carries the position and nothing else; a phone keeps "Open in my maps app".
- Updated dependencies [96d2faf]
- Updated dependencies [68829fc]
- Updated dependencies [e54570c]
- Updated dependencies [96d2faf]
- Updated dependencies [33e06bb]
- Updated dependencies [c29f6e6]
- Updated dependencies [96d2faf]
- Updated dependencies [0c63050]
- Updated dependencies [d6b1b5f]
- Updated dependencies [64ab81f]
- Updated dependencies [68829fc]
- Updated dependencies [e54570c]
- Updated dependencies [10ecd5c]
- Updated dependencies [64ab81f]
- Updated dependencies [96d2faf]
- Updated dependencies [5b917c8]
  - @adminium/i18n@0.3.28
  - @adminium/ui@0.3.28
  - @adminium/charts@0.3.28
  - @adminium/tokens@0.3.28

## 0.3.27

### Patch Changes

- 0c42349: The Designer has an effort menu beside the model's own, for a model that takes the setting: it lists the levels that model takes, and a model that takes none shows no menu. The Designer can put pictures you attached into the app it builds, as a file of the app or on a sample row. In a table, a column that shows a linked row's name starts at the same edge as other words; it was set at the far edge, as a number is.
- @adminium/charts@0.3.27
  - @adminium/i18n@0.3.27
  - @adminium/tokens@0.3.27
  - @adminium/ui@0.3.27

## 0.3.26

### Patch Changes

- Updated dependencies [c211312]
  - @adminium/i18n@0.3.26
  - @adminium/charts@0.3.26
  - @adminium/tokens@0.3.26
  - @adminium/ui@0.3.26

## 0.3.25

### Patch Changes

- Updated dependencies
  - @adminium/i18n@0.3.25
  - @adminium/charts@0.3.25
  - @adminium/tokens@0.3.25
  - @adminium/ui@0.3.25

## 0.3.24

### Patch Changes

- Updated dependencies [bd16293]
- Updated dependencies [de3da76]
- Updated dependencies [20daf20]
  - @adminium/i18n@0.3.24
  - @adminium/charts@0.3.24
  - @adminium/tokens@0.3.24
  - @adminium/ui@0.3.24

## 0.3.23

### Patch Changes

- Updated dependencies [9c6280a]
  - @adminium/i18n@0.3.23
  - @adminium/charts@0.3.23
  - @adminium/tokens@0.3.23
  - @adminium/ui@0.3.23

## 0.3.22

### Patch Changes

- 1ae61f2: The assistant is on every page of the dashboard, as a panel docked at the end edge. It opens from a bubble in the corner, from the Ask button in a page's header, or with Ctrl/⌘ + . and stays open from page to page and after a reload. A person has one conversation; every question is asked on the page they are on and the thread says which.
  
  On a page that shows a table's rows (a grid, a record, a board, a calendar, a dashboard) it answers questions about the data in words, with the figures. It knows what the page is showing: the search, the sort, the filters, the ticked rows, the open record, so "these" means what is on screen. Under an answer stand the tables it read, a line when only a part of a table was read, and a line when nothing was read. It reads as the signed-in person: a table, a column or a page their role cannot open is not read for them, and personal columns never reach the model. It only reads; it changes no row and no page.
  
  On any other screen it answers about the workspace and says where things are done, with a link, naming only places that person can open. When what was asked for needs an add-on that is not installed, it shows the add-on's card from the catalogue, with the way to it for someone who may install and "ask an administrator" for anyone else.
  
  On the pages that draft documents (email templates, reports, automation rules) the draft is in the panel with the page's own preview and the same locks and confirmation as before. A draft is usable on the page, and for an editor the document, it was made for; anywhere else it is a small card with the way back. The window that opened over those pages is gone.
  
  Settings → AI gains "Test" for the assistant (it checks that the model can follow the assistant's replies, which a connection test does not) and a daily allowance of tokens per person, with today's use. A person over it is told when it starts again. One question at a time per person.
  
  A list can be ordered by a count or a sum over related rows (`order=<alias>` of an `agg=` or `compute=` figure), with rows that have no value last on every engine, up to 20,000 rows under the filters on SQLite and 200,000 on PostgreSQL and MySQL.
  
  Fixes on the way: a conversation's history was sent to the model again with every turn, growing quadratically; a model that answers with its own tool calls gets a second chance instead of a provider error; an automation rule drafted by the assistant is checked against what its author may read.
- Updated dependencies [1ae61f2]
- Updated dependencies [e27992a]
- Updated dependencies [d339d27]
  - @adminium/i18n@0.3.22
  - @adminium/ui@0.3.22
  - @adminium/charts@0.3.22
  - @adminium/tokens@0.3.22

## 0.3.21

### Patch Changes

- Updated dependencies [ffedb61]
- Updated dependencies [05654cb]
- Updated dependencies [efec265]
  - @adminium/i18n@0.3.21
  - @adminium/tokens@0.3.21
  - @adminium/charts@0.3.21
  - @adminium/ui@0.3.21

## 0.3.20

### Patch Changes

- @adminium/charts@0.3.20
  - @adminium/i18n@0.3.20
  - @adminium/tokens@0.3.20
  - @adminium/ui@0.3.20

## 0.3.19

### Patch Changes

- be78bbb: Discounts, codes and staff discounts are worked out by Adminium inside the save. A table's price rule has an add-on that keeps offers lower an order's price whenever a line, a code, a reduction by hand or the customer changes; every save and quote says which reductions applied, and a guest's own read of the order says the same afterwards. A code typed on an order is found in the add-on's tables and refused on its own field; what an order used is recorded once, where it posts. What a return gives back is decided from the order priced again without it. An owner can switch a rule, store one for a table of their own and have the columns it needs made with it, try an offer on a saved order before it is on, and have a discount code made that reads like no other. The last four characters of a code are kept beside it.
- Updated dependencies [5cfc90d]
- Updated dependencies [8af701b]
- Updated dependencies [be78bbb]
  - @adminium/i18n@0.3.19
  - @adminium/charts@0.3.19
  - @adminium/tokens@0.3.19
  - @adminium/ui@0.3.19

## 0.3.18

### Patch Changes

- ba7049f: The manifest learns the words an add-on with its own tables needs: an add-on may declare pages, roles, emails, documents and sample data like an app; ledgers and the rows that post into them; a price an add-on lowers; rules an app ships; buttons on a record; a role's grant on an add-on's table; what a typed code may find. This release reads and checks them. A manifest that uses one is refused at install until the release that runs it.
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.
- Updated dependencies [e27492d]
- Updated dependencies [49dc266]
- Updated dependencies [b28af08]
- Updated dependencies [2293c47]
- Updated dependencies [ebf296b]
  - @adminium/i18n@0.3.18
  - @adminium/charts@0.3.18
  - @adminium/tokens@0.3.18
  - @adminium/ui@0.3.18

## 0.3.18-rc.0

### Patch Changes

- ba7049f: The manifest learns the words an add-on with its own tables needs: an add-on may declare pages, roles, emails, documents and sample data like an app; ledgers and the rows that post into them; a price an add-on lowers; rules an app ships; buttons on a record; a role's grant on an add-on's table; what a typed code may find. This release reads and checks them. A manifest that uses one is refused at install until the release that runs it.
- ebf296b: An add-on that keeps tables can now bring the rest of what it needs. Its own pages read and write those tables through a data kit of the dashboard's parts and hooks (`hostApi: 2`), with the reader's own grants. A manifest may ship automation rules (`automations`), listed on the rules page under "From your add-ons" and "From your apps": the owner switches them or edits a copy. An add-on may put a tab of its rows on another table's record (`addOn.recordTabs`), and answer "in stock, low or out" for the rows a page asks about, for customers and for staff (`addOn.words`). A generated record page takes the app's own buttons (`states.actions`), a list takes up to two actions on the ticked rows, and a dashboard's toolbar up to two links. An app's role may hold an add-on's tables (`roles[].tables`). One look-up finds a typed or scanned code across an add-on's tables (`addOn.lookUp`). An add-on's page asks for a document on the paper it wants, and a document that prints a gift card's code is drawn when asked and kept nowhere. An email block can depend on a value (`onlyWith`, `onlyWithout`), an add-on's email can link into the app it serves (`{{app_url.<name>}}`), and an email or a document can list an add-on's rows for an order.
- Updated dependencies [e27492d]
- Updated dependencies [49dc266]
- Updated dependencies [b28af08]
- Updated dependencies [2293c47]
- Updated dependencies [ebf296b]
  - @adminium/i18n@0.3.18-rc.0
  - @adminium/charts@0.3.18-rc.0
  - @adminium/tokens@0.3.18-rc.0
  - @adminium/ui@0.3.18-rc.0

## 0.3.17

### Patch Changes

- 5209454: Adminium Designer: the preview's Dashboard side is your own dashboard, as the owner, with Studio, people and settings in reach; it was opened as the preview person, who has only the app's roles. "Add a model": a listed model that cannot be asked (an Ollama cloud model with no usage left) no longer fails the whole test; the list stays, the reason is said, and another model can be chosen. Pictures from another site: the Designer is told that a page shows pictures only from this server and from sites that were allowed, its check names a picture that will not show, and it can ask you to allow a site (a card); a yes adds the host to `ADMINIUM_CSP_IMG_HOSTS` in the project's `.env` and counts at once, with no restart. The live connection: a page that fell back to an event stream while the server was away (a restart) now goes back to its socket and closes the stream; before, every open tab kept its streams for good, and two such tabs used all of the browser's connections to the server, so the next page loaded forever. Pictures a table keeps: the Designer is told to show them to visitors with `pictureUrl`, and its check names a customer screen that puts the column's own value in an `<img>` (a broken image for every visitor) and a `pictures` entry whose `select` leaves out the row's id. The build page no longer scrolls to empty space under itself while a step runs. A message of yours with a long unbroken word (a pasted address) is broken inside its bubble and no longer makes the chat scroll sideways. Boards: a card opens its own record. A board whose columns did not include the row's key numbered its cards by position, so a click (or a move) reached record 0, "Record not found"; every list of rows now carries the row's key, and the answer names it.
- Updated dependencies [c114dc8]
- Updated dependencies [5209454]
  - @adminium/i18n@0.3.17
  - @adminium/charts@0.3.17
  - @adminium/tokens@0.3.17
  - @adminium/ui@0.3.17

## 0.3.16

### Patch Changes

- Updated dependencies [3392573]
- Updated dependencies [6db5fa2]
- Updated dependencies [bc0284d]
- Updated dependencies [4a01150]
- Updated dependencies [d5f0dac]
- Updated dependencies [0a1b8e6]
- Updated dependencies [426eb40]
- Updated dependencies [085fe69]
- Updated dependencies [8bb8392]
  - @adminium/i18n@0.3.16
  - @adminium/charts@0.3.16
  - @adminium/tokens@0.3.16
  - @adminium/ui@0.3.16

## 0.3.15

### Patch Changes

- Updated dependencies [bb75c32]
  - @adminium/i18n@0.3.15
  - @adminium/charts@0.3.15
  - @adminium/tokens@0.3.15
  - @adminium/ui@0.3.15

## 0.3.14

### Patch Changes

- Updated dependencies [3dc3c74]
- Updated dependencies [c55d717]
- Updated dependencies [eeefc52]
- Updated dependencies [100163b]
- Updated dependencies [cc8c326]
- Updated dependencies [7976459]
- Updated dependencies [b240a4f]
  - @adminium/i18n@0.3.14
  - @adminium/ui@0.3.14
  - @adminium/charts@0.3.14
  - @adminium/tokens@0.3.14

## 0.3.13

### Patch Changes

- @adminium/charts@0.3.13
  - @adminium/i18n@0.3.13
  - @adminium/tokens@0.3.13
  - @adminium/ui@0.3.13

## 0.3.12

### Patch Changes

- @adminium/charts@0.3.12
  - @adminium/i18n@0.3.12
  - @adminium/tokens@0.3.12
  - @adminium/ui@0.3.12

## 0.3.11

### Patch Changes

- a63590a: Opening a related tab in a record's panel no longer ends in "Rate limit reached". The tab read its rows again every time it drew, and its own answer made it draw: one open tab sent the same read over and over, as fast as the server answered, until the signed-in budget (300 requests a minute) was spent and the next page the person opened was a full-page 429. The tab now reads once per record. A read that is refused leaves the tab's count on screen instead of an unhandled error.
- a63590a: A record's panel (Peek) shows the whole record and names its tabs in words. It showed only the columns the list shows, so an order opened from a list of names and totals had no number and no status, and an enquiry had no note; the panel now lists the list's columns first, as the page set them, then the rest of the table's. Its related tabs read "ordering_order_items"; they now carry the table's own name where it has one (an app's, or the operator's rename: "Order items") and plain words where it has none. `GET /data/:connection/:table/:id?include=inboundCounts` and the references preflight answer that name as `label` on each entry.
- 3e9fc5b: A yes/no column on SQLite is a switch in a generated page's form, not a number box. SQLite keeps a yes/no as a whole number, and the mark that says what it is (`column.yesNo`, written by the table designer and by an app's install or update) reached every reader except page generation, which stored the column as `integer`; the form lets a page's stored column win, so "Active" asked for `1`. Generation now reads the mark, and a page stored before the mark was written follows it when it is read: the column draws as a switch in the form and as a yes/no in the list, with everything else the page set on it (its label, its width, whether it is hidden) kept. A form somebody designed while the column still read as a number gives up its number box for the switch too.
- Updated dependencies [b07eb0c]
  - @adminium/ui@0.3.11
  - @adminium/charts@0.3.11
  - @adminium/i18n@0.3.11
  - @adminium/tokens@0.3.11

## 0.3.10

### Patch Changes

- @adminium/charts@0.3.10
  - @adminium/i18n@0.3.10
  - @adminium/tokens@0.3.10
  - @adminium/ui@0.3.10

## 0.3.9

### Patch Changes

- Fixes found while recording the walkthroughs. An invitation opened in a browser where somebody else is signed in no longer fails with `CSRF_FAILED`: sign-in, forgot-password and reset act on what their body carries, so they are checked by origin alone. The Team page says whether an invitation was emailed (it always said it was not), and no longer lists the owner as "Never signed in". The app page counts each table's rows as they are now (it showed 0 after sample data), names the add-on a step set up, and says when its customer side is on but cannot answer because the public API is off or the app was installed without its public access. The install check warns when an app keeps money and the database has no currency (amounts then show in dollars on the dashboard and bare in emails). A required choice drawn as a row of segments shows nothing chosen until one is (it looked answered and then refused the save). An add-on's unset JSON setting opens empty instead of reading `null`, and a newly installed add-on's page appears in the sidebar without a reload. The "details deleted" email says what became of the links the person holds, as the app declares it, and no longer speaks of tickets and bookings. A date-only column shows its day in a list, never "17h ago". Generated forms say "New order item" and "→ clients" instead of raw table names, and a new automation step's description follows what the step does.
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @adminium/i18n@0.3.9
  - @adminium/ui@0.3.9
  - @adminium/charts@0.3.9
  - @adminium/tokens@0.3.9

## 0.3.8

### Patch Changes

- 83bc23e: A desk asks for the limits of a page of shows at once: `capacity-counts?under=event_id&values=12,13,14` counts up to 50 values in one ask, each row naming the value it is under, instead of one request a show. A staff save may carry up to 1,000 rows below one record (was 200), so a message to a show's buyers goes out with an email each in one write; the public API's creates keep their 200.
- 56c75af: An app's records page can open already filtered: `config.defaultFilters` lists up to six conditions (a column, an op and a value), used when nobody has chosen filters yet — a saved view, or the filters someone left the page in, still win. Online Ordering's Messages page can now hide the skipped rows every phone order without an email writes. An install refuses default filters it cannot read or that name a column the page's table does not have.
- Updated dependencies [717f9ff]
  - @adminium/i18n@0.3.8
  - @adminium/charts@0.3.8
  - @adminium/tokens@0.3.8
  - @adminium/ui@0.3.8

## 0.3.7

### Patch Changes

- @adminium/charts@0.3.7
  - @adminium/i18n@0.3.7
  - @adminium/tokens@0.3.7
  - @adminium/ui@0.3.7

## 0.3.6

### Patch Changes

- d2abd74: A record whose link or email column holds a value the browser does not accept as a full address can be saved again. Link and email fields, and a file column's plain field when no file storage is set up, were `type="url"` / `type="email"` inputs, so the browser refused to submit the form while one held a root-relative link such as `/covers/bookings.webp`, a scheme-less `example.com` or `n/a` — even when nobody had touched that field. They are now text fields that still bring up the address keyboard on a phone. A format an admin set on the column is still checked by the server, which names the field it refused.
- 765bc4f: Adminium now has the shared core that apps for online ordering, event tickets and hotel stays are built on. An app can put a limit on what it sells (the orders in a pickup slot, the tickets of a type, a room type's nights), take an order together with its lines and price it before it is saved, move a record on its own once a time has passed, let a guest find their own orders by address or by a link of their own, send emails that list an order's rows with a QR code for each ticket, and show dashboard cards that count what is left. It is all declared in the app's manifest and checked wherever a row is written. Every released app still validates and installs on SQLite, Postgres and MySQL. What a running install will notice is listed at the end.
  
  **For app makers: the manifest.** The reference and six new app guides (orders with their lines, identity and own links, timed moves, undo of a status move, a shared menu, public pictures) cover each key. In short:
  
  - **Tables and columns.** A table's `unique` holds 1–8 sets of 2–4 columns that no two rows may share, made on install and on update. `index: true` puts a plain index on a foreign key that a limit or a total counts by. An install's check lists both (`add-unique`, `add-index`). New column rules: `lookup` (a code a guest types, such as a discount or presale code, finds its row), `normalize: "code"`, `code.renew` (a new code when a row changes hands), `copy.follow`, `perNight` (a stay's price night by night, with weekday and date adjustments), `rollup.count`, and totals that climb up to three rows high (options into a line, the line into the order). New formulas: `daysBetween` and `join`. Stamps gain `addMinutes`, `deadline` and `moment` (each with an optional `notAfter`), `on` a column's change, and `clearOnBack`.
  - **Limits.** `capacity` takes up to three rules of three kinds: `slot` (a rule with no `kind` reads as it always has), `parent` (a limit held on the row a line points at, with `window`, `perWrite`, `also`, `day`, `lockBy` and `reserved`), and `night` (rooms of a type, counted per night, with `pool`, `outOfService`, `fits`, `given`, `nights` and `arrived`). Any kind can take a `hold` that counts a row only until it runs out.
  - **Moments and states.** A moment is a time worked out from a row or a row it links to (`column`, `via`, `time`, `plus`/`minus`, fallbacks in `or`), and a time of day may be kept on the row (`time: { column }`). States gain `strict` (a ticket let in once is refused a second time), `late` (flag or refuse a move made close to a moment), `timed` (moves Adminium makes once a moment has passed, checked every minute), `effects` (a move, or a change of a link, that moves the linked row), `create.requires`, move conditions `requires.linked`, `requires.time` and `requires.setting`, `undo: true` moves, and `createIn`/`changeIn` for a parent's child rows.
  - **Public entries.** A create may carry its child rows two levels down (`children`, `agrees`, `counts`, `sumMax`, `plainText`) and may be tried without saving (`dryRun`). `expect` holds a save to the price the guest was shown, and `clientKey` makes a retried create land on the order already made. Also new: `identity` (find or make the person by the address typed), `shareLink` and `newLink` (a row's own link), `forget` ("delete my details", with `links: true` to stop their own links), `withhold` (with `unlessHolder` and `when`), `limits` on a guest's change, `unlockBy` (rows read only with a code), `pictures`, windows keyed to a moment, availability entries per limit kind (`rule`, `showLeft`, `under`), and `anonymous.perIpHour`. A token claim takes `own` and `address`.
  - **Emails and documents.** Outbox producers gain `onChange.changed`, `repeat`, `repeatBy`, `was` (`{{was.<column>}}`), `holdSeconds`, `recipient: { setting }` and `before.lead.at`. There is also `outbox.settings.replyTo`, `attach.optional` with blocks marked `withAttachment`, a rows block that lists an order's lines, `{{<link>.<column>.qr}}` and `.grouped` on code columns. Documents gain a nightly source, `collections`, `where`/`unless` on a collection and `form: "grouped"`, and add-on renderers get a `qr` slot type (`documentQrValueSchema` in `@adminium/add-on-contracts`).
  - **Roles, shared tables, sample data.** `roles[].limits[table].readable` limits what a role reads of a table, and `writable` is now optional. `shape: "menu@1"` lets two apps use one table; uninstalling either names the other and hands its rules over, and `SHAPE_IN_USE` refuses an update that would drop a shape the other app still uses. Sample data gains `weekAnchor` with `@week`, `@byStay`, `@slot` and `skipWhenShared`.
  - **Cards.** Filter groups (`or`/`and`, two deep, 16 conditions) and `day: "today" | "today±n" | "YYYY-MM-DD"`. Rankings with two or more figures answer paired bars (`values`, `aggregates`), and a ranking's `orderBy` can name a figure, the group or a column of the linked row. There are capacity KPIs (`taken`, `held`, `left`, `size`, `occupancy`, `earnings`), a list's `counts` with a `capacity-bar` cell ("N over" when over-sold), an `hour-of-day` bucket, `mini-table.secondary`, and nine new KPI icons. `subtitles`, `metricLabels`, `emptyState.titles`/`bodies` and `series[].labels` translate like `titles`, and an install checks a card's filters as every read does.
  
  **The public API and `@adminiumjs/public-client`.** `POST /api/v1/public/records/:ref` takes `children`, `expect` and, on an entry that keeps one, a retry key in its `clientKey` column (22–64 letters, digits, `-` or `_`); the reply carries `children` and `replayed`. Also new: `POST /public/records/:ref/dry-run` and `/:ref/:id/dry-run`, `POST /public/records/:ref/:id/new-link` (a verified sign-in, 5 a day per row), `POST /public/session/revoke-all` (sign out everywhere), `DELETE /public/account` (delete my details), the picture route, and availability per limit kind. New codes: `PUBLIC_SOLD_OUT`, `PUBLIC_NO_ROOM` (`night`), `PUBLIC_TOO_EARLY` (`at`, `from`) and `PUBLIC_PRICE_CHANGED` (`total`, and `lines` on a create). A refusal about a child row names it by `child`, `index` and `path`. A code a guest types travels in the `x-adminium-code` header, and a session ended from elsewhere is told once by `x-adminium-session-ended` (`elsewhere` or `forgotten`). The client adds `createTree`, `quote`, `quoteChange` (`{ data, exact, nights, children }`), `slotDays`, `parentAvailability`, `nightAvailability`, `newLink`, `signOutEverywhere`, `forgetMe`, `sessionEnded`, `adoptSession`, `now()`, the `session`, `onSessionChange` and `onSessionEnded` options, `newClientKey()`, `pictureUrl()`, and a `./qr` entry that draws a code as SVG.
  
  **Staff routes and the dashboard.** New data routes: `POST /api/v1/data/:connectionId/:table/dry-run` and `/:recordId/dry-run` (a create or change quote that takes no lock and keeps nothing; each night carries `base`), `GET …/capacity-counts` (`under=<column>&value=<v>`, or `ids=`), `GET …/:recordId/nightly` and `POST …/person` (the desk's find or add person). Creates and changes take `expect` (409 `PRICE_CHANGED`, with `column` and `total`), `clientKey` (answers `replayed: true`), `occurredAt` (a device's own time for a write sent late: at most six hours back and a minute ahead, kept in the audit row), and a PATCH takes `from`, the state the writer saw. New staff codes: `STATE_UNCHANGED`, `STATE_TOO_LATE`, `WRITE_WINDOW_CLOSED`, `FOLLOW_TOO_MANY`, `NIGHTLY_RATE_UNREADABLE`, the `CAPACITY_*` reasons on `VALIDATION_FAILED`, `UNIQUE_VIOLATION.details.columns`, and `COLUMN_FORBIDDEN` with `reason: "read-limit"`. The new Error codes page lists them all. A read limit holds on every staff read: lists, exports, search, cards, documents, the audit log, files and live updates. In the dashboard a record says when it will move on its own, and to what. The install wizard offers a menu another app already keeps, the page builder warns before it drops a card's day, counts or capacity binding, and every chart and map card has a **Show data** button that swaps the chart for a table of its figures (and a table screen readers read). The words of widgets and templates now load just after boot, which makes the dashboard's first download about 18 KB (gzip) smaller. Every new screen and message is in all eight languages.
  
  **Changes a running install will notice**
  
  - **Upgrading is one way.** Two meta migrations run on the first start: `0045_app_table_shapes` records the shape of each app table (and fills it in for apps installed before, so a Point of Sale menu is found by the next app that shares it) and `0046_public_sessions_ended` keeps why a guest's session ended. Once they have run, 0.3.4 refuses to start on that meta store ("migrated by a newer Adminium"). Going back means restoring the backup taken before the upgrade, so take one. Adminium snapshots only an embedded SQLite meta store for you: on Postgres or MySQL, run `pg_dump` or `mysqldump` of the meta database before you start this version.
  - **Deploy every server at once.** A slot limit now locks a whole venue day, not one slot, under a new lock name, so while servers of both versions run a slot can be oversold. An older server still running also drops an email's Reply-To, fails a template that reads `{{was.*}}` ("nothing fills"; set the message back to `queued` once every server is upgraded), and does not know a role's read limit. Emails with a QR code are queued in a newer form that an older worker dead-letters; every other email stays in the form both versions deliver.
  - **A lost race answers 409 `PUBLIC_SLOT_BUSY`.** A public write that lost to another writer at the same instant (the next number of a series, two writers on one row, a deadlock) used to answer 400 `PUBLIC_WRITE_REFUSED`; send it again. A public batch whose row is refused answers 400 `PUBLIC_WRITE_REFUSED` rather than 503. `PUBLIC_TOO_LATE` now reads "It is too late to make this change online."
  - **Lock waits end.** On Postgres, a write waiting for a slot's or a booking day's lock gives up after 10 seconds with 409 `CAPACITY_BUSY` or `BOOKING_BUSY`, as on MySQL. It used to wait as long as it took.
  - **`?code=` is refused.** A public list or availability read with `?code=` answers 400 `PUBLIC_QUERY_REFUSED`; a list used to ignore it. On Point of Sale's table availability, the new availability parameters are refused after the key is checked, so a bad key with one of them now answers 401.
  - **Point of Sale's slot limit.** A status step on a slot that is already over a lowered limit now goes through, and so does a bulk cancel. Everything else is judged as in 0.3.4.
  - **Creates nobody signed in for** through an entry with `anonymous` caps are also limited to 60 an hour from one visitor (409 `PUBLIC_LIMIT_REACHED`), and a per-address cap counts `ana+1@…` and Gmail's dotted spellings as one mailbox.
  - **Database details stay out of refusals.** On the staff data routes `UNIQUE_VIOLATION.details.detail` is always `null`: on Postgres it spelled out the other row's values, masked ones included. `constraint` stays.
  - **A child row under a locked parent** (Client Portal, Invoices) is refused with "…can be added only while…" when it is new, and `RECORD_LOCKED` carries `on: "create" | "change"`. The code and status are unchanged.
  - **A records-page save that changes a state** sends the state the form loaded. A row another screen has moved since is refused `STATE_MOVE_REFUSED`, where before it moved from wherever it was.
  - **`POST /exports` with an API key** answers 403 `FORBIDDEN`, not 500: an export belongs to a person.
  - **`GET /public/config`** answers `now`, the server's clock, and is never cached (`cache-control: no-store`).
  - **Three new reply fields.** `GET /bootstrap` answers `hasConnections`, true once any database is connected, so an empty home says there are no pages yet rather than asking for a database. A connection's schema lists each table's limits in `capacityRules`, each with its kind. In `GET /public/config`, an availability entry over a limit says which kind it answers in `capacity` (`slot`, `parent` or `night`); an app installed before this version answers without it until the app is next updated, and an update to the same version will do.
  - **Live updates follow role changes at once.** Each live update of a table is checked against the subscriber's roles when it is sent, so a role taken away holds from the next update. Card answers are also cached per venue day, so "today" moves at the venue's midnight.
  - **Grants for a least-privilege Postgres role.** A limit now reads the app's settings row whole (`SELECT *`), so a role granted only some of its columns needs `SELECT` on the whole table. The rows a limit counts from (ticket types, room types, a slot limit's hours) are read whole too. A total that climbs writes its parents' columns, and needs `UPDATE` on them: a write the role cannot finish is refused 403 `READ_ONLY_MODE` with `details.reason: "privileges"` before its first statement.
  - **Stricter manifest check.** An entry anyone may call cannot select a column marked personal, or read as personal by its name (say `personal: false` on one that is not). A copy, a stamp's copy or a formula that reads such a column lands it only in a column kept the same way, as the install already required: the check used to pass it, and the install then skipped the rule. Every released app passes.
  - **Packaging.** The npm package grows from about 19.3 MB to 20.2 MB. The server has a new runtime dependency, `qr`, and `@adminiumjs/public-client`, which had none, takes it for its new `./qr` entry; a page that does not import `./qr` bundles nothing more. Three dependencies move up a major version: nodemailer 10, intl-messageformat 12, and Electron 44 in the desktop app.
  - **Fixes.**
    - Installing an app that renames one of your tables out of its way no longer points the app's new links at your renamed table: Online Ordering over a Northwind-shaped database failed on Postgres and MySQL and was half-installed on SQLite.
    - A code rule on a column whose name reads as a secret (`link_token`) now makes its code. No released app is affected.
    - A formula, a copy or a stamp's copy into a column marked personal, reading personal data, is now written on install and on update. It was skipped when the column's own mark came after it, so the column stayed empty (a joined guest name, say). No released app is affected.
    - On SQLite a total over child rows is added up exactly: 1.500 × 0.33 now totals 0.50, as on Postgres and MySQL. A stored total is set right the next time one of its rows changes.
    - On Postgres an empty figure ranks last in a chart, as on MySQL and SQLite; it used to rank first. A ranking's `orderBy` now sets the main order; before, it only broke ties.
    - On MySQL and SQLite, hour and day buckets on the venue's clock stay right across a daylight-saving change.
    - Renaming a table in Studio carries the new name into the dashboard cards that read it.
    - A labelled KPI card at the default size keeps its value inside the card.
    - A board card with an empty `format.locale` no longer crashes, and an impossible `format.referenceTime` is refused instead.
- Updated dependencies [873dcfe]
- Updated dependencies [765bc4f]
- Updated dependencies [df59116]
  - @adminium/i18n@0.3.6
  - @adminium/ui@0.3.6
  - @adminium/charts@0.3.6
  - @adminium/tokens@0.3.6

## 0.3.5

### Patch Changes

- dd1c9c0: A Postgres table whose connection role is granted only some of its columns — `GRANT UPDATE (notes) ON tickets` — can now be edited. Forms show the columns the role may not set read-only and never send them: on an edit, the columns it may not update; on a new record, the columns it may not insert. A write that names such a column anyway is refused with 403 `READ_ONLY_MODE` listing the columns, before it reaches the database. A column Adminium fills on its own — an `updated_at` it stamps on every edit — is left out when the role may not write it, where it used to make the database refuse every save of the table. This holds for every write, not only the record form's: line items, imports, automation steps, the public API and project code. Line items send an existing row without the columns the role may not update, and a new one without those it may not insert.
- d12f866: Saving a record's edit form sends only the fields that changed. It used to send every field the form showed, so saving one field wrote the whole row back as it stood when the form opened — a status another person changed meanwhile, a total a trigger updated, a column a job fills, all silently put back. A field left as it was is now neither sent nor checked, so a record kept from before a column became required can be saved without filling it; a field that a change on the form makes required (a person, once the event is marked away) is still checked. Values are compared as they would be sent, so a price the database returns as `12.50` is unchanged when it still reads `12.5`, and a date left alone can no longer shift by a day. An edit of a record's links or line items alone is saved without touching the record's own fields, and saving with nothing changed writes nothing: no `updated_at` stamp, no automations, no Undo. A new record still sends every field.
- 045e3ab: A Postgres `text[]` or `varchar[]` column is edited as a list. The form showed it as a plain text box holding the array's text, and saving anything typed there failed, because Postgres reads `red,blue` as no array at all. Such a column is now marked a list when its page is generated or its table's facts are read, the form edits it as chips — one per item, duplicates refused, at most fifty — and it is saved as the database's own array. MySQL and SQLite have no array columns, so nothing changes there.
- Updated dependencies [2dfe2f8]
- Updated dependencies [625f9ab]
  - @adminium/i18n@0.3.5
  - @adminium/charts@0.3.5
  - @adminium/tokens@0.3.5
  - @adminium/ui@0.3.5

## 0.3.4

### Patch Changes

- 4d26196: Text holding the character U+0000 (often pasted in from another program, invisible on screen) is refused on every engine, from every door a row is written through: a form, a bulk edit, an import, an automation, project code and the public API. Postgres cannot store it, so a save there failed with a server error, while MySQL and SQLite kept a value no Postgres copy of the data could hold. Now it is refused before anything is sent to the database, in any column and anywhere in a JSON value, with the column named: `422` `VALIDATION_FAILED` with the field's code `invalid-character`, which the record form shows under the field, and an import reports the row. The same character in a request's path or query (an id, a search, a filter, a sort) was a server error on Postgres too, and read as something else on the other two: every API request is now refused `400` for it before anything reads it, naming the parameter (`PUBLIC_QUERY_REFUSED` with `params.parameter` on the public API). So is a request body bound for Adminium's own store (a person's name, a role, a setting, a page's title), which on a Postgres store was a server error too, naming the field; a row's values keep the column-named refusal above.
  
  A public create refused by a column's own rules now says which column and why, so a public form can mark the field instead of saying only that something was refused. `PUBLIC_WRITE_REFUSED` carries `params.column` and `params.reason` when the value was too long, not in the format the rule asks for, left empty, or held U+0000, in a column the entry lets the caller write; a change is told the same except for an empty column, and a batch adds the row's `index`. A value another row already holds, one pointing at a row that is not there, and one outside a list still name no column: those would tell a stranger what the table holds.
  
  A void invoice can let go of what it billed. A child a document's states lock may take `release: { "when": ["void"], "columns": ["time_entry_id"] }`, in a state no move leaves: while the invoice is void, its line may empty those columns and change nothing else, so the time or purchase can go on the next invoice. Before this a void invoice's line was locked for good, and so was the time it had billed. And a child may keep the row its link points at: `lockLinked: { "time_entry_id": ["hours", "date"] }` refuses a change to the time's hours while a line on an invoice that is not void bills it (`409` `RECORD_LOCKED` naming the column, on every door, an undo included), and the time's record page draws those fields read-only. A line written at the same moment as a change to the hours it copies is refused with `WRITE_CONFLICT`, to be made again, so it never bills hours the time no longer has. An app built on the Invoices & Receipts shape may add both on the columns it adds to the shape's lines.
  
  A number an email says is written in the digits of the language it is sent in, like the amounts and dates beside it: the days an invoice is late (`{{invoice.due_on.days_since}}`), the minutes a sign-in link or code works, the minutes a password reset link works, the days an invitation works, and the hours before a booking and the size of its party in a booking confirmation. An Arabic reminder read «متأخرة 47 يومًا» beside an amount in Arabic digits. English emails read exactly as before, and a code the reader types back stays in Latin digits.
  
  Someone whose roles open only an app's own screens was refused the rest of the API only when a request spelled `/api/` literally: `/%61pi/v1/roles` reached the same route past the check, answered by the route's own permission check instead. The check now goes by the route a request reaches, however it is spelled. A request body nested more than 64 levels deep is refused `400` unread.
- Updated dependencies [4d26196]
- Updated dependencies [4d26196]
- Updated dependencies [4d26196]
  - @adminium/i18n@0.3.4
  - @adminium/charts@0.3.4
  - @adminium/tokens@0.3.4
  - @adminium/ui@0.3.4

## 0.3.3

### Patch Changes

- 1e00e94: A column can be required only for some values of another column of its row: `"requiredWhen": { "column": "kind", "in": ["away"] }` asks for `person_id` on an away event and not on one in the office. A create or an update that leaves the column empty while the other column holds one of the values is refused on every door (a form, a bulk edit, an import, an automation, an outbox's change) with 422 `VALIDATION_FAILED` and the code `required` on the column, and on the public API with its one refusal. Moving the other column to one of the values over an empty column is refused too. A create that leaves the other column out is judged by that column's database default. A yes is a yes in any spelling (`on`, `y`, ` true`, `1`), and on MySQL a text value is compared as MySQL compares it (`AWAY ` is `away`). An edit that changes neither column is not judged, so a row kept from before the rule can still be edited, in the record form too. Two people changing the same row at once cannot together leave it breaking the rule: the second write is refused. Studio refuses the rule beside `required`, on a column Adminium fills, or with a value the other column's own list does not have, as the manifest does, and a yes or a no for a number column on Postgres or MySQL. A number written to a number column there stays a number, whatever a rule lists. The record form marks the field required as soon as the other column holds one of the values, including a yes read back as `1`.
- Updated dependencies [69ba57d]
  - @adminium/i18n@0.3.3
  - @adminium/charts@0.3.3
  - @adminium/tokens@0.3.3
  - @adminium/ui@0.3.3

## 0.3.2

### Patch Changes

- @adminium/charts@0.3.2
  - @adminium/i18n@0.3.2
  - @adminium/tokens@0.3.2
  - @adminium/ui@0.3.2

## 0.3.1

### Patch Changes

- b1e2d35: A page link's filters can count days from today (`gte:today-30`) and compare a time to now (`before:now`), and every list template — inbox, master-detail, directory, board, calendar, scheduler, files and logs — applies them and shows them as chips.
- 9733a1c: A dashboard card's window can reach forward ("due today or later"), a page link can carry filters the list applies and shows as chips, a page can link to its app's staff screens, and KPI cards gain seven icons.
- Updated dependencies [3788045]
- Updated dependencies [7426bc4]
- Updated dependencies [b1e2d35]
- Updated dependencies [85e813a]
- Updated dependencies [9733a1c]
- Updated dependencies [94b24f9]
- Updated dependencies [f8af340]
- Updated dependencies [4ca20c3]
  - @adminium/i18n@0.3.1
  - @adminium/charts@0.3.1
  - @adminium/tokens@0.3.1
  - @adminium/ui@0.3.1

## 0.3.0

### Patch Changes

- d3a8058: **Calendar pages plot by the right columns and open the page's own form; a few app fixes.**
  
  - A calendar opens on the month today falls in, and its day list on today. It used to open on a
    fixed month from the demo data, or on the month most rows were in.
  - An app can name a calendar's columns in its page's `config.calendar` (`start`, `end`, `title`,
    which may read through a foreign key such as `patient_id.name`, and `category`). Without it, a
    table with a booking rule is plotted by the booking's start instead of the first date in the
    table. On a page with a form, **Add event** and a click on an empty day open that form, with the
    day filled in.
  - KPI cards on calendar, scheduler, board, queue, log and directory pages read money in the
    connection's currency, as dashboard cards already did.
  - A link table with its own `id` and two foreign keys counts as a link between the two tables, so
    a chips field over it ("Visit types they do") reads and saves its rows. A form field may name
    the link table. A designed field that cannot be shown now says so in the form, and the install
    report and the server log name a field the install could not bind.
  - A create replies with the row as stored, its totals and balance included. It used to reply
    before they were added up, so a new visit showed no balance.
  - An app's email with no address on the row goes to the person the row links (or a first visit's
    own address), and the address is written into the row. A recipient whose language is not one of
    Adminium's gets the nearest template, with dates and times written their own way: `en-GB`
    reads "09:30".
- 64a1f12: **Dashboard cards speak the page's language and lead somewhere.**
  
  - A KPI card with a link is one button that opens it; nine new icons for front-desk cards.
  - A chart grouped by a link names each group by the row it points at ("Dr Rao", not 7), under
    your read and masking; a choice column's groups and record-list cells use its labels.
  - Money cards use the connection's currency unless they name their own.
  - A dashboard can end its day controls with one link ("Open the desk").
  - Card titles can carry translations, picked by the page's language.
  - A choice column's value labels an app ships in several languages are read in each person's own:
    a status pill, a chart legend and a form's choices say "Wartend" to a German reader and
    "Waiting" to an English one. A card that lists its own columns takes them from the answer too.
    Labels installed before stay as they were until the app is updated. A page's list, record,
    master-detail, queue and calendar say them too, as do the words of an inline list of allowed
    values in the form, the filters and the list; a page that names its own words keeps them.
- ab31a89: **App manifests can name their tables and columns in every language, and dashboards gain a day control.**
  
  A manifest's tables take `label`, `labelPlural` and `keyField`, its columns a `label`, and enum
  columns a label per value — plain text or a map keyed by language. Forms, grids, filters and
  dashboard cards use them, in the viewer's language.
  
  A dashboard page can show **Today / Yesterday / This week / Pick a day**; every card reads the
  chosen day on the venue's clock, and hourly bars are labelled by hour. `SegmentedControl` takes
  an `itemClassName`.
  
  Fixes: SQLite boolean updates, a SQLite `now` default on the server's wall clock, SQLite schema
  edits after another program changed the database, a public key's scope refreshing when the
  connection's time zone or currency changes, and a revoked key no longer answering after an
  uninstall.
- Updated dependencies [64a1f12]
- Updated dependencies [d3a8058]
- Updated dependencies [d3a8058]
- Updated dependencies [64a1f12]
- Updated dependencies [d3a8058]
- Updated dependencies [64a1f12]
- Updated dependencies [64a1f12]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [c451e7d]
- Updated dependencies [ae41762]
  - @adminium/i18n@0.3.0
  - @adminium/ui@0.3.0
  - @adminium/tokens@0.3.0
  - @adminium/charts@0.3.0

## 0.3.0-rc.4

### Patch Changes

- ab31a89: **App manifests can name their tables and columns in every language, and dashboards gain a day control.**
  
  A manifest's tables take `label`, `labelPlural` and `keyField`, its columns a `label`, and enum
  columns a label per value — plain text or a map keyed by language. Forms, grids, filters and
  dashboard cards use them, in the viewer's language.
  
  A dashboard page can show **Today / Yesterday / This week / Pick a day**; every card reads the
  chosen day on the venue's clock, and hourly bars are labelled by hour. `SegmentedControl` takes
  an `itemClassName`.
  
  Fixes: SQLite boolean updates, a SQLite `now` default on the server's wall clock, SQLite schema
  edits after another program changed the database, a public key's scope refreshing when the
  connection's time zone or currency changes, and a revoked key no longer answering after an
  uninstall.
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
  - @adminium/i18n@0.3.0-rc.4
  - @adminium/ui@0.3.0-rc.4
  - @adminium/charts@0.3.0-rc.4
  - @adminium/tokens@0.3.0-rc.4

## 0.3.0-rc.3

### Patch Changes

- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
- Updated dependencies [ae41762]
  - @adminium/i18n@0.3.0-rc.3
  - @adminium/tokens@0.3.0-rc.3
  - @adminium/ui@0.3.0-rc.3
  - @adminium/charts@0.3.0-rc.3

## 0.3.0-rc.2

### Patch Changes

- @adminium/charts@0.3.0-rc.2
  - @adminium/i18n@0.3.0-rc.2
  - @adminium/tokens@0.3.0-rc.2
  - @adminium/ui@0.3.0-rc.2

## 0.3.0-rc.1

### Patch Changes

- @adminium/charts@0.3.0-rc.1
  - @adminium/i18n@0.3.0-rc.1
  - @adminium/tokens@0.3.0-rc.1
  - @adminium/ui@0.3.0-rc.1

## 0.3.0-rc.0

### Patch Changes

- Updated dependencies [c451e7d]
  - @adminium/i18n@0.3.0-rc.0
  - @adminium/charts@0.3.0-rc.0
  - @adminium/tokens@0.3.0-rc.0
  - @adminium/ui@0.3.0-rc.0

## 0.2.9

### Patch Changes

- Updated dependencies [ad014d7]
- Updated dependencies [962671c]
  - @adminium/i18n@0.2.9
  - @adminium/charts@0.2.9
  - @adminium/tokens@0.2.9
  - @adminium/ui@0.2.9

## 0.2.8

### Patch Changes

- Updated dependencies [7b0e544]
- Updated dependencies [3d627e5]
- Updated dependencies [3d627e5]
  - @adminium/i18n@0.2.8
  - @adminium/charts@0.2.8
  - @adminium/tokens@0.2.8
  - @adminium/ui@0.2.8

## 0.2.7

### Patch Changes

- @adminium/charts@0.2.7
  - @adminium/i18n@0.2.7
  - @adminium/tokens@0.2.7
  - @adminium/ui@0.2.7

## 0.2.6

### Patch Changes

- 9f47a62: **The generated chat page answers as itself, and stays live.** Two defects on
  the one page whose whole purpose is replying to somebody.
  
  A staff reply stamped **no author**. The composer's insert wrote the body and
  the conversation key and nothing else, so nothing came back for the page's own
  "is this mine" check to match — and every message an operator sent rendered on
  the *other* side of the thread. The send now stamps the signed-in user's e-mail
  into whichever author column the table has.
  
  `toChatMessages` also reads a **sender-kind** column, where the table has one,
  *before* falling back to matching the author's name. That ordering is the
  security half: an author name is writable by an anonymous visitor through the
  public surface, and without it somebody typing a support agent's address into
  their own name field would appear on the agent's side of the agent's own inbox.
  A sender kind is stamped server-side and cannot be. The detection vocabulary is
  deliberately the narrowest in the module — `role`, `type`, `direction` and
  `kind` are all refused, because this column decides which side of a thread a
  bubble lands on and a false positive would re-side an app's whole history.
  
  The page also **subscribes** to its two tables' live channels now. It always
  claimed to; the invalidation map did fire on such an event, but nothing had
  opened the channel, so the frames went to a socket the page was not on. Both
  tables, because the two halves move on different writes: a message moves the
  thread, and the same exchange moves the rail's preview, timestamp and unread
  count.
  
  Studio's scope editor documents the two `$generate` sentinels under the scope
  document field, in all eight locales.
- Updated dependencies [ce438a0]
- Updated dependencies [ce438a0]
- Updated dependencies [9f47a62]
- Updated dependencies [f73fffc]
- Updated dependencies [f2fd258]
- Updated dependencies [3a38695]
- Updated dependencies [cb398f1]
  - @adminium/i18n@0.2.6
  - @adminium/charts@0.2.6
  - @adminium/tokens@0.2.6
  - @adminium/ui@0.2.6

## 0.2.5

### Patch Changes

- @adminium/charts@0.2.5
  - @adminium/i18n@0.2.5
  - @adminium/tokens@0.2.5
  - @adminium/ui@0.2.5

## 0.2.4

### Patch Changes

- @adminium/charts@0.2.4
  - @adminium/i18n@0.2.4
  - @adminium/tokens@0.2.4
  - @adminium/ui@0.2.4

## 0.2.3

### Patch Changes

- 7e5f704: A data connection can now be PAUSED instead of deleted.
  
  Deleting was the only way to stop Adminium touching a source database, and it
  takes the generated pages with it — so "turn this off for the migration
  window" and "I am done with this database" had one button between them. Studio
  → Data connections now carries a Pause/Resume action per card.
  
  The state is a new `adminium_connections.disabled_at` column (meta wave 0019),
  deliberately NOT a `status` value: `status` is a health reading and every
  connection test overwrites it, so a pause folded into that enum would be
  silently undone by the next successful probe — and a connection that was
  FAILING when it was paused would lose that reading on the way. Health is
  observed, a pause is intended; two facts, two columns, and the card can say
  "paused, and it was failing when you paused it". The timestamp (rather than a
  boolean) is what lets the card say *how long* — a source paused for an hour
  during a migration and one paused five weeks ago and forgotten are the same
  boolean and very different situations. NULL means serving, so no backfill.
  
  Enforcement is at the source-database boundary, not in the UI that offers the
  button. `ConnectionManager.data/dataAdapter/introspectAdapter` refuse with a
  new 503 `CONNECTION_DISABLED`, which is what covers every caller with no
  operator in the loop: scheduled reports, export and import jobs, quick search,
  widget refreshes and the public API. The check runs ahead of the pooled-handle
  cache on every call, because the pool is process-local and a pause is a row in
  the meta store — checking only on a cold open would leave a warm handle in a
  second server process serving a source somebody had switched off. Pausing also
  disposes the pool, so a paused connection holds no sockets open. `mustFind`
  deliberately does NOT refuse: Studio has to be able to read and resume the row.
  
  - `PATCH /api/v1/connections/:id` accepts `disabled`, audited under its own
    `connection.disable` / `connection.enable` actions. Omitted leaves the pause
    alone, so a rename never resumes a source by accident.
  - `POST /connections/:id/test` and `/introspect` refuse while paused — the
    introspect refusal lands before the job is enqueued, so the operator is told
    while they are still looking rather than by a job that fails out of sight.
  - The public API maps the refusal to its own `PUBLIC_UPSTREAM_UNAVAILABLE`:
    that surface's callers are the tenant's customers, who cannot resume
    anything and should not learn the operator switched a database off.
  - A paused connection's pages leave the SIDEBAR, and every other surface that
    enumerates pages with them: the command palette, G-chord jumps, the 404's
    suggestions, and the page pickers in scheduled reports, exports and imports
    (all of which read `flattenNav(bootstrap.nav)`). They leave `hiddenPages`
    too — that list is still enumerated by record-page related tabs and
    cross-links, and a paused source must be enumerable by nothing. Quick search
    drops the connection from its candidate set rather than dialling it and
    degrading every table to a `partial: true` group.
  - They travel in a new `pausedPages` bootstrap field read by exactly one
    caller: the `/p/<slug>` URL resolver. A bookmark, or a tab that was open when
    the pause landed, renders the `connection-paused` state instead of a 404 —
    the page has not gone, its database has.
  - Pausing publishes on the `config-changed` realtime channel, so every signed-in
    session drops its bootstrap cache. The operator who flips it is rarely the
    only person looking at the sidebar.
  - Pages over a paused connection get a new `connection-paused` system state
    and a matching template panel — "This connection is paused", calm tone, and
    no Retry button, because retrying cannot change the answer until a person
    resumes it. The four data templates that render an error panel share one
    `describeDataError` helper for it.
  - The desktop runtime chip stops counting a paused remote as either reachable
    or offline; the hub's "healthy" count drops it and the header says how many
    are paused, but only when some are.
- 8ed7972: Fix the Email Templates builder rendering an empty canvas for every stored template.
  
  The surface was non-functional in both directions on every install, and had been
  since it shipped. `apps/server/src/email/render.ts` owns a closed six-kind
  vocabulary — `email.heading`, `email.text`, `email.button`, `email.divider`,
  `email.spacer`, `email.footer` — and that is what `seedBuiltinEmailTemplates`
  writes to `adminium_email_templates` at every boot and what `renderEmail` turns
  into MIME. The builder canvas knew a different vocabulary entirely: the 22
  `block-*` document ids (`block-line-items`, `block-tax-breakdown`,
  `block-qr-pay`, …). The intersection was empty.
  
  So `emailDoc.ts` classified every block of every seeded row as `unknown`,
  `blockOrder` came out `[]`, and the editor opened on "No blocks yet" for all 24
  rows a fresh install seeds (3 built-ins × 8 compiled locales). The reverse trip
  failed the same way: the palette could only offer `block-*` ids, `renderEmail`
  skips any kind outside its vocabulary, so anything an admin added was saved,
  shown as saved, and then silently dropped on send.
  
  **Neither half ever failed loudly, and that is why CI stayed green.** An
  unrecognised kind is *skipped* on both sides — deliberately on the server, where
  throwing would turn a stale row into a 500 on the password-reset path and lock
  someone out of their own account. The only coverage the surface had fed it
  hand-written docs made of `block-highlight-box` / `block-contact`, ids the canvas
  already knew and the mail renderer never did, so the one broken thing was the one
  thing nothing exercised.
  
  **The canvas moved to `email.*`, not the other way round.** The stored
  vocabulary is the wire format of a production table and of sent mail; the
  `block-*` set is a UI list. Changing code is free, migrating seeded rows in every
  install is not. A mapping between the two was never an option either: the 22
  document blocks contain no heading, paragraph, button, divider, spacer or footer,
  so nothing could express a transactional email, and a lossy round trip would have
  written `block-*` into stored rows — upgrading a broken editor into one that
  blanks real password-reset mail. The Email Templates comp settles it too: its
  inspector is Heading / Body paragraphs / Call-to-action / Footer text, and the
  five ecommerce modules that `DOC_TYPE_BLOCKS.email` used to hold are the comp's
  *optional* rail. They are still there, one click down the palette.
  
  Six canvas blocks back the kinds (`BlockEmail.tsx`). They read the stored payload
  bare rather than through `rowOf`, because that payload is the template entry's own
  `data` object and wrapping it would mean rewriting what the server sends.
  `email.button` renders as a styled span plus its destination in mono, not an
  `<a href>`: this is a preview inside an editor, a real link would navigate away on
  the click meant to select the block, and the href is usually an unresolved
  `{{resetUrl}}`. The heading renders as a weighted `<p>` carrying `data-level` —
  the canvas already emits an `<h3>` block label, so a real `<h1>` inside it would
  invert heading order on every template.
  
  **Payloads are now keyed by instance id, not block id.** Repeated kinds are the
  ordinary case here — `password-reset` has an `intro` paragraph and a `notice`
  paragraph, both `email.text` — and block-keyed storage collapses the two, showing
  one sentence twice while the other is unreachable. `blockDataForInstance` reads
  the instance id first and falls back to the block id, so no existing invoice or
  report doc changes shape. For the same reason the canvas now emits
  `blockInstanceOrder` alongside `blockOrder`: two instances of one kind produce an
  identical sequence of block ids, so "swap the two paragraphs" was a silent no-op.
  
  Because `apps/server` may not import `@adminium/widgets` and there is no runtime
  package both depend on, the vocabulary crosses that boundary the way the LLM
  allow-lists already do — declared on each side, held identical by
  `scripts/check-email-block-vocab.mjs` in CI. The gate compares both lists in
  order, checks each kind actually reaches a renderer on both sides, and checks
  that `BLOCK_IDS` still spreads `EMAIL_BLOCK_KINDS`: an earlier draft that compared
  only the two lists passed happily while `isBlockId` rejected all six kinds, which
  is the exact failure being fixed.
  
  Regression coverage runs a row copied verbatim out of a seeded install's meta
  store through `emailDoc.ts` into the rendered page, and asserts six block
  instances, two distinct paragraphs, a byte-identical round trip, and no empty
  state. The server side asserts every vocabulary kind renders non-empty HTML, that
  the real `builtins.ts` seed emits only vocabulary kinds in all eight compiled
  locales, and that an unknown kind is still skipped rather than thrown on.
- ac3f5e7: FK chips in generated grids now show the referenced record's display value
  ("Drift & Fern") instead of the raw foreign-key id ("5"), wired through the
  existing `lookup=` machinery — no new server surface.
  
  The grid spec's `fk` block always defined `displayKey` (a row key carrying a
  pre-joined display value) but nothing ever populated it, so `FkChipCell` fell
  back to the raw id on every generated page and owners added a separate linked
  column just to see who a row points to. The missing fact was the referenced
  table's display column, which only the generator knows:
  
  - The crud composer stamps a new optional `fk.display` — the referenced
    table's classified display column — into each FK column spec, from a
    `displayColumns` map (`crudDisplayColumns`) built over the included
    candidate model. Stamping is pre-checked at generation time: skipped when
    the referenced display column is secret (the server hard-422s lookups on
    secret identifiers), when it IS the referenced column, and when the derived
    alias would shadow a real source-table column or break the server's alias
    grammar.
  - The dashboard interpreter (`withFkDisplay`) turns each `fk.display` into a
    `lookup=<name>__display:<name>.<display>` read param and stamps
    `fk.displayKey` so the chip picks the joined value up — on list pages,
    record pages, and record-page related tabs. Explicit lookup columns keep
    absolute priority inside the server's MAX_LOOKUPS=12 budget; derived params
    only spend what is left and drop deterministically (with a console note)
    beyond it. A column already covered by an explicit single-hop lookup of the
    same display value reuses that alias instead of spending budget on a twin.
  - Masking degrades honestly: a PII display column the caller may not read
    arrives as `null` + `_masked`, and the chip falls back to the raw id —
    never a blank chip.
  
  The field is optional and regeneration-composed: stored pages predate it and
  keep today's raw-id fallback untouched until their next regeneration (whose
  `generatedHash` move rewrites untouched generated pages in place — that hash
  move is the delivery mechanism, and the northwind baseline was re-recorded in
  this change to pin it). Columns re-added through the Studio column manager
  stay unstamped until regeneration — the schema reply does not carry the
  referenced table's display-column pick.
- 9e1adf7: Fix: the six email blocks all drew the same placeholder glyph.
  
  `BLOCK_KIND_META` names an icon slug per block and `PageBuilder`'s `BLOCK_ICONS`
  maps that slug to a component, with `?? SquareDashed` behind it. The email
  flavour's message rail — Heading, Paragraph, Call-to-action, Divider, Spacer,
  Footer — was added to the registry without being added to the map, so all six
  fell through to the default. Seven of the seventeen rows in the email palette
  drew an identical dashed square (the six, plus `block-highlight-box`, which
  names that glyph on purpose), and the six sat adjacent at the top of the list
  where the difference matters most.
  
  Cosmetic rather than broken: every row keeps its own text label, and the glyph
  is `aria-hidden`, so a screen reader was never affected. But it is six controls
  a person has to read one by one in a rail designed to be scanned.
  
  The six entries are direct named lucide imports, like the other twenty-two, so
  they ride in the page-builder's own lazy chunk. The dashboard's entry chunk
  grows by four bytes gzipped — those bindings are already in it for an unrelated
  reason (`gen-icon-core.mjs` sweeps this file's `icon:` literals into the
  statically-imported core set, which is its own problem and not this one).
  
  **And a test that can see it.** Nothing could, before: the registry test asserts
  only that the slug is kebab-shaped, so six unmapped-but-well-formed slugs passed
  it; VRT skips this template because `PageBuilder.stories.tsx` carries no `vrt`
  tag, so the story that renders the defective palette is never screenshotted; and
  axe cannot see a glyph marked `aria-hidden`. Every palette row on every doc type
  that has one is now rendered and checked.
  
  The assertion is "draws the placeholder if and only if it asked for the
  placeholder" rather than "the rendered class matches the slug", and the
  difference is load-bearing. Written the strict way it failed immediately on
  `bar-chart-3`, which renders `class="lucide lucide-chart-column"` — a deprecated
  lucide alias, still a legal named import, still the right glyph. A class-equality
  check would have been red on a name that is fine, and the fix for it would have
  been to break something.
- Updated dependencies [36fb706]
- Updated dependencies [4d68dc9]
- Updated dependencies [4d68dc9]
- Updated dependencies [36fb706]
- Updated dependencies [7e5f704]
- Updated dependencies [8ed7972]
- Updated dependencies [37c99f2]
- Updated dependencies [9e1adf7]
- Updated dependencies [9e1adf7]
  - @adminium/i18n@0.2.3
  - @adminium/ui@0.2.3
  - @adminium/charts@0.2.3
  - @adminium/tokens@0.2.3

## 0.2.2

### Patch Changes

- 0664dd4: Burn 43 accessibility violations down to zero, and ratchet the baseline from 112
  to 69.
  
  The distinction from the previous move matters: 162 -> 112 was ~85%
  re-measurement, where fingerprints left because the harness changed. All 43 here
  left because component code changed, each verified gone by re-running the sweep
  against a freshly built Storybook rather than by editing the baseline.
  
  **20 `nested-interactive` — DocumentCanvas.** Every block was wrapped in
  `role="button" tabIndex={0}` to get click-to-select. That role is
  children-presentational, so the line-item table, its four column headers and its
  qty/rate inputs were stripped from the accessibility tree and the entire block
  announced as the single string "block-line-items, button, not pressed". The
  wrapper is now inert and selection rides a real `<button>` named from the block's
  own visible, localized heading — so the table is a table again, the headers
  associate with the inputs, and Enter/Space work natively instead of through a
  handler that had to guard against stealing Space from a number input.
  
  **12 `aria-valid-attr-value` — TabBar.** The strip renders no `TabsContent` by
  design, but Radix's Trigger emits `aria-controls` pointing at a panel id
  unconditionally, so every selected tab advertised a relationship to an element
  never in the DOM. axe skips a dangling IDREF on `aria-selected="false"`, which is
  why this was 12 fingerprints rather than 60.
  
  **11 `color-contrast`.** Three wrapper `opacity` utilities dragged informational
  text sitting beside operable controls to 2.21–3.29:1 — including the product's
  primary `--fg` token failing AA purely from a container — on exactly the text
  someone reads to decide whether to re-enable a dormant webhook or policy. WCAG's
  inactive-component exemption does not apply to content beside a live Switch. The
  loyalty banner also moved off the accent tint, where its headline number was the
  least readable text in the block at 4.42:1.
  
  Two `qa-widget-states` entries were deliberately NOT pruned: they did not
  reproduce before this change either, so there is no evidence they are fixed
  rather than sitting below axe's 13px overflow buffer on this machine.
- 2516a82: Make the two genuinely-clipping scroll containers keyboard-reachable — baseline
  49 → 29, and `scrollable-region-focusable` reaches zero.
  
  Unlike the gantt canvas, whose overflow was a phantom from one unclamped marker,
  DiagnosticsReadout and ValidationIssuesList really do clip content: a
  keyboard-only operator could read the first four checks of a failing connection
  and not the one that failed.
  
  `useScrollRegion` attaches the tab stop CONDITIONALLY — it measures and applies
  `tabIndex`/`role` only while the container actually overflows, so a resize that
  removes the clipping removes the stop. That matters beyond tidiness: four
  scrollers already carrying `role="region" tabIndex={0}` in this repo have zero
  overflow in their own stories, so they ship four dead tab stops and four spurious
  landmarks today. The blanket fix would have added 38 more.
  
  No `+13` fudge against axe's overflow buffer. An earlier design mirrored it so
  "the gate and the product agree"; they do not — axe fired on the gantt at 12px,
  so a 13px threshold would leave a flagged node without a stop.
  
  Regions are named by the WidgetFrame heading id (new `WidgetHeadingContext`)
  rather than an invented string, so a screen reader announces the words already on
  screen — "Connection check", not a second vocabulary — and this adds **zero i18n
  keys**. That is deliberate: the previous batch of aria-label keys shipped as
  literal English into seven locales while labelled machine-translated.
  
  The list passes no `role`: an explicit one would override the `<ul>`'s implicit
  `role="list"` and destroy the "list, N items" announcement.
- 8477a70: Close the last nine axe fingerprints — the baseline is now empty.
  
  **GlobalSearch (2, the only criticals left).** The dropdown rendered a Radix
  `PopoverTrigger` onto a `div`, emitting `type="button"` and `aria-haspopup` onto
  an element with no button role. It is a `PopoverAnchor` now, and the field is a
  real combobox: `role="combobox"`, `aria-expanded`, and `aria-controls` /
  `aria-activedescendant` emitted only while the listbox exists. It also gained the
  keyboard model it never had — arrows with wrap, Home/End, Enter, and an Escape
  that actually closes, which it could not before because `onOpenChange` was absent
  and Radix's dismiss path had nowhere to write.
  
  **TopMoversList (2).** Not a missing tab stop — a layout defect. A fixed-width
  delta column plus a `shrink-0` sparkline overflowed the row by 6px, clipping the
  value. A container query drops the sparkline below 20rem of container width:
  measured 274 → 268px, zero overflow. Adding `tabIndex` would have satisfied axe
  while leaving the content clipped.
  
  **The other five were never live.** Already fixed by the opaque-chip work, and
  still reported only because widget stories bundle `@adminium/ui` from its built
  `dist` while ui stories use `src` — the Storybook build predated the dist
  rebuild, so one sweep measured two different `Badge` implementations. The rebuild
  order is now recorded in the baseline.
  
  Two regressions the combobox work introduced, both invisible to axe because the
  story renders with the panel closed: the keyboard cursor was a 10% tint at ~1.1:1
  against the panel — the only indication of where Enter would go — and the match
  highlight composited over the active row's own tint, dropping below AA. The
  cursor now carries an accent rail as well as a solid tint, and the highlight uses
  weight and an underline instead of a background.
  
  Also fixes a Rules-of-Hooks violation introduced earlier the same day:
  `ValidationIssuesList` called `useScrollRegion` after its empty-state early
  return, so a populated list going empty threw "Rendered fewer hooks than
  expected".
  
  Adds a gated `selection` group to the token contrast check (240 pairs): `::selection`
  set a background and left the foreground to whatever text was dragged across, so
  the pair was undefined by construction.
- cca257b: Give the gantt bar's progress-% label its own opaque plate, clearing the largest
  remaining `color-contrast` group in the sweep (16 fingerprints).
  
  The label was painted `text-fg-muted` — a token sized for the grey TRACK — while
  it physically sits on the solid tone FILL, six pixels in from the bar's start
  edge. The `task.pct > 55 ? 'text-accent-fg' : 'text-fg-muted'` ternary that was
  meant to catch this is a PERCENTAGE proxy for a PIXEL question, and it is wrong
  at most bar widths: on any bar more than a few dozen pixels wide the label is
  over the fill long before the fill reaches 55%. Composited from the token CSS,
  `--fg-muted` on the tone fills measures 1.01:1 (dark `--pos`) to 2.16:1 (light `black` accent; 1.71:1 on light
  `--pos`) across the tones and all eight accents, and 1.29:1 on the neutral
  `--fg-subtle` fill in both themes — against a 4.5:1 floor for 10px bold text.
  
  No better threshold exists to reach for. The fill is a percentage of a
  flex-sized bar, so the component cannot know where the label lands without
  measuring at runtime. Two alternatives were tried and rejected: a `clip-path`
  two-copy scheme (the var lives on the fill, not the bar, so it computed to
  `none`; axe ignores `clip-path` and `color-contrast` runs `excludeHidden: false`,
  so the hidden copy counted too — 3 violating nodes became 4), and an
  `aria-disabled`/opacity dodge, which silences the rule without moving a pixel.
  
  So the label stops depending on what is behind it. An inner
  `rounded-sm bg-surface px-1` span puts one known opaque token under the text
  regardless of tone, accent, fill percentage or bar width: `--fg-muted` on
  `--surface` measures **8.75:1 in light and 9.25:1 in dark**, identical in every
  accent. Over an unfilled stretch the plate is 1.13:1 against the `--surface-3`
  track, i.e. all but invisible — so bars that read fine before still look the
  same, and only the label sitting on colour gains a visible chip.
  
  For a sighted low-vision user this is the difference between a number that is
  there and a number that is not: at 1.0-1.7:1 the densest datum in the widget was
  effectively unreadable at any zoom or contrast setting, and it now reads at the
  same strength as the task name in the gutter beside it. Assistive-technology behaviour is **unchanged** either way — the bar has
  always carried `role="img"` with an aria-label of `"label · pct"`, so the visual
  label is decorative and was never the accessible name. No 1.4.11 non-text floor
  attaches to plate-against-fill for the same reason.
  
  The bar's `overflow-hidden` and the milestone/today-line clamps
  (`min(…, calc(100% - 14px))`, `calc(100% - 2px)`) are untouched — those close a
  different defect (a phantom horizontal scroll) and must not regress.
- cca257b: Clear the gantt canvas's 16 `scrollable-region-focusable` violations by removing
  the overflow rather than by making the region focusable — baseline 69 → 53.
  
  The obvious reading is that the timeline is too wide for its card and a keyboard
  user cannot scroll to the rest of the project. Measured, that is false: at the
  sweep's own viewport the canvas is 746px against a 734px client width. The 12px
  comes from ONE absolutely-positioned milestone diamond placed at ~100% with no
  clamp, so its rotated bounding box hangs past the right edge.
  
  That distinction decides the fix. Adding `tabIndex` would have put a keyboard
  stop — and, in the version first proposed, a landmark — on a region containing
  nothing to reach, which satisfies axe while making the product slightly worse to
  navigate. The same proposal would have added 38 such stops across four families.
  Clamping the marker to `calc(100% - 14px)` removes the phantom scroll, so there
  is no scrollable region left to be unreachable.
  
  The today-line marker is clamped the same way (`calc(100% - 2px)`): a project
  whose current date lands on the last day would otherwise reintroduce the
  identical defect from a different direction.
- 8477a70: Make `global-search`'s header dropdown a real combobox, clearing the last two
  CRITICAL `aria-allowed-attr` violations in the axe baseline.
  
  The field was wrapped in a Radix `PopoverTrigger`, which stamps
  `type="button"`, `aria-haspopup="dialog"` and `aria-expanded` onto a plain
  `<div>`. A screen reader therefore announced the search box as a dialog trigger
  sitting on an element that cannot be activated at all — the two fingerprints
  axe was reporting, and only the visible symptom of a panel nobody could work:
  
  - **Escape was inert.** `open` was derived from the query alone, so Radix's
    dismiss path had nowhere to write and the panel could not be closed from the
    keyboard. It is now real state; Escape dismisses, an arrow key brings it back
    (the query survives), and a second Escape clears the field, per APG.
  - **Typing lost the caret.** Radix moves focus into the panel on open, and the
    panel opens on the *first* keystroke — so focus jumped to the first result
    mid-word. Both auto-focus events are now prevented and focus never leaves the
    field.
  - **Tab was a trap.** Radix mounts its FocusScope with `loop: true`, so once
    focus reached a row, Tab cycled through the panel forever. Rows carry
    `tabIndex={-1}` and are reached with the arrow keys instead.
  - **The rows were unreachable by keyboard.** ↑/↓ (wrapping), Home/End and ↵ now
    drive an `aria-activedescendant` cursor, with the active row highlighted for
    sighted keyboard users. ↵ replays the row's own click path, so it agrees with
    a mouse click on `onNavigate` and on plain browser navigation.
  
  The panel itself is now the listbox the combobox controls, rather than a dialog
  with a list inside it; when a query matches nothing it is a status region
  instead, because a listbox may only own options. The full-page variant's
  `<ul>/<li>` result markup is unchanged.
- b204486: Stop MasterList flattening its own rows out of the accessibility tree — baseline
  29 → 25, and `nested-interactive` reaches zero.
  
  The row carried `role="button"` with a tabIndex and a key handler to make the
  whole row clickable. That role is children-presentational, so every control
  inside it was erased for AT users: a screen-reader user heard one flattened
  string and lost the StatusPill, the ProgressBar's value, and the Switch's role
  and on/off state entirely — the exact failure `nested-interactive` names.
  
  The row is now inert. Selection rides the visible row TITLE as a real `<button>`
  whose `::after` stretches the hit area back over the whole row, so the mouse
  target is unchanged and `has-[:focus-visible]` still paints the ring around the
  row. Because the accessible name is the title the user can already see, there is
  no sr-only duplicate string and no new i18n key — which also means no edits
  across 8 locales and no regeneration of the a11y-keys drift guard.
  
  The Switch gets `relative z-10` to sit above that hit area, and loses a
  `stopPropagation` that no longer has an interactive ancestor to stop.
  
  `track-f-widgets.test.tsx` passes UNCHANGED. That is the tell: `getByText('Beta
  rule')` now resolves inside the button, so the click lands on a real control
  rather than propagating from a sibling — which an overlay-based fix would have
  broken.
- 1002d67: Give ScheduleMatrix's `role="table"` the header and cell roles the role requires
  — baseline 53 → 49.
  
  A table's rows must contain header/cell roles. Column 1 of the header row was a
  bare `<span>`, the resource cell had no `rowheader`, and the coverage cells had
  no `cell`, so a screen reader announced the first column as nothing and the
  coverage row as unstructured text.
  
  The fix is a verbatim port from the twin file `ShiftMatrix`, which already had
  the correct treatment — and the twin got the two pieces IT was missing
  (`columnheader` on its own leading span, `aria-hidden` on its Avatar), so the
  fork stops drifting further apart.
  
  The Avatar needed hiding either way: its `aria-label` repeats the name rendered
  beside it, so the rowheader's accessible name was doubling to
  "Ana Trujillo Ana Trujillo, Manager · 32h".
  
  `calendar-widgets.test.tsx`'s weekStart case took the first `[role="columnheader"]`
  as the first DAY column. "Resource" is legitimately a columnheader now, so the
  selector moves to index 1 with an assertion pinning why.
- 8477a70: Fix the top-movers row so it fits its column — the last two
  `scrollable-region-focusable` entries, and a content bug the rule was pointing at
  all along.
  
  These two fingerprints survived five passes because they never reproduced on a
  macOS developer machine: the list overflowed by 6px and axe's matcher carries a
  13px buffer. Measured in headless Chromium at the sweep's own 1280px viewport,
  against the QA gallery's 4-up row, the overflow is real and it is not the
  interesting part.
  
  Four of the five columns are `shrink-0` — icon tile, sparkline, value, delta pill
  — so flexbox spends the only flexible one, the NAME, first. In a 252px column
  that is not a near miss. Three of the five metric names rendered 18px wide and
  **two rendered at zero width**, so a row reading "Refunds · $3,202.00 · −18.9%"
  showed as an anonymous icon, a sparkline and two numbers with nothing saying
  which metric had moved. The row still overflowed its line box by 14px on top of
  that.
  
  So this is a layout defect, not a missing tab stop. `tabIndex={0}` on the
  container would have satisfied the rule and left every name clipped — the same
  defect as baselining, with extra steps.
  
  The fixed columns need 204px (12 padding + 4×12 gap + 28 tile + 48 spark + 68
  pill) before a single character of name or value, and a currency value with cents
  measures ~68px, so a legible name only exists from about 320px up. Below `20rem`
  the **sparkline** is dropped, returning 60px with its gap. It is the right column
  to lose: direction and size of the move are already carried twice, by the
  tone-tinted trend glyph and by the delta pill, while the name is the only thing
  in the row that identifies the metric.
  
  Measured before → after at the sweep viewport, 252px of list content:
  
  | | overflow | narrowest name |
  |---|---|---|
  | before | 6px on the list, 14px on the widest row | **0px** (2 of 5 rows) |
  | after | 0px | 40.5px, all 5 rows legible |
  
  A **container** query, not a media query: this widget's width comes from the
  dashboard cell it lands in, not the viewport. At one 1280px viewport it renders
  at 1230px full-bleed and 252px in a 4-up row — measured, the sparkline is
  untouched in the former and only drops in the latter.
  
  The truncated name also gains a `title`, so a mouse user can read a metric the
  column is too narrow to spell out. Screen readers always had the full text.
  
  Separately, the read-only list takes a CONDITIONAL scroll region
  (`useScrollRegion`) for the clipping layout cannot fix: a list taller than its
  frame, whose rows below the fold are unreachable without a mouse. It attaches
  nothing when nothing is clipped, and nothing at all to the drill-through variant,
  whose rows are already `<button>`s. No `role` is passed — an explicit one would
  replace the `<ul>`'s implicit `role="list"` and the "list, N items" count with
  it.
- 08df45d: Fix the accessibility violations the axe sweep had been hiding, and the two
  harness defects that hid them.
  
  `a11y-baseline.json` held 162 fingerprints for four weeks. 111 of them do not
  reproduce at all. The sweep runs over the Storybook build, and that build was
  measuring something the product does not look like: `storybook.css` `@source`d
  only `packages/ui` while `.storybook/main.ts` has loaded the widgets and charts
  stories since, so every widget story rendered unstyled; and nothing painted `--bg`
  on the preview body, so under `data-theme="dark"` stories drew dark-theme
  foregrounds on Storybook's white body — axe resolves `color-contrast` against the
  nearest opaque ancestor, so the translucent tone tints composited over white and
  reported pairs the product never renders.
  
  Fixing both exposed violations the unstyled build had concealed. 128 were found
  and fixed rather than baselined:
  
  - alpha-dimmed small text on the accent bubble and calendar chips
    (`text-accent-fg/70`, `opacity-80`) measured 3.1–3.9:1 and went to full
    opacity — `--accent-fg` on `--accent` is already gated at 4.5:1, the alpha was
    the whole failure;
  - six scrollable regions with no focusable content were mouse-only and now carry
    `tabIndex` with a labelled role (chat transcripts, the AI panel, the queue
    detail pane, three chart matrices, the calendar lists);
  - `role="row"` containers whose children carried no cell role made their whole
    table invalid to assistive tech, and now use `rowheader`/`cell`/`columnheader`;
  - the grouped-summary expander was `aria-expanded` on a row with a keydown shim,
    and is a real `<button>`;
  - a `<dl>` with a direct `<p>` child is corrected;
  - `ChipInput` and paused job rows dim to 40–55% and now say `aria-disabled`,
    which is what makes WCAG 1.4.3's inactive-component exemption apply rather
    than merely look as though it should.
  
  The **AuthLayout brand panel** is the one the sweep can never see — it is
  `aria-hidden`, so axe skips the subtree while a sighted low-vision user reads all
  of it. It painted `--accent`, which resolves to the dark ramp under
  `data-theme="dark"`; that ramp is a foreground colour, so it is light, and white
  copy on it measured **1.64–2.35:1** across the eight accents. It now paints
  `--accent-light` in both themes (5.90–18.88:1), with the white alphas raised and
  the testimonial card darkened rather than lightened. A new `brand-panel` group in
  the token contrast gate measures it, since nothing else can.
  
  Eight `ui.*` keys were added across all locales for the new region labels.
  
  The baseline now holds 112, and getting a trustworthy number took two wrong
  answers first. `data-vrt-ready` was a bare mount effect while widget bodies load
  as per-family lazy chunks, so the sweep raced the stories: a fast machine
  reported 1 violation and CI reported 111 on the same commit. The sweep and the
  VRT spec now navigate with `networkidle` and the flag waits for DOM quiescence,
  after which both agree. Against the original 162: 111 do not reproduce, 51 were
  real all along, and 59 more were exposed once the stories rendered styled.
- 66f0683: Stop bulk export silently dropping every row selected on an earlier page.
  
  `page-crud`'s selection survives paging, and the browser-side export — which is
  the path every user takes, because no host implements the optional
  `CrudApi.export` — filtered the CURRENTLY LOADED page by the selected ids.
  Select on page one, page forward, select again, export: page one's rows were
  gone from the file, with nothing on screen to say so. The toolbar still counted
  them.
  
  The template now snapshots each selected row as it is selected — from the rows
  the grid was rendering when the click happened, so a row that could be clicked
  can never be missed — and exports from that, in selection order. Membership is
  captured in the selection handler rather than in an effect keyed on the loaded
  page: an effect can only record rows that happen to be loaded when it runs,
  which would have made the snapshot depend on effect ordering against the list,
  the same class of bug as the one it exists to fix. Deselecting drops a row from the snapshot; deleting a
  row drops it from the SELECTION too, on the single-row path as well as the bulk
  one — a deleted row must not keep being counted, and must not turn up in a file.
  
  One new string, `templates.crud.toast.exportIncomplete`, covers the case the
  design makes unreachable: if the snapshot were ever short, the export says how
  many rows it wrote. The point of the fix is that a short export can no longer be
  a silent one.
  
  The queued server-side run is deliberately still not wired: `ExportSource` on the
  wire carries `{kind, table, viewId, filters}` and no row selection at all, so
  implementing `export` against it as it stands would widen a selection export to
  the whole table — trading a silent drop for a silent over-export.
- ef1c300: Let admins create and edit pages from Studio, and give every screen one gutter.
  
  Pages are now a first-class thing an admin can make. Studio gains a pages
  section — create, duplicate, reorder columns, pick an icon, choose a template —
  backed by page lifecycle routes on the server and the page repo and permission
  checks in `@adminium/meta`. Until now a page existed only as something the
  generator emitted from a schema snapshot, so a hand-made page had no way to
  fill its own body.
  
  `@adminium/engine` gains the entry point that makes that possible.
  `generatePages` composes a whole app and picks every template itself;
  `composeRequestedArchetype` composes one page but only for the nine archetypes,
  because it delegates to `buildArchetypeEnvelope` and that returns null for
  anything else. Neither serves an admin who picked `page-crud` for a table by
  hand, which is the most common choice. `recompose` is the missing third door:
  the same classify → candidates → compose prelude, dispatching to
  `buildCrudEnvelope` or `buildArchetypeEnvelope` as the template demands, so the
  server can rebuild a page's body from live schema instead of leaving it empty.
  Templates that are not table-bound — `page-dashboard` composes from a domain,
  and `page-builder`/`page-wizard`/`page-settings` are tool surfaces whose bodies
  the renderers ignore — return `bindable: false` with a null envelope, so the
  caller keeps whatever the page already had rather than blanking it.
  
  The second half is `PageSurface`. Every routed screen used to invent its own
  gutter — `p-6` here, `p-[var(--main-pad)]` there, `p-10` on one wizard, nothing
  at all on the templates that forward straight to `@adminium/widgets` — so the
  padding changed every time you moved between two screens of the same app. Now
  each screen renders exactly one `PageSurface`, which owns the inner main
  section and is the only thing that can set the gutter; the shell's sidebar and
  topbar sit outside it and are unaffected. It takes `standard` (the density-scaled
  `--main-pad`), `none` for templates that draw their own full-bleed chrome, or an
  explicit x/y pair from a page's stored config, with `width: 'content'` as an
  independent knob for screens that are a short stack of controls rather than a
  grid.
  
  Chart and KPI text now has a legibility floor held by a test rather than by
  eye, and the theme control moved out of the header into the account menu as a
  verb-labelled item ("Light mode" / "Dark mode") that keeps its ⌘⇧L shortcut.
- Updated dependencies [0664dd4]
- Updated dependencies [8477a70]
- Updated dependencies [8477a70]
- Updated dependencies [f987544]
- Updated dependencies [08df45d]
- Updated dependencies [f7c9566]
- Updated dependencies [66f0683]
- Updated dependencies [f987544]
- Updated dependencies [586426a]
- Updated dependencies [08df45d]
- Updated dependencies [e15787b]
- Updated dependencies [d3a04c8]
- Updated dependencies [2dffc12]
- Updated dependencies [1d952df]
- Updated dependencies [2728dea]
- Updated dependencies [4f297da]
- Updated dependencies [00cd08f]
- Updated dependencies [ef1c300]
  - @adminium/ui@0.2.2
  - @adminium/tokens@0.2.2
  - @adminium/i18n@0.2.2
  - @adminium/charts@0.2.2

## 0.2.2-rc.0

### Patch Changes

- ef1c300: Let admins create and edit pages from Studio, and give every screen one gutter.
  
  Pages are now a first-class thing an admin can make. Studio gains a pages
  section — create, duplicate, reorder columns, pick an icon, choose a template —
  backed by page lifecycle routes on the server and the page repo and permission
  checks in `@adminium/meta`. Until now a page existed only as something the
  generator emitted from a schema snapshot, so a hand-made page had no way to
  fill its own body.
  
  `@adminium/engine` gains the entry point that makes that possible.
  `generatePages` composes a whole app and picks every template itself;
  `composeRequestedArchetype` composes one page but only for the nine archetypes,
  because it delegates to `buildArchetypeEnvelope` and that returns null for
  anything else. Neither serves an admin who picked `page-crud` for a table by
  hand, which is the most common choice. `recompose` is the missing third door:
  the same classify → candidates → compose prelude, dispatching to
  `buildCrudEnvelope` or `buildArchetypeEnvelope` as the template demands, so the
  server can rebuild a page's body from live schema instead of leaving it empty.
  Templates that are not table-bound — `page-dashboard` composes from a domain,
  and `page-builder`/`page-wizard`/`page-settings` are tool surfaces whose bodies
  the renderers ignore — return `bindable: false` with a null envelope, so the
  caller keeps whatever the page already had rather than blanking it.
  
  The second half is `PageSurface`. Every routed screen used to invent its own
  gutter — `p-6` here, `p-[var(--main-pad)]` there, `p-10` on one wizard, nothing
  at all on the templates that forward straight to `@adminium/widgets` — so the
  padding changed every time you moved between two screens of the same app. Now
  each screen renders exactly one `PageSurface`, which owns the inner main
  section and is the only thing that can set the gutter; the shell's sidebar and
  topbar sit outside it and are unaffected. It takes `standard` (the density-scaled
  `--main-pad`), `none` for templates that draw their own full-bleed chrome, or an
  explicit x/y pair from a page's stored config, with `width: 'content'` as an
  independent knob for screens that are a short stack of controls rather than a
  grid.
  
  Chart and KPI text now has a legibility floor held by a test rather than by
  eye, and the theme control moved out of the header into the account menu as a
  verb-labelled item ("Light mode" / "Dark mode") that keeps its ⌘⇧L shortcut.
- Updated dependencies [00cd08f]
- Updated dependencies [ef1c300]
  - @adminium/i18n@0.2.2-rc.0
  - @adminium/ui@0.2.2-rc.0
  - @adminium/charts@0.2.2-rc.0
  - @adminium/tokens@0.2.2-rc.0

## 0.2.1

### Patch Changes

- Updated dependencies [4091a4f]
  - @adminium/i18n@0.2.1
  - @adminium/charts@0.2.1
  - @adminium/tokens@0.2.1
  - @adminium/ui@0.2.1

## 0.2.0

### Patch Changes

- 1d7c7b4: Runtime translation overrides, add-on contracts, and Studio navigation.

  `@adminium/i18n` gains a runtime override layer (`createI18nWithOverrides`, `mergeOverrides`, `rebuildWithOverrides`, `overrideTag`) alongside runtime locale registration (`setRuntimeLocales`, `resetRuntimeLocales`, `availableLocales`) and format-failure reporting. The compiled bundle and the override tree are held separately and merged in userland, with the instance rebuilt on each revision bump rather than the i18next resource store being mutated: i18next 25 cannot delete a key from a bundle, so the store has no way to express "reset this key to the built-in" — the most common admin operation.

  `@adminium/add-on-contracts` is a new package carrying the add-on slot and provider-contract registries, their types, and conformance suites. `@adminium/manifest` grows the matching vocabulary — `addOnManifestSchema`, `manifestKindSchema`, `isAddOnManifest`, `addOnIssues` and the `AddOnBlock` type — so an add-on manifest is validated by the same path as an app manifest.

- Updated dependencies [1d7c7b4]
- Updated dependencies [1d7c7b4]
  - @adminium/i18n@0.2.0
  - @adminium/ui@0.2.0
  - @adminium/tokens@0.2.0
  - @adminium/charts@0.2.0

## 0.1.0

### Minor Changes

- First public release: the Adminium CLI/server and its library packages.

### Patch Changes

- Updated dependencies
  - @adminium/charts@0.1.0
  - @adminium/i18n@0.1.0
  - @adminium/tokens@0.1.0
  - @adminium/ui@0.1.0

---

*A note on the entries above.* Some of them cited the internal work plan this
repository was built from — a document filename, a section, or a task id. That
plan was never published, so those citations were dead ends for every reader but
their author, and they were reworded on 2026-09-17. No entry's substance
changed: only the references went. The reasoning they pointed at is public now,
one short page per decision, at
<https://docs.adminium.dev/anatomy/decisions/>.
