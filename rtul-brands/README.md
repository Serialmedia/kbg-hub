# RTUL BRANDS website

The source of rtulbrands.com. Change things here, never in `../pitch-your-brand`: that folder is what the build
writes and what Vercel serves (the Vercel project kept its first name).

| Address | Source |
| --- | --- |
| rtulbrands.com | `src/home.html` |
| rtulbrands.com/about | `src/about.html` |
| rtulbrands.com/pitch-your-brand | `src/pitch-your-brand.html` |
| pitchyourbrand.com | leads to the page above (`live/vercel.json`) |

The header, footer and head are in `src/index.html`, the styles in `src/input.css`, the behaviour in `src/app.js` and the
fogged glass in `src/glass.js`. To put a photo behind fog, give its box `class="patch" data-glass="a-name" data-photo`.

Going from page to page swaps the page in place instead of loading a new one, so the music never stops. Each page still has
its own address and works on its own.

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

## The song

    sh tools/prepare_song.sh "path/to/song.mp3"
    npm run build

It is "House 02" by Lily J, from Mixkit (free stock music licence). It is off until a visitor turns it on, and only
loads then. Without a song the sound button stays hidden.
