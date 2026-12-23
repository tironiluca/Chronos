# Roadmap

What is known to be missing and what comes next. What is done is in the
[changelog](../CHANGELOG.md); how it works is in [api.md](api.md) and
[ARCHITECTURE.md](ARCHITECTURE.md).

## Next

Nothing is decided yet. The candidates are under *Not started*.

## Known issues

- A group Admin sees leave across companies, but not availability, projects or boards. The permission
  is given in the database ([deployment.md](deployment.md#group-admins)).
- An email isn't verified: whoever holds an invitation link joins as the person it was made for.
- An organization created before invitations existed (December 2026) may have no Admin. Its first one
  still takes a direct DB write (`Users.Role` = 2).
- Dependencies are informational: rescheduling doesn't enforce them, and `GanttTaskDto` exposes only
  predecessor ids (no type/lag), so the UI can't display a dependency's type yet.
- Kanban cards have no in-column order (moves append); no reordering within a column.

## Not started

- Changing a project's start date, and putting one on hold or cancelling it (`ProjectStatus` has both,
  nothing sets them).
- frappe-gantt from 0.6 to 1.4 or later, once 1.4 (December 2026) has settled. Not to a version in
  between: 0.9 has other file names, so the build fails, and 1.2.2 saves the end of some tasks a day
  early when they are dragged in the week view (61 days long, for one; 1.3 has the same code). From
  1.0 it can be imported instead of loaded as a global script.
