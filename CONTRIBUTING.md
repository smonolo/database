# Contributing

Thank you for your interest in contributing to **Database Explorer**!

## Development Setup

1. Fork and clone the repository.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env.local` and fill in the required variables (see [README.md](README.md#getting-started) for details).
4. Start the dev server:

   ```bash
   npm run dev
   ```

## Before Opening a Pull Request

Run the full check suite locally:

```bash
npm run check
```

This runs:

- `prettier . --check` (formatting — run `npm run format` to auto-fix)
- `tsc --noEmit` (TypeScript type checking)
- `vitest run` (unit tests)

## Pull Request Guidelines

- Keep changes focused and well-scoped.
- Add or update unit tests when changing logic in `lib/` or `proxy.ts`.
- Follow the repository's Prettier formatting (`.prettierrc`: no semicolons, single quotes, Tailwind class sorting).
- Never commit secrets, `.env*.local` files, or real database connection strings.
- For server actions (`app/actions.ts`) and API routes (`app/api/`), ensure session authentication is enforced via `getSession()` or `withAuth()`.

## Reporting Bugs or Suggesting Features

Open an issue on GitHub to report bugs or propose new features.

If you discover a **security vulnerability**, please do **not** open a public issue. Follow the instructions in [SECURITY.md](SECURITY.md).
