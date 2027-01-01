# Curated Kitchen

A recipe log, live cooking helper, and shared grocery list, built as an
installable PWA (React + TypeScript + Vite + Firebase) so it runs on iPhone
without an Apple developer account. Used by a couple and a few friends — not a
public product.

## Working with the owner (read this first)

The owner is comfortable pushing changes from a phone by chatting, but is **not
a web developer**. Two obligations follow:

- **Always call out manual steps.** When a change needs the owner to do
  something outside the code — re-publish Firestore rules, add a GitHub secret
  or variable, change a Pages/Firebase console setting, reinstall the PWA —
  say so explicitly at the end of the reply, with the exact clicks. Never
  assume a config or console step happened on its own.
- **Explain the "why" briefly, in plain terms.** A one-line reason beats a
  wall of jargon.
- **Design for the friends, not the developer.** Friends using the app aren't
  technical, and the owner won't always be around to fix things. Anything
  that can go wrong for them must heal itself (retry, renew, fall back to an
  equal-quality route) or fail with a plain message and a clear next step —
  never rely on the owner running a command to keep it working, and never
  silently hand them a lower-quality result (e.g. an import without its
  photos). Owner-only setup is fine as a one-time step.

## Deploy tracks (the #1 source of "it didn't work")

Different things ship on different tracks. Mixing them up is the most common
confusion:

- **Work on the live branch, `claude/clever-hawking-xe57hp` — no side
  branches.** The owner's standing instruction (v0.57): commit and push
  straight to it, never to a per-session branch, so nothing waits on a merge.
  It's also the repo's default branch. A Claude Code session may be handed a
  different "working branch" by its setup — ignore that and use this one (this
  is the owner's explicit permission to push here). Run the checks in
  "Verifying changes" before every push: a push here is a release.
- **App code → automatic.** Every push to the live branch runs
  `.github/workflows/deploy.yml` (typecheck → validate recipes → build →
  GitHub Pages). ~2 min, push to live. Nothing manual (a push of only
  `**.md` or `worker/**` doesn't redeploy the app).
- **Moving to Cloudflare Pages (v0.60), so the repo can go private.** GitHub's
  free plan only publishes public repos. Until everyone has switched, the same
  live branch publishes twice: GitHub Pages as above, and Cloudflare Pages, which
  runs `scripts/build-cloudflare.sh` (same checks; the app sits at `/`, not
  `/curated-kitchen/`; it needs `VITE_FEEDBACK_KITCHEN` set in Cloudflare and
  refuses to build without it). Cloudflare's free plan has 500 builds a month and
  no path filter by default, so start the commit message of a push of only
  `**.md` or `worker/**` with `[CF-Pages-Skip]`. In order:
  1. **Done:** the new address, https://curated-kitchen.pages.dev, is in
     `ALLOWED_ORIGIN` (`worker/wrangler.toml`), `APP_URL` (`worker/src/notify.ts`)
     and `APP_UA` (`worker/src/importer.ts`), the Worker is redeployed, and the
     owner has tried it.
  2. **Done (v0.61):** `NEW_ADDRESS` in `src/lib/moved.ts` is set, so the old
     address shows "Curated Kitchen has a new address" (`src/components/Moved.tsx`;
     `npm run test:moved`). It names the email they sign in with, and says to search
     their saved passwords for "github": the phone saved the password for the old
     address, so it doesn't offer it at the new one.
  3. **When friends have switched:** the owner makes the repo private, which takes
     the old site down. A phone still on the old app keeps its saved copy, notice
     included; links to the old address, invites too, stop working. Then delete
     `deploy.yml`, the `/curated-kitchen/` base and the `404.html` copy in
     `vite.config.ts`, and the old address in `ALLOWED_ORIGIN`, and fix the lines
     here that say this repo is public.
- **`firestore.rules` → MANUAL.** Rules do **not** deploy with the app. After
  any commit that changes `firestore.rules`, the owner must re-publish them:
  **Firebase console → Firestore Database → Rules → paste → Publish** (or
  `npm run deploy:rules` from a computer). **Whenever a change touches
  `firestore.rules`, tell the owner to re-publish, every time.** To confirm a
  re-publish took: **Actions › Check Firestore rules › Run workflow**
  (`.github/workflows/check-rules.yml` → `npm run check:rules`,
  `scripts/check-rules.ts`): it reads the LIVE rules with this repo's
  `FIREBASE_SERVICE_ACCOUNT` secret and compares them with the branch's `firestore.rules`
  (ignoring line endings / trailing spaces) — green when they match, red with
  where they differ. It also runs on a push that changes the check itself;
  Claude can trigger it and read its log via the GitHub tools.
- **Step photos → live in Firestore now (NO Storage, no billing).** Step photos
  are compressed in-browser to JPEG data URLs and stored as documents in the
  `photos` Firestore collection (`src/data/photos.ts`) — `Step.images` holds the
  photo doc ids. This is the ConsoliDated approach, and it's deliberate: enabling
  Firebase **Storage** now requires attaching a **billing account (Blaze plan)**,
  which the owner doesn't want; Firestore stays on the free Spark plan. So there
  is **no `storage.rules` and no Storage to enable** — the `photos` collection is
  gated by `firestore.rules` (members write, members + guests read), and its
  allow/deny cases are covered by `npm run test:rules` like every other
  collection. The only manual step is the usual one: **whenever `firestore.rules`
  changes, re-publish it** (see above). Trade-off: each photo must fit in a
  Firestore doc (~1 MB), so `compressToDataUrl` downscales + drops quality until
  it fits; copies duplicate the photo docs into the new kitchen, so they're fully
  independent (removing a photo from one recipe never touches another).
- **Recipe content → authored in the app now (repo sync RETIRED).** Recipes are
  created, edited, copied, and deleted **inside the app** (`RecipeEditor` →
  `origin: 'app'` docs). The old repo→Firestore sync — where `recipes/*.json`
  was authoritative and pushed to Firestore on every commit — is retired,
  because a live sync would clobber in-app edits by slug on each push. The
  `recipes/*.json` files are kept only as a **frozen archive/backup**, and
  `.github/workflows/sync-recipes.yml` no longer runs on push: it's now
  **manual-only** ("Restore recipes from archive"), runs **without `--prune`**,
  and is for disaster recovery — running it re-seeds from the archive and would
  overwrite in-app edits to any recipe whose slug matches an archived file, so
  reach for it only to recover a lost kitchen. Editing a recipe in the app marks
  it `origin: 'app'`; deleting one is now permanent (nothing re-creates it).
- **Recipe backup → a separate PRIVATE repo, `cwang427/curated-kitchen-backup`**
  (v0.59). It saves recipes **and their photos**, weekly and on demand, from every
  kitchen the main kitchen's owner is a *member* of (the owner's choice: friends'
  own kitchens stay theirs and aren't saved), and has a "Put a recipe back"
  workflow. Its README has the one-time setup: its own `FIREBASE_SERVICE_ACCOUNT`
  secret. Private because this repo is public. Additive: a recipe deleted in the
  app stays saved. Its code reads the recipe shape directly (`cover.photo`,
  `steps[].images`, the `photos` collection), so **change it too if where photos
  are kept changes**; `npm test` there runs it against a pretend database.
  - **This repo's `KITCHEN_HOUSEHOLD_ID` variable tells the app where friends'
    feedback goes**
    (`deploy.yml` passes it to the build as `VITE_FEEDBACK_KITCHEN`; only that
    kitchen's owner can read it), so keep it. (The old
    public backup, which also used it, was removed in v0.59.1.)
- **Recipe import Worker → MANUAL (Cloudflare, one-time).** The `worker/`
  Cloudflare Worker powers "Add a recipe" imports and has **two routes**:
  - **`/url` (FREE) — paste a link.** The app can't fetch another site directly
    (browser CORS), so the Worker fetches the page server-side and returns the
    schema.org **JSON-LD** most recipe sites embed; the app converts it with the
    same pure `recipeFromJsonLd` (`src/lib/importRecipe.ts`) and validates with
    `parseRecipe` → editable preview → save as `origin: 'app'`. **No API key** —
    reading structured data is deterministic. Fragile per-site (bot walls / no
    JSON-LD), so it degrades to paste/photo; that's expected. Most big sites
    (Serious Eats, Smitten Kitchen, …) block this fetch, so with AI enabled it's
    now only the **fallback** for "Add from URL" — see the AI route's `{ url }`.
  - **root (FREE with Gemini) — paste text or a photo → AI.** Uses Google
    Gemini's **free tier** (an AI Studio key with no billing) by default —
    `GEMINI_API_KEY`, a Worker secret, never in the public app; `GEMINI_MODEL`
    overrides the model. Default is `gemini-3.5-flash-lite` with a fallback to
    `gemini-3.5-flash`: on the free tier the fuller flash models are heavily
    contended (sustained 503s, and sometimes they hang until a Cloudflare 524),
    while `-lite` reliably has capacity and is plenty for structured extraction.
    The answer is **streamed** (`streamGenerateContent?alt=sse`, v0.48) so a
    slow model and a stuck one look different: a model gets 20 s to start
    answering (30 s when Google must first fetch a link or look at photos),
    then 15 s of silence mid-answer, and 90 s in all — a model that's writing
    keeps its time. The fixed 30 s cut-off it replaced stopped a real Serious
    Eats import whose answer needed ~31 s (the retry succeeded in ~28 s) — on
    the free tier, `-lite` writes a long recipe (full step text + cook-mode
    `brief` + structured ingredients) in 10–30 s depending on load. The
    pieces (`data: {…}` events) are joined; an answer with no end marker
    (`finishReason`) is kept only if it's complete JSON. The Recipe node sent
    to the AI (`pageForAi`) drops `review`/`comment`/`aggregateRating`/`video`/
    `publisher`/… first. A **503 from the light model gets one
    more try after 1.5 s** (on the free tier "overloaded" comes and goes by the
    second, and Google advises retrying; the same log showed `-lite` 503 then
    the fuller model hanging); other 5xx, a 429 (quotas are per model), a hang
    or a 404 skip to the next model, and a 400 retries that model once without
    the responseSchema (the app's zod schema is the real validator). No `thinkingConfig` — the `-lite` tier 400s on it. Pinning
    `GEMINI_MODEL` forces one model with no fallback (e.g. `gemini-3.6-flash`
    once it settles). A retired id shows up as a 404 "no longer available." It reads any layout (blog-style pages the
    `/url` route can't) and photos/screenshots — the app posts `{ images: [...] }`
    (one or several photos of the SAME recipe, read together; the legacy single
    `{ image }` is still accepted). **A link** (`{ url }`, Add a recipe → **Add from
    URL**, first in the chooser) is read by Gemini itself via its
    **URL-context tool** (`tools: [{ url_context: {} }]`, combined with the same
    structured output): Google serves the page from its own search index first,
    so small sites come through (paywalled pages don't). The Worker only trusts
    the answer if `urlContextMetadata` reports `URL_RETRIEVAL_STATUS_SUCCESS` —
    otherwise the model may recite a recipe from memory; missing metadata is let
    through and logged. **Serious Eats (Dotdash Meredith) blocks Google's AI
    reader too** (`URL_RETRIEVAL_STATUS_ERROR`), so on a failed retrieval the
    Worker gets the page itself via `fetchRecipePage` — direct fetch (8 s budget;
    if it hasn't answered in 3 s, **Jina Reader** starts alongside and the first
    recipe wins, the other called off) → **Jina Reader** (`r.jina.ai`, free, no
    key, ~20 req/min; renders in a real browser; 12 s) → **Firecrawl and the
    Internet Archive side by side** (v0.47; `firstTrue` — the first to bring a
    recipe wins). **Firecrawl** (`FIRECRAWL_API_KEY`, optional Worker secret;
    free plan, no card, 1,000 credits/month, 1 credit per page or photo — its
    docs say the `enhanced` proxy costs the same, some reviews say 5) fetches
    from its own servers via `POST api.firecrawl.dev/v2/scrape` with
    `formats: ['rawHtml']`, `proxy: 'auto'` (plain proxies, then ones that look
    like ordinary visitors), `parsers: []` (never bill a PDF by page), 25 s. It
    runs only when no page so far showed any sign of a recipe (signal ≤ 0 —
    a page that did is the real page) and pauses itself (`pauseUnlocker`,
    module memory): 402 out of credits → 6 h, 429 (free: 10/min) → 1 min,
    401/403 bad key → 1 h, logged `firecrawl: …`; the import carries on
    through the Archive meanwhile. The diagnostics line ends `firecrawl on (N
    credits left until …)` (`/v2/team/credit-usage`, once per Worker copy) /
    `paused (…)` / `off (not set up)`. A Firecrawl page (`via: 'unlocker'`)
    takes the Archive lookup's timestamp as its `stamp`, so its photos can
    still come from the Archive's copies through wsrv.nl (Serious Eats' own
    image host refuses the Worker and wsrv.nl alike: in real logs photos only
    ever came via `proxy/archive`, 12 of 20, the rest failed); `photos.unlocker:
    true` tells the app the Worker can fetch a photo through Firecrawl, and
    after every free candidate for a photo failed the app asks `/img` once with
    `paid: true` for its best size (`unlockPhoto`: `formats: ['rawBase64']`,
    Firecrawl's JSON streamed straight through — decoding base64 would blow the
    free plan's CPU — and decoded in the app, `fileFromUnlocker`; the photo
    deadline is 22 s when Firecrawl is available). The key goes only to
    api.firecrawl.dev. The owner chose Firecrawl knowing sites that block
    automated reading (Serious Eats) likely forbid it in their terms — it's for
    a household's occasional imports, one page at a time. The **Internet
    Archive's** latest saved copy (`archive.org/wayback/available`
    → `web.archive.org/web/<ts>id_/<url>`; that quick lookup sometimes says "no
    copy" for pages saved many times — a years-old Serious Eats recipe, twice —
    so when it's empty the Worker asks for **the save closest to right now**
    (`/web/<now>id_/<url>`: the Archive redirects to its latest save, and the
    final address — `FetchInfo.url` — says which; one request, no lookup API).
    Only when the copy it got isn't a usable recipe page does `archiveCaptures`
    ask the full **CDX index** for older saves (tries up to two it hasn't read):
    `fl=timestamp,statuscode,mimetype&fastLatest=true&limit=-10`, the Archive's
    documented shape, filtered to 200/HTML in our code — asking the live index
    to `filter=` got a **400** (v0.42.3). A 400 anywhere logs the server's
    reason (`page …: 400 says "…"`). Lookups use `archiveKey(url)`, the link
    minus `#fragment` and `utm_`/`fbclid`-style tracking params). Pages are scored
    by `recipeSignal` (v0.46): 3 = schema.org Recipe data, 2 = recipe-plugin
    markup (`wprm-recipe`, `tasty-recipes`, microdata) or an Ingredients heading,
    1 = mentions ingredients, 0 = none, -1 = a bot challenge (HUMAN "Press &
    Hold", DataDome, Incapsula… — checked only when there's no recipe markup,
    since real pages load captcha scripts too) or a near-empty page. A score of
    2+ ends the search (a plugin page no longer burns Jina and Archive
    requests); otherwise the highest-scoring page any route brought is kept
    (not the first). `findRecipe` / the app's `findRecipeNode` also look in
    `WebPage.mainEntity` and match `@type` in any case or as a list; the app's
    `recipeFromJsonLd` decodes `&frac12;`-style codes and splits a one-string
    instruction on paragraphs/lines. It then has Gemini read `pageForAi` (the JSON-LD + visible page text) as a normal
    text import. Every step logs `page <route>: …` in `wrangler tail`. Only if
    all fail does it return 422 "Couldn't open that page" (or "paywall"). The
    `/url` JSON-LD route uses the same chain. The app sets `source.url` to the
    pasted link. With AI on, the app no longer falls back to the `/url` route
    (it re-ran the whole search, then imported a lesser version silently):
    when Gemini fails after the Worker got the page, the Worker answers
    `code: 'ai_busy'` and the import queue simply tries again later (v0.50;
    before that the app showed "Couldn't finish reading this recipe" with a
    Try again button). 0.46–0.47 also offered "Import it as listed"
    (the site's recipe data without the AI: steps as written, no cook-mode
    bullets, aisles guessed) — removed in v0.48 at the owner's call: the
    difference isn't something a friend can judge, and imports should come out
    the same every time. A page that shows no
    recipe signs and that the AI calls `not_a_recipe` (likely a soft block)
    goes to Google's reader instead. The recipe URL is sent to
    Jina / archive.org (public links, no user data). **Order (v0.39):** `handleLink` now
    gets the page itself FIRST (direct → Jina → Archive) and has Gemini read it
    as text; Google's URL-context reader is only the last resort (no page from
    any route). That's so a link import also brings the **page's photos**:
    `findLinkPhotos` reads the cover from the recipe data's `image` / `og:image`
    and each HowToStep's `image` (≤3 per step, ≤10 total), and the response
    carries **links only** — `photos: { cover, covers, steps: {index: urls},
    stamp }`. **The cover is a few candidates** (`covers`, ≤4, best first;
    `cover` = the first, for older apps): recipe data often names a big size of
    the main photo the page never shows, and the Archive only saves images a
    page shows, so `findLinkPhotos` (via `pageImageIndex`) adds every size of that photo the page's
    own `<img>`/`<source>` src/srcset/data-src shows (matched by `photoStem`: file
    name minus extension and `-1024x683`-style suffix), widest first — and puts
    them FIRST for an Archive-read page (listed sizes first otherwise). The app
    tries them in turn until one downloads and decodes. **Step photos get the
    same treatment** (v0.42.2 — a cacio e pepe import got its cover but none of
    its step photos, each of which had only its one recipe-data link, a size
    the Archive never saved): `stepCandidates: {index: [[sizes…], …]}` (≤3
    sizes per photo), from one pass over the page (`pageImageIndex`, photos
    grouped by stem — the free plan's ~10 ms CPU can't rescan the page per
    photo). `steps` (each photo's first link) stays for older apps. Step photos are attached only when the AI kept the page's step
    count (the SYSTEM prompt now says keep step boundaries); otherwise just the
    cover. The app downloads each through **`POST /img`** (`handleImageProxy`:
    streams an image straight through, never buffers — the free plan's ~10 ms CPU
    budget can't base64 megabytes; tries the image from the site, then — when
    the page came from the Archive — the Archive's `im_` copy **through
    wsrv.nl** (a free public image proxy, no key; it fetches from its own
    servers). We ask the Archive directly only if wsrv.nl itself is down
    (timeout / 5xx), never when it answered 4xx ("not saved"): our own Archive
    requests come from Cloudflare's shared addresses, which the Archive rations,
    and a photo-heavy import (up to ~14 Archive requests with the old per-photo
    retries) spent that allowance before the next import's *page* could get
    through (v0.42). Finally wsrv.nl for the site's image; 15 s cap per route
    for headers;
    images only, private hosts refused;
    logs ONE line per photo, `img ok|failed [site 403 → archive 429 → … ]
    host/…end-of-path`), compresses them like any added photo, and saves them
    as photo docs with the recipe — for review (v0.50; before that they opened
    in the preview editor as unsaved photos).
    **Every request identifies us honestly** (`APP_UA`, "CuratedKitchen/1.0
    (+https://curated-kitchen.pages.dev/; …)", in `SITE_HEADERS`) —
    the Archive since v0.42.4, and sites, Jina and `/img` since v0.46 (the
    Chrome-125 `BROWSER_HEADERS` is gone): a Worker's connection looks nothing
    like a browser's, and a browser name on it is exactly what bot filters
    score as spoofing. It won't get past a site that blocks automated fetches
    (nothing from a Worker does); a site that refuses the honest name still
    comes through Jina and the image proxy, just slower — watch the `import`
    log lines for sites that stop working directly. **Serious Eats let the
    honest name in** (first 0.47 log: `page direct: 200`, recipe data, after
    17 of 17 refusals of the Chrome disguise) — one data point, but what the
    research predicted: the disguise itself scored as a bot. The
    same update says **signed-in users don't get 429s**, so the Worker
    **signs in — and keeps itself signed in** (v0.44; the owner can't be on
    call to fix an expired sign-in for friends). Secrets, all set at once by
    `npm run archive:login` (`scripts/archive-login.mjs`, plain Node, no
    install; it checks the account by signing in the way the Archive's `ia`
    tool does — POST `archive.org/services/xauthn/?op=login` → `values.cookies`
    — then `wrangler secret bulk`s): `ARCHIVE_SESSION` = `{cookie, expires}`
    (the two session cookies `logged-in-user` / `logged-in-sig`, and their own
    expiry — a year), `ARCHIVE_EMAIL` / `ARCHIVE_PASSWORD` (an Archive account
    made just for the app). `currentArchiveSession()` uses this Worker copy's
    session, else the saved one, and **signs in again a day before it
    expires** — by the date only (v0.45): 0.44 also signed in again and retried
    when the Archive refused a signed-in request, but a sign-in minutes old was
    refused just the same, so that only cost another request. **Signing in did
    not stop the 429s** (a fresh sign-in was refused at once, from the same
    outgoing address that succeeded minutes earlier); it's kept since it costs
    nothing and may count for something. A
    failed sign-in waits 10 min before the next try and imports carry on
    unsigned (logged `archive sign-in: failed (…)`). The session lives in module
    memory (a new Worker copy starts from the saved one; no KV — auto-provisioned
    KV would write its id into the owner's local wrangler.toml and snag the next
    pull). The cookie is sent **only to archive.org / web.archive.org**
    (`archiveHeaders()`, async); the password only to the sign-in endpoint.
    0.43's cookie-only `ARCHIVE_COOKIES` is still honored. The diagnostics line
    ends `archive sign-in on (saved, until …)` / `on (signed in automatically)`
    / `off (not set up)` / `off (signing in failed …)` / `ready (not needed this
    time)`.
    **The Archive throttles (429)** the shared addresses Workers fetch from —
    by source address (IA staff: ~60/min for the CDX index, with a 1-hour
    block that doubles if 429s are ignored); signing in and an honest name
    don't change which counter we hit. Nothing is retried (`fetchText` has no
    retry loop since v0.46; it logs each 429's `Retry-After` — in real logs
    always `not given` — and whether it carries `memento-datetime`). **A
    breaker** (v0.46, `noteReplay` / `replayWaitMs`, module memory, per Worker
    copy) covers **web.archive.org only** (page copies + the CDX index): a
    429/503 without `memento-datetime` (with it, it's a saved copy of the
    SITE's own 429 — not a refusal) or a copy that doesn't answer in 12 s opens
    it for 90 s, doubling on each refusal in a row to a 10-minute cap, jittered;
    while open, no request goes to web.archive.org at all (`page archive …:
    skipped`). Any answer closes it and logs `archive breaker: answered again
    Ns after the first refusal` — the data for tuning the cap (real logs showed
    refused copies working minutes later; the 1-hour figures are about CDX).
    The availability lookup (archive.org, a different host) never refused us
    in 17 of 17 logged imports and still runs while the breaker is open. The
    research behind all this is in `docs/research/` (read `HANDOFF.md`'s
    "Revised after review" first). **Diagnostics:** each link import logs
    `link: ran in <colo>, worker copy <id> (import #N since it started M min
    ago), outgoing address <ip> (outside Cloudflare's view), archive sign-in …,
    firecrawl …, worker <version>` — the address from `checkip.amazonaws.com`
    or `ifconfig.me`, whichever answers first (once per Worker copy; the first
    alone came back empty once). It must be a service NOT on Cloudflare (an
    answer of `2a06:98c0:3600…` is rejected): ipify is, and Cloudflare shows every Worker's requests to its
    own customers as `2a06:98c0:3600::103` — the "shared egress" address in the
    research and everything 0.43–0.47 logged was that label, not an address
    the Archive (not on Cloudflare) ever sees. `worker <version>` is
    `package.json`'s version bundled in by wrangler, so the tail shows which
    Worker is deployed. And one structured
    `{ event: 'import', host, via, status, ms, archive, cover, stepPhotos }`
    line per import. **Workers Logs** is on (`[observability]` in
    `wrangler.toml`, free plan: 3 days), so these can be filtered afterwards in
    the Cloudflare dashboard (Workers & Pages → curated-kitchen-import → Logs),
    not only while `wrangler tail` runs. `REFUSING_SITES` (NYT Cooking) answers
    at once with `code: 'site_refuses'` and what to do instead.
    Other sources were weighed and rejected: the "Wayback Machine" IS the
    Archive; archive.today (CAPTCHA loops, blocks Cloudflare-related traffic,
    blacklisted by Wikipedia in Feb 2026 after being used for a DDoS and
    altering snapshots; only has pages people saved); Common Crawl (built for
    programmatic use, but monthly, no photos, and CCBot is one of the
    most-blocked crawlers); Google/Bing caches are gone.
    If the copy is refused, Jina Reader fetches the Archive's copy for us
    (`r.jina.ai/<archive url>`) — unless Jina already refused the site (451):
    it refuses any link naming a site that blocks it, Archive links included
    (Serious Eats: 5 of 5 in real logs), so that request is skipped.
    **When no route got the page** (`readWithGoogle`, v0.46), Google's reader
    reads it from Google's servers — the recipe, but **not its photos**
    (without the page we can't find them). When the Archive has a copy it
    refused us (`PageLookup.archiveCopy` + `archiveBusy`) and Jina refused the
    site, Google reads **the Archive's copy** (it fetches from its own
    addresses; the v0.41.7 idea) instead of the site; otherwise the site, then
    the copy. The answer carries **`photosUnavailable: true`** and, when the
    Archive was only busy, **`retryAfterMs`** (the breaker's wait, at least a
    minute). If nothing could be read while the Archive was busy: 422 "<site>
    blocks direct imports, and its saved copy at the Internet Archive is busy
    right now." with **`code: 'archive_busy'`** + `retryAfterMs` (a paywall or
    a genuinely missing copy keeps its own message). **Nobody waits on the
    screen for this any more** (v0.50): every import runs in the background
    queue, which retries on its own schedule (≥ `retryAfterMs`) — the old
    in-the-moment `ChoicePanel` (Continue without photos / Try again in 1:30 /
    Paste instead, v0.46–0.49) is gone. The owner's rule for anything less
    than a full import still holds — **the cook chooses**, never a silently
    lesser import: a recipe that came without its photos keeps trying for
    them, and its list entry offers **Save without photos** meanwhile; what an
    import couldn't bring ("3 of 5 photos came through") becomes the note
    the reviewer sees. With Firecrawl set up these cases are rare (it usually
    brings the page and its photos). `isArchiveBusy` / `busyRetryMs`
    (`src/lib/archiveBusy.ts`) also read a Worker older than 0.45. `/img` falls back to wsrv.nl (above), and the app downloads photos **three at a time** (v0.42.1; it was
    one at a time for Archive pages while photos still hit the Archive from our
    shared addresses — through wsrv.nl there's no allowance of ours to spend),
    each into its fixed slot so a step's photos keep their order — within
    **15 s in all** (v0.46, `PHOTO_DEADLINE_MS`; ≤12 s per photo): the recipe
    is then saved with whatever arrived, its review note saying "3 of 5 photos
    came through" (`LinkReport.photos`), rather than a slow image host holding
    the import.
    `/img` caps a response with no declared size at 12 MB as it streams. The
    Worker checks the caller's sign-in against Google's keys cached for 6 h;
    if Google's key server is unreachable it answers 503 "try again" (with
    CORS) instead of crashing. An Archive copy
    can predate the site's latest edit — it's a fallback, not the source. **PDFs ride the same `images` array** with
    `mediaType: 'application/pdf'` — the Worker passes each file's type straight
    through as Gemini `inline_data`, and Gemini reads PDFs natively (scanned
    pages too), so PDF import needed no Worker change. The app sends a PDF as-is
    (`readFileBase64`, no downscale), capped at 10 MB each / ~13 MB per request
    (Gemini's inline limit is far higher). The dormant Claude route would need a
    `document` block for PDFs — it sends everything as `image`. Then → tidied by
    `sanitizeAiRecipe` (`src/lib/aiRecipe.ts`: a missing yield becomes "1
    batch", `{{½ cup}}` → `{{1/2 cup}}`, half-filled timers/temps and bad links
    are dropped, so one model slip can't sink a good import) → the same
    `parseRecipe` → saved for review (v0.50; see "Recipes awaiting review").
    When AI is enabled it's the **default engine for text** (the on-device
    `importText` parser is the offline/rate-limit fallback) and the **only
    engine for photos**. A paid Anthropic Claude route (`ANTHROPIC_API_KEY`,
    forced `save_recipe` tool) is kept as an alternative — the Worker uses it
    only when no Gemini key is set. Off in the app until `AI_IMPORT_ENABLED = true`.

  Deploy once (`worker/README.md`); URL import needs only `FIREBASE_PROJECT_ID`.
  Put the Worker URL in `src/lib/aiConfig.ts` (`IMPORT_WORKER_URL`; not secret,
  empty until set → the options that need it stay hidden). The Worker verifies
  the caller's Firebase ID token (members only) and guards its fetcher against
  private/loopback hosts (basic SSRF). No `firestore.rules` change. The
  Worker's code is `worker/src/importer.ts` (`worker/src/index.ts` is just the
  entry that exports it, so tests can import the pieces); `wrangler` builds it —
  and bundles in `src/lib/tags.ts` (the fixed tag list), so keep that file free
  of React/DOM and other app imports. `worker/tsconfig.json` makes
  `npm run typecheck` (and CI) type-check the Worker and its tests too.

  **Every import runs in the background and lands in review** (v0.50). Import
  on any Add-a-recipe screen starts it and goes straight back to **Add a
  recipe**, whose lower half, **"Recipes awaiting review"**
  (`AwaitingReview`, `src/components/ImportQueue.tsx`), lists what's arrived
  (first — tap to review) and then what's on its way, with **live progress**:
  real events only, nothing on a timer (`src/lib/importStage.ts`) — the
  Worker's stages "Opening seriouseats.com…" → "The site is being difficult —
  trying another way in…" → "Reading the recipe…" → "Writing it up — 9
  ingredients, 3 steps so far…" (counted from the AI's streamed JSON: every
  ingredient has an `"item"`, every step a `"text"`) → "Tidying it up…", then
  the phone's own "Pulling in photos — 3 of 7…" → "Saving…", each with a bar.
  Links and pasted text go to **the import queue** (`worker/src/queue.ts`),
  photos/PDFs run **in the app** (too big to park with the Worker; the list
  says "Keep the app open until it's done") via the streamed route (`stream:
  true` → NDJSON `{progress}` lines then `{status, body}`; `askWorker` +
  `readProgressStream`) — as do links/text when the Worker has no queue (the
  app checks: a Worker before 0.50 queues links only — `list` answers `text:
  true` from 0.50 — and before 0.49 had no queue). Offline, pasted text is
  read on the phone (`importText`) and the reviewer is told so.
  **The import queue** (`worker/src/queue.ts` + `src/data/importQueue.ts`):
  **one Durable Object per person** (`ImportQueue` in `index.ts`, a thin
  wrapper extending Cloudflare's `DurableObject` around `QueueCore`, which the
  tests run in Node; SQLite-backed — included in Workers Free; `v1` migration,
  created by `wrangler deploy`; picked by `idFromName(uid)` from the verified
  sign-in, never from the request) keeps it and **wakes itself on an alarm**
  — even with the app closed — running `importJob` (= `handleLink` for a
  link, `handleGemini` for text) and writing each stage onto the item for the
  app to show. **One import per wake-up** (the free plan allows 50 outside
  requests per run; an import uses up to ~15), the next a second later.
  Retries at 1, 2, 5, 10, 20, 30, 60 min, then hourly, for a day (≥ the
  Worker's `retryAfterMs`); a paywall / refusing site / not-a-recipe / bad
  link stops at once (`final`, no Try again); a link that simply can't be
  opened gets 6 tries. Each item is its own storage key (`item:<id>`, the
  answer under `result:<id>`, pasted text under `input:<id>`), so a
  minute-long import never overwrites an add/remove made meanwhile. **Saving
  happens in the app** (`ImportRunner` in `App`: on open, when it comes back
  to the front, every 2 s while an import runs, else when the next retry is
  due): it `take`s a finished answer (a 5-min lease, so two devices can't both
  save it), downloads the photos on the phone (`finishLinkImport` — the
  Worker's free plan can't shrink them), stores them (`createPhoto`) and the
  recipe **for review** (`saveForReview`) in the kitchen it was queued for,
  with the cook's own sign-in, reports `done`, and says **"Ready for review:
  …"** (not on Add a recipe, which shows it anyway, nor over cook mode). A
  recipe whose photos won't come keeps trying for them (`photos-failed` →
  again in ≥10 min) and after a day asks — **Save without photos**
  (`without-photos`, also offered any time a recipe is in hand). Saved items
  drop off the queue after 3 days (the review recipe stands for them).
  **Review** (`Recipe.review`, stored as `inReview: true` + `review: {by,
  byName, at, visibility, note}`): an import is saved **members-only**
  (`visibility: 'household'`) and left out of the kitchen list
  (`useRecipes` filters it; guests' `visibility == 'friends'` query never sees
  it) until approved — so no `firestore.rules` change. **Every member** sees
  the kitchen's review list (one app-wide listener, `watchReviews` /
  `useReviewRecipes`: `householdId ==` + `inReview == true`, two equalities,
  no composite index) and its count on the header's **+**. Tapping one opens
  `/review/:slug` — the recipe page exactly as the kitchen shows it, under an
  "Awaiting review" note (with what the import couldn't bring), and a
  **pinned bottom bar: Delete / Edit / Approve** from the start. Grocery list,
  copy and favorite wait until it's approved (Start cooking
  doesn't). **Approve** (`approveRecipe`) sets the visibility the import chose
  and deletes the review fields, then back to the list with "Added to your
  kitchen: … Open". **Edit** (`/review/:slug/edit`) saves with **Save & add to
  kitchen** (`updateRecipe(seed, {approve: true})`). Delete asks first.
  **Notifications** (v0.50, `worker/src/push.ts` + `worker/src/notify.ts`,
  `src/data/notifications.ts`, `public/push-sw.js`): standard Web Push, sent
  by the Worker with WebCrypto only — VAPID (ES256 JWT, 12 h) and RFC 8291
  `aes128gcm` encryption (checked byte-for-byte against the RFC's worked
  example in `test:push`). **A second Durable Object per person, `Notifier`**
  (`v2` migration; separate from the queue because a Durable Object runs one
  alarm at a time and a timer mustn't wait behind a minute-long import)
  keeps **its own VAPID key pair** (made on first need — no secret for the
  owner to set), each device's push subscription (`device:<id>`; only real
  push services — Apple, Google, Mozilla, Microsoft — are accepted; a 404/410
  from one forgets it) and each device's **running kitchen timers**
  (`timers:<id>`, replaced whole on every change; the phone's clock is
  corrected by `sentAt`). Its alarm sends a timer's push (urgent, 10-min TTL)
  **2 s after it rings** — cook mode, if it's open and showing, rang it
  itself and took it off first (`timerRangHere`). Timers carry their step
  (`SyncTimer.step`, from 0.50) so it reads "Simmer is done — Corn chowder ·
  step 3". Leaving the app with timers running shows a **"2 timers running"**
  note listing each with its ring time (local, from the page; off in
  Settings); each timer push swaps in what's still running. The queue asks
  the Notifier (`send`, Worker-internal: `X-Internal`, never passed on from
  the app) to say **"Ready for review"**, "A recipe needs you" or "Couldn't
  import a recipe" — unless the app asked about the queue in the last 20 s
  (it's open and showing it). Tapping a notification opens that screen (the
  service worker posts `{type: 'open', path}` to an open app, which
  `goTo`s it; else opens the URL). **iPhone: only the Home Screen app (iOS
  16.4+)** can get them, and permission is asked only from a tap — Settings ›
  "Notifications on this phone" (Turn on / Send a test / Turn off), plus a
  "Turn on notifications" nudge while imports run and in cook mode with a
  timer running ("Not now" hides each for good). Every push shows a
  notification (iOS stops delivering to apps that don't).
  `npm run test:queue` covers the queue's state machine (and when it
  notifies); `npm run test:push` the encryption and the Notifier. Both
  Durable Objects were also run in the real runtime (`wrangler dev`): an
  import through the queue's alarm, and a timer push leaving 2.1 s after it
  rang.

  **Redeploying the Worker ships from LOCAL files, not GitHub** (unlike the app,
  which CI always builds from the pushed branch). So after ANY commit that
  changes `worker/`, tell the owner to update their computer's copy *before*
  `wrangler deploy` — `git checkout claude/clever-hawking-xe57hp && git pull`, then
  `cd worker && npx wrangler deploy` — otherwise a stale local copy silently
  redeploys the old behavior and it looks like the change "didn't work." When a
  Worker-code change is what shipped, this pull-then-deploy is the manual step to
  spell out, every time.

## The core bet: ingredients are structured data

Everything good falls out of the `Ingredient` shape in `src/lib/types.ts`
(quantity, unit, item, `canonical`, `category`, `scalable`, `alt`). Scaling,
grocery aggregation, and step↔ingredient links all depend on it; free-text
ingredients would break all three. `src/lib/` (types, units, quantity,
recipeSchema) is the heart of the app and has no React/DOM dependency, so it
also runs under Node in the scripts.

Rules of thumb, already enforced — keep them:
- Combine quantities only **within** a dimension (mass/volume/count). Never
  convert volume↔mass (needs density); the code refuses rather than guess.
- Scaled amounts snap to cook-friendly fractions and only promote units
  (`6 tsp`→`2 tbsp`) when the conversion is exact.
- Parenthetical measurements are structured (`alt`) so they scale; amounts in
  step prose scale via `{{ }}` tokens. Times/temperatures stay plain text.
  Since v0.56 AI imports write **every** ingredient a step uses with its amount
  as a token (a friend's ask: never look back at the list), the part that step
  uses for a divided one — so step text is the source's wording plus amounts.
- Every recipe has `schemaVersion`; bump it and migrate deliberately.
- A step may carry an optional `brief`: a concise, one-action-per-line version
  shown in **cook mode** (the recipe reader always shows the full `text`). When
  `brief` is absent, cook mode auto-splits `text` into sentence bullets. `brief`
  lines may carry `{{ }}` tokens so amounts still scale. Never let a meaningful
  instruction live only in `brief` — `text` stays the complete original prose.

## Sharing model

A **household** is the unit of trust. Members (the couple) read/write
everything. **Recipes are shared with guests (friends) by default** —
`visibility` defaults to `'friends'`, and the editor's "Who can see it" offers
two states: *Everyone in this kitchen* (`'friends'`) or *Members only*
(`'household'`, the hide option; legacy `'private'` is treated as members-only).
Guests never see the grocery list or cook session. Rules key on
`request.auth.uid`, never the email or provider. Joining is by invite link
(`src/data/invites.ts`, Settings screen). An import **awaiting review** is
members-only until a member approves it (then it takes the visibility the
import chose) — guests never see it, with no rules change.

What a guest can do with a shared recipe: **view, cook (solo), copy it into
their own kitchen, add its ingredients to their own grocery list, and mark it
made / score it 1–10** (their own record, on their own profile) — but
**not edit it in place** (Edit/Delete stay members-only), and not touch the
kitchen's own list/session. This needed **no rules change**: copy creates a
recipe in a kitchen the guest is a *member* of, and add-to-list writes that
*member* kitchen's list — both already allowed. `copyRecipeToHousehold` and
`AddToListSheet` therefore target one of the guest's own kitchens (a picker when
they have several), never the kitchen they're visiting.

A guest's reads must still be **scoped in the client**: a friend may only list
recipes filtered to `visibility == 'friends'` (Firestore refuses an unfiltered
household listing for them — it could return docs they can't read), so
`useRecipes(id, nonce, friendsOnly)` adds that filter for non-members. The
grocery/session subscriptions and the members-only UI (header cart,
cook-together, Edit/Delete) are hidden for guests — a member-only
read would just permission-deny. `test:rules` locks in the member-lists-all /
friend-lists-only-friends behavior. (Settings › Guests, with its one-tap "Make N
hidden recipes visible to guests", brought recipes from before share-by-default
over; it was removed in v0.53.2 — its job was done, the guest invite panel
already explains what guests see, and the button had become a way to un-hide
recipes hidden on purpose.)

Role management is **owner-gated**: only the household **owner** (its creator)
can remove or demote a member or promote a friend; **either member** can remove
a read-only friend; **anyone but the owner** can leave on their own. The owner
can never be removed or demoted (they must stay in `memberUids`), and ownership
isn't transferable yet. These live in `src/data/household.ts` and the
`households` update rule; change them together and re-run `npm run test:rules`.

A user can belong to several kitchens (`UserProfile.householdIds`), with one
**active** at a time (`defaultHouseholdId`). The Settings "Your kitchens"
switcher (`useHouseholds` / `switchHousehold` / `createHousehold` in
`src/data/household.ts`) flips between them and starts new ones; everyone gets a
personal kitchen on first sign-in. A kitchen with only you reads as "Personal",
otherwise "Shared" — a derived label, not a stored field. Switching just
repoints `defaultHouseholdId`, and every screen re-subscribes to the active
household, so no rules change was needed for it. The kitchen list (Settings, and
the "which kitchen?" pickers in Copy and Add to groceries) is **live
listeners** (`watchHouseholds`, v0.57.1), not one read per kitchen: a read made
just after an iPhone web app comes back to the front often fails, and a kitchen
the phone had no saved copy of was silently left out until Settings was
reopened (a friend saw only their active kitchen). Now every kitchen shows as
soon as it answers, with "Loading 1 more kitchen…" meanwhile.

**No answer is not "no"** (v0.59.1). An iPhone lets the app's connection die
while it's in the background, yet it still looks open, and Firestore waits ~45 s
before giving up on it: Revoke seemed to do nothing, and worse, a dropped
connection while loading your kitchen was taken for "you were removed", which
wrote a fresh starter kitchen over your own kitchen's name and your kitchen
list. So:
- Only `permission-denied` means someone lost access (`ensureUserAndHousehold`,
  which then opens the next kitchen they still have). Anything else is retried.
- A button that waits for the server says what it's doing ("Revoking…") and has
  a `StillWorking` (`src/components/StillWorking.tsx`) under it: after 5 s it
  says so and opens a fresh connection (`reconnect`).
- Never say something is revoked, or removed for others, before the server has.
  For groceries it's the reverse: an item goes on the phone's list at once and
  is sent later, since shops have no signal (`addToList`).
- `npm run test:connection` breaks the connection on purpose to check all this.

**Invite codes and profiles can be fetched but not listed** (v0.57.2): you must
already know the code or the id, and only a member may list invites, for their
own kitchen. In a rule, `allow read` means `get` **and** `list` — write the two
separately. Guests can read the household doc, so nothing secret goes on it: no
invite code (the rules refuse one; an older version's copy is cleared when a
member next opens the app). An invite link works until it's revoked, for as many
people as open it.

Redemption is security-sensitive: a rule can read documents but not client
variables or query filters, so the joiner **stages the invite code on their own
user doc** first; the household rule then `get()`s that doc, looks up the
invite, and allows a single-element self-add only if it names this exact
household and role. If you change the join flow, change the rules and the
client together, and re-run the rules test.

## Auth

Email/password (not Google — its cross-domain redirect breaks in an installed
iOS PWA). Accounts are created in the Firebase console; there is no in-app
sign-up. **Forgot password?** on the sign-in screen (v0.58) emails Firebase's
own reset link; it says "if that address has an account" either way, so nobody
can probe for accounts, and it only helps if the account has a real address.
What the screen says when Firebase refuses is `src/lib/authErrors.ts`
(everything else: `src/lib/errors.ts`; both in `npm run test:auth`) — never the word "Firebase", or any developer's
word, to a friend. `firebaseConfig.ts` is committed on purpose — those values aren't
secret; `firestore.rules` is the security boundary.

## Versioning

`__BUILD__` (version + git commit + time) is injected by Vite's `define` and
shown in Settings; the build also writes `dist/version.json`, which the app
fetches (no-store) to tell the owner if a newer deploy is live. `version.json`
must stay out of the Workbox precache glob so it's always fetched fresh.

The git commit + build time advance automatically every deploy (that's what
the "up to date / update available" check compares). The human-readable
`version` in `package.json` does **not** — bump it by hand when shipping a
feature so the number reflects reality: `npm version <x.y.z> --no-git-tag-version`
(updates both package.json and the lockfile; no git tag). Convention: minor
bump (0.x.0) per shipped feature, patch (0.x.y) for fixes.

`overrides` in `package.json` (v0.59.2) moves the `@grpc/grpc-js` inside
Firestore to a fixed version, because Firebase before 13.5.1 uses one with
security advisories. Only Node uses it (`npm run test:rules`); phones never
download it. Delete the override when `firebase` goes to 13.5.1 or later.

## Verifying changes (do this before pushing)

- `npm run typecheck` — always.
- `npm run validate:recipes` — after any recipe or schema change.
- `npm run test:worker` — after any `worker/` change: the link route against a
  fake internet (`scripts/test-worker.ts`) — which routes it asks, how many
  Archive requests, the breaker, the honest name, Google reading the Archive
  copy, `ai_busy`, the sign-in renewal, the image-size cap, and Firecrawl (when
  it's asked, what for, racing the Archive, pausing on 402/429/401, the paid
  photo route), that the import queue and notifier are chosen by the sign-in,
  and the streamed progress route.
- `npm run test:queue` — after touching `worker/src/queue.ts`: the import
  queue's Durable Object with a fake storage, import and clock (adding,
  retry schedule, give-up rules, the photo rule, take/done leases, alarms,
  pasted text, live stages, and when it asks the Notifier to tell the cook).
- `npm run test:push` — after touching `worker/src/push.ts` or
  `worker/src/notify.ts`: Web Push encryption against RFC 8291's worked
  example, VAPID, and the Notifier (devices, timers ringing on its alarm,
  the clock correction, what it refuses).
- `npm run test:moved` — after touching `src/lib/moved.ts`: who sees the "new
  address" notice, and that its link keeps the screen and an invite's code.
- `npm run test:rules` — after any `firestore.rules` change. Runs ~100
  allow/deny assertions against the Firestore emulator (needs Java; first run
  downloads the CLI + emulator), including the `photos` collection (members
  write, members + guests read), the "made it" + score records on profiles
  (you write only your own; merges touch only that recipe), and `feedback`
  (anyone sends as themselves; only the main kitchen's owner reads).
- `npm run test:connection` — after touching sign-in, `src/data/household.ts`,
  `src/data/invites.ts`, `src/data/grocery.ts` or anything that waits on the
  database: the real app in a real browser over a connection that dies, drops or
  isn't there (`scripts/connection/`, ~45 s; `--scenario=shop` for one). Needs
  Java and Playwright, which Claude's cloud sessions have; not run by CI.
- `npm run test:import` / `npm run test:text` / `npm run test:grocery` /
  `npm run test:steps` / `npm run test:auth` / `npm run test:draft` /
  `npm run test:cook` / `npm run test:ai` / `npm run test:units` /
  `npm run test:tags` / `npm run test:ratings` / `npm run test:feedback` — pure-logic unit tests for the JSON-LD converter, the
  free pasted-text importer (real full-page fixtures under
  `scripts/fixtures/text/`), the grocery merge/aisle logic, the cook-mode sentence splitter, the
  recipe editor's draft↔schema round-trip, and the "cooking now" multi-dish
  timeline (attention/agenda merge + ordering) and the timer notifications
  built from it (`src/lib/timerAlerts.ts`), the import progress wording and
  the streamed-answer reader (`src/lib/importStage.ts`, in `test:import`), the AI-answer tidy-up
  (`sanitizeAiRecipe`), unit/item pluralization ("bay leaf" → "bay leaves",
  never "leafs"/"leaveses"), the fixed tag list's normalizing
  ("Main Course" → mains, "roman" → italian, "beef" dropped) and the
  kitchen's course sections (`src/lib/sections.ts`), and the "made it" +
  score records (reading a profile's `cooked` safely, the others line, the
  kitchen average, which score a card / Top rated goes by and the 7/10 line —
  `src/lib/ratings.ts`), and
  feedback's phone label and copy-for-Claude block (`src/lib/feedback.ts`);
  `test:ai` also covers step links by position and components, `test:draft`
  the editor's sections, `test:steps` the "divided" rule and each step's own amounts. Run after touching
  `src/lib/importRecipe.ts`, `src/lib/importText.ts`, `src/lib/grocery.ts`,
  `src/lib/quantity.ts`, `src/lib/recipeDraft.ts`,
  `src/lib/cookboard.ts`, `src/lib/aiRecipe.ts`, `src/lib/units.ts`,
  `src/lib/tags.ts`, `src/lib/ratings.ts`, or `src/lib/feedback.ts`.
- `npm run ui` / `npm run ui:build` — renders real pages against fixtures with
  Firebase stubbed (`.preview/stubs/`), for visual checks without credentials.
  Screenshot at phone width (393×852) and confirm no horizontal overflow,
  light and dark.

CI re-runs typecheck + validate + build on every push, so a red build blocks
the deploy and leaves the previous version up.

## Conventions

- Match the surrounding code's style; comments explain *why*, not *what*.
- Keep touch targets generous and type large — this is used at arm's length
  with wet hands. Palette is CSS tokens on `:root` with a dark-mode block.
- **The look ("Cookbook", v0.59)** is one small system; reuse it, don't invent:
  - **Tokens** (`src/index.css`): `border-edge` for anything you can press or type
    in, `border-line` only divides, `bg-accent-soft` for something live (a running
    timer, the active kitchen), `text-ink-soft` for secondary text. Text is ≥4.5:1
    in light and dark; nothing under 14px; body is 17px.
  - **Buttons**: filled accent = the screen's one main action; outlined
    (`border border-edge bg-card font-semibold`) = the others; underlined accent =
    a quiet one. All `rounded-xl` and at least 44px (`min-h-11`); circles only for
    icon buttons. Pills are gone: a label must never look like a button.
  - **Headings** are the serif, in sentence case: no capitals, no counts, no small
    label above. The serif is the phone's own (`ui-serif`), so there's no font to
    download and it works offline.
  - **Marks** are drawn icons (`src/components/Icons.tsx`), never emoji or typed
    symbols (✕ ⏱ ＋ ↑), which look different on every phone.
  - **Sheets** (`src/components/Sheet.tsx`): `Sheet` for a panel, `MenuSheet` for
    a "More" list. Anything rare or destructive goes in More.
- Keep anything that sits at the top edge **opaque** (no `bg-paper/90` +
  `backdrop-blur` on sticky headers), and put top-edge content under
  `.pad-safe-top`. iOS 26+ (much stronger in iOS 27) draws a "Liquid Glass"
  progressive blur over the top ~40pt below the status bar of an installed web
  app — system chrome, no CSS/meta switch. A solid-colour sampler strip did
  NOT stop it on iOS 27, so `.pad-safe-top` adds `--edge-clearance` (2.5rem,
  iOS standalone portrait only) to keep header content below the band; the band
  shows only the opaque header background, where blur is invisible. The other
  known fix — `apple-mobile-web-app-status-bar-style: default` — works too but
  only after every user deletes and re-adds the home-screen app, so we avoid it.
- **Back goes to a fixed parent screen, never "wherever you came from"**
  (`src/components/nav.tsx`): kitchen ← recipe ← cook mode / editor; kitchen ←
  Add a recipe ← its import screens (`/add?m=…`) and the imports awaiting
  review (`/review/:slug` ← its editor); kitchen ← grocery list /
  cooking timeline / settings (`parentOf`). An installed iPhone web app's
  edge-swipe can't be disabled and always steps back one history entry, so the
  app keeps **browser history shaped exactly like the screen's ancestor chain**:
  every in-app link is `nav.tsx`'s `Link` / `goTo(path)` (never React Router's
  `<Link>` or a bare `navigate(path)`), which steps back to the deepest shared
  ancestor and pushes the rest — so a dish opened from the cooking timeline
  sits directly on its recipe, which sits on the kitchen. Every back / close / done control is `goUp()` (one
  history step = the parent). `HistoryChain` (mounted in `App`) rebuilds the
  chain underneath a screen opened directly (reload / link) and finishes goTo's
  two-phase moves. Add a recipe manages its own inner steps (the editor sits on
  its import screen so Back keeps the paste) and, on save, unwinds to the
  chooser and replaces it with the new recipe, so history reads kitchen → recipe.
- **Scroll is the app's, not the browser's** (`HistoryChain` in `nav.tsx`):
  `history.scrollRestoration = 'manual'`; a new screen opens at the top, going
  back restores that entry's saved position (retried per frame while content
  loads), then a 1px round-trip nudge forces a repaint. iOS's own restore on a
  history step landed mid-render (a recipe shows "Loading…" first) and left the
  page **blank until you scrolled** — tappable but unpainted — after Save
  changes. Also: **no `backdrop-blur` on sticky/fixed bars** (all opaque
  `bg-paper`), a classic WebKit paint-glitch trigger.
- **The `AppHeader` is sticky** (it stays at the top while you scroll, with its
  shortcuts). Never put `overflow-hidden` on a page's wrapper: it makes the
  wrapper a scroll box, and a sticky child then sticks to it instead of the
  screen — the kitchen's header scrolled away for exactly that reason (its
  pull-to-refresh wrapper). Use `overflow-clip`, which clips the same without
  becoming a scroll box.
- **No rubber-band bounce**: `overscroll-behavior-y: none` must be on `html` —
  iOS honours it only on the root and ignored the body's copy, so pulling past
  the bottom of a page bounced it and dragged the sticky header up off the
  screen with it. (The kitchen's pull-to-refresh is our own touch gesture.)
- Search fields are `SearchInput` (`src/components/SearchInput.tsx`): our own
  48pt ✕ at the right once there's text (the browser's is hidden in
  `index.css` — iOS shows none); it keeps the keyboard up if you were typing
  and doesn't summon it if you weren't.
- Never commit secrets. The service-account key lives only in the GitHub
  secret; `./secrets/` is gitignored.

## Roadmap

Done: sign-in, recipe reader + scaling, household/friend sharing by invite,
recipe sync CI, version stamp, cook mode (full-screen steps, wake lock,
cross-step timers, large controls, per-step mise-en-place checklist,
scannable step bullets — authored `brief` or auto-split prose, resume an
interrupted solo cook — several dishes at once — via the cook board
(`src/data/cookBoard.ts`) in localStorage),
pull-to-refresh, screen-name editor, recipe import (paste text; the old
GitHub Actions URL importer was removed in v0.46),
the shared grocery list (add-from-recipe, merge by canonical + unit, aisle
order, realtime check-off, quick-add), and two-phone "cook
together" sync (both phones follow the same step and timers via a shared
`sessions/{householdId}` doc), and member/role management (owner removes/
demotes members and promotes friends; either member manages guests; anyone but
the owner can leave), and a multi-kitchen switcher (belong to several kitchens,
switch the active one, create/name new ones — "Personal" vs "Shared" derived
from membership), and cross-kitchen recipe management (copy a recipe to another
kitchen you're a member of, delete a recipe with confirm; copies remember their
lineage via `copiedFrom` so the copy sheet flags "already copied" and confirms
before making a duplicate — copies stay independent forks, no live propagation),
and **share-with-guests-by-default** (recipes default to guest-visible; a member
can hide one via the editor; guests can view, cook, copy into their own kitchen,
and add ingredients to their own grocery list, but never edit in place or see the
kitchen's list — no rules change, since copy/add-to-list act on the guest's
own kitchen),
and recipe import from a link (Add a recipe → **Add from URL** →
the `worker/` `/url` route fetches the page → `recipeFromJsonLd` reads its
schema.org JSON-LD → validated by the same `parseRecipe` → editable preview →
save as `origin: 'app'`; free/no-key, degrades to paste/photo on sites that block
it or lack structured data), and AI recipe ingestion (paste text or a photo
→ AI via the same Worker — Google Gemini's **free** tier by default, off unless
enabled → structured → validated by the same `parseRecipe` → editable preview →
save as `origin: 'app'`; when enabled, the default engine for text with the
on-device parser as the offline/rate-limit fallback, and the only engine for
photos/screenshots — several at once, since a long recipe rarely fits one phone
screenshot, downscaled in-browser via `compressForImport` and combined into one
recipe — and recipe **PDFs** (Add a recipe → **Add from photo or PDF**; sent as-is
to Gemini, which reads them natively); a paid Claude route stays available as an
alternative). Photo/PDF import takes up to 12 files — our cap for upload size and
the Worker's 30s per-model wait, not Gemini's (which accepts far more); the
import screens carry no explainer text (the chooser's one-line subtitles do that
job). And
a full in-app recipe editor (`RecipeEditor` +
`src/lib/recipeDraft.ts`: edit overall details, the ingredient list, and each
step's text + cook-mode `brief`; start from scratch, edit an ingestion result
before saving, or **edit an existing recipe in place** at `/r/:slug/edit`
(`EditRecipePage` → `updateRecipe`, same slug/URL, becomes `origin: 'app'`) —
draft↔schema round-trip validated by the same `parseRecipe`; recipe authoring is
now fully in-app and the repo→Firestore sync is retired to a manual archive
restore, see Deploy tracks),
and a **live cooking timeline** (`/cooking`, `src/routes/CookingPage.tsx`) that
coordinates several dishes at once from the local cook board: a glanceable strip
of each dish's running timers plus a merged, time-sorted "Up next" list of what
needs you now (a rung timer or a dish with nothing counting down) and when each
timer will ring — pure merge logic in `src/lib/cookboard.ts` (`buildTimeline`).
It reads only real data (step position + `endsAt` timers), so it needs no schema
or rules change; a back-timed "ready by 6:45" scheduler (needing per-step
durations) is a deliberate later phase.
And **in-recipe multitasking** (cook mode's "Meanwhile", `src/routes/CookPage.tsx`):
when a timer you started belongs to a step you've moved on from, it shows in a
**Meanwhile band** above the current step — named by its step ("Meanwhile · Step
3"), counting down, tap to jump back; when it rings the band turns into a
prominent "← Back to step N" (and still beeps). Timers already persisted across
steps (they're dish-level, keyed by `source = "<stepId>:<label>"`); this just
partitions them into current-step (full-control tray) vs. away (the bands, via
`stepIndexForSource`), and adds a footer **work-ahead nudge** shown while the
current step is cooking ("This is cooking — work ahead"). Works solo and in a cook-together session.
Phase 2 (shipped): the **work-ahead nudge only shows on genuine waits** —
`Step.handsOff?` (optional, additive, no migration) tags a step hands-off vs.
needs-attention. AI import sets it (Worker `handsOff` in the step schema +
SYSTEM rule); for recipes imported before the tag, `stepIsHandsOff` in CookPage
falls back to a keyword heuristic (treat a step as a wait unless its prose
demands constant attention). `handsOff` rides through the editor draft
(passthrough, `test:draft`-guarded) so an edit never drops it; a copy carries it
like any step field. Later still: realistic per-step durations + suggesting which
upcoming steps are safe to start.
And an **owner-only recipe backup** (now the private `curated-kitchen-backup` repo;
see Deploy tracks).
And **per-step photos** (up to 3, `Step.images`): add them in the editor
(`src/data/photos.ts` compresses in-browser → JPEG data URL → a document in the
`photos` Firestore collection; `Step.images` holds the photo doc ids), shown in
the recipe reader and cook mode (resolved back to data URLs by `usePhotoUrls`).
Members add/delete, members + guests view — enforced by `firestore.rules` on the
`photos` collection (NOT Firebase Storage: enabling Storage now needs a billing
account, which we avoid; see Deploy tracks). Copies **duplicate** the photo docs
into the new kitchen — Firestore reads/writes aren't CORS-restricted, so the copy
truly owns its bytes and is fully independent. **Removing a photo only drops the
reference from that recipe's step; the app never deletes the `photos` doc**
(matching recipe deletion), which is safe now that copies don't share bytes;
unreferenced docs just orphan, which is cheap here (a future reference-aware
sweep could reclaim them). Each photo must fit a Firestore doc (~1 MB), so
`compressToDataUrl` downscales + drops quality until it does.
And a **cover photo** per recipe (`Recipe.cover: { photo, thumb } | null`,
optional, additive — no migration): added/replaced/removed at the top of the
editor's Details. `photo` is a `photos` doc id (the full image, same pipeline and
rules as step photos — members write, members + guests read); `thumb` is the
**card image**: a 720×480 (3:2) JPEG data URL (`makeCoverThumb`, center-cropped,
~40–70 KB) stored **inline on the recipe doc**. The kitchen shows it
atop each tile (the cover is how people browse a kitchen and pick tonight's
dinner) straight from the docs it already loads, so there's no photo-doc read
per tile and nothing pops in while scrolling. Since v0.52 the kitchen is a
**two-column grid** (`RecipeTile`; three columns on a tablet): photo (3:2), title (up to two lines), total time and score, and the heart on the photo's corner — about six
recipes on screen mid-list instead of two. A tile spans the grid row's own three
lines (subgrid), so times line up across a row. Servings, source and tags are on the
recipe page (the filter goes by tag). A recipe without a cover gets a tinted
tile with a drawn bowl, so the grid stays even. Covers from
before v0.41 carry a 240px square `thumb` (blurry at card size):
`useCoverUpgrade` (kitchen list, members only) spots one
(`isLegacyCoverThumb`), regenerates it from the full photo, and merge-writes
just `cover` (`setRecipeCover`, no `updatedAt` bump) — once per recipe per
session; guests see the old image until a member's list upgrades it. The recipe
page shows the full photo (thumb first, swapped in when loaded); cards without a
cover look as before. A card's time is the **total** (`effectiveTotalMinutes`:
total, else prep + cook, else active) — "how long start to finish" is what you
judge at a glance, and it's the same figure the ≤20/30/45/60-min filter uses
(it used to show active time, so a 50-min roast read "15 min"). Copies duplicate the cover's photo doc like step photos; removing a
cover drops the reference only. No `firestore.rules` change (recipe fields
aren't restricted). **The recipe page** (v0.59) pins its two
main actions to the bottom, "Add to groceries" and "Start cooking" ("Resume
cooking" mid-cook); its More menu holds Start cooking over, Edit, Copy to another
kitchen and Delete. The amounts control (½× to 3×) sits above the ingredients and
no longer sticks; when it isn't 1×, Method says "Amounts are 2×". There's no cart
icon there: beside "Add to groceries" nobody could tell the two apart. In **cook
mode** Cook together and End cooking are in More, and a step's photos come after
its checklist.
**The kitchen's filters** (v0.59) are one **Filter** button (`FilterSheet`,
`src/lib/kitchenFilters.ts`) instead of two rows of chips, which pushed recipes
off the first screen; what's on shows as "Showing: Top rated, Mains · Clear".
And a **photo viewer** (`src/components/PhotoViewer.tsx`): step photos show large
on the recipe page and in cook mode (`PhotoStrip`: one photo full width, several
in a swipeable row — its step column needs `min-w-0` or the row stretches the
page sideways), and tapping one (or the recipe's cover) opens a full-screen
viewer: swipe or ‹ › through that step's photos, pinch / double-tap to zoom and
drag to pan (the app disables page zoom, so the viewer does its own), ✕ / tap
outside / Escape to close. Photos are data URLs, which iOS won't open in a new
window — the old `<a target=_blank>` gave a blank white screen. The recipe page's
ingredient list is **bulleted like Equipment** (no checkboxes; hanging bullets
so long lines wrap under their text): gathering is cook mode's per-step
checklist and shopping is the Add-to-grocery-list picker.
And an **in-app crop tool** (`src/components/PhotoCropper.tsx`, on
`react-easy-crop`): every photo added in the editor (cover or step) goes
through it — drag / pinch or slider to zoom, rotate in 90° turns, shapes
Original / Square / 4:3 / 3:4 / 16:9 (the cover is locked to 3:2, how it's
shown); Done straight away keeps the whole photo. Existing photos re-crop from
the editor (tap a step photo's ✎ / the cover's Crop), including photos a link
import brought in, before or after saving. Picked photos are first scaled to a
2048px working copy (`prepareForCrop`; 12 MP is slow and can exceed iOS canvas
limits rotated), cropped at that resolution (`cropToFile`), then compressed as
usual. A re-cropped saved photo becomes a new photo doc on save (the old one
orphans, as with removal). Full-screen overlays (crop tool, photo viewer) are
**portaled to `<body>`** — inside a `space-y-*` parent they inherited a bottom
margin that cut them short.
And a **free pasted-text importer** (`src/lib/importText.ts`, Add a recipe →
**Add from pasted text**): the cook copies a recipe — the whole page or just the recipe
section — and a rule-based, on-device parser (no network, no AI, no cost) anchors
on the "Ingredients"/"Directions" headings to pull out the title, times,
ingredients, and steps, discarding nav/headnotes/photo credits/captions/reviews,
then validates with the same `parseRecipe` → editable preview → save. Built on
the same `parseIngredientLine` as the link importer; handles both numbered and
paragraph steps; tuned against real full-page pastes in `npm run test:text`
(`scripts/fixtures/text/`). This is the free fallback for the big commercial
recipe sites (AllRecipes, Serious Eats, etc.) that block the link route's
server-side fetch.
And **kitchen-wide favorites** (`Recipe.favorite`, a shared boolean): a heart
button on each recipe card and on the reader (members toggle via
`setRecipeFavorite` — a member merge-update of just `favorite`+`updatedAt`, no
rules change; guests see a filled heart but can't toggle, same as editing).
Favorites **pin to the top** of the recipe list (the `useRecipes` sort keys on
`favorite` then title), under their own **"Favorites N"** heading, and **everything else is filed
by course** (v0.53, `kitchenSections` in `src/lib/sections.ts`,
`test:tags`): Appetizers, Mains, Sides, Desserts, Breakfast, Snacks, Drinks,
Sauces — the tag list's course order — then "Other" for recipes with no
course ("Everything else" when there are favorites but no courses; no heading
at all when it's the whole kitchen). A recipe with two courses sits under the
**earlier** one (the owner's rule: an appetizer that's also a main is an
appetizer) — unless a course chip is on, when it sits under the course being
looked for. Each heading carries its count; landmarks as a kitchen grows. (A "favorites only" filter was tried and removed —
redundant once they pin to the top.) `favorite` is deliberately excluded from
`RecipeSeed`, so it's toggled on
its own and a recipe edit/copy never carries or clobbers it (a copy starts
un-favorited). Shared `HeartIcon` component; `test:rules` unchanged since the
existing member-updates-recipe rule already covers it.
And **a fixed tag list** (`src/lib/tags.ts`, v0.42): tags come only from
`TAG_GROUPS` — course (appetizers, mains, sides, desserts, breakfast, snacks,
drinks, sauces — breakfast moved after desserts in v0.53.1: it's a time of day,
not a course, so Mains leads the kitchen), cuisine (21, regions folded in: roman → italian, sichuan →
chinese), dish (soup, pasta, noodles, …), diet (vegetarian, vegan,
pescatarian, gluten-free, dairy-free), occasion (weeknight, make-ahead,
holiday). Imports used to tag ingredients ("beef"), methods and gadgets
("pressure cooker") and sub-regions ("roman"), which cluttered the kitchen's
filter row; ingredients are searchable anyway. `normalizeTags` (synonyms →
the list, everything else dropped; imports cap at 6) runs on every source: AI
imports (`sanitizeAiRecipe`; the Worker's schema also `enum`s the list and its
prompt spells it out), a page's JSON-LD (`recipeFromJsonLd`), and editor saves
(`draftToInput`). The editor's tags are a grouped picker (`TagPicker`) instead
of free text; an older recipe's off-list tags are listed "removed when you
save". Stored tags aren't migrated — the Filter sheet's tags (`collectTags`), tag
filter (`useRecipeSearch`) and cards show the normalized form, so old recipes
look clean at once and are cleaned in the data when next edited.
A **meal plan** (recipes onto a rolling week's days → "add the week to
groceries") shipped early on and was **removed in v0.51** at the owner's call:
people agree what to cook off the app, favorites already pin what's on the
cards, and the grocery list merges ingredients across recipes on its own. Its
rules went too (`plans` falls to the catch-all deny — `test:rules` checks it);
any old plan data is simply unreachable.
And **background imports with a review step, and notifications** (v0.50):
every import (link, pasted text, photos/PDF) runs in the background with live
progress and lands in "Recipes awaiting review" on Add a recipe, where any
member approves, edits or deletes it from a pinned bottom bar; the phone gets
a notification when one's ready, and kitchen timers ring as notifications with
the app closed (plus a "timers running" note when you leave it) — see Deploy
tracks › the import Worker.
And **"made it" + a 1–10 score, per person** (v0.54, asked for by a friend;
`src/lib/ratings.ts` pure, `src/data/cooked.ts`, `src/components/MadeIt.tsx`):
each person's own record lives on **their own profile doc** as
`users/{uid}.cooked.<slug> = { madeAt, rating }` — not on the recipe — so a
couple can disagree and a **guest can rate what they cook from a kitchen they
visit**, with **no `firestore.rules` change** (anyone writes their own profile,
any signed-in user reads one; `test:rules` locks in both, and that each merge
write touches only that recipe's entry). Writes are always `setDoc(…, {merge:
true})` into `cooked.<slug>` (never a whole-profile write — keep it that way, or
a profile update would wipe everyone's scores). Records are app-wide listeners
mounted in `App`: yours (`watchMyCooked` / `useMyCooked`) and everyone else's
in the active kitchen, members and guests (`watchKitchenCooked` /
`useKitchenCooked`, one per person). **The kitchen tile shows one score, "★ 8/10"**
(`recipeScore`), right-aligned on the time line so they line up down the grid
(a ✓ before it says you've made it, when the score isn't already yours; just "✓ Made" with no score). **One rule for the cards and the ★ Top rated filter** (v0.57), so a
card in Top rated always shows the score that put it there: a recipe with both
your score and the kitchen's average goes by the one **Settings › Ratings**
chooses ("My score", the default, or "Kitchen average" — per phone,
`src/data/ratingPrefs.ts`, localStorage `ck.ratings.prefer`); with only one,
that one (so a recipe you made but never scored shows the kitchen's — before
0.57 it showed none, when "✓ means the star is yours" was the rule); with
neither, none. The star's **colour says whose**: amber yours, grey the
kitchen's; "/10" stays so it plainly reads as a rating. A first-time reader
couldn't guess the colours or the ✓, so a key at
the end of the list says what each means. (Tried and dropped at
the owner's call: "You 8 · Kitchen 7.5" read as unintuitive; 👤/👥 icons by a
number read as a head count.) **Top rated** is the first choice in the
Filter sheet: only recipes scoring **≥ 7/10** (`TOP_RATED_MIN`, `isTopRated` — compared as the card shows
it, so a 6.96 average that reads "7/10" counts); unrated recipes are hidden
while it's on; it combines with search, time and tags, and isn't remembered
between visits (like the other filters). With nothing to show it explains
"After you make a recipe, tap Rate it on its page…". **Kitchen** is `kitchenScore`: the average of everyone in the kitchen
who scored it, you included, shown only once someone *besides* you has (else
it would just echo yours). **No dates are shown** — the owner found "made Nov
4" an irrelevant detail, and odd for something made many times — though
`madeAt` is still what a plain "made it" writes. The recipe
page shows a row under the times ("You gave it 8/10" / "Made it?") whose button opens **How was it?** (`RateSheet`: ten buttons in two rows of five,
a tap saves, tapping the lit one clears it; "Mark as made, no score"; "I
haven't made it — remove the ✓"), and under it "**Kitchen average 7.5/10** ·
Jordan 7/10 · Sam made it" (`othersWhoMade` + `describeOthers`). Cook mode's
**Finish** on the last step
marks it made and asks the recipe page (where it goes back to) to open the
sheet (`askToRate` / `takeRatePrompt`) — cook mode itself still leaves at once,
because staying open after ending a cook-together session would put the dish
back on the cook board. Ending early (End cooking / End) marks nothing; a
partner cooking together marks theirs from the recipe page. Copying a recipe
carries the copier's own ✓ and score to the copy (`carryCooked`). Hidden on an
import awaiting review, like the favorite. Records for deleted recipes just
orphan on profiles (tiny). Trade-off of living on profiles: they're readable by
any signed-in user, not only the kitchen — fine for invite-only accounts.
And **feedback from friends** (v0.55; friends had been texting the owner):
Settings opens with **Send feedback** — a box, Send, "Sent to Cassidy —
thanks!" — and for the app's owner the same spot is the **inbox** ("Feedback
from friends · 2 open"; each with who, when, phone and app version, and
**Done ✓**; "Show N done"; **Copy open feedback for Claude**, a plain-text
block, oldest first, to paste into a chat), with the open count on the
owner's initial in the header. Stored privately in the `feedback`
collection (`src/data/feedback.ts`, pure bits in `src/lib/feedback.ts`,
`src/components/Feedback.tsx`) — the owner chose a private inbox over GitHub
Issues because **the repo is public** and issues would be readable by anyone.
**"The app's owner" is the owner of its main kitchen**: the deploy passes the
repo's `KITCHEN_HOUSEHOLD_ID` variable into the build as `VITE_FEEDBACK_KITCHEN`; every message is addressed
to that kitchen, and the rules let only its **owner** read, tick off or delete
one (not a member, not the sender) — so nobody looks up an account id. Anyone
signed in can send, as themselves, ≤2,000 characters, marked not-done,
server-timestamped; nobody can edit what someone said (`test:rules`). The app
learns it's the owner by reading that kitchen's `ownerUid` (guests and members
can; others simply aren't). No signal: Firestore keeps the message on the
phone and sends it later, so after 4 s the form says "Saved on your phone —
it'll send by itself"; a failed send keeps the text and suggests texting
instead. A build without the variable (local dev) hides the box. Each message
records `deviceLabel` ("iPhone · iOS 18.2 · Home Screen app"; an iPad posing
as a Mac is told apart by its touchscreen) and the build ("0.55.0 (9c6261e)").
Not done (ideas): a push notification to the owner (needs the Worker to know
the owner — a redeploy), and letting friends see their own past messages.
And **ingredient sections + an amount on every ingredient in every step**
(v0.56, two friends' feedback). The data always had them — `Ingredient.group`
/ `Recipe.groups` (the recipe page shows "FOR THE VINAIGRETTE" headings) and
`Step.ingredientIds` (the step's chips and cook mode's "What you need — tap as
you go" checklist, both with amounts) — but **AI imports never asked for
either**, so imported recipes had no sections, no chips and an empty cook-mode
checklist, and step prose kept the source's "add the garlic". The Worker's
schema now asks for a **required** `ingredients[].group` — the source's own
headings, or, when it has none but makes a separate part (sauce, glaze,
dressing, marinade, rub, batter, filling, topping) or finishes with
garnishes, plain headings on **every** ingredient ("For the sauce", "For the
potatoes", "To finish"), ≥2 ingredients a group; `""` on every ingredient
only for a one-bowl/one-pot recipe or one with fewer than ~6 ingredients.
There's **no top-level `groups` list** any more: the app derives the order
from the ingredients (first use). And since a section is now required, an
import where **one section covers every ingredient** ("For the soup" on all
of them) has it dropped in `sanitizeAiRecipe` — a simple recipe stays one
plain list with no heading (import only; a section set in the editor stays). **Gemini writes a structured answer's
fields alphabetically** unless the schema says otherwise, so `geminiSchema()`
adds Gemini's `propertyOrdering` (title → … → ingredients → steps → …; each
ingredient `item` first, `group` last; every property listed) — the Claude
route keeps the plain schema. Why: 0.56.0 hedged ("clearly separate parts,
~8+ ingredients, else none") and 0.56.1 made sections the default with a
Serious Eats gamja bokkeum (sauce whisked and set aside, potatoes, sesame
finish) as the prompt's own worked example — and that very recipe still
came back with `"groups":0,"groupedIngredients":0` while step links, amounts
and bullets all arrived. Alphabetically, the optional `groups` list came
before `ingredients` (the model committed to "none" before writing one
ingredient) and each `group` before its `item`; required-and-last makes the
model decide each ingredient's section as it writes it. `test:worker` checks
the request's schema (ordered, `group` required and last, nothing dropped).
The Worker's `gemini import ok` log line counts `groups` (distinct sections
on the ingredients), `groupedIngredients`, `ingredients` and `linkedSteps` as
the model sent them, so a missing section is plainly the model's or not. And
`steps[].ingredients`: **0-based positions** in the ingredient list of what
the cook measures out or reaches for in that step (not something an earlier
step made and that's simply combined again). Positions, not names, because
with sections two ingredients often share one ("olive oil" for the pan and
for the vinaigrette): `sanitizeAiRecipe` gives each ingredient an explicit id
(its canonical name, numbered if taken — the scheme parseRecipe uses) and
maps positions → `uses` ids, counting positions in the list as sent (a
dropped junk line can't shift the rest); an older Worker's name-based `uses`
still works (`test:ai`). And the prompt now has the model write every used
ingredient's amount into `text` and `brief` as a `{{ }}` token, the part this
step uses for a divided one ("half the butter" → `{{4 tbsp}}`), keeping the
source's wording otherwise; to-taste ingredients stay as written, a
non-scaling amount stays plain text, and an unclear portion is left without
an amount rather than guessed. Under a step the recipe page lists only
amounts **its text leaves out** (`unstatedIngredients`, v0.59: "Uses 8 tbsp
butter, divided"). Each shows the ingredient's whole amount, so when **the recipe itself says "divided"** (`isDivided`: prep or
note) it says "divided". Since v0.58 both that line and cook
mode's checklist show **the part that step uses** when its text plainly says it
(`ingredientsAtStep` in `src/lib/quantity.ts`: a `{{ }}` token directly followed
by that ingredient's name, in a compatible unit, less than the whole) — "3 tbsp"
beside "Heat 3 tbsp of the olive oil", not the recipe's 4. Any doubt (two amounts,
two oils, "butter mixture") keeps the whole amount, marked divided. Not by counting steps: an ingredient merely mentioned again
isn't divided, and hand-linked recipes link the same item to several steps.
**Editor**: each ingredient has a **Section** field (suggests the recipe's
sections, `<datalist>`); `sectionsInUse` derives `groups` on save — existing
order first, then new ones as first typed, unused dropped — since parseRecipe
refuses an undeclared section (`test:draft`). Recipes imported before 0.56 are
unchanged until edited or re-imported. Worker change → the owner redeploys it.
Photos/screenshots are now handled by the free Gemini vision route (above), so
the earlier on-device OCR idea (Tesseract.js / iOS Live Text) is shelved unless a
fully-offline photo path is ever wanted. A PWA share-target ("Share → Curated
Kitchen") is **not possible on iPhone**: WebKit still doesn't implement the Web
Share Target API (bug 194593), and iOS doesn't route links into a home-screen
app (Safari and the installed app have separate storage). The iPhone flow for
links is Share → Copy in Safari, then Add from URL. Next: ownership transfer /
co-owner. The cook log is intentionally skipped —
journaling lives in ConsoliDated; this app stays focused on planning and
executing.
