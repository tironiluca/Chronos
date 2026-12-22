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
4. E2E in CI ([#8](https://github.com/tironiluca/Chronos/issues/8)) — the smoke flow is ready for it (see
   [Not started](#not-started)).

## Known issues

- Cross-org Admin visibility: every query (leave requests, role-promotion) is scoped to the
  caller's own org, by design so far. No cross-org or cross-department aggregate view exists yet.
- Org/user self-registration is fully open — anyone can `POST /api/organizations` or register into
  any org with no invite/verification step. Fine for local dev, not for real deployment.
- An organization's first Admin has to be made with a direct DB write: registration only creates
  Employees and promotion needs an Admin.
- `POST /api/auth/change-password` has no UI
  ([#7](https://github.com/tironiluca/Chronos/issues/7)). When it gets one, `authInterceptor` must send the token
  there: it skips everything under `/api/auth/`.
- Dependencies are informational: rescheduling doesn't enforce them, and `GanttTaskDto` exposes only
  predecessor ids (no type/lag), so the UI can't display a dependency's type yet.
- Kanban cards have no in-column order (moves append); no reordering within a column.

## Not started

- Refresh-token flow on the frontend (expired JWT = logged out, no silent renewal).
- Invite/verification gating for org + user self-registration.
- E2E in CI — `playwright.config.ts` now starts everything it needs, so a job only has to install
  .NET, Node and Chromium. Deferred until E2E starts getting skipped in practice.
- Renaming/deleting tasks, cards, columns and boards (create/edit/move only so far).
