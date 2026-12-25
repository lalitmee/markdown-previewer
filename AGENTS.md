# Repository Guidelines

## Project Overview

Markdown Previewer is a local-first web app to browse, search, preview, and edit Markdown files and folders entirely on-device.

## Structure

- `src/` — application source code
- `public/` — static assets
- `samples/`, `sample.md` — example Markdown files
- `docs/` — documentation and screenshots
- `biome.json`, `eslint.config.js`, `.prettierrc.json`, `vercel.json` — tooling and deploy config

## Development & Checks

Use `pnpm`:

- `pnpm dev` — start Vite dev server
- `pnpm build` / `pnpm preview` — build and preview production bundle
- `pnpm test` — run tests
- `pnpm lint` / `pnpm lint:fix` — run linting
- `pnpm format` / `pnpm format:check` — format or check formatting
- `pnpm check` — run full verification suite

Note: `core.hooksPath` is set to `.githooks`; the `.husky/pre-commit` file is currently bypassed.

## Commit Guidelines

Follow strict Conventional Commits (enforced via `.githooks/commit-msg`):

- Header max 52 chars: `type(optional-scope): lowercase imperative subject` (no trailing period)
- Optional body separated by one blank line, wrapped at 72 chars (URLs exempt)
- No `Co-authored-by` or AI attribution trailers
- Do not commit or push unless explicitly asked.
