# Changelog

What changed in Chronos, newest first. `main` deploys continuously, so entries are grouped by day
rather than by version. The detail of each change is in its commit and in the
[documentation](docs/README.md); what comes next is in the [roadmap](docs/ROADMAP.md).

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Add your line under *Unreleased* in
the same pull request as the change.

## Unreleased

### Added
- A check that a pull request's branch is named `type/short-description`
  ([CONTRIBUTING.md](CONTRIBUTING.md#making-a-change)).
- **[Website](https://tironiluca.github.io/Chronos/), [demo](https://tironiluca.github.io/Chronos/demo/)
  and [API reference](https://tironiluca.github.io/Chronos/api/)** on GitHub Pages. The demo is the real
  frontend on an invented company, with no server behind it ([demo.md](docs/demo.md)).
- The OpenAPI document describes each endpoint's real responses and which ones need a token or a role,
  and a test keeps the committed copy current.
- Topic pages under `docs/`, a contribution guide, security policy, issue forms, weekly dependency
  updates, and checks for vulnerable packages, secrets and broken links. `IMPLEMENTATION_PLAN.md` is now the [roadmap](docs/ROADMAP.md), the
  [architecture](docs/ARCHITECTURE.md) and the [gotchas](docs/development.md#gotchas).
- An *Invitations* page, where an Admin creates a personal link for each new colleague and sees who
  hasn't joined yet.
- A setting that stops new organizations from being created, for a deployment that has all of its own
  (`Registration:AllowNewOrganizations`, [deployment.md](docs/deployment.md#vercel-and-supabase)).
- A *Group leave* page with every company's leave, month by month, for people with the new group Admin
  permission ([deployment.md](docs/deployment.md#group-admins)). Each company still approves its own.
- Projects can be renamed, given another start date, started, put on hold, completed, cancelled and
  reopened, and an Admin can delete one ([features.md](docs/features.md#projects)).
- Cards can be put in order within a column, by dragging or with the *Move…* list
  ([features.md](docs/features.md#boards)). Until now the server returned them in no particular order. On
  an existing board the first order is arbitrary, and stays as you set it from then on.
- Boards, columns, cards and tasks can be renamed and deleted. Deleting asks first, and a column has to be
  empty ([features.md](docs/features.md#boards)).
- You stay signed in for 14 days from your last visit, instead of being logged out after an hour. Logging
  out reaches every open tab.
- A page to change your password, next to *Log out*.
- The end-to-end test runs on every pull request.
- A favicon.
- An [OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/tironiluca/Chronos) check with its
  README badge. GitHub Actions and the API's base images are pinned to an exact commit or digest.

### Changed
- Whoever registers an organization becomes its first Admin, which used to take a change in the
  database.
- Vercel deploys only `main` and branches named `preview/…`, so that previews no longer use up the plan's
  daily deployments and hold back production
  ([deployment.md](docs/deployment.md#vercel-and-supabase)).

### Security
- Logging out ends the session on the server too, and changing your password ends the ones on your other
  devices. A new role takes effect within 15 minutes, without logging in again.
- Joining an organization takes an invitation from one of its Admins. Before, anyone who knew its id
  could create an account in it.

## 2026-12-22

### Security
- An Approver or Admin could approve, reject or cancel another organization's leave request by its id.
- `GET /api/leave-requests` gave every employee the whole organization's requests. Employees now get
  their own only.
- Dependencies updated within their major versions; no known vulnerabilities in what ships.

### Changed
- The leave page shows who is asking and only the actions the signed-in person may take.
- An expired session logs out instead of leaving a page that no longer loads.

### Fixed
- A failed load no longer crashes the page.
- Registering into an organization that doesn't exist, reusing a project code or leaving out the
  password is a `400` with the reason, not a server error.
- "Today" is the local date, also just after midnight.
- The login page no longer blames the password when the API is down.
- The task names on a board's cards no longer blink after every change.

## 2026-11-09

### Changed
- New look: sidebar on desktop, tab bar on phones, light and dark theme.
- The boards page opens on the first board, and Gantt tasks are listed by start date.

## 2026-11-07

### Added
- Editing on the Gantt chart and in the task list: dates, progress and dependencies.
- Moving Kanban cards between columns, by dragging or from a list.
- Deployment on Vercel and Supabase ([deployment.md](docs/deployment.md)), with `GET /api/health`.

## 2026-11-06

### Added
- Projects list, project load by week, and links between boards, cards and tasks.
- Assignee pickers from a directory of the organization's people.

## 2026-09-28

### Added
- Departments, Kanban boards and the availability page.

## 2026-09-27

### Added
- First version: projects with a Gantt chart, leave requests with approval, accounts with roles, and
  SQLite, SQL Server and PostgreSQL behind one setting.
