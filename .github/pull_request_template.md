<!-- Keep every heading; write "n/a" where a section does not apply. No real names, data, hosts or keys. -->

## Summary

What changes and why, in a few lines.

## Changes

-

## Deployment

- Migrations: none
- New or changed settings (environment variables, secrets, hosts): none
- Anything to do by hand after the deploy: none

## Tests

- [ ] `dotnet test --filter "Category!=Container"`, and the container tests when queries or migrations change
- [ ] `npm test` and `npm run build` in `frontend/chronos-web`
- [ ] Pages checked in a browser, wide and phone (for UI changes)

Anything checked by hand:

## Checklist

- [ ] Another organization's id is answered like a missing one, with a test (new or changed endpoints)
- [ ] `docs/openapi.json` written again (endpoint or DTO changes)
- [ ] The demo follows the server's rules (`src/app/demo/demo-api.ts`)
- [ ] The page under `docs/` and `CHANGELOG.md` updated
