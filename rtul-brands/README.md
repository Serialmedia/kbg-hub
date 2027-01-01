# RTUL BRANDS website

The source of rtulbrands.com. Change things here, never in `../pitch-your-brand`: that folder is what the build
writes and what Vercel serves (the Vercel project kept its first name).

| Address | Source |
| --- | --- |
| rtulbrands.com | `src/home.html` |
| rtulbrands.com/services and the pages under it, such as rtulbrands.com/salon-coach | `src/services.mjs` |
| rtulbrands.com/about | `src/about.html` |
| rtulbrands.com/pitch-your-brand | `src/pitch-your-brand.html` |
| pitchyourbrand.com | leads to the page above (`live/vercel.json`) |
| rtulbrands.com/portal | `src/portal/` |

The header, footer and head are in `src/index.html`, the styles in `src/input.css`, the behaviour in `src/app.js` and the
fogged glass in `src/glass.js`. To put a photo behind fog, give its box `class="patch" data-glass="a-name" data-photo`.

Behind the homepage's glass is a sauna, drawn and animated by `src/sauna.js` (no photo, nothing to download). Its colours are the
constants at the top of that file. After changing the hero, run `node tools/make_share_and_icons.mjs` and build again: it takes the
pictures that show when a link is shared.

Going from page to page swaps the page in place instead of loading a new one, so the music never stops. Each page still has
its own address and works on its own.

## The other look

On December 31, 2026 the site had a new look for an evening: black, white and plain, with the application as five short questions. Stavros
then put this one back "for now". The new one is kept whole, tests and notes included, in the branch `rtul-new-site`. To switch to it, from `main`:

    git fetch origin rtul-new-site
    git rm -rq rtul-brands pitch-your-brand
    git checkout FETCH_HEAD -- rtul-brands pitch-your-brand
    git commit -m "RTUL BRANDS: the new look again"
    git push origin main

Anything changed on this site since then has to be carried over to it by hand. This one is also kept as it was in `rtul-old-site`.

## Search engines

Each thing owners search for has a page of its own, written in `src/services.mjs`. To add one, copy an entry there and give it its own
`id`: the build puts it on the homepage, on /services, in the footer and in the sitemap, and describes it to search engines
(schema.org data) from the same words. Keep every page worth opening for its own sake. Google treats near-copies made only to
catch searches as spam. Then run `node tools/make_share_and_icons.mjs` for its share picture, and build again.

Titles and descriptions, as Google shows them, are in `src/services.mjs` and at the top of `build.mjs`.

`live/<32 letters and digits>.txt` is the site's IndexNow key: it lets us tell Bing and others about a new or changed page by opening
`https://api.indexnow.org/indexnow?url=<the page>&key=<the key>`. Google doesn't take part; it reads the sitemap,
which it knows from Google Search Console. The tag that proves the site is ours there is in `build.mjs`: leave it in.

## Publish a change

    npm install
    npm run build

Commit both folders and push to `main`. Vercel publishes it within a minute or so.

`npm run preview` also writes two one-file previews to `dist/`. They send nothing.
`npm test` checks the live build in Chrome against a stand-in for Google, so no test reaches the real inbox.

## Applications

Both forms post to `live/api/`, which files the answers in the Google Form "Pitch Your Brand applications".
That form fills its spreadsheet and emails its owner, so it has to stay published. The site says "received" only
after Google confirms the answers were saved.

- `apply.js`: the application to be on the show
- `partner.js`: the partnership application, marked "RTUL partnership" in the Category column

## The client portal

One page that runs as an app (`src/portal/*.jsx`), and one server function behind `/api/portal/` (`src/portal/server/`).
Clients and advisors sign in with a code sent to their email. The function makes its own tables the first time it runs;
to change them later, add a step at the end of `server/schema.js`.

`npm run build` builds the site with the portal in it and with the "Client login" links. To leave both out, take `PORTAL=live`
out of the `build` line in `package.json`. What it needs at Vercel, under Settings, Environment Variables, for Production:

| Name | What it is |
| --- | --- |
| `DATABASE_URL` | the Neon database (added by connecting it under Storage) |
| `BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN` | the private file store (added by connecting it under Storage) |
| `RESEND_API_KEY` | sends the emails; rtulbrands.com has to be verified at Resend |
| `PORTAL_OWNER` | the owner's sign-in email. To move the owner to another address, for example when the old one is lost, change it here and redeploy |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Calendar. Optional: without them, bookings only follow the hours in Settings |

`npm run test:portal` runs the real server against stand-ins for all of these, then uses the portal in Chrome as an advisor and
a client at the same time.

## The song

    sh tools/prepare_song.sh "path/to/song.mp3"
    npm run build

It is "House 02" by Lily J, from Mixkit (free stock music licence). It is off until a visitor turns it on, and only
loads then. Without a song the sound button stays hidden.
