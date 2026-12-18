---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/add-on-contracts': patch
'@adminium/public-client': patch
---

Quizzes. A forms add-on's form may be a `quiz` (one, several, short, long and number questions), which its own doors never serve. An app's attempts table takes a `quiz` word: a student starts, saves and hands in a go through the host row's entry (`/public/records/:ref/:id/quiz…`), one open go at a time, its questions drawn and its copy hashed at start, timed by the server with extra time and extensions, scored on hand-in and revealed by the quiz's rule (`409 PUBLIC_QUIZ_REFUSED` with a reason). The answer key lives in Adminium's own store, read and written by staff who may change the quiz (`/api/v1/quiz-keys/…`), held once a go was drawn (`409 QUIZ_HAS_ATTEMPTS`); the go's columns are the quiz door's alone (`403 QUIZ_DOOR_ONLY`). A quiz and its answers are reached only through an app's own rows (`rows.host`) or by the Super Admin. A reach may count a listing only while its row holds a value (`rows.listedWhile`): a teacher grades where their listing says so, and gives points to the questions a person grades (`/api/v1/quiz-attempts/…`). An app's sample quizzes bring their keys in a file of their own (`sampleData.addOns.<key>.quizKeys`).
