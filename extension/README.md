# Shelf browser extension

Sends the page you're reading to your e-reader as a clean EPUB. On sites with a recipe it also
offers the bigger thing the page belongs to: the whole magazine issue, Gospel Library book,
FAIR series or Interpreter volume. One source tree, built for Firefox (and Zen) and for Chromium
browsers. Manifest V3, no background script.

## How it works

1. Click the toolbar button (or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd>). The popup reads
   the tab's title, links and advertised feeds, and asks the server (`POST /api/options`) what it can
   build: this page, a recipe's issue or book, or a numbered series it spotted in the links.
2. **Send** builds the chosen option. For "This page", the popup first runs
   [Readability](https://github.com/mozilla/readability) in the tab (`capture.ts`) and sends the
   article as you see it, so pages behind a login or rendered by scripts work too. Sites with a recipe
   are read from the publisher's API instead, which gives cleaner chapters.
3. **Add to bundle** keeps captured pages in the extension's storage; **Send bundle** makes them one
   book, a chapter each.
4. **Subscribe** appears when the page advertises an RSS or Atom feed; new posts arrive daily.
5. The server builds the book in its queue and emails it to the chosen device, or keeps it for
   **Download**. Recent deliveries show in the popup.

Permissions: `activeTab` and `scripting` (read the tab only when you open the popup), `storage`
(settings and the bundle), `downloads` (save EPUBs).

## Build

```sh
bun run extension:build
```

This writes `build/extension/firefox/` and `build/extension/chrome/`, plus a zip of each.

## Install

First create a token: sign in to the portal, open **Extension**, and create one. Paste the server
URL and token into the extension's settings (the popup asks on first run).

**Chrome, Edge, Brave, Arc:** open `chrome://extensions`, turn on Developer mode, click **Load
unpacked** and pick `build/extension/chrome`. After rebuilding, click the reload icon on the card.

**Zen or Firefox, for a quick try:** open `about:debugging#/runtime/this-firefox`, click **Load
Temporary Add-on** and pick `build/extension/firefox/manifest.json`. It's removed when the browser
quits.

**Zen or Firefox, to keep it:** release builds only install signed add-ons. Sign it yourself as an
unlisted add-on (free, automatic, not listed on addons.mozilla.org): create API credentials at
https://addons.mozilla.org/developers/addon/api/key/, then

```sh
bunx web-ext sign --channel unlisted --source-dir build/extension/firefox \
  --api-key "$AMO_JWT_ISSUER" --api-secret "$AMO_JWT_SECRET"
```

and open the `.xpi` it downloads in Zen. Bump `version` in `manifest.json` before each new signing.

## Develop

Point the extension at `http://localhost:5173` while running `bun dev`. The popup is a normal page:
right-click it and choose **Inspect** to see its console. The server's types for the API are in
`src/lib/api.ts`.
