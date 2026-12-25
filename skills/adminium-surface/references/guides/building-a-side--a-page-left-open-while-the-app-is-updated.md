<!-- produced from apps/docs/src/content/docs/guides/apps/building-a-side.md § A page left open while the app is updated; do not edit -->

# Building an app's screens: A page left open while the app is updated

A screen loaded on demand is a file of its own, and an update takes the old files away. A page that was open then asks
for one that is gone, and React draws a white page. Put the boundary of `@adminiumjs/app-kit/screens` around each
screen:

```tsx
const Catch = catchScreens({ Component, createElement }); // your own React

<Catch key={view} language={tag}>
  <Suspense fallback={<Loading />}><Screen /></Suspense>
</Catch>
```

It says what happened, with "Load again", in eight languages, and loads the page anew by itself, once the
server answers, at most once in ten minutes and twice a day for the same file. `instead` draws it in your app's own look, and `byItself={false}` never loads a page that holds something
nobody saved yet.
