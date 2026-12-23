# Architecture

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
docs/                            this folder; site/ is the landing page
scripts/                         build-site.sh, the GitHub Pages site
```

## Rules every change follows

- **Identity comes from the token.** Endpoints read the organization, the requester and the approver
  from the JWT claims, never from the body. A handler that loads something by id checks its
  organization and answers another organization's id with the same "was not found" as a missing one.
- **One query crosses organizations**: `GetGroupLeaveQuery`, behind the `GroupAdmin` policy and to read
  only. `User.IsGroupAdmin` isn't a role, and no endpoint sets it: registering an organization makes
  anyone an Admin, so if an Admin could hand it out, a stranger could give it to themselves. Another
  view across companies uses the same permission.
- **Invariants live in the domain.** An aggregate throws; its handler turns
  `InvalidOperationException`/`ArgumentException` into a failed `Result`, which the endpoint returns
  as a `400`. Checks that need the whole aggregate belong to its root: `Project.AddTaskDependency`
  walks the task graph for cycles, `Project.RemoveTask` clears what referred to a deleted task, and
  `Board.MoveCard` is the only way to move a card, so a card can't reach another board or organization.
- **Validation runs before the handler.** `ValidationBehavior` runs every FluentValidation validator
  in the MediatR pipeline and short-circuits with a failed `Result`. Requests return `Result` or
  `Result<T>`, or the behavior doesn't apply to them.
- **Aggregates refer to each other by id only.** `User.OrganizationId`, `Department.ParentDepartmentId`
  and `Board.ProjectId` are plain values, not EF relationships. No foreign key cleans up after a delete,
  so its handler does: `DeleteGanttTaskCommandHandler` clears the link of the task's cards, and
  `DeleteProjectCommandHandler` the ones of the project's boards too.
- **Application never touches the `DbContext`.** It goes through the repository interfaces, also for a
  read across several aggregates, which it joins in memory.
- **Queries stay portable LINQ** across SQL Server, SQLite and PostgreSQL; a model change gets a
  migration for each ([development.md](development.md#migrations)).
- **MediatR stays on 12 and FluentAssertions on 6.** Their later major versions are commercially
  licensed.

## Resource availability

The availability page crosses the leave calendar with Gantt tasks and Kanban cards. These decisions
still constrain changes to it:

- Departments are **nested** (`ParentDepartmentId`) — "department Y" means Y **plus descendants**,
  walked in memory from the flat list; no recursive SQL.
- **At most one department per user** (`User.DepartmentId`, nullable 1:1, no matrix membership).
- **Kanban boards may stand alone** (`Board.ProjectId` optional).
- **Shared calendar shows approved leave only** — pending stays private until approved.
- Grids bucket dates **client-side** from raw ranges (leave → days, tasks → ISO weeks); no
  server-side date bucketing. Both grids paginate (month / quarter), never infinite scroll.
- The project × week grid has no department filter (projects aren't department-scoped).

## Gantt library

**Frappe Gantt** (MIT license, ~6k GitHub stars, used in production by Frappe/ERPNext) was chosen over
Angular-native alternatives (`ngx-gantt`) and commercial libraries (Bryntum, Syncfusion, DHTMLX) because:

- MIT is unambiguous for closed-source commercial use, no license fee, no GPL disclosure obligations.
- It is framework-agnostic (vanilla JS/SVG rendering), which is used here as an advantage: it is
  wrapped behind an `IGanttRenderer` port (`frontend/chronos-web/src/app/features/gantt/gantt-renderer.ts`)
  so the rendering engine can be swapped later without touching `GanttChartComponent` or its consumers —
  DIP applied at the third-party-dependency boundary, and it makes the component trivially unit-testable
  with a fake renderer (no real SVG engine needed in Jest).

**Loading**: frappe-gantt 0.6's `dist/frappe-gantt.js` is a browser IIFE (`var Gantt = ...`) with
no ES/CommonJS export, and its ES source imports a `.scss` file the Angular builder can't load from
JS. So the prebuilt script and CSS are registered in `angular.json` (`scripts`/`styles`) and
`FrappeGanttRenderer` reads `globalThis.Gantt` — don't switch back to `import Gantt from ...`, it
fails under `ng serve` and silently bundles an empty module in production builds.

If a future requirement needs resource histograms, baselines, or critical-path highlighting beyond
what Frappe Gantt offers, evaluate DHTMLX Gantt Community Edition (GPLv2, requires either open-sourcing
Chronos or a commercial license) at that point — not before, since it isn't license-cost-free.

## Frontend

Angular 22 with standalone components and signals. A page component loads data through a service in
`core/api` and passes it to presentational components; those take inputs, emit outputs and never fetch.
Route and query parameters bind to the routed component's inputs (`withComponentInputBinding()`).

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
