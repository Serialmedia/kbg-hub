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

The bar, footer and head are in `src/index.html`, the styles in `src/site.css` and the behaviour in `src/site.js`. Every page is one file
with its styles and script inside; going from one to another is an ordinary page load.

## The look

Three grounds, black, white and light gray, and one red, kept for the button that starts an application. A section takes its ground from
`g-black`, `g-white` or `g-gray` plus `data-ground`, and the bar takes on whatever is under it. One typeface: RTUL Sans, which is Mona Sans
cut down and renamed as its licence asks (`tools/make_font.py`).

On the homepage, scrolling moves light across the metal name and lights the statement word by word. The partnership application asks one
question at a time. Each question is a step in the browser's history, so a phone's back button goes back one question.

Stavros asked that the redesign keep the site's wording. Change the look without rewriting the words.

### The site before this one

Until December 31, 2026 the site looked like a fogged-up sauna, with music. All of it is kept in the branch `rtul-old-site`. To go back, from `main`:

    git fetch origin rtul-old-site
    git rm -rq rtul-brands pitch-your-brand
    git checkout FETCH_HEAD -- rtul-brands pitch-your-brand
    git commit -m "RTUL BRANDS: back to the site before the redesign"
    git push origin main

### Pictures

| Pictures | Made by |
| --- | --- |
| Black and white photos | `tools/pictures/photos.py`, from the colour originals in `tools/pictures/originals/` |
| The six things (hair shears, lipstick, towels, lens, serum, kettlebell) and the name in metal | `tools/pictures/objects/render.py`, in Blender |
| What shows when a link is shared, and the icons | `node tools/make_share_and_icons.mjs`, then build again |

## Search engines

Each thing owners search for has a page of its own, written in `src/services.mjs`. To add one, copy an entry there and give it its own
`id`: the build puts it on the homepage, on /services, in the footer and in the sitemap, and describes it to search engines
(schema.org data) from the same words. It also needs a picture of its `thing` (see Pictures). Keep every page worth opening for its own
sake. Google treats near-copies made only to catch searches as spam. Then run `node tools/make_share_and_icons.mjs` for its share picture, and build again.

Titles and descriptions, as Google shows them, are in `src/services.mjs` and at the top of `build.mjs`.

`live/<32 letters and digits>.txt` is the site's IndexNow key: it lets us tell Bing and others about a new or changed page by opening
`https://api.indexnow.org/indexnow?url=<the page>&key=<the key>`. Google doesn't take part; it reads the sitemap,
which it knows from Google Search Console. The tag that proves the site is ours there is in `build.mjs`: leave it in.

## Publish a change

    npm install
    npm run build

Commit both folders and push to `main`. Vercel publishes it within a minute or so.

`npm run preview` opens the site on your own computer, at http://127.0.0.1:8200. Applications made there are not sent.
`npm test` checks the live build in Chrome against a stand-in for Google, so no test reaches the real inbox.

## Applications

Both forms post to `live/api/`, which files the answers in the Google Form "Pitch Your Brand applications".
That form fills its spreadsheet and emails its owner, so it has to stay published. The site says "received" only
after Google confirms the answers were saved.

- `apply.js`: the application to be on the show
- `partner.js`: the partnership application, marked "RTUL partnership" in the Category column

## The client portal

One page that runs as an app (`src/portal/*.jsx`), and one server function behind `/api/portal/` (`src/portal/server/`). It kept the look and
typefaces of the site before this one; its styles are its own (`portal.css`, which starts from `base.css`).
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
