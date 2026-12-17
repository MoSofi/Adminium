<!-- produced from apps/docs/src/content/docs/guides/apps/course-gates.md § What a browser may never write; do not edit -->

# Courses held by enrolments, credits and classes: What a browser may never write

The install refuses a manifest in which any public entry, on any key:

- writes or sets by default a column a source reads (`by`, `where`, `match`, `after.from`, a hop's
  columns, a requirement's columns): the enrolment's state, dates, course or person;
- makes, changes or removes a row of a link table a gate reads (`through`, `requires`, a plan's
  `cover`);
- makes a held row, unless every source reading that table asks for a column such a create leaves
  empty — nullable, with no default, written by no entry — and is not satisfied by empty. The
  learner's own progress row qualifies: its `completed_at` is the server's.
