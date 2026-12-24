# API and pages

What each part of the API does, the rules it enforces and the page that uses it. For the exact shape
of every request and response, see the [API reference](https://tironiluca.github.io/Chronos/api/),
rendered from [openapi.json](openapi.json). Locally, the API serves the same document at
`/openapi/v1.json` in Development.

Everywhere below: the organization and the acting user come from the token, never from the request;
an id that belongs to another organization is answered exactly like one that doesn't exist; and a
rejected request is a `400` whose body is the reason as a plain string.

## Accounts and access

`POST /api/organizations` (body `{ "name", "code", "email", "displayName", "password" }`, open)
creates an `Organization` and its first Admin, in one transaction. It is open because someone has to
be able to start; it gives no access to an organization that already exists. The setting
`Registration:AllowNewOrganizations` (default `true`) turns it off, after which it always answers `400`.
`GET /api/organizations/registration` (open) returns `{ "open" }`, which the web app uses to offer
registration only where it works.

Everyone else joins by invitation:

- `POST /api/invitations` (`AdminOnly`, body `{ "email", "role" }`) returns a token once. Only its
  SHA-256 hash is stored, it works once and for 7 days, and inviting the same email again replaces it.
  Chronos sends no mail: the web app's `/invitations` page turns the token into a link,
  `/register#<token>`, for the Admin to pass on. The token sits in the fragment, which browsers don't
  send to servers.
- `GET /api/invitations` (`AdminOnly`) lists the ones not used yet, expired ones included, without
  their tokens. `DELETE /api/invitations/{id}` (`AdminOnly`) withdraws one.
- `POST /api/auth/invitation` (open, body `{ "token" }`) returns the organization's name and the email
  the invitation is for, which the join page shows.
- `POST /api/auth/register` (open, body `{ "invitationToken", "displayName", "password" }`) creates the
  account. The organization, email and role are the ones the Admin chose.

An unknown, used, withdrawn or expired token gets the same `400`. Inviting someone who already has an
account in the caller's organization is refused; an account in another organization isn't mentioned to
the Admin, and joining fails instead, because an email can have only one account.

`POST /api/auth/login` signs a browser in. The body has a JWT bearer token, valid for 15 minutes
(`Jwt:ExpiryMinutes`), and a cookie holds the session that renews it:

- `POST /api/auth/refresh` (no body, just the cookie) returns a new token, made from the user as they
  are now, so a changed role takes effect within 15 minutes. It answers `401` once the session is over.
- A session (`UserSessions`) lasts 14 days from its last use. Only the hash of its token is stored. The
  cookie is `HttpOnly`, `SameSite=Strict`, limited to `/api/auth` and, outside Development, `Secure`.
- `POST /api/auth/logout` ends the session. Changing the password ends the person's other ones. A
  token that was already issued still works until its 15 minutes are over.

`GET /api/users?email=<email>` (`AdminOnly`) resolves
an email to that user's id/role/department within the caller's own org — the id the endpoints
below need, without direct DB access. `PATCH /api/users/{id}/role` (`AdminOnly` policy,
body `{ "role": "Approver" }`) promotes/demotes a user within the caller's own organization — see
`PromoteUserRoleCommandHandler`. Passwords are hashed with PBKDF2-SHA256 (`Pbkdf2PasswordHasher`, BCL
only, no extra dependency).

`GET /api/users/me/rights` returns the caller's granular permission codes, resolved from a
`Right`/`RoleRight` mapping table (`Chronos.Domain.Users`) seeded per `UserRole`
(Employee/Approver/Admin) via migration. This is additive alongside the existing role enum, not a
replacement — `User.Role`, role promotion, and JWT role claims are unaffected.

`POST /api/auth/change-password` (authenticated) rotates a user's password: it blocks reuse of the
last 5 passwords via a `PasswordHistory` table (one row per superseded hash) and records the new
supersession on each change. The web app's page for it is `/change-password`, next to *Log out*.

`POST /api/departments` (`AdminOnly`, scoped to the caller's own org) creates a `Department`
(optionally nested under another via `ParentDepartmentId`); `GET /api/departments` lists the
caller's org's departments and is open to any authenticated user (not Admin-only — needed to
populate department pickers). `PATCH /api/users/{id}/department` (`AdminOnly`) assigns or
unassigns (`null`) a user's department, same cross-org scoping as role promotion.

The token carries `NameIdentifier` (user id), `Role`, a custom `org` claim (organization id) and, for a
group Admin, `group_admin` ([Leave](#leave)).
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

The [roadmap](ROADMAP.md) lists the known gaps.

Frontend: `AuthService` holds the token and the person as a signal (persisted to `localStorage`),
`authInterceptor` attaches the token to every request that needs one, `authGuard` protects routes.
An expired token is renewed before the request goes out, and a rejected one afterwards, once for all
the requests waiting for it. If the session is over, that ends it here too and leads to `/login`. A
server that can't be reached doesn't. Tabs share the session: the others follow a logout, a new token
or a change of person through the `storage` event.

All GETs in `core/api` go through `apiResource` (`core/api/api-resource.ts`), not `httpResource`
directly, because `httpResource`'s `value()` throws after a failed request and takes the page with
it. Text for failed writes comes from `errorMessage(err, fallback)` (`shared/http-error.ts`).

## Projects and Gantt

`POST /api/projects` creates a `Project` (`OrganizationId` from the token) — no extra authorization
policy today, any authenticated user in the org can create one. Codes are stored upper-case and
are unique within an organization; reusing one is a `400`. `GET /api/projects` lists the
caller's org's projects and `GET /api/projects/{id}` returns one; both return `ProjectDto` with its
tasks inlined (each `GanttTaskDto` carries `Dependencies`, the predecessor task ids).

Changing one (`204`/`400`, any member unless noted):
- `PATCH /api/projects/{id}/name` — `{ "name", "code" }`, both required; the code has to be free.
- `PATCH /api/projects/{id}/start-date` — `{ "startDate" }`, not after the end date of a completed one.
  Its tasks keep their dates.
- `POST /api/projects/{id}/activate` (from `Planned`), `/hold` (from `Active`), `/complete` with
  `{ "endDate" }` (from `Active`, not before the start), `/cancel` (from `Planned`, `Active` or `OnHold`)
  and `/reopen` (from `OnHold`, `Completed` or `Cancelled`, always to `Active`; clears the end date). The
  status informs: tasks can be edited in any of them.
- `DELETE /api/projects/{id}` (`AdminOnly`) — with its tasks. Its boards stay with `projectId` null, and
  cards that point at one of its tasks stay with `ganttTaskId` null.

`POST /api/projects/{id}/tasks` adds a `GanttTask` to it; `GET /api/projects/{id}/tasks` lists them;
`PATCH /api/projects/{id}/tasks/{taskId}/assignee` (body `{ "userId": <guid-or-null> }`)
assigns/unassigns a task. All three are scoped to the caller's own org via the project (and, for assignment, the target user too) — same
not-found-for-both-cases pattern as role promotion. See `ProjectRepository.TrackNewTask` for a
non-obvious EF Core gotcha this surfaced: adding a task to a `Project` reloaded from the DB (not
just constructed) needs its entry explicitly marked `Added`, or EF's change tracker mistakes the
new owned entity for an existing one and the save fails.

Editing tasks (same scoping, `204`/`400`):
- `PATCH /api/projects/{id}/tasks/{taskId}/name` — `{ "name" }` (1 to 200 characters).
- `PATCH /api/projects/{id}/tasks/{taskId}/schedule` — `{ "startDate", "endDate" }` (end inclusive, `>=` start).
- `PATCH /api/projects/{id}/tasks/{taskId}/progress` — `{ "progressPercent": 0..100 }`.
- `POST /api/projects/{id}/tasks/{taskId}/dependencies` — `{ "predecessorTaskId", "type"?, "lagDays"? }`
  (`type` = `FinishToStart` (default) / `StartToStart` / `FinishToFinish` / `StartToFinish`,
  `lagDays` -365..365, negative = lead). Rejected if the predecessor isn't in the same project, is
  the task itself, is already a predecessor, or the edge would close a cycle (checked by
  `Project.AddTaskDependency` over the whole task graph).
- `DELETE /api/projects/{id}/tasks/{taskId}/dependencies/{predecessorTaskId}`.
- `DELETE /api/projects/{id}/tasks/{taskId}` — nothing keeps a reference to it: tasks that depended on
  it no longer do, its subtasks move up to its own parent (`Project.RemoveTask`), and cards that point
  at it stay with `ganttTaskId` null.

Dependencies are informational: rescheduling doesn't enforce them server-side.

Frontend: `/projects` (list + create, links to each Gantt page), `/projects/:projectId/gantt`
(`ProjectGanttPageComponent`: loads the project, changes it with `ProjectEditorComponent`, adds tasks, renders `GanttChartComponent`, lists
linked Kanban boards; one `GanttTaskEditorComponent` per task for name, assignee, dates, progress,
dependencies and deleting — the predecessor picker hides tasks that would close a cycle). Dragging/resizing a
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
its columns, and the cards of each from top to bottom. `POST /api/boards/{id}/columns` adds a column; `POST
/api/boards/{id}/columns/{columnId}/cards` adds a card to it (`GanttTaskId` optional, an
unvalidated plain cross-reference like `GanttTask.ParentTaskId` — mirroring a Kanban card against
its originating Gantt task without duplicating schedule data); `PATCH
/api/boards/{id}/columns/{columnId}/cards/{cardId}/assignee` (body `{ "userId": <guid-or-null> }`)
assigns/unassigns a card, same pattern as task assignment; `PATCH
/api/boards/{id}/columns/{columnId}/cards/{cardId}/column` (body `{ "targetColumnId": <guid>, "beforeCardId"?: <guid-or-null> }`)
moves a card within the board, via `Board.MoveCard`: to another column or to another place in its own,
above `beforeCardId`, or to the bottom without one. If that card has left the target column in the
meantime, the move is refused.

Renaming and deleting (same scoping, `204`/`400`; a name or title has 1 to 200 characters):
- `PATCH /api/boards/{id}/name` and `PATCH /api/boards/{id}/columns/{columnId}/name` — `{ "name" }`.
- `PATCH /api/boards/{id}/columns/{columnId}/cards/{cardId}/title` — `{ "title" }`.
- `DELETE /api/boards/{id}/columns/{columnId}/cards/{cardId}`.
- `DELETE /api/boards/{id}/columns/{columnId}` — only an empty column (`Board.RemoveColumn`).
- `DELETE /api/boards/{id}` — with its columns and cards.

No extra authorization policy beyond
authentication, same as Project/GanttTask. `BoardRepository.TrackNewColumn`/`TrackNewCard` apply
the same explicit-`Added`-marking fix as `ProjectRepository.TrackNewTask`, needed at both owned
levels here.

Frontend: `/boards` (`KanbanBoardsPageComponent` + `KanbanBoardComponent`). The pencil next to a board,
column or card is `NameEditorComponent` (`shared/ui`): rename, or delete after a second click
(`ConfirmDeleteComponent`, also in the task editor). Cards are assigned via
an assignee picker over `GET /api/users/directory` (any org member; id/display name/department only —
email/role lookup via `GET /api/users?email=` stays `AdminOnly`). A board can be linked
to a project when created; a linked board links to that project's Gantt page, and new cards on it
can be linked to one of the project's tasks (shown on the card). The page opens on the first board;
`/boards?boardId=<id>` preselects another — the Gantt page's "Linked Kanban boards" list uses it. Cards move between
and within columns by drag-and-drop (native HTML5) or a "Move…" select on each card (keyboard-accessible).

## Leave

`POST /api/leave-requests` (create, Pending; body is just `{ type, startDate, endDate }` — the
server fills in organization/requester from the token) → `POST /api/leave-requests/{id}/approve`
(`ApproverOrAdmin` only), `/reject` (`ApproverOrAdmin`, body `{ reason }`), or `/cancel`
(requester or Admin). All three only reach requests in the caller's own organization; any other id
is "not found". `GET /api/leave-requests` lists the whole organization for an Approver/Admin and
only their own requests for everyone else, latest first: pending, sick and rejected leave isn't
colleagues' business, and approved leave is shared through `/availability`.

`GET /api/leave-requests/group?from=&to=` (`GroupAdmin`) is the one query across organizations. It
returns each of them by name with its pending and approved leave that overlaps the period, to read only.
The policy looks for the `group_admin` claim, which a token has when its user's `IsGroupAdmin` is set.
No endpoint sets it ([why](deployment.md#group-admins)); `isGroupAdmin` in the login's answer tells the
web app to show the page.

Domain invariants (only a Pending request can be approved/rejected/cancelled) are enforced on
`LeaveRequest` itself and surfaced as `400` rather than a `500` — see
`ApproveLeaveRequestCommandHandler` for the try/catch-and-translate pattern reused by Reject/Cancel.

Frontend: `LeaveRequestFormComponent` + `LeaveRequestListComponent` (on Pending items,
approve/reject for Approvers/Admins and cancel for the requester or an Admin), composed by `LeaveRequestsPageComponent`, routed at `/leave` behind `authGuard`.
Neither component takes an identity input — both rely on the JWT via `authInterceptor`.
`GroupLeavePageComponent`, at `/group-leave`, shows one month and has no actions.

## Resource availability

`GET /api/resources/availability?from=<date>&to=<date>&departmentId=<guid>&projectId=<guid>`
(`departmentId`/`projectId` optional) is one read over the whole organization:
for every in-scope user, it returns approved leave, assigned Gantt tasks, and assigned
Kanban cards that overlap `[from, to]`. No extra authorization policy beyond authentication, same
as the Boards/Departments list endpoints.

`departmentId` is inclusive of descendants (a nested department's sub-departments' users are
included too), resolved in memory from `GET /api/departments`' flat list rather than a recursive
query. `projectId`, if given, narrows which tasks/boards are considered (that project's tasks;
boards linked to it via `Board.ProjectId`) but never narrows the leave side, since leave isn't
project-scoped. Only `Approved` leave is ever included — pending stays private, matching the
existing `/api/leave-requests` visibility rules. Kanban cards have no schedule of their own, so
they're included whenever assigned, regardless of `from`/`to`. See
[Resource availability](ARCHITECTURE.md#resource-availability) for the decisions behind it.

Frontend: `/availability` renders approved leave as an employee × day grid for one month
(prev/next), filterable by department and project. Because the project filter never narrows leave
server-side, the page applies it to rows instead: with a project selected, only people with tasks
or cards assigned in that project are shown.
