# Gospel Shelf

Builds EPUBs from Latter-day Saint web content and delivers them to e-readers. See README.md for the
product and docs/permissions.md for content licensing.

## Commands

- `bun install`: install dependencies (Bun only; no npm, pnpm or deno)
- `bun dev`: portal at localhost:5173 (needs `.env` and the local Postgres from README)
- `bun test`: unit tests (`*.test.ts` next to the code, using `bun:test`)
- `bun run check`: svelte-check / TypeScript
- `bun run lint` / `bun run format`: prettier and eslint
- `bun shelf list`, `bun shelf build <collection> [--param value]`, `bun shelf send <collection> --to <email>`: CLI in `scripts/shelf.ts`
- `bun scripts/sample-epub.ts build/sample.epub` and then epubcheck: what CI does to validate EPUB output

## Layout

- `src/lib/server/shelf/`: the book pipeline. It doesn't depend on SvelteKit, so the CLI and the worker import it directly.
  - `model.ts`: `Book`, `Chapter`, `Note`, `LinkedArticle`, `LinkSource`
  - `sources/`: one adapter per site. `fair.ts` (WordPress REST + MediaWiki API),
    `church.ts` (the unofficial study content and table-of-contents APIs used by churchofjesuschrist.org: linked passages, whole books, magazine issues),
    `interpreter.ts` (the publisher's own per-article EPUBs)
  - `links.ts`: pulls linked pages into the appendix, one level deep; other links become plain text
  - `epub.ts`: EPUB3 writer. Spine order: title, chapters, sources, linked-article index, linked articles
  - `collections.ts`: named recipes users pick, each with `params` and a `permission`. `build` returns the finished EPUB; Interpreter volumes are passed through unchanged
  - `http.ts`: all outbound fetches go through this (disk cache, concurrency limit, retries)
- `src/lib/server/db/`: Drizzle schema (better-auth tables, `device`, `delivery`) and the postgres.js client. Migrations live in `drizzle/`: `bun run db:generate`, then `bun run db:migrate`
- `src/lib/server/auth.ts`: better-auth with magic-link sign-in sent through Resend
- `src/lib/server/deliveries.ts`: permission gate (`canUseCollection` + `SHELF_ALLOWLIST`) and the in-process build queue that emails books or keeps them for download
- `src/routes/`: the portal: `/` sign-in, `/devices`, `/catalog`, `/deliveries/[id]/download`
- SvelteKit 3 conventions: import app code as `#lib/....ts` (with the extension), `Handle` from `@sveltejs/kit/hooks`, links through `resolve()` from `$app/paths`

## Rules

- **Never commit copyrighted content.** Test fixtures are hand-written HTML that copies the
  structure of real pages, not their text. Fetched pages live only in `.cache/` (gitignored).
- **Respect `permission`.** Only `open` collections may be shown to anyone who isn't allowlisted.
  Don't flip a collection to `open` without a written grant recorded in docs/permissions.md.
- **Interpreter is NoDerivatives.** Carry its text over unchanged: only re-wrap it, never edit it.
- **Kindle delivery is email only.** Don't add reverse-engineered Amazon APIs.
- Fetch through `http.ts`, never with bare `fetch`, so the cache and rate limits apply.
- Keep changes small, reuse existing helpers, no comments except JSDoc where the why isn't obvious.
- Tests check behavior (output XHTML, notes, links) and fake only the network edge (`LinkSource`).
