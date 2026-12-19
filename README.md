# Database Explorer

A minimal PostgreSQL web explorer and admin console built with Next.js App Router — no separate API server required.

## Features

- **Mandatory Google login with email allowlist**: Every route is protected via Google OAuth 2.0 (PKCE + HMAC-SHA256 signed `HttpOnly` session cookies). Access is **default-deny** — no email can sign in unless explicitly listed in `ALLOWED_EMAILS`, and allowlist membership is re-checked on every request.
- **Schema & object browser**: Browse schemas, tables, views, and materialized views with estimated row counts and sizes, plus create/drop schemas, tables, views, and columns.
- **DynamoDB-style item explorer & CRUD**: Paginated data grid with sorting, per-column filtering (`contains`, `equals`, `not equals`, `starts with`, `>`, `<`, `is null`, `is not null`), slide-over **Item details** inspector (Fields & JSON views), and row-level create/edit/delete for tables with a primary key.
- **Structure inspector**: View columns (with PK/FK badges and clickable foreign key links), indexes, and constraints.
- **Admin sections**:
  - **SQL Console**: Tabbed query runner.
  - **Roles**: Inspect, create, edit, and drop PostgreSQL roles.
  - **Permissions & RLS**: Manage table/schema grants, toggle Row-Level Security, and create/drop RLS policies.
  - **Functions & Triggers**: View, edit, create, toggle, and drop functions, procedures, and triggers.
  - **Types & Sequences**: Manage custom enum types and sequences.
  - **Activity & Health**: Monitor active connections/backends, terminate/cancel queries, run `VACUUM ANALYZE`, and manage extensions.
- **Read-only AI Assistant**: Built-in chat powered by Vercel AI Gateway (`openai/gpt-6-luna`) that inspects schemas, tables, structure, rows, and metadata using read-only queries — never allowed to mutate data or execute arbitrary SQL.
- **Mobile-ready & Light / Dark / System theme**: Responsive layouts with Geist Sans & Geist Mono typography.

## Getting Started

1. Create a Google OAuth 2.0 Client ID (Web application) in Google Cloud Console and add the authorized redirect URI:
   - Local: `http://localhost:3000/api/auth/callback`
   - Production: `https://your-domain.com/api/auth/callback`

2. Copy `.env.example` to `.env.local` and configure your environment variables:

   ```bash
   cp .env.example .env.local
   ```

   ```env
   DATABASE_URL="postgresql://user:password@host:5432/dbname?sslmode=require"
   GOOGLE_CLIENT_ID="..."
   GOOGLE_CLIENT_SECRET="..."
   AUTH_SECRET="..." # generate with: openssl rand -base64 32
   ALLOWED_EMAILS="you@example.com"
   # APP_URL="https://db.example.com" # recommended in production
   # DATABASE_SSL="true"              # optional: "true", "false", or "no-verify"
   AI_GATEWAY_API_KEY="..."           # optional on Vercel (OIDC works automatically)
   ```

   > **Note:** If `ALLOWED_EMAILS` is empty or unset, no email is allowed to log in.

3. Install dependencies and start the development server:

   ```bash
   npm install
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command                | Description                                     |
| ---------------------- | ----------------------------------------------- |
| `npm run dev`          | Start the Next.js development server            |
| `npm run build`        | Build the production application                |
| `npm run start`        | Start the production server                     |
| `npm run check`        | Run formatting check, typecheck, and unit tests |
| `npm run typecheck`    | Run TypeScript type checking (`tsc --noEmit`)   |
| `npm run test`         | Run tests with Vitest                           |
| `npm run format`       | Format files with Prettier                      |
| `npm run format:check` | Check formatting with Prettier                  |

## Security Notes

- **TLS verification**: `sslmode=require` defaults to `rejectUnauthorized: false`. For strict certificate verification in production, use `sslmode=verify-full` (or `verify-ca`) or set `DATABASE_SSL=true`.
- **Canonical URL**: Always set `APP_URL` in production so OAuth redirects and origin checks do not rely on forwarded host headers.
- **Database privileges**: The default connection pool sets `default_transaction_read_only=on`, while explicit write actions open `BEGIN READ WRITE` transactions. Use a least-privilege PostgreSQL role appropriate for how you deploy the app.

See [SECURITY.md](SECURITY.md) for how to report vulnerabilities.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening an issue or pull request.

## License

Licensed under the [MIT License](LICENSE).
