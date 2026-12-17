# Database Explorer

A minimal, read-only PostgreSQL web explorer built with Next.js App Router — no separate API server required.

## Features

- **Mandatory Google login with email allowlist**: Every route is protected via Google OAuth 2.0 (PKCE + signed `HttpOnly` session cookies). Access is **default-deny** — no email can sign in unless explicitly listed in `ALLOWED_EMAILS`.
- **Read-only by design**: Enforces PostgreSQL `default_transaction_read_only=on` on every connection and uses parameterized queries with validated identifiers.
- **Schema & object browser**: Browse schemas, tables, views, and materialized views with estimated row counts and sizes.
- **DynamoDB-style item explorer**: Paginated data grid with column sorting, per-column filtering (`contains`, `equals`, `not equals`, `starts with`, `>`, `<`, `is null`, `is not null`), and a slide-over **Item details** inspector with Fields & JSON views.
- **Structure inspector**: View columns (with PK/FK badges and clickable foreign key links), indexes, and constraints.
- **Mobile-ready & Light / Dark / System theme**: Responsive layouts for desktop and mobile with Geist Sans & Geist Mono typography.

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
   ```

   > **Note:** If `ALLOWED_EMAILS` is empty or unset, no email is allowed to log in.

3. Install dependencies and start the development server:

   ```bash
   npm install
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).
