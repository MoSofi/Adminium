<!-- produced from apps/docs/src/content/docs/guides/apps/quizzes.md § Sample quizzes; do not edit -->

# Quizzes, their goes and their grading: Sample quizzes

An app's rows for the forms add-on ([`sampleData.addOns`](https://docs.adminium.dev/guides/apps/sample-data/)) may hold
quizzes. Their keys come in a file of their own, named beside the rows:

```json
"sampleData": {
  "file": "seeds/school.sample.json",
  "addOns": { "forms": { "file": "seeds/school.forms.sample.json", "quizKeys": "seeds/school.quiz-keys.json" } }
}
```

```json
{ "format": "adminium.quiz-keys/1", "keys": { "unit-1-quiz": { "v": 1, "questions": { "past": { "kind": "short", "accepted": ["went"] } } } } }
```

Each key is by the `@label` of its form's row. Once the rows are in, Adminium keeps each key that
fits its quiz's published copy, marked sample; one that does not is left out (the log says so) and
that quiz reads "unavailable". A sample key serves only while both the form and the host row are
still sample rows: a teacher who sets a real exam on a sample quiz finds it "unavailable" until the
key is written again through the key route, which makes it theirs. "Remove sample data" takes the
sample keys with their forms; a key staff wrote stays.
