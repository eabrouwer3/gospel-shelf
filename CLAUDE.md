# Shelf (repo: gospel-shelf)

A browser extension plus server that turns what you're reading on the web (an article, a bundle of
pages, or a whole series, issue or book when a recipe knows the site) into a clean EPUB and delivers
it to an e-reader. It started with Latter-day Saint content, which still has the most recipes. See
README.md for the product and docs/permissions.md for content licensing.

## Commands

- `bun install`: install dependencies (Bun only; no npm, pnpm or deno)
- `bun dev`: portal at localhost:5173 (needs `.env` and the local Postgres from README)
- `bun test`: unit tests (`*.test.ts` next to the code, using `bun:test`)
- `bun run check`: svelte-check / TypeScript
- `bun run lint` / `bun run format`: prettier and eslint
- `bun shelf list`, `bun shelf build <collection> [--param value]`, `bun shelf send <collection> --to <email>`: CLI in `scripts/shelf.ts`
- `bun run extension:build`: the extension into `build/extension/{firefox,chrome}` (install steps in extension/README.md)
- `bun scripts/sample-epub.ts build/sample.epub` and then epubcheck: what CI does to validate EPUB output

## Layout

- `src/lib/server/shelf/`: the book pipeline. It doesn't depend on SvelteKit, so the CLI and the worker import it directly.
  - `model.ts`: `Book`, `Chapter`, `Note`, `LinkedArticle`, `LinkSource`
  - `sources/`: one adapter per site. `fair.ts` (WordPress REST + MediaWiki API),
    `church.ts` (the unofficial study content and table-of-contents APIs used by churchofjesuschrist.org: linked passages, whole books, magazine issues),
    `interpreter.ts` (the publisher's own per-article EPUBs)
  - `links.ts`: pulls linked pages into the appendix, one level deep; other links become plain text
  - `epub.ts`: EPUB3 writer. Spine order: title, chapters, sources, linked-article index, linked articles
  - `collections.ts`: the recipes, each with `params`, a `permission`, `build` (returns the finished EPUB; Interpreter EPUBs are passed through unchanged) and `match(url)`, which decides what the extension offers on a page (`optionsForUrl`)
  - `pages.ts`: the `pages` recipe's chapters: a site adapter (`LinkSource`) when one handles the URL, else the article the extension captured
  - `http.ts`: all outbound fetches go through this (disk cache, concurrency limit, retries)
- `src/lib/server/db/`: Drizzle schema (better-auth tables, `device`, `delivery`) and the postgres.js client. Migrations live in `drizzle/`: `bun run db:generate`, then `bun run db:migrate`
- `src/lib/server/auth.ts`: better-auth with magic-link sign-in sent through Resend
- `src/lib/server/tokens.ts`: personal API tokens for the extension (hashed in `api_token`); `hooks.server.ts` accepts them as `Authorization: Bearer` and adds CORS on `/api/` and `/deliveries/`
- `src/lib/api.ts`: request and response types shared by `src/routes/api/` and the extension
- `src/lib/server/deliveries.ts`: permission gate (`canUseCollection` + `SHELF_ALLOWLIST`) and the in-process build queue that emails books or keeps them for download
- `src/routes/`: the portal: `/` sign-in, `/devices`, `/catalog`, `/extension` (tokens), `/deliveries/[id]/download`; and the extension's API: `/api/me`, `/api/options?url=`, `/api/deliveries`
- `extension/`: Manifest V3 extension for Firefox/Zen and Chromium from one source, plain TypeScript and DOM (no framework, no background script). `capture.ts` runs Readability in the tab; `popup.ts` is the UI. Use the promise-based `chrome.*` API, which both browsers support
- SvelteKit 3 conventions: import app code as `#lib/....ts` (with the extension), `Handle` from `@sveltejs/kit/hooks`, links through `resolve()` from `$app/paths`

## Rules

- **Never commit copyrighted content.** Test fixtures are hand-written HTML that copies the
  structure of real pages, not their text. Fetched pages live only in `.cache/` (gitignored).
- **Respect `permission`.** Only `open` collections may be shown to anyone who isn't allowlisted.
  Don't flip a collection to `open` without a written grant recorded in docs/permissions.md.
- **Interpreter is NoDerivatives.** Carry its text over unchanged: only re-wrap it, never edit it.
- **Kindle delivery is email only.** Don't add reverse-engineered Amazon APIs.
- **Both browsers.** Extension changes must work in Firefox (Zen) and Chromium; keep Chrome-only or Firefox-only manifest keys out of the shared manifest (the build strips `browser_specific_settings` for Chrome).
- New sites get a recipe (`match` + `build`) and, if they have an API, a `LinkSource` adapter; prefer those over the generic captured article.
- Fetch through `http.ts`, never with bare `fetch`, so the cache and rate limits apply.
- Keep changes small, reuse existing helpers, no comments except JSDoc where the why isn't obvious.
- Tests check behavior (output XHTML, notes, links) and fake only the network edge (`LinkSource`).
