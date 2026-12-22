# Chronos

**Projects on a Gantt chart, Kanban boards and leave approvals for a group of companies, with one page that shows who is available.**

[![CI](https://github.com/tironiluca/Chronos/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/tironiluca/Chronos/actions/workflows/ci.yml)
[![Security](https://github.com/tironiluca/Chronos/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/tironiluca/Chronos/actions/workflows/security.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/tironiluca/Chronos/badge)](https://scorecard.dev/viewer/?uri=github.com/tironiluca/Chronos)
[![MIT license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Chronos plans work and people together. Tasks live on a Gantt chart and can be mirrored on a Kanban
board, leave requests go through an approver, and the availability page puts approved leave next to
what everyone is assigned to. It runs with no setup on SQLite, and on PostgreSQL or SQL Server when
you deploy it.

**[Website](https://tironiluca.github.io/Chronos/)** · **[Try interactive demo](https://tironiluca.github.io/Chronos/demo/)** ·
[Get started](#quick-start) · [Documentation](docs/README.md) · [API reference](https://tironiluca.github.io/Chronos/api/) ·
[Roadmap](docs/ROADMAP.md) · [Contribute](CONTRIBUTING.md)

![A project's Gantt chart: tasks as bars with their progress, arrows between dependent tasks, and the task list below](docs/screenshots/gantt.png)

*Actual application UI with invented demo data. More in the [screenshot gallery](docs/features.md#screenshots).*

## What you can do

| Area | Features |
| --- | --- |
| Projects | Tasks with dates, progress, assignee and dependencies on a Gantt chart; drag a bar to reschedule it ([details](docs/features.md#projects)) |
| Project load | How many tasks run per project in each week of a quarter ([details](docs/features.md#project-load)) |
| Boards | Kanban boards, on their own or linked to a project, with cards that point at its tasks ([details](docs/features.md#boards)) |
| Leave | Request, approve, reject and cancel; colleagues see approved leave only ([details](docs/features.md#leave)) |
| Availability | A month of approved leave per person, filtered by department and project ([details](docs/features.md#availability)) |
| Organizations | Each company's data stays its own; nested departments; Employee, Approver and Admin roles ([details](docs/features.md#organizations-and-roles)) |
| Everywhere | Phone layout with a tab bar, light and dark theme |

## Quick start

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download) and [Node.js](https://nodejs.org/) 22.

```bash
git clone https://github.com/tironiluca/Chronos.git && cd Chronos

# API on http://localhost:5080, with its data in a SQLite file
dotnet run --project src/Chronos.Api

# Web app on http://localhost:4200, in another terminal
cd frontend/chronos-web && npm install && npm start
```

Register an organization, then create an account in it with the organization's id.
[Development](docs/development.md) covers the first Admin, the other databases and the tests, and
[deployment](docs/deployment.md) a setup on Vercel and Supabase.

> [!WARNING]
> Registration is open: anyone who can reach a deployment can create an organization or an account.
> Read the [known issues](docs/ROADMAP.md#known-issues) before you put it on the public internet.

## Learn and contribute

- [Documentation index](docs/README.md) — features, API, development, deployment.
- [Architecture](docs/ARCHITECTURE.md) — the layers, the rules every change follows and why.
- [Roadmap](docs/ROADMAP.md) — what is missing and what comes next.
- [Contribution guide](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Support](SUPPORT.md) · [Code of conduct](CODE_OF_CONDUCT.md)

New here? Issues labelled [`good first issue`](https://github.com/tironiluca/Chronos/labels/good%20first%20issue)
or [`help wanted`](https://github.com/tironiluca/Chronos/labels/help%20wanted) are free to take. Questions go
to [Discussions](https://github.com/tironiluca/Chronos/discussions), bugs and ideas to
[issues](https://github.com/tironiluca/Chronos/issues/new/choose). Report vulnerabilities privately as
described in [SECURITY.md](SECURITY.md).

## Technology

.NET 10 (ASP.NET Core minimal API, EF Core, MediatR, FluentValidation) in a Clean Architecture
solution, Angular 22 with standalone components and signals, Frappe Gantt. CI runs the backend tests
against SQLite, SQL Server and PostgreSQL, the frontend tests and production build, a browser test of
the demo, CodeQL, dependency advisories and a secret scan.

## License

[MIT](LICENSE). Contributions are welcome.
