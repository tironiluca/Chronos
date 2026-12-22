# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Report it privately through GitHub: on this repository's **Security** tab, choose **Report a
vulnerability**. If that button is not offered, open an issue titled "Security contact" with **no
details**, and a maintainer will give you a private channel.

Please include what an attacker can do and what they need first (an account, a role, another
organization), the request or steps that show it, and the commit you tested. Test only against a setup
you run yourself, never against someone else's deployment.

`main` is the only supported version: fixes land there.

## Scope

In scope is this repository's code and configuration. Especially welcome:

- one organization reading or changing another's data;
- a role doing what it may not, such as an Employee approving leave or reading colleagues' requests;
- a token accepted when it shouldn't be;
- secrets or personal data leaking into responses or logs.

Already known, and on the [roadmap](docs/ROADMAP.md#known-issues): registration is open, so anyone who
can reach a deployment can create an organization, or an account in one whose id they know.

## How the product protects data

- **Identity**: the organization, user and role come from the signed token, never from the request.
- **Isolation**: every handler checks the organization of what it loads, and answers another
  organization's id like one that doesn't exist.
- **Passwords**: PBKDF2-SHA256, and the last five can't be reused.
- **Secrets**: the signing key and connection string come from the environment. The API refuses to start
  without a key, and the one in `appsettings.Development.json` is for local use only.
- **Database**: on Supabase, the API has its own role, and row-level security closes every table to the
  project's public REST API ([deployment](docs/deployment.md)).
- **In CI**: dependency advisories, CodeQL and a secret scan of the whole history.
