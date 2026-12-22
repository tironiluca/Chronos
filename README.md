# Chronos

Intra-group tool for **Gantt scheduling, project tracking and leave (ferie) management**
across multiple companies of the same group.

## Contributing

Contributions are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md) and the issues labelled
[`good first issue`](https://github.com/tironiluca/Chronos/labels/good%20first%20issue) or
[`help wanted`](https://github.com/tironiluca/Chronos/labels/help%20wanted). For questions see [SUPPORT.md](SUPPORT.md), and report
vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Architecture

Clean Architecture / modular monolith. SOLID maps directly onto the layer boundaries:

- **Chronos.Domain** — entities, invariants, zero external dependencies (DIP anchor).
- **Chronos.Application** — use cases (MediatR commands/queries), repository *interfaces*.
  Depends only on Domain.
- **Chronos.Infrastructure** — EF Core, repository *implementations*, one `DbContext`
  shared across providers. The active provider (SQL Server / SQLite / PostgreSQL) is
  selected at startup from configuration — nothing above this layer knows which one is in use.
- **Chronos.Api** — ASP.NET Core minimal API, composition root.

```
src/
  Chronos.Domain/
  Chronos.Application/
  Chronos.Infrastructure/
  Chronos.Api/
tests/
  Chronos.Domain.Tests/          xUnit, pure logic
  Chronos.Application.Tests/     xUnit + NSubstitute
  Chronos.Infrastructure.Tests/  Sqlite in-memory (fast) + Testcontainers fixtures (SqlServer/PostgreSql, CI only)
  Chronos.Api.Tests/             WebApplicationFactory
frontend/
  chronos-web/                   Angular 22, standalone, signals, Jest
e2e/
  chronos-e2e/                   Playwright
```

## Switching database provider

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

## Gantt UI: library choice

**Frappe Gantt** (MIT license, ~6k GitHub stars, used in production by Frappe/ERPNext) was chosen over
Angular-native alternatives (`ngx-gantt`) and commercial libraries (Bryntum, Syncfusion, DHTMLX) because:

- MIT is unambiguous for closed-source commercial use, no license fee, no GPL disclosure obligations.
- It is framework-agnostic (vanilla JS/SVG rendering), which is used here as an advantage: it is
  wrapped behind an `IGanttRenderer` port (`frontend/chronos-web/src/app/features/gantt/gantt-renderer.ts`)
  so the rendering engine can be swapped later without touching `GanttChartComponent` or its consumers —
  DIP applied at the third-party-dependency boundary, and it makes the component trivially unit-testable
  with a fake renderer (no real SVG engine needed in Jest).

Loading note: frappe-gantt 0.6's `dist/frappe-gantt.js` is a browser IIFE (`var Gantt = ...`) with
no ES/CommonJS export, and its ES source imports a `.scss` file the Angular builder can't load from
JS. So the prebuilt script and CSS are registered in `angular.json` (`scripts`/`styles`) and
`FrappeGanttRenderer` reads `globalThis.Gantt` — don't switch back to `import Gantt from ...`, it
fails under `ng serve` and silently bundles an empty module in production builds.

If a future requirement needs resource histograms, baselines, or critical-path highlighting beyond
what Frappe Gantt offers, evaluate DHTMLX Gantt Community Edition (GPLv2, requires either open-sourcing
Chronos or a commercial license) at that point — not before, since it isn't license-cost-free.

## Auth

`POST /api/organizations` (body `{ "name", "code" }`, open/unauthenticated) creates an
`Organization` — someone has to be able to stand up the first one before anyone can self-register
a user into it. Like `/api/auth/register`, it's intentionally open with no invite/verification
step; fine for local dev, not for a real deployment (see `IMPLEMENTATION_PLAN.md`'s Known issues).

JWT bearer tokens, issued by `POST /api/auth/login`. `POST /api/auth/register` self-registers
into an existing `OrganizationId` (passed as a string and parsed explicitly in `AuthEndpoints.cs`;
a malformed GUID and an organization that doesn't exist are both a clean `400`) as an `Employee`
(the only role self-registration can create). `GET /api/users?email=<email>` (`AdminOnly`) resolves
an email to that user's id/role/department within the caller's own org — the id the endpoints
below need, without direct DB access. `PATCH /api/users/{id}/role` (`AdminOnly` policy,
body `{ "role": "Approver" }`) promotes/demotes a user within the caller's own organization — see
`PromoteUserRoleCommandHandler`; it's currently the only path to an Approver/Admin account besides
direct DB writes, which is also how an organization gets its first Admin. Passwords are hashed with PBKDF2-SHA256 (`Pbkdf2PasswordHasher`, BCL only, no
extra dependency).

`GET /api/users/me/rights` returns the caller's granular permission codes, resolved from a
`Right`/`RoleRight` mapping table (`Chronos.Domain.Users`) seeded per `UserRole`
(Employee/Approver/Admin) via migration. This is additive alongside the existing role enum, not a
replacement — `User.Role`, role promotion, and JWT role claims are unaffected.

`POST /api/auth/change-password` (authenticated) rotates a user's password: it blocks reuse of the
last 5 passwords via a `PasswordHistory` table (one row per superseded hash) and records the new
supersession on each change.

`POST /api/departments` (`AdminOnly`, scoped to the caller's own org) creates a `Department`
(optionally nested under another via `ParentDepartmentId`); `GET /api/departments` lists the
caller's org's departments and is open to any authenticated user (not Admin-only — needed to
populate department pickers). `PATCH /api/users/{id}/department` (`AdminOnly`) assigns or
unassigns (`null`) a user's department, same cross-org scoping as role promotion. First piece of
the resource-availability epic — see `IMPLEMENTATION_PLAN.md`.

The token carries `NameIdentifier` (user id), `Role`, and a custom `org` claim (organization id).
`Chronos.Api.Security.ClaimsPrincipalExtensions` reads these back out. Every endpoint derives
`OrganizationId`/requester/approver identity from the token, never from the request body — a
client cannot act as another user or write into another organization by supplying a different id
in the payload. `/approve` and `/reject` additionally require the `ApproverOrAdmin` policy;
`/cancel` allows the original requester or an Admin (checked in `CancelLeaveRequestCommandHandler`,
not just at the endpoint).

`Jwt:SigningKey` is **not** in `appsettings.json` — only `appsettings.Development.json` carries a
fixed, non-secret dev/test value. Any other environment must supply it out-of-band (`dotnet
user-secrets set Jwt:SigningKey <value>` locally, a `Jwt__SigningKey` environment variable or Key
Vault reference in real deployments); `Program.cs` fails fast at startup if it's missing.

See `IMPLEMENTATION_PLAN.md` for known gaps and open items (refresh tokens, open registration,
cross-org visibility).

Frontend: `AuthService` holds the session as a signal (persisted to `localStorage`), `authInterceptor`
attaches the bearer token to every request except `/api/auth/*`, `authGuard` protects routes.
`LoginComponent` is routed at `/login`. When the API answers `401` to a request that carried the
token, the interceptor logs the user out: there is no refresh flow, so an expired token means
logging in again.

All GETs in `core/api` go through `apiResource` (`core/api/api-resource.ts`), not `httpResource`
directly, because `httpResource`'s `value()` throws after a failed request and takes the page with
it. Text for failed writes comes from `errorMessage(err, fallback)` (`shared/http-error.ts`).

## Projects / Gantt

`POST /api/projects` creates a `Project` (`OrganizationId` from the token) — no extra authorization
policy today, any authenticated user in the org can create one. Codes are stored upper-case and
are unique within an organization; reusing one is a `400`. `GET /api/projects` lists the
caller's org's projects and `GET /api/projects/{id}` returns one; both return `ProjectDto` with its
tasks inlined (each `GanttTaskDto` carries `Dependencies`, the predecessor task ids).
`POST /api/projects/{id}/tasks`
adds a `GanttTask` to it; `GET /api/projects/{id}/tasks` lists them; `PATCH
/api/projects/{id}/tasks/{taskId}/assignee` (body `{ "userId": <guid-or-null> }`) assigns/unassigns
a task, first step of the resource-availability epic (see `IMPLEMENTATION_PLAN.md`). All three are
scoped to the caller's own org via the project (and, for assignment, the target user too) — same
not-found-for-both-cases pattern as role promotion. See `ProjectRepository.TrackNewTask` for a
non-obvious EF Core gotcha this surfaced: adding a task to a `Project` reloaded from the DB (not
just constructed) needs its entry explicitly marked `Added`, or EF's change tracker mistakes the
new owned entity for an existing one and the save fails.

Editing tasks (same scoping, `204`/`400`):
- `PATCH /api/projects/{id}/tasks/{taskId}/schedule` — `{ "startDate", "endDate" }` (end inclusive, `>=` start).
- `PATCH /api/projects/{id}/tasks/{taskId}/progress` — `{ "progressPercent": 0..100 }`.
- `POST /api/projects/{id}/tasks/{taskId}/dependencies` — `{ "predecessorTaskId", "type"?, "lagDays"? }`
  (`type` = `FinishToStart` (default) / `StartToStart` / `FinishToFinish` / `StartToFinish`,
  `lagDays` -365..365, negative = lead). Rejected if the predecessor isn't in the same project, is
  the task itself, is already a predecessor, or the edge would close a cycle (checked by
  `Project.AddTaskDependency` over the whole task graph).
- `DELETE /api/projects/{id}/tasks/{taskId}/dependencies/{predecessorTaskId}`.

Dependencies are informational: rescheduling doesn't enforce them server-side.

Frontend: `/projects` (list + create, links to each Gantt page), `/projects/:projectId/gantt`
(`ProjectGanttPageComponent`: loads the project, adds tasks, renders `GanttChartComponent`, lists
linked Kanban boards; one `GanttTaskEditorComponent` per task for assignee, dates, progress and
dependencies — the predecessor picker hides tasks that would close a cycle). Dragging/resizing a
bar or its progress handle on the chart saves too (`IGanttRenderer` handlers → chart outputs →
the same PATCH endpoints); Frappe also drags a bar's dependents, and each moved bar is saved. A
rejected edit reloads the project so the chart snaps back to the server's dates), and `/project-load` (project × ISO-week grid, one quarter at a time, cell =
number of tasks overlapping that week, optional project-subset filter; bucketing is client-side
from `GET /api/projects`).

## Kanban boards

`Board` is a standalone aggregate (`OwnsMany` `KanbanColumn`, itself `OwnsMany` `KanbanCard`) —
same owned-collection modelling as `Project`/`GanttTask`, one level deeper. `POST /api/boards`
creates a board (`ProjectId` optional — a board doesn't need to be linked to a Gantt project),
seeded with the standard Kanban model (`To Do`/`In Progress`/`Done` columns, in that order) rather
than starting empty — see `CreateBoardCommandHandler`;
`GET /api/boards` lists the caller's org's boards by name; `GET /api/boards/{id}` returns one board with
its columns and cards. `POST /api/boards/{id}/columns` adds a column; `POST
/api/boards/{id}/columns/{columnId}/cards` adds a card to it (`GanttTaskId` optional, an
unvalidated plain cross-reference like `GanttTask.ParentTaskId` — mirroring a Kanban card against
its originating Gantt task without duplicating schedule data); `PATCH
/api/boards/{id}/columns/{columnId}/cards/{cardId}/assignee` (body `{ "userId": <guid-or-null> }`)
assigns/unassigns a card, same pattern as task assignment; `PATCH
/api/boards/{id}/columns/{columnId}/cards/{cardId}/column` (body `{ "targetColumnId": <guid> }`)
moves a card to another column of the same board (appended — cards have no in-column order yet),
via `Board.MoveCard`. No extra authorization policy beyond
authentication, same as Project/GanttTask. `BoardRepository.TrackNewColumn`/`TrackNewCard` apply
the same explicit-`Added`-marking fix as `ProjectRepository.TrackNewTask`, needed at both owned
levels here.

Frontend: `/boards` (`KanbanBoardsPageComponent` + `KanbanBoardComponent`). Cards are assigned via
an assignee picker over `GET /api/users/directory` (any org member; id/display name/department only —
email/role lookup via `GET /api/users?email=` stays `AdminOnly`). A board can be linked
to a project when created; a linked board links to that project's Gantt page, and new cards on it
can be linked to one of the project's tasks (shown on the card). The page opens on the first board;
`/boards?boardId=<id>` preselects another — the Gantt page's "Linked Kanban boards" list uses it. Cards move between columns by
drag-and-drop (native HTML5) or a "Move to…" select on each card (keyboard-accessible).

## Leave (ferie) workflow

`POST /api/leave-requests` (create, Pending; body is just `{ type, startDate, endDate }` — the
server fills in organization/requester from the token) → `POST /api/leave-requests/{id}/approve`
(`ApproverOrAdmin` only), `/reject` (`ApproverOrAdmin`, body `{ reason }`), or `/cancel`
(requester or Admin). All three only reach requests in the caller's own organization; any other id
is "not found". `GET /api/leave-requests` lists the whole organization for an Approver/Admin and
only their own requests for everyone else, latest first: pending, sick and rejected leave isn't
colleagues' business, and approved leave is shared through `/availability`. Domain
invariants (only a Pending request can be approved/rejected/cancelled) are enforced on
`LeaveRequest` itself and surfaced as `400` rather than a `500` — see
`ApproveLeaveRequestCommandHandler` for the try/catch-and-translate pattern reused by Reject/Cancel.

Frontend: `LeaveRequestFormComponent` + `LeaveRequestListComponent` (on Pending items,
approve/reject for Approvers/Admins and cancel for the requester or an Admin), composed by `LeaveRequestsPageComponent`, routed at `/leave` behind `authGuard`.
Neither component takes an identity input — both rely on the JWT via `authInterceptor`.

## Resource availability

`GET /api/resources/availability?from=<date>&to=<date>&departmentId=<guid>&projectId=<guid>`
(`departmentId`/`projectId` optional) is the cross-department resource-availability epic's one
read: for every in-scope user, it returns approved leave, assigned Gantt tasks, and assigned
Kanban cards that overlap `[from, to]`. No extra authorization policy beyond authentication, same
as the Boards/Departments list endpoints.

`departmentId` is inclusive of descendants (a nested department's sub-departments' users are
included too), resolved in memory from `GET /api/departments`' flat list rather than a recursive
query. `projectId`, if given, narrows which tasks/boards are considered (that project's tasks;
boards linked to it via `Board.ProjectId`) but never narrows the leave side, since leave isn't
project-scoped. Only `Approved` leave is ever included — pending stays private, matching the
existing `/api/leave-requests` visibility rules. Kanban cards have no schedule of their own, so
they're included whenever assigned, regardless of `from`/`to`. See `IMPLEMENTATION_PLAN.md` for
the epic's full design decisions.

Frontend: `/availability` renders approved leave as an employee × day grid for one month
(prev/next), filterable by department and project. Because the project filter never narrows leave
server-side, the page applies it to rows instead: with a project selected, only people with tasks
or cards assigned in that project are shown.

## Running locally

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

## UI

- **Shell** (`app.component.ts`). On screens 1024 px and wider: a fixed sidebar with grouped
  navigation and a user card. Below that: a sticky top bar plus a **bottom tab bar** (Leave,
  Availability, Projects, Boards, More), where "More" opens a bottom sheet with the remaining pages
  and Log out. Safe-area insets are respected (`viewport-fit=cover`).
- **Design system** (`src/styles.scss`). It is token-driven, and dark mode follows the OS unless
  `<html data-theme="light|dark">` pins it. Touch-sized controls (44 px) apply on coarse pointers,
  and 16 px inputs on phones stop iOS from zooming on focus.
  - Layout blocks: `.page`, `.page-header`, `.layout-split`, `.card`, `.form-grid`/`.form-stack`,
    `.stepper`, `.chips`, `.empty`, badges.
  - A bare `<form>` has no layout of its own; pick one of the layout classes.
- **Icons**: `shared/ui/icon.component.ts`, inline SVG with no dependency.
- **Gantt**: Frappe's SVG is themed globally from the same tokens. The adapter trims the 100 px of
  popup headroom Frappe adds below the grid.

## Deployment (Vercel + Supabase)

One Vercel project (`chronos`, framework **Services**) serves both halves from one origin, per
the root `vercel.json`:

- `web`: the Angular app (`frontend/chronos-web/`, Angular preset, static).
- `api`: the ASP.NET Core API as a **container** (`src/Dockerfile`). Vercel uses the Dockerfile's
  own directory as the build context, which is why it sits in `src/` and not in `Chronos.Api/`. It binds `$PORT` and defaults to `ASPNETCORE_ENVIRONMENT=Production` and
  `DatabaseProvider=PostgreSql`.
- Rewrites: `/api/*` → `api`, everything else → `web`. Same origin, so CORS isn't involved.
- `regions: ["fra1"]` keeps the API next to the database.

Database: Supabase project `chronos` (eu-central-1). The schema was created from this repo's
PostgreSql EF migrations (`dotnet ef migrations script --idempotent --context
PostgreSqlChronosDbContext`), which also filled `__EFMigrationsHistory`, so the API's startup
`Migrate()` only applies migrations added later.

- The API connects as a dedicated **`chronos_api`** login role that owns the Chronos tables and
  has `CREATE` on `public` (for future migrations). It is not `postgres`, not a superuser, and
  has no `BYPASSRLS`.
- **RLS is enabled with no policies on every table.** Supabase exposes `public` through its REST
  API (PostgREST) to the `anon`/`authenticated` roles; deny-all keeps that closed. The API is
  unaffected because table owners skip RLS. The advisor's "RLS enabled, no policy" INFO is
  expected. Don't add policies unless you want PostgREST access.
- Connect through the **Supavisor session pooler** (port 5432). The direct `db.<ref>` host is
  IPv6-only, and EF's migration locking is unreliable under transaction-mode pooling (6543).

Environment variables (Vercel → Project → Settings → Environment Variables, Production + Preview):

| Key | Value | Type |
| --- | --- | --- |
| `DatabaseProvider` | `PostgreSql` | plain (already set) |
| `ConnectionStrings__PostgreSql` | `Host=aws-1-eu-central-1.pooler.supabase.com;Port=5432;Database=postgres;Username=chronos_api.<project-ref>;Password=<password>;SSL Mode=Require;Maximum Pool Size=5;Timeout=15` | sensitive |
| `Jwt__SigningKey` | ≥ 64 random characters, e.g. `openssl rand -base64 64` | sensitive |

Set the `chronos_api` password yourself in the Supabase SQL editor (`ALTER ROLE chronos_api
PASSWORD '<password>';`) and paste the same value into the connection string. If
the logs say "tenant/user ... not found", the host points at the wrong pooler cluster. This
project is on `aws-1`. Other projects can be on `aws-0`, and the dashboard's Connect dialog shows
which.

Rotating secrets:
- **DB password**: run `ALTER ROLE chronos_api PASSWORD '<new>';`, then update
  `ConnectionStrings__PostgreSql` in Vercel and redeploy.
- **JWT key**: replace `Jwt__SigningKey` and redeploy. Existing tokens stop validating, so users
  have to log in again.

`GET /api/health` (no auth) returns `{"status":"ok","database":"ok"}` once both secrets are
right. New deployment URLs sit behind Vercel Authentication (the project default) until a
custom domain or a protection change makes them public. Before that, read the open-registration
item under Known issues in `IMPLEMENTATION_PLAN.md`.

## CI

`.github/workflows/ci.yml` runs a `backend` job as a 3-way matrix (Sqlite, SqlServer, PostgreSql):
the Sqlite leg runs everything except the `Container`-tagged tests; the other two legs run only
their respective Testcontainers-backed repository tests (Docker is preinstalled on GitHub-hosted
runners, no extra setup needed). A separate `frontend` job runs the Jest suite and a production
build, which is the only step that type-checks templates. E2E (Playwright) is not wired into CI
yet; run it locally for now.

E2E (one smoke flow: sign up → leave → project/Gantt → board). Playwright starts the API, on its own
SQLite file, and the dev server, or reuses the ones already running:
```
cd e2e/chronos-e2e
npm install
npx playwright install chromium   # first time only
npx playwright test
```
