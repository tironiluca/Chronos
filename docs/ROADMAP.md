# Roadmap

What is known to be missing and what comes next. What is done is in the
[changelog](../CHANGELOG.md); how it works is in [api.md](api.md) and
[ARCHITECTURE.md](ARCHITECTURE.md).

## Next, in order

1. Cross-org Admin visibility for leave requests — worth solving once rather than building two
   "who can see whose stuff" mechanisms.
2. Refresh-token flow on the frontend.
3. Decide on invite/verification gating for org + user self-registration before this goes beyond
   local dev. The app is deployed, so making it public without gating lets anyone create orgs/users.

## Known issues

- Cross-org Admin visibility: every query (leave requests, role-promotion) is scoped to the
  caller's own org, by design so far. No cross-org or cross-department aggregate view exists yet.
- Org/user self-registration is fully open — anyone can `POST /api/organizations` or register into
  any org with no invite/verification step. Fine for local dev, not for real deployment.
- An organization's first Admin has to be made with a direct DB write: registration only creates
  Employees and promotion needs an Admin.
- Dependencies are informational: rescheduling doesn't enforce them, and `GanttTaskDto` exposes only
  predecessor ids (no type/lag), so the UI can't display a dependency's type yet.
- Kanban cards have no in-column order (moves append); no reordering within a column.

## Not started

- Refresh-token flow on the frontend (expired JWT = logged out, no silent renewal).
- Invite/verification gating for org + user self-registration.
- Renaming/deleting tasks, cards, columns and boards (create/edit/move only so far).
- frappe-gantt from 0.6 to 1.4 or later, once 1.4 (December 2026) has settled. Not to a version in
  between: 0.9 has other file names, so the build fails, and 1.2.2 saves the end of some tasks a day
  early when they are dragged in the week view (61 days long, for one; 1.3 has the same code). From
  1.0 it can be imported instead of loaded as a global script.
