## Summary

What changes and why, in a few lines. Name the issue it closes (`Closes #n`).

## Changes

**API / backend**

-

**Web app**

-

## Deployment

- Database migrations: none
- New or changed configuration: none

## Tests

- [ ] `dotnet test --filter "Category!=Container"`
- [ ] `dotnet test` with Docker running (for changes to queries or migrations)
- [ ] `npm test` and `npm run build` in `frontend/chronos-web`
- [ ] `npx playwright test` in `e2e/chronos-e2e`
- [ ] Screens checked in a browser, on a desktop and on a phone (for UI changes)

## Checklist

- [ ] Model change: a migration for SQLite, SQL Server and PostgreSQL
- [ ] New endpoint: a role policy where needed, and an API test
- [ ] Endpoint or DTO change: `docs/openapi.json` written again, and the demo follows (`docs/demo.md`)
- [ ] The page under `docs/`, `docs/ROADMAP.md` and `CHANGELOG.md` updated
- [ ] No keys, passwords or personal data in code, commits or screenshots
