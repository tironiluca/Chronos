# Working on Chronos

Projects, boards, leave and availability for a group of companies: .NET 10 API (Clean Architecture)
and Angular 22 frontend. `main` is the default branch and deploys automatically.

## Read first

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the rules every change follows and why.
- [docs/ROADMAP.md](docs/ROADMAP.md): next steps and known issues. Update it when their status changes.
- [docs/development.md](docs/development.md): providers, migrations, tests and the gotchas list.
- [docs/README.md](docs/README.md): the index of the rest. The root README stays a short front page.

## Commands

```bash
# Backend, from the root
dotnet build
dotnet test --filter "Category!=Container"        # no Docker needed
dotnet test                                       # also SQL Server and PostgreSQL containers
dotnet run --project src/Chronos.Api              # http://localhost:5080
UPDATE_OPENAPI=1 dotnet test tests/Chronos.Api.Tests --filter OpenApiDocumentTests   # after an endpoint or DTO change

# Frontend, from frontend/chronos-web
npm test
npm run build                                     # the only step that type-checks templates
npx ng serve --configuration demo                 # without a server, on invented data

# Site and end-to-end
scripts/build-site.sh                             # GitHub Pages site into _site/
node .github/scripts/check-links.mjs              # relative links in Markdown
```

## Rules of thumb

- Name a branch `type/short-description` for what it does ([CONTRIBUTING.md](CONTRIBUTING.md#making-a-change)),
  also in place of a generated name such as `claude/…`, and before the pull request is opened: renaming the
  branch later closes it.
- Organization and user ids come from the token, never from the request. Another organization's id gets
  the same "was not found" as a missing one, and a test says so.
- A model change: a migration for each of the three providers, and row-level security on a new table
  ([docs/deployment.md](docs/deployment.md#a-database-table-added-later)).
- An item added to an owned collection of a reloaded aggregate needs a `TrackNew*` call.
- A new endpoint: its responses (`ReturnsOk<T>()`…), an API test, `docs/openapi.json` written again.
- A new GET in the frontend: `apiResource`, not `httpResource`, and its page in `load-errors.spec.ts`.
- A changed rule, message or DTO: the demo's `src/app/demo/demo-api.ts` follows.
- MediatR stays on 12 and FluentAssertions on 6: later majors need a commercial licence.
- Real names, addresses, hosts and keys stay out of code, tests, screenshots and commits.
- Add a line to [CHANGELOG.md](CHANGELOG.md) under *Unreleased* with every change people notice.
