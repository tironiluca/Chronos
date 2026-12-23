# Roadmap

What is known to be missing and what comes next. What is done is in the
[changelog](../CHANGELOG.md); how it works is in [api.md](api.md) and
[ARCHITECTURE.md](ARCHITECTURE.md).

## Next, in order

1. Cross-org Admin visibility for leave requests — worth solving once rather than building two
   "who can see whose stuff" mechanisms.
2. Refresh-token flow on the frontend.
3. Decide who may create an organization on a public deployment, for example with a setting that
   closes `POST /api/organizations` once the group's companies exist.

## Known issues

- Cross-org Admin visibility: every query (leave requests, role-promotion) is scoped to the
  caller's own org, by design so far. No cross-org or cross-department aggregate view exists yet.
- Anyone can create a new organization with `POST /api/organizations`. It is separate from the others
  and gives no access to them, but on a public deployment it is still someone else's data to store.
- An email isn't verified: whoever holds an invitation link joins as the person it was made for.
- An organization created before invitations existed (December 2026) may have no Admin. Its first one
  still takes a direct DB write (`Users.Role` = 2).
- Dependencies are informational: rescheduling doesn't enforce them, and `GanttTaskDto` exposes only
  predecessor ids (no type/lag), so the UI can't display a dependency's type yet.
- Kanban cards have no in-column order (moves append); no reordering within a column.

## Not started

- Refresh-token flow on the frontend (expired JWT = logged out, no silent renewal).
- Renaming/deleting tasks, cards, columns and boards (create/edit/move only so far).
- frappe-gantt from 0.6 to 1.4 or later, once 1.4 (December 2026) has settled. Not to a version in
  between: 0.9 has other file names, so the build fails, and 1.2.2 saves the end of some tasks a day
  early when they are dragged in the week view (61 days long, for one; 1.3 has the same code). From
  1.0 it can be imported instead of loaded as a global script.
