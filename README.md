# Gospel Shelf

Latter-day Saint reading material, formatted for e-readers and delivered to your device.

Gospel Shelf turns web content (FAIR blog series, Interpreter articles, Church magazines, Gospel
Library books) into clean EPUBs built for e-ink:

- **Clean chapters:** one chapter per article, with a plain title (no repeated byline or site name).
- **Sources moved to the back:** citation lists go into a notes section, so you don't have to scroll
  through pages of URLs to reach the next chapter. Each note links back to where you were.
- **Linked articles included:** pages the text links to (scripture passages, FAIR Answers, Gospel
  Topics Essays, Interpreter articles) are added as an appendix, one level deep, so links work on
  readers with no browser. Other links become plain text.
- **Scripture pop-ups:** short scripture references open as pop-up footnotes (EPUB 3
  `noteref`), so you read the verse without leaving the page.
- **Topic study copies:** a fresh Book of Mormon for each study topic, each its own document with its own highlights (planned).

## Devices

| Device          | How books arrive                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| Kindle          | Send-to-Kindle email. Amazon has no public API, so you add our sender address to your approved list. |
| PocketBook      | Send-to-PocketBook email (`@pbsync.com`).                                                            |
| Kobo            | Dropbox (planned): connect your account and books land in the Rakuten Kobo folder.                   |
| Everything else | Download link or a personal OPDS feed (planned).                                                     |

## Content and permissions

| Source                  | Status                                                   |
| ----------------------- | -------------------------------------------------------- |
| FAIR                    | Personal builds only until FAIR grants permission.       |
| Interpreter Foundation  | Open (CC BY-NC-ND 4.0; their own EPUBs, text unchanged). |
| churchofjesuschrist.org | Personal builds only until the Church grants permission. |

See [docs/permissions.md](docs/permissions.md) for each publisher's terms and the permission requests.

## Development

Requires [Bun](https://bun.sh) 1.4+ and Docker (for a local Postgres).

```sh
bun install
cp .env.example .env    # fill in RESEND_API_KEY and BETTER_AUTH_SECRET
docker run -d --name gospel-shelf-postgres -p 127.0.0.1:54329:5432 \
  -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=gospel_shelf postgres:18-alpine
bun run db:migrate
bun dev                 # http://localhost:5173
```

Building books from the command line:

```sh
bun shelf list                              # available collections
bun shelf build fair-ces-rebuttal           # writes build/books/fair-ces-rebuttal.epub
bun shelf build book-of-mormon-topic --topic "Faith in Jesus Christ"
bun shelf build gospel-library --uri /manual/come-follow-me-for-home-and-church-old-testament-2026
bun shelf build liahona --issue 2026/11     # also friend, ftsoy; newest issue by default
bun shelf build interpreter-volume --volume 69
bun shelf send fair-ces-rebuttal --to you@kindle.com   # needs RESEND_API_KEY and SHELF_FROM_EMAIL
bun test
bun run check                               # svelte-check
bun run lint
bun run db:generate                         # after changing src/lib/server/db/schema.ts
```

Fetched pages are cached in `.cache/http`, so rebuilding is fast and doesn't hit the source sites
again. Delete that folder to refetch.

To read a personal build without email, upload the EPUB at https://www.amazon.com/sendtokindle.

## Stack

SvelteKit 3 on Bun, deployed to Railway with Postgres (Drizzle) and magic-link sign-in (better-auth). The book pipeline (`src/lib/server/shelf/`) doesn't
depend on SvelteKit and is shared by the CLI, the web app and the scheduled worker. Email goes
through Resend.

## Deployment

Runs at https://shelf.ebrouwer.dev on Railway (project `gospel-shelf`), deployed on every push to `main`:

- **`web` service:** Railpack builds with `bun run build`, the pre-deploy step runs `bun scripts/migrate.ts`, and the start command is `bun build/index.js`. A volume at `/data` holds the page cache (`SHELF_CACHE_DIR=/data/http`) and downloads (`SHELF_BOOKS_DIR=/data/books`).
- **`Postgres` service:** Railway's template; `DATABASE_URL` is a reference variable.
- **Email:** Resend, sending as `shelf@ebrouwer.dev` (the domain was already verified).
- **DNS:** Porkbun has a `shelf` CNAME to Railway plus a `_railway-verify.shelf` TXT record.

Environment variables are listed in `.env.example`. `ORIGIN` and `BETTER_AUTH_URL` are the public URL.

## License

The code is MIT licensed. Content delivered through Gospel Shelf belongs to its publishers and is
subject to their terms.
