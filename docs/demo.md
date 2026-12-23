# Demo and project site

[tironiluca.github.io/Chronos](https://tironiluca.github.io/Chronos/) is built from `main` by the
[Pages workflow](../.github/workflows/pages.yml):

| Path | Made from |
|---|---|
| `/` | [site/index.html](site/index.html), with the [screenshots](screenshots) |
| `/api/` | [openapi.json](openapi.json), rendered by Redocly |
| `/demo/` | the frontend's `demo` build |

A pull request that touches one of these builds the site and drives the demo in a browser, without
publishing.

## How the demo works

It is the real frontend. The `demo` configuration in `angular.json` swaps `src/app/demo/demo.ts`,
which is empty in every other build, for `demo.on.ts`. That one:

- answers every API call in the browser, from `demo-api.ts` over the invented company in
  `demo-data.ts`. Nothing is sent anywhere, and edits last until the page is reloaded.
- signs the visitor in as an Admin, who is a group Admin too, and adds the box that switches to another person.
- puts routes after a `#`, because GitHub Pages only knows `index.html`.

`demo-api.ts` repeats the server's rules and messages: roles, leave states, circular dependencies,
unique codes, departments with their descendants, who may invite, who sees the group's leave. When a handler changes one, change it there too. The
data is typed with the app's own API models, so a changed DTO fails the demo build, and its dates are
counted from the current week.

## Run it

```bash
cd frontend/chronos-web && npx ng serve --configuration demo   # just the demo

scripts/build-site.sh                                          # the whole site, into _site/
cd e2e/chronos-e2e && npm run demo                             # drive it in a browser
```

## Screenshots

After a change to a page shown in them, take them again from the built site, on invented data and
always at the same size:

```bash
scripts/build-site.sh && node e2e/chronos-e2e/screenshots.mjs
```
