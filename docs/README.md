# Chronos documentation

The topic pages behind the root [README](../README.md).

| Page | Covers |
|---|---|
| [features.md](features.md) | Every page of the app and the rules behind it, with screenshots |
| [api.md](api.md) | What each part of the API does and enforces, and which page uses it |
| [development.md](development.md) | Running it, database providers and migrations, tests, CI, gotchas |
| [deployment.md](deployment.md) | The Vercel and Supabase setup, secrets and how to rotate them, other hosts |
| [demo.md](demo.md) | The public demo and this project's site: how they are built and changed |
| [ARCHITECTURE.md](ARCHITECTURE.md) | The layers, the rules every change follows, the decisions and their reasons |
| [ROADMAP.md](ROADMAP.md) | Next steps, known issues, what is not started |
| [openapi.json](openapi.json) | The API's OpenAPI document, also rendered as the [API reference](https://tironiluca.github.io/Chronos/api/) |

## At a glance

```
Angular app (static)  ──/api──►  .NET API (container)  ──►  SQLite, SQL Server or PostgreSQL
```
