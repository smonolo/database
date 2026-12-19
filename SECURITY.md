# Security Policy

## Supported Versions

Security fixes are applied to the latest commit on the `main` branch.

| Version | Supported |
| ------- | --------- |
| `main`  | Yes       |

## Reporting a Vulnerability

If you discover a security vulnerability in this project, please report it privately instead of opening a public issue:

1. Use **GitHub Private Vulnerability Reporting** on this repository's **Security** tab (`Security → Report a vulnerability`).
2. Include a clear description of the issue, steps to reproduce, and potential impact.

Please allow reasonable time for investigation and a fix before publicly disclosing the vulnerability.

## Security Model & Deployment Recommendations

- **Authentication**: All routes and server actions require a valid Google OAuth 2.0 session (PKCE + HMAC-SHA256 signed `HttpOnly` cookie). `ALLOWED_EMAILS` is default-deny and re-checked on every request.
- **Set `APP_URL` in production**: Always configure `APP_URL` to your canonical origin so OAuth redirect URIs and same-origin checks do not rely on proxy headers.
- **PostgreSQL TLS**: `sslmode=require` uses `rejectUnauthorized: false`. Use `sslmode=verify-full` (or `verify-ca`) or `DATABASE_SSL=true` when connecting over untrusted networks.
- **Least-privilege DB user**: The pool defaults to `default_transaction_read_only=on`, while explicit write/DDL actions open `BEGIN READ WRITE` transactions. Restrict the PostgreSQL role's privileges to match your intended usage.
- **Secrets**: Never commit `.env.local` or expose `AUTH_SECRET`, `GOOGLE_CLIENT_SECRET`, `DATABASE_URL`, or `AI_GATEWAY_API_KEY`.
