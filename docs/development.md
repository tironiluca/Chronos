# Development

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download) and
[Node.js](https://nodejs.org/) 22. Docker is only needed for the container tests.

## Run it

Backend:
```
dotnet restore
dotnet run --project src/Chronos.Api
```

Frontend:
```
cd frontend/chronos-web
npm install
npm start
```

Unit tests:
```
dotnet test                                          # everything, including SqlServer/PostgreSql
                                                      # containers (needs Docker running locally)
dotnet test --filter "Category!=Container"           # fast path, no Docker required
cd frontend/chronos-web && npm test
```

`tests/Chronos.Infrastructure.Tests/Containers/` holds the two tests tagged `Category=Container`:
the same repository round trips as the Sqlite-backed tests elsewhere in that project, but run
against a real SQL Server / PostgreSQL container via Testcontainers, to prove the multi-DB
abstraction actually holds on those engines and not only on Sqlite.

The API listens on `http://localhost:5080` with its data in `chronos.db` (SQLite), and the dev server
on `http://localhost:4200` forwards `/api` to it. To start: register an
organization, which signs you in as its Admin. On *Invitations*, create a link for each further account
you want and open it in another browser profile or a private window.

To look at the app without a server, run the demo build: `npx ng serve --configuration demo`
([demo.md](demo.md)).

## Database providers

`appsettings.json`:

```json
{
  "DatabaseProvider": "Sqlite" // or "SqlServer" / "PostgreSql" — Sqlite is the default so the app can be self-hosted with zero external DB setup
}
```

Each provider has a matching entry under `ConnectionStrings`. `Chronos.Infrastructure.DependencyInjection`
is the single place that branches on this value (`AddChronosInfrastructure`) — see that file before
adding anything provider-specific elsewhere. Avoid provider-specific SQL (raw SQL, date functions) in
queries so LINQ stays portable across all three; if something is genuinely unavoidable, isolate it
behind an interface in Application rather than branching inline.

### Migrations

EF Core migrations are provider-specific (a `Migration`'s `Up()`/`Down()` bakes in the target SQL
dialect), so a single `DbContext` can't hold one shared history across SQL Server/SQLite/PostgreSQL.
Each provider instead gets its own thin `ChronosDbContext` subclass —
`SqlServerChronosDbContext`/`SqliteChronosDbContext`/`PostgreSqlChronosDbContext`
(`src/Chronos.Infrastructure/Persistence/`), adding nothing but existing so its migrations
(`Persistence/Migrations/<Provider>/`) have somewhere to live. `AddChronosInfrastructure` registers
whichever subclass matches the active `DatabaseProvider` as the concrete implementation behind the
base `ChronosDbContext` service type, so repositories/tests never need to know which one is active.
`Program.cs` calls `Database.Migrate()` at startup (not `EnsureCreated()`), which creates the schema
from scratch on a fresh database and applies only pending migrations otherwise.

To add a migration after a model change, regenerate it for **all three** providers (repeat with
`SqlServer/SqliteChronosDbContext`/`SqlServer` swapped in), e.g. for SQLite:
```
dotnet ef migrations add <Name> --project src/Chronos.Infrastructure --startup-project src/Chronos.Api \
  --context SqliteChronosDbContext --output-dir Persistence/Migrations/Sqlite
```
For SqlServer/PostgreSql, override the provider the startup project reads at design time, since the
default is Sqlite: `DatabaseProvider=SqlServer dotnet ef migrations add ... --context
SqlServerChronosDbContext --output-dir Persistence/Migrations/SqlServer` (same pattern for
PostgreSql/`PostgreSqlChronosDbContext`). `dotnet-ef` is pinned via the local tool manifest
(`.config/dotnet-tools.json`) — run `dotnet tool restore` once after cloning.

## Tests in CI

`.github/workflows/ci.yml` runs a `backend` job as a 3-way matrix (Sqlite, SqlServer, PostgreSql):
the Sqlite leg runs everything except the `Container`-tagged tests; the other two legs run only
their respective Testcontainers-backed repository tests (Docker is preinstalled on GitHub-hosted
runners, no extra setup needed). A separate `frontend` job runs the Jest suite and a production
build, which is the only step that type-checks templates. A third job checks the relative links in
the Markdown files. An `e2e` job runs the end-to-end test below
and keeps Playwright's report when it fails.

GitHub's CodeQL analysis and two more workflows run on pull requests: *Security* (known-vulnerable
packages, secrets in the history) and *Pages* (builds this project's site and drives the demo in a
browser, when something it is made of changed). *Scorecard* rates the repository's security practices
on `main` and every week ([OpenSSF Scorecard](https://scorecard.dev), the README badge). *Branch name*
checks that a pull request's branch is named `type/short-description`
([CONTRIBUTING.md](../CONTRIBUTING.md#making-a-change)). Actions and
base images are pinned to an exact commit or digest; Dependabot moves the pins.

## End-to-end tests

E2E (one smoke flow: sign up → invite → leave → project/Gantt → board → rename and delete → change password). Playwright starts the API, on its own
SQLite file, and the dev server, or reuses the ones already running:
```
cd e2e/chronos-e2e
npm install
npx playwright install chromium   # first time only
npx playwright test
```

## The API reference

[openapi.json](openapi.json) is generated from the endpoints and a test fails when it is out of date.
After changing an endpoint or a DTO, write it again and commit it with the change:

```
UPDATE_OPENAPI=1 dotnet test tests/Chronos.Api.Tests --filter OpenApiDocumentTests
```

A new endpoint declares what it returns with `ReturnsOk<T>()`, `ReturnsCreated()` or
`ReturnsNoContent()` (`src/Chronos.Api/Endpoints/ResponseMetadata.cs`).

## Gotchas

Things that cost time once and don't have to again.

- `AddValidatorsFromAssembly` needs `using FluentValidation;` — the package reference alone doesn't
  bring it in.
- `IWebHostBuilder.UseEnvironment` — the working overload is in `Microsoft.AspNetCore.Hosting`;
  the same-named one in `Microsoft.Extensions.Hosting` (for `IHostBuilder`) compiles but resolves
  wrong.
- `Chronos.Api.Tests` needs `IsolatedTestFactory.WithIsolatedSqlite()`, not config overrides —
  `AddChronosInfrastructure` reads the connection string eagerly, before test-host config splicing
  happens, so a fresh temp-file SQLite db per factory must be injected via `ConfigureServices`.
- Angular signal inputs don't re-evaluate on a second `detectChanges()` from a mutated host
  property in tests (angular/angular#56863) — drive inputs via `fixture.componentRef.setInput(...)`
  instead of a host-template rebind.
- Enum request bodies need `JsonStringEnumConverter` registered explicitly (`ConfigureHttpJsonOptions`)
  or `"Vacation"` 400s before reaching a handler.
- **frappe-gantt 0.6 cannot be `import`ed.** `dist/frappe-gantt.js` is a browser IIFE with no
  export: `import Gantt from ...` errors under `ng serve` (Vite: "does not provide an export named
  'default'") and silently bundles an empty module in `ng build`. Its ES source imports `.scss`,
  which the Angular builder won't load from JS. So `angular.json` loads the dist script/CSS
  (`scripts`/`styles`) and `FrappeGanttRenderer` reads `globalThis.Gantt`.
- `<select [value]="...">` doesn't preselect when the options come from `@for`: the value binding
  is applied before the options exist. Use `[selected]` per `<option>` (all three pickers do).
- httpResource fakes in specs must be **lazy** (`computed`, not `signal(id())`): reading a
  required input inside the id source at construction throws NG0950, which the real httpResource
  never does.
- **`httpResource().value()` throws once the request has failed**, so a template reading it next to
  an `error()` branch crashes instead of showing the error. Use `apiResource` (`core/api`) for every
  GET. Service-level fakes can't catch this, their signals never throw: `load-errors.spec.ts` runs
  each page against the real thing, so add new pages there.
- A `computed` over `Date.now()` never updates by itself. So `AuthService.isAuthenticated` doesn't look
  at the token's expiry; `freshToken()` does, for each request.
- Jest runs in `Europe/Rome` (`jest.config.ts`), because UTC/local date mix-ups can't fail in UTC.
- EF owned collections (`OwnsMany`), any depth: adding to one via mutation of an already-tracked
  parent needs an explicit `_context.Entry(x).State = EntityState.Added` (`TrackNew*` repository
  methods) — because the new item's `Id` is set in its constructor, EF takes it for an existing row and
  issues an `UPDATE`. Check for this whenever a new owned-collection-add code path is written.
  `TaskDependency` doesn't need it: its key is a shadow property left at default until save.
- frappe-gantt 0.6 dates: a date-only `end` is exclusive internally (end + 24h); `on_date_change`
  reports (exclusive end − 1 s), and dragged dates are fractional-hour offsets from the chart origin,
  which drift across DST. `FrappeGanttRenderer` rounds both to the nearest local midnight.
- Playwright vs this UI: below 1024 px the sticky top bar covers elements that
  `scrollIntoViewIfNeeded` scrolled to the top edge (scroll to top before pointer drags), and a Kanban card's centre is one of its
  `<select>`s, so drag it by its title, and with two moves, as `dragAbove` in `drag.ts` does. Boards start with three default columns.
- Vercel container services build with **the Dockerfile's own directory** as context, not the
  service `root`, hence `src/Dockerfile`.
- *Application exited with code 139 (SIGSEGV)* on Vercel is usually an unhandled exception at startup,
  not a memory fault: .NET ends with `abort()`, which gives 139 instead of 134 for a container's
  process 1. The API migrates the database before it starts, so an unreachable one (a paused Supabase
  project) does it.
