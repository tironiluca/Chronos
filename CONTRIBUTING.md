# Contributing to Chronos

Thanks for helping. This page covers how to get set up, what a change needs and how it gets merged. The
[documentation](docs/README.md) explains the architecture and each feature.

## Before you start

- Pick an [open issue](https://github.com/tironiluca/Chronos/issues). New here? Issues labelled
  [`good first issue`](https://github.com/tironiluca/Chronos/labels/good%20first%20issue) are small and self-contained, and
  [`help wanted`](https://github.com/tironiluca/Chronos/labels/help%20wanted) marks the others that are free to take. Say in the
  issue that you are taking one.
- For anything else, open an issue first and describe what you want to change. An idea you are unsure
  about can start in [Discussions](https://github.com/tironiluca/Chronos/discussions).
- The [roadmap](docs/ROADMAP.md) lists the known issues and the next steps.
- Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).
- Security problems are not reported in issues: see [SECURITY.md](SECURITY.md).

## Set up

You need the .NET 10 SDK and Node.js 22, the versions CI uses. The default database is a local SQLite file,
so there is nothing else to install. Docker is optional: it runs the SQL Server and PostgreSQL tests.

Start the API, then the web app in a second terminal:

```bash
dotnet run --project src/Chronos.Api    # http://localhost:5080
```

```bash
cd frontend/chronos-web
npm ci
npm start                               # http://localhost:4200
```

Then create an organization and a user from the sign-up pages.

## Run the checks

From the repository root:

```bash
dotnet test --filter "Category!=Container"    # no Docker needed; plain `dotnet test` runs everything
```

From `frontend/chronos-web`:

```bash
npm test
npm run build    # the only step that type-checks the templates
```

The end-to-end smoke test, from `e2e/chronos-e2e`, starts the API and the web app by itself:

```bash
npm install
npx playwright install chromium    # first time only
npx playwright test
```

## Making a change

- **Branch** from `main`, named `type/short-description` for what it does, such as `fix/42-pdf-fonts`. The
  type is `feature`, `fix`, `docs`, `ci`, `chore`, `refactor`, `test`, `perf` or `security`, or `preview` for one
  that Vercel should build. The *Branch name* check refuses anything else. Choose the name before you open
  the pull request, because renaming its branch closes it.
- **One concern** per pull request.
- **Layers**: `Domain` depends on nothing, `Application` only on `Domain`, and the database code stays in
  `Infrastructure`. See [Architecture](docs/ARCHITECTURE.md).
- **Three databases**: every query has to work on SQLite, SQL Server and PostgreSQL, so avoid
  provider-specific SQL. A model change needs a migration for **each** of the three
  ([commands](docs/development.md#migrations)).
- **Who is calling** comes from the token, never from the request body, and a query never leaves the
  caller's organization.
- **Frontend reads** go through `apiResource` (`core/api/api-resource.ts`), and the text for a failed
  write comes from `errorMessage` (`shared/http-error.ts`).
- **Tests**: add or update them with the change. A new endpoint needs an API test, including who may not
  use it, and `docs/openapi.json` [written again](docs/development.md#the-api-reference).
- **Demo**: when a rule, a message or the shape of an answer changes, change it in the
  [demo](docs/demo.md) too.
- **Docs**: update the page under `docs/` when behaviour changes, the [roadmap](docs/ROADMAP.md) when a
  listed item is done, and add a line to [CHANGELOG.md](CHANGELOG.md) under *Unreleased*.

## Pull requests

Open them against `main` and fill in the template. Tick only the checks you actually ran. A pull request
is merged when every check is green; if `main` moves in the meantime, merge it into your branch and let
the checks run again.

## Licence

By contributing you agree that your contribution is licensed under the project's [MIT licence](LICENSE).
