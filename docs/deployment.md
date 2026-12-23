# Deployment

The API is a container and the frontend is a static site, so any host for the two will do. This page
describes the setup the project itself uses: Vercel for both, Supabase for the database.

## Vercel and Supabase

One Vercel project (`chronos`, framework **Services**) serves both halves from one origin, per
the root `vercel.json`:

- `web`: the Angular app (`frontend/chronos-web/`, Angular preset, static).
- `api`: the ASP.NET Core API as a **container** (`src/Dockerfile`). Vercel uses the Dockerfile's
  own directory as the build context, which is why it sits in `src/` and not in `Chronos.Api/`. It binds `$PORT` and defaults to `ASPNETCORE_ENVIRONMENT=Production` and
  `DatabaseProvider=PostgreSql`.
- Rewrites: `/api/*` → `api`, everything else → `web`. Same origin, so CORS isn't involved. Keep it that
  way on another host, and use HTTPS: the cookie that keeps people signed in needs both, and without it
  they have to log in every 15 minutes.
- `regions: ["fra1"]` keeps the API next to the database.

Database: Supabase project `chronos` (eu-central-1). The schema was created from this repo's
PostgreSql EF migrations (`dotnet ef migrations script --idempotent --context
PostgreSqlChronosDbContext`), which also filled `__EFMigrationsHistory`, so the API's startup
`Migrate()` only applies migrations added later.

- The API connects as a dedicated **`chronos_api`** login role that owns the Chronos tables and
  has `CREATE` on `public` (for future migrations). It is not `postgres`, not a superuser, and
  has no `BYPASSRLS`.
- **RLS is enabled with no policies on every table.** Supabase exposes `public` through its REST
  API (PostgREST) to the `anon`/`authenticated` roles; deny-all keeps that closed. The API is
  unaffected because table owners skip RLS. The advisor's "RLS enabled, no policy" INFO is
  expected. Don't add policies unless you want PostgREST access.
- Connect through the **Supavisor session pooler** (port 5432). The direct `db.<ref>` host is
  IPv6-only, and EF's migration locking is unreliable under transaction-mode pooling (6543).

Environment variables (Vercel → Project → Settings → Environment Variables, Production + Preview):

| Key | Value | Type |
| --- | --- | --- |
| `DatabaseProvider` | `PostgreSql` | plain (already set) |
| `ConnectionStrings__PostgreSql` | `Host=aws-1-eu-central-1.pooler.supabase.com;Port=5432;Database=postgres;Username=chronos_api.<project-ref>;Password=<password>;SSL Mode=Require;Maximum Pool Size=5;Timeout=15` | sensitive |
| `Jwt__SigningKey` | ≥ 64 random characters, e.g. `openssl rand -base64 64` | sensitive |
| `Registration__AllowNewOrganizations` | `false` once all your organizations exist (see below) | plain |

Set the `chronos_api` password yourself in the Supabase SQL editor (`ALTER ROLE chronos_api
PASSWORD '<password>';`) and paste the same value into the connection string. If
the logs say "tenant/user ... not found", the host points at the wrong pooler cluster. This
project is on `aws-1`. Other projects can be on `aws-0`, and the dashboard's Connect dialog shows
which.

**Close registration.** Until `Registration__AllowNewOrganizations` is `false`, anyone who can reach the
deployment can create a new organization, separate from yours. Create yours first, check that each has
an Admin who can log in, then set it and redeploy. People still join the existing ones by invitation.
To add an organization later, set it to `true` and redeploy, then close it again.

### Group Admins

A group Admin sees the leave of every organization on the deployment, including the kind, such as sick
leave. Nothing in the app gives this permission. Set it in the database, for example in the Supabase SQL
editor, for someone who already has an account (emails are stored in lower case):

```sql
UPDATE "Users" SET "IsGroupAdmin" = true WHERE "Email" = 'name@example.com';

-- Who has it now
SELECT "Email", "DisplayName" FROM "Users" WHERE "IsGroupAdmin";
```

`false` takes it away again. On SQL Server and SQLite, write `1` and `0`, and `WHERE "IsGroupAdmin" = 1`.
It takes effect within 15 minutes, or at the next login.

### Rotating secrets

- **DB password**: run `ALTER ROLE chronos_api PASSWORD '<new>';`, then update
  `ConnectionStrings__PostgreSql` in Vercel and redeploy.
- **JWT key**: replace `Jwt__SigningKey` and redeploy. Existing tokens stop validating and are renewed
  with the new key, so nobody has to log in again. To sign everyone out, also empty the `UserSessions`
  table.

`GET /api/health` (no auth) returns `{"status":"ok","database":"ok"}` once both secrets are
right. New deployment URLs sit behind Vercel Authentication (the project default) until a
custom domain or a protection change makes them public. Before that, close registration (above) and
read the [known issues](ROADMAP.md#known-issues).

Production follows `main`. Only branches named `preview/…` get a preview (`git.deploymentEnabled` in
`vercel.json`), because every preview counts towards the plan's daily number of deployments, and a
production deploy is refused once that is used up. If your production branch has another name, change
`main` there, or nothing is deployed.

A Supabase project on the free plan pauses when nobody uses it. The API then has no database and
`/api/health` stops answering `ok` until someone restores the project from the Supabase dashboard.

## A database table added later

Supabase serves `public` through PostgREST, so a table without row-level security can be read with
the project's anon key. A PostgreSQL migration that adds a table therefore also runs
`ALTER TABLE ... ENABLE ROW LEVEL SECURITY` on it, as `AddInvitations` does. The API applies it at
startup as `chronos_api`, which makes that role the owner, so it isn't held back. Supabase's
advisor reports a miss as `rls_disabled_in_public`.

## Elsewhere

- **API**: build `src/Dockerfile` with `src/` as the context. It needs `DatabaseProvider`, the
  matching `ConnectionStrings__<Provider>` and `Jwt__SigningKey`, listens on `$PORT`, and applies
  pending migrations when it starts.
- **Frontend**: `npm run build` in `frontend/chronos-web`, then serve `dist/chronos-web/browser` with
  a fallback to `index.html`. It calls `/api` on its own origin, so put both behind one host.
