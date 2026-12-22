# Contributing to Chronos

Thanks for helping. This page covers the workflow; the rules every change follows are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#rules-every-change-follows).

## Before you start

- Look at the [roadmap](docs/ROADMAP.md) for what is missing, and open an issue for anything that is
  not on it before you write much code.
- Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).
- Never commit real people's or companies' names, data, hosts or keys, not even in a test or a
  screenshot. Invent them.
- Security problems are not reported in issues: see [SECURITY.md](SECURITY.md).

## Set up

You need the .NET 10 SDK and Node 22. Docker is only needed for the SQL Server and PostgreSQL tests.
[docs/development.md](docs/development.md) has the rest.

```bash
dotnet build && dotnet test --filter "Category!=Container"
cd frontend/chronos-web && npm install && npm test
```

## Making a change

- Branch from `main`, and keep one concern per pull request.
- Cover it with a test: the domain and handlers with fakes, endpoints through `WebApplicationFactory`,
  components with Jest.
- A model change needs a migration for [each database](docs/development.md#migrations).
- An endpoint change needs the [OpenAPI document](docs/development.md#the-api-reference) written again
  and, when it changes a rule, the [demo](docs/demo.md) kept in step.
- Update the page under `docs/` that describes what you changed, and add a line to
  [CHANGELOG.md](CHANGELOG.md) under *Unreleased*.
- Commit messages say in one line what changes, then why.

## Pull requests

Open them against `main` and fill in the template. One is merged when every check is green:

| Workflow | Checks |
|---|---|
| CI | Backend tests on SQLite, SQL Server and PostgreSQL; frontend tests and production build; Markdown links |
| Security | Known-vulnerable NuGet and npm packages, secrets in the history |
| CodeQL | Static analysis of the C#, the TypeScript and the workflows |
| Pages | The project site builds and the demo works in a browser (when either changed) |

Merging to `main` deploys the app and publishes the site.

## Licence

By contributing you agree that your contribution is licensed under the project's [MIT licence](LICENSE).
