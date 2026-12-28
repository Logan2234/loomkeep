# Changelog

All notable changes to this project are documented here, one section per
version. The roadmap lives on
[feedback.loomkeep.app/roadmap](https://feedback.loomkeep.app/roadmap). The
`version` field in `package.json` (root + every `apps/*`/`packages/*`, kept
in lockstep) is the record of where the app stands. Since 1.12.0, each
version is also a GitHub release (`v<version>`), with its Docker images and
Android app. See `CLAUDE.md` → Pull requests for the versioning rule.

Each pull request adds its changes under `[Unreleased]`, which a version bump
turns into that version's section; the history from before this file was
started is not reconstructed.

## [Unreleased]

### Breaking changes

- Unleash is no longer used. Before upgrading, remove
  `docker/docker-compose.unleash.yml` from `COMPOSE_FILE`; then delete the
  `UNLEASH_*` and `PUBLIC_UNLEASH_*` variables and the `flags.` DNS record.
  The `ui-v2` flag has no replacement: the new interface is everyone's. The
  `unleash` database is no longer backed up offsite: drop it when you're done.
- A start with pending migrations now dumps the database first, into the
  backups volume: keep room there. If the dump fails, the API stops before
  migrating; `PRE_MIGRATION_BACKUP=false` starts without it.
- The scheduled jobs no longer ping Healthchecks.io: delete the
  `HEALTHCHECKS_*_URL` variables from `.env` and their checks, and set up email
  or push so admins still hear about failures.
  `HEALTHCHECKS_OFFSITE_BACKUP_URL` and `HEALTHCHECKS_MUSICBRAINZ_IMPORT_URL`
  stay.
- `GET /api/public-stats/summary` and `HOMEPAGE_STATS_API_KEY` are removed:
  a dashboard that read it should use the public API with a personal key.
- A malformed `SMTP_FROM` is now refused instead of repaired, and no email
  leaves: check that yours is `noreply@example.com` or
  `Loomkeep <noreply@example.com>`, without quotes around the whole value.
- `GET /api/media/entries/{id}/episodes`, which the app stopped using, is
  removed: read `GET /api/media/{type}/{sourceId}` instead, which has the same
  seasons and watch counts. The `legacyIncomplete` field of readings and
  playthroughs, which nothing showed, is dropped with its columns.
- The Android app needs Android 8.0: on Android 7, keep the version you have or
  use Loomkeep in the browser.

### Other changes

- Achievements are harder to complete: eleven of them gain a platinum tier
  (2,000 movies, 10,000 hours played…), and Marathon, Night Owl, Early Bird,
  Big Screen and Horror Night now have three tiers. A single achievement no
  longer looks gold when it is easy. Nothing earned is taken back. In the public
  API, those five keys now end in `_bronze`, `_silver` or `_gold`.
- Medals on a profile shine like metal under the pointer, platinum ones like a
  holographic card.
- With a verified email address, you no longer write anonymously in the
  feedback widget: your name and address come with your message.
- Achievement medals are redrawn: an outline per tier, a colour per family, a
  picture of its own for each achievement. On the profile they tilt under the
  pointer again, and your free places offer achievements you already earned.
- Administrators carry a badge on their profile and in chat ("Dev" on
  loomkeep.app).
- In English, the Ghost privacy mode is called by that name everywhere.
- A review card in a conversation that someone other than its author passed on
  now shows only to people who may see that review.
- A new interface, for everyone: the posters give the light and the colour, one
  colour, icon and name per domain, a quieter menu, redrawn pages, settings,
  administration and emails.
- Marking an episode as watched shows at once, without waiting for the server;
  if saving fails, the tick is taken back and a message says why.
- Episodes are written the same way across the app: "S1 E3" where room is
  short, instead of three different forms.
- Framing a profile photo: zoom buttons, and a line that says to drag it.
- On a phone, a film's, a series' or a game's page shows its poster again, beside
  the title: a tapped card flies to it, and it opens the pictures.
- The picture shown when a link to Loomkeep is shared, and the ones offered
  when installing it from the browser, show the new interface.
- Film, series and game genres are in your language on the stats page and on a
  work's page. On a phone, the viewing-hours charts fit the screen, and a tap on
  the map of countries shows its figures.
- The calendar, release alerts and emails, the paused series reminder, the
  statistics, "On this day", the release feed and the Android app's latest
  additions widget name films, shows and episodes in your language when a
  translation exists, as the rest of the app does.
- One logo everywhere, the one the app already wears: browser tab, installed
  app, Android icon, launch screen, notifications and widgets, docs and shared
  links.
- The keyboard's focus ring is no longer cut off on tabs, seasons, the legal
  pages' menu and a list's filters.
- On a phone, the alerts and messages button is larger, stays in sight while
  scrolling, and shows a bubble instead of the bell when a message came in last.
- When a catalog is down, the page of a game, a book, an album or a podcast
  already known to the instance no longer says that it won't open above its own
  content: one line says the catalog is unavailable.
- `DELETE /api/books/reading-goal/{year}` removes a year's reading goal.
- An import tells the titles the catalogue didn't answer for from the ones it
  doesn't have, and offers to analyze again instead of matching them by hand.
- Admin › Users › Invitations says when each invitation was last emailed.
- In the administration, an account's page says how many reviews, comments,
  follows, lists and reports it has before you open them, and names its devices
  ("Chrome on Linux"). The newsletter page no longer filters by date.
- The density setting, and the system's font size in the Android app, now reach
  every text.
- Quick links on the home can also lead to Messages, Notifications, your
  sagas, imports, exports and the main settings; the calendar is offered to
  whoever follows only games.
- The administration keeps itself up to date: Jobs, Statistics, Reports and
  Security no longer need a refresh button. Services has "Test again".
- In Admin › Users, a click anywhere on a row opens the account.
- Emails and notifications no longer say "we": they read right whoever hosts the
  instance.
- A disabled button, chip or tab no longer lights up under the pointer.
- Changing tab on a phone no longer blinks, and a tooltip no longer moves when
  clicked.
- Figures in statistics and administration sit on their own tiles, with a
  chevron on those that open a page. A service only unfolds when it has more to
  say, and the home page's glow no longer spills over the announcement.
- Scanning a book shows a frame to aim the barcode with, and a button to type
  the ISBN instead.
- A work, a list, a person or a studio that can't load says so in the middle of
  its page, with another try and the way back.
- The weekly MusicBrainz catalog import can ping Healthchecks.io
  (`HEALTHCHECKS_MUSICBRAINZ_IMPORT_URL`), to report a failed or missed run.
- In the app, the announcement strip sits above the page only: it no longer
  pushes the navigation down. It is also easier to read, and shorter on a phone.
- Private notes and session notes understand Markdown: headings (`#` to
  `###`), lists, quotes, separators, named links, bold… with a small toolbar,
  shown formatted as you write, and emoji by their code (`:fire`). A long note
  unfolds in place and its boxes (`- [ ]`) tick there.
- A backslash writes a marker as it is, `\*`, in messages, comments and notes.
- Your profile opens its lists at the first one, no longer at the end of the
  strip.
- In messages and comments, `2 * 3 * 4` no longer turns italic, and italics
  are slanted once sent.
- A podcast mentioned with `#` in a message or a comment links to its page,
  instead of showing its raw code. On a phone, a podcast's cover follows into
  its page like the other works'.
- The longest and shortest titles of the statistics no longer write over each
  other.
- The activity feed and its notifications read more clearly: "watched 4 episodes
  of The Bear", "loved that you finished Severance".
- The welcome checklist and its achievement are now called "First steps".
- Opening the starter deck again right after a visit deals new works, not the
  ones just answered.
- Podcasts, in early access: turn them on in Settings › Domains to search
  shows, follow them with a status, a rating and notes, tick the episodes you
  listen to, put them in lists and export them, and bring your subscriptions
  from an OPML file (Pocket Casts, AntennaPod…). A show's bell puts its new
  episodes in your release summary, and a home widget lists the shows with
  episodes waiting. Self-hosting: they need a free Podcast Index key
  (`PODCASTINDEX_API_KEY`, `PODCASTINDEX_API_SECRET`), and stay hidden without
  it; `PODCASTS_DOMAIN_ENABLED=false` turns them off.
- Import from TMDB: your ratings, watchlist and favorites, from its CSV
  exports (Settings › Import).
- An import holding a film and a series with the same TMDB number (Mirror and
  Breaking Bad, both 1396) no longer writes one in place of the other.
- From December 1st to January 1st, Loomkeep dresses up for Christmas: snow on
  the loading screen, the home's posters and the public pages, a Santa hat on
  the logo, a string of lights on the home and candy cane progress bars there.
  Profile pictures get a hat on the 24th and 25th.
- Admin › Communications › Banner has a "Work in progress" preset: a reassuring
  note that brief interruptions may happen while you work on the instance.
- A person's crew jobs (screenplay, production, original music…) are written in
  the app's language instead of English, rare ones aside.
- Opening a list no longer shows its page under the one being left for an
  instant, nor does leaving a search or library with a selection.
- The leaderboard shows everyone's real level: over a month or a year, it was
  worked out from that period's XP alone.
- The search and the pages of people, studios and franchises name their
  browser tab.
- The video library has an "Up to date" status: series seen in full and still
  airing were under none.
- Exports and lists saved as a file download again in a browser: they were
  handed to the Android app's share sheet.
- Marking a film no longer seen, or an album no longer listened to, takes its
  XP back at once instead of overnight.
- The barcode and profile scanners tell a camera you refused from one that
  doesn't work.
- Scanning a profile's QR code works again in browsers without a built-in QR
  reader: the page's security policy blocked the decoder.
- Removing two works from the library in a row, then going back to the first
  within the undo delay, no longer shows it as still tracked, nor deletes it
  after it was added back.
- Scanning the barcode of an HDCD now fills in the CD format.
- The Docker images ship the licenses of the open-source packages they
  carry: `THIRD_PARTY_NOTICES.txt` in the API image, and at
  `/THIRD_PARTY_NOTICES.txt` on the web app, linked from the legal notice.
- An email that fails for a temporary reason (connection, SMTP 4xx) is
  retried twice. A sign-in or email-change code, a resent verification or an
  administrator's reset link that still can't go out now shows an error
  instead of a silent success; administrators get a push, at most hourly.
- The newsletter goes out five at a time over reused connections, shows
  what was sent and what failed in Admin › Newsletter, and stops after ten
  failures in a row.
- A link to a member whose username holds a `?`, a `#` or a `/` now opens
  their profile.
- A long series one episode short of its end (466 of 467) keeps its progress
  bar, instead of passing for finished.
- Artists' photos, which the browser was blocking, show up again. They load
  from Wikimedia (`upload.wikimedia.org`).
- A bulk action on everything a library's filters match runs 100 entries at
  a time, with its progress and a Stop button.
- Stopping the API (a redeploy, `docker compose down`) now waits up to two
  minutes for a running import to finish, instead of cutting it mid-way;
  new imports are refused meanwhile.
- An account can start 10 import analyses a day, and an export over 2
  million CSV cells is refused with a clear message.
- Importing a large TV history writes each series' episodes in one go,
  much faster than one episode at a time.
- "Episode watched" events older than 2 years leave the activity feeds
  (daily, 7:15 a.m.); the watches stay in the library.
- Icons are redrawn as one set: same line weight, same corners. The library is
  now a shelf, board games a playing piece.
- A work's reviews load 20 at a time, with "Load more"; the average, the
  spread and the sorts still count every review you may see.
- Marking an episode or a film from the home now updates your level and streak
  there straight away, instead of at the next visit.
- Books whose Open Library subjects mark them as erotica are now hidden from
  accounts without adult content, like 18+ films and games, and no game or
  book flagged 18+ can be added by them from a search.
- Security: the API refuses a signed-in write coming from another site,
  including a sibling subdomain of the instance.
- The installed app opened without a connection shows its reconnect screen,
  which retries on its own, instead of the browser's error page.
- loomkeep.app shows its maintenance page during a deploy instead of errors.
- Lidarr (premium), next to Radarr and Sonarr: an import list with the
  artists of your pile's albums to listen to, or of a list's albums.
- Music imports from ListenBrainz, by username or with its export ZIP for
  a longer history: the albums listened to in full come as listened, each
  sitting a dated listen; the ones only started come unticked.
- Settings › Import lists, among the sources on their way, TMDB, Serializd,
  Last.fm, RateYourMusic, Discogs, ListenBrainz, Hardcover, Calibre and Libib,
  like the landing page and the docs.
- A work opened from a list, or from a stats card (longest and shortest
  works), now lands on its page instead of a 404.
- On a phone, the search's Music tab scans a CD's, vinyl's or cassette's
  barcode: it opens the album and offers to add it as owned, in its format.
- An album's tracks unfold to show their credits: producers, vocals,
  musicians and engineers, each linked to the artist's page.
- Albums still to come sit in the release calendar, its .ics feed and the
  Android « Sorties » widget, and an album's bell tells you on release day
  in your release summary. Listening to and rating one wait for its release.
- An album page shows its artist's discography: their studio albums in
  order, your status on each and how many you've listened to, with one tap to
  add the next. It replaces the "Same artist" row. The music library gains an
  Artists view: how far you are through each artist, and what comes next.
- An artist's page and discography leave bootlegs out.
- The search finds artists too, in the "People and studios" row: typing a
  band's name opens its page.
- Artists have a page: their albums, EPs, live albums, compilations and
  singles with your status on each, their photo and their Wikipedia
  introduction. An album's artists link to it.
- A work's page shows your friends' average rating beside the catalogue's,
  with how many ratings it rests on, when they left one you may read.
- Music is out of early access, and free: every account can turn it on, and
  its "Early access" badges and banner are gone.
- An album's genres now come from Wikidata, and its MusicBrainz tags are no
  longer shown: both were under a non-commercial licence. Albums Wikidata
  gives no genre lose theirs at their next refresh.
- Music searches and album pages read the local MusicBrainz catalog when the
  instance has one: searches no longer wait on MusicBrainz, and an album page
  asks it only for its track list. Albums added this way have no genres for
  now.
- Self-hosting: an optional weekly import keeps a local copy of the
  MusicBrainz catalog (about 4 GB, left out of backups). Admin › Jobs & tasks
  now lists the server's own cron tasks, this import and the offsite backup,
  with their last run; a stalled import shows on the admin home.
- A member's profile keeps their name and counts on one line: the follow and
  message buttons sit below them. No Follow button on a Figurant's profile.
- A starter card turned over on a computer keeps showing its description under
  the mouse, instead of its cover in a mirror.
- Star your favourite tracks on an album in your library, right on its track
  list. Private, and kept in your data export.
- An album page shows the introduction of its Wikipedia article, in your
  language when there is one, with a link to the article and its licence; the
  artist's other albums keep their place with a skeleton while they load.
- Music stats count every listen: the listening time includes relistens, and
  new charts show your listens per month and per year. Premium adds the most
  relistened albums, the share of relistens, and ranks artists by listens.
- Music is faster: a search or an album page seen in the last day opens at
  once, and an album page no longer waits for its artist's other albums and
  extra artwork, which load just after.
- Albums get the same four statuses as books and games: **Listening** for an
  album you're still discovering, **Dropped** for one that didn't take. The
  Music library now opens on what's left to listen to, and the CSV import
  takes `in_progress` and `dropped` for albums.
- Album covers are square in the Music library, search results, the album
  page's carousel and artwork, quick add and the home widgets, instead of
  being cut to a poster's shape. The library gets a release type filter
  (album, EP, single…), an artist under each title, and sorts by start and
  release date; the music widget shows the albums you're listening to first.
- Albums keep a dated history of listens: mark a first listen, then log each
  relisten (worth half the XP) and remove one with an undo. The album page
  follows the game page: status changes from the action bar's menu, with a
  "Correct status" dialog, and the listens where the status switch was. Your
  data export lists the relistens, and the public API's history shows them as
  later listens.
- On an album, game or book page, the "…" menu now has a single "Correct
  status" entry opening the dialog with every other status. An album's first
  listen can be deleted too: its oldest relisten takes its place.
- Music search lists albums and EPs first and keeps singles behind a "Show
  singles" button; a result that isn't an album wears its type (EP, Single…).
- A dated album listen or relisten now counts as a day of activity for your
  streak, and albums count toward "Worth the wait", "Full circle" and the
  January 1st finish. New achievement: **On repeat**, the same album listened
  to 3 times.
- The starter deck gets a Music tab: the albums most listened to on
  ListenBrainz, to answer listened, to listen or not listened, with the track
  list on the back of each card.
- In a library filtered on loans, "Select all" acts on the works shown only,
  no longer on the whole library; a saved view and its widget keep that
  filter too.
- Sign-up works again on a self-hosted instance with no terms or privacy
  policy.
- A comment tagged as a spoiler no longer shows its text in the bell or a
  push.
- Forms that could be refused without a word (email, username, review,
  list…) now say so.
- Unsubscribing from the newsletter is no longer replayed when coming back
  to the tab.
- Marking several films as watched skips those not out yet instead of
  stopping halfway. In a CSV import, a game or an album still to come goes on
  the pile, without dates or rating.
- Citing a work in a message right after searching for it no longer fails.
- A profile's lists show whatever the case of its address, and a member or a
  friend is found the same way.
- The sidebar names the domains in your language from the first screen: they
  could show in the browser's.
- On a phone, the sheet a long press opens on a comment works: editing,
  replying, reacting and the rest did nothing.
- Restoring a backup asks for a word in your own language, no longer the
  French one.
- A hidden profile's pseudonym reads "Figurant #123456" in every language;
  the avatar drawn from it changes with it.
- The statistics and the account export show a series under the status the
  library gives it: finished or in progress, it counted as "to watch". An
  import no longer marks as dropped a series you finished.
- A finished game added by a CSV or Steam import, or by the first picks,
  counts among your finished games, and in your year when the import dates
  it. Games already imported stay as they are.
- A book imported with several readings dates the last one only: each of them
  counted in that year's reading goal.
- Ticking an episode, adding a title from a search or a message, or finishing
  an import refreshes the home page, the statistics and the lists at once.
- The reading goal follows a book you just finished.
- The table of games and books says which ones are on hold, as the cards do.
- The "saved view" widget applies the view's platforms, "free to read" and "on
  my services" filters.
- West of Greenwich, the statistics no longer name each month and day as the
  one before.
- During an account's scheduled deletion, the button that cancels it no longer
  hides under the notification bell.
- "What you already know" says when a catalog is down and offers to retry,
  instead of loading forever.
- In a phone's browser, scanning a book's or a disc's barcode, or a profile's
  code, opens the camera again instead of failing at once.
- The Android app's lock screen can be read in the dark theme when the phone
  itself is in light mode.
- Titles are drawn slightly narrower, with the font's display cut.

## 1.17.0 — Library import, social discovery and a self-hosting of its own

### Breaking changes

- Self-hosting: your instance no longer serves loomkeep.app's legal pages or
  asks to accept its terms. Set your own addresses in Admin › Instance
  settings (or `TERMS_URL`, `PRIVACY_URL`).
- Self-hosting: inactive accounts are no longer deleted by default. If you
  relied on it, turn **Delete inactive accounts** on in Admin › Instance
  settings.
- Self-hosting: the “How did you hear” question is now loomkeep.app's only.
  Remove `ASK_ACQUISITION_SOURCE` from your `.env`: it is no longer read.
- Self-hosting: the news banner is no longer driven by the `NEWS_BANNER`
  Unleash flag, which is no longer read. Write it again in Admin ›
  Communications › Banner and archive the flag.
- Self-hosting: a new instance starts closed to sign-ups, apart from its first
  account (the one with `ADMIN_EMAIL`, when set). To let anyone register, turn
  on **Open registration** in Admin › Instance settings. An instance that
  already exists keeps its setting.

### Added

- Import: bring films, series, anime, games, books and albums from one
  spreadsheet in Loomkeep's own CSV format (statuses, ratings, dates, notes,
  reviews, lists). Settings › Import › CSV hands out the template.
- Library: starter deck to fill it in a few swipes, ten well-known titles at a
  time, with a bronze, silver, gold then platinum frame earned every few
  batches and optional sounds. Offered after the domains at sign-up, from the
  home page and from an empty library.
- Social: find members from a new Members tab in the search, with friends of
  friends suggested (also in the feed). Settings › Privacy can opt you out,
  except for your friends. The QR scanner moved there.
- Social: react to a friend's activity in the feed, the home widget or their
  profile; reactions to yours are notified, grouped per activity.
- Messages: quote a message to answer it (swipe on a phone), and double tap
  one to heart it.
- Work pages show the last three comments of their discussion, blurred until
  the work is finished.
- Privacy: “What Loomkeep knows about me” in Settings › Export (who sees what,
  what admins see, retention, what is left after deletion), and a preview of
  your profile as a stranger or a friend from Settings › Privacy.
- Search: people, studios and game franchises matching the query show above
  the results; start with @ to search people only. The Studio, Franchise and
  Author filters are gone, their pages list everything.
- Search: before typing, shelves show what's new and popular on your streaming
  services, what's in cinemas and what's trending.
- Games: franchise pages; a pick of which franchise a game's “In the
  franchise” row shows; company pages for developers and publishers (country,
  founding year, parent company, games with your status).
- Games: expansions, DLCs and packs listed on the game's page (tick owned and
  finished), links to other versions (original, remake, remaster). Searching
  an add-on, edition or port finds its game; a compilation lists its games; a
  Steam import brings a port or edition in as its game.
- Library and pile: an “On my services” filter keeps titles included in your
  streaming services, in your country.
- Premium: Settings › My services reviews your subscriptions: what each brings
  to your pile, the hours watched and, with its monthly price, the cost of an
  hour.
- Undo: removing a title, a rewatch, watched episodes, a list or one of its
  titles, a review, a comment, a message, a follower or a saved view no longer
  asks first; an “Undo” toast gives it back for a few seconds. Admins get it
  after a moderation decision, a backup deletion, a broadcast or a revoked
  invitation.
- Self-hosting and loomkeep.app: announce a maintenance or incident from
  Admin › Communications › Banner (preview, display window, link) instead of
  an Unleash flag.
- Self-hosting: name your instance, set its welcome message and contact
  address, send visitors straight to sign-in, and hand over a password reset
  link when e-mail isn't set up.
- Self-hosting: administrators are offered, once and about three days in, an
  optional “Thanks for hosting Loomkeep” survey. Nothing is sent until they
  click Send (see Telemetry in the docs).

### Changed

- Performance: the app opens a little faster, and picture-heavy pages load and
  scroll more smoothly.
- Self-hosting: what only serves loomkeep.app is gone from your instance: the
  newsletter and its status page, per-account premium, retention statistics,
  the account-deletion question and the landing page's comparator and
  questions. Members get a link to write to you (`MAIL_SUPPORT_ADDRESS`),
  donation links are kept to administrators, and Admin › Services folds away
  the optional services you haven't set up.
- Work pages: the discussion button no longer repeats next to the reviews'
  “Add”/“Edit” button, and the discussion section shows a placeholder while
  loading.
- Reviews: “Edit” is on the review's card once written; “Delete” is a red
  button and earlier versions unfold as a list under a dashed “N versions”
  button.

### Fixed

- Your own public profile page no longer shows private lists and friends-only
  sections while claiming to be what others see.
- West of Greenwich, the calendar no longer shows an episode the day before it
  airs: season and episode air dates are now plain calendar days.
- The Omnivore, genre and decade achievements unlock as soon as you add the
  title that meets them, and an import unlocks what it earns right away.
- An imported rating or review no longer posts to your friends' feed.
- A browser whose session expired stops receiving that account's push
  notifications.
- Deleting an account also erases the notifications other members got about it
  after a username change, and the earlier versions of its reviews.
- An episode or season withdrawn by TMDB is removed on the next refresh when
  nobody watched, reviewed or commented on it, so a series no longer stays
  below 100 %.
- The admin confirmation fields (user deletion, backup) are labelled for
  screen readers.

### Security

- After five wrong passwords on an account within 15 minutes, each new try
  waits longer (1 s, 2 s, 4 s… up to 15 minutes), whatever the address.

## 1.16.0 — Anime on TMDB, loans and a safer self-hosting

### Breaking changes

- **Self-hosting: JWT secrets need 32 characters and two different values.**
  An instance in production (or served over https) refuses to start
  otherwise. Generate each with `openssl rand -hex 32`; changing them signs
  everyone out once.
- **Self-hosting: email on any port but 465 now requires STARTTLS.** If your
  relay sits on the same host or private network and sends in clear, set
  `SMTP_REQUIRE_TLS=false`.
- **Self-hosting: the Authelia, Portainer and Homepage overrides are gone.**
  Drop `docker-compose.authelia.yml`, `docker-compose.portainer.yml` and
  `docker-compose.homepage.yml` from `COMPOSE_FILE` before updating (keep your
  own copy to go on running them).
  Grafana's single sign-on is now off unless `GRAFANA_OIDC_ENABLED=true`,
  with your provider's URLs in the `GRAFANA_OIDC_*` variables.
- **Self-hosting: each container now has a memory ceiling** (API 1 GB, web
  512 MB, PostgreSQL 1 GB). On a large instance, raise them with
  `API_MEM_LIMIT`, `WEB_MEM_LIMIT` and `DB_MEM_LIMIT` in `.env`.
- **Self-hosting: set `API_CONTACT`.** Without it, Open Library is now called
  at one request per second instead of three (its own rule for anonymous
  callers), which slows book searches and imports, and the API warns at
  startup.
- **Self-hosting: the update deletes reviews, list items, comments and
  activity whose work (or list) no longer exists.** They showed nowhere; the
  database now refuses them. The migration logs how many it removed.
- **Anime come from TMDB now, not AniList.** The update deletes the anime
  still on AniList, with their library entries: there is no migration to run
  on a self-hosted instance. The public API no longer returns `ANILIST`
  works.

### Added

- Admins: write to any account from its profile or admin page, find anyone
  in « New message », and open any profile, private ones included. The other
  person can answer, and blocks and visibility settings don't stand in the way.
- Search: hold a result (or press X on it) to select several, then add them
  all to your library or to a list in one go.
- Profiles: an « In figures » section with this year's films, episodes,
  games, books and albums, or the same since the start. Each domain follows
  its library's visibility.
- An accessibility statement, linked from the footer: what is tested, what
  isn't yet, and where to report a barrier, with a form that emails the
  instance's support mailbox (`MAIL_SUPPORT_ADDRESS`) when it has one.
- Stats (premium): a world map of where the films and series you watched
  come from, next to the full ranking by titles or watch time.
- A « Tour du monde » achievement: films and series from 5, 15 and 30
  countries finished.
- Messages: invite friends with your own link. Whoever signs up with it and
  you follow each other. Offered only while registration is open.
- Radarr and Sonarr (premium): import lists fed by your pile, from
  Settings › Integrations, or by any of your lists, from its menu.
- Music is now flagged **Early access**: a badge in the navigation, settings and
  onboarding, and a dismissible note on the Music page saying it can be slow and
  incomplete. The landing page and its comparison say so too.
- Admin: a premium grant can end at a date you set, after which the account
  is back on the free plan.
- Brand logos for the services Loomkeep talks to: import sources, export
  cards, score chips, Data sources and the docs tables, with the official
  TMDB logo. IMDb, Rotten Tomatoes and YouTube Music, whose owners require
  permission, keep to a plain label.
- Series pages: a « Ratings » view in Episodes colours every episode by its
  rating, season by season, with a dot on the ones you rated.
- Season finales are flagged in the calendar, the release email and the
  push digest.
- Game pages list where to buy or play: Steam, GOG, Epic Games, itch.io,
  PlayStation, Xbox, Nintendo eShop, App Store and Google Play.
- Album pages list where to listen: Spotify, Apple Music, Deezer, YouTube
  Music, Tidal, Qobuz, Bandcamp and Amazon. Pick yours in Settings ›
  Streaming to see them first.
- Ratings go in half points, from 0 to 10. Half stars imported from
  Letterboxd, Goodreads or StoryGraph now show as they are (7.5) instead of
  rounded.
- Home: a « My year » widget counts this year's films, episodes, games
  finished, books read and albums listened to, for the domains you keep on.
- Game pages say whether a game exists in your language (text and voices,
  text only, or not at all); a tap lists every language with its interface,
  subtitles and voices.
- Loans: lend a physical copy, or add who you borrowed a work from and since
  when, then mark it given back in one tap (with an undo). Libraries gain
  « Lent out » and « To give back » filters.
  Private: nobody is told.
- Admin › Services lists, before an upgrade, what each release since yours
  asks self-hosters to do (renamed variables, long migrations…), as a
  checklist.
- Release notes end with the API and web images pinned by digest, for
  self-hosters who want the exact signed image rather than a tag.
- Albums you track are refreshed from MusicBrainz in the background, like
  films, games and books: corrections to titles, covers and track lists now
  reach them.

### Changed

- An anime page no longer shows AniList's broadcast season, format, studios,
  tags, links or related works, nor a calendar time or a streaming link per
  episode; Messages' /where now works for anime.
- Anime come from TMDB: one entry per show instead of one per season, in
  your language, with no more rate-limit failures. Sagas are for films only.
- The AniList import is off until it can read AniList's data export; the
  MyAnimeList import matches titles on TMDB.
- A list holds up to 2000 items. An imported list keeps its first 2000 films,
  and the import report says how many were left out.
- The film sagas view opens at once in your language's saved titles; new
  translations arrive on the next visit instead of holding the page.
- Self-hosting: the docs explain how to restore a backup from the command
  line, for when the app itself won't start.
- Imports are free and unlimited: no more "one import per domain" on the
  free plan, so a second source or a fresh re-import is never refused.
- Scheduled jobs take a lock in the database: a job runs once at a time, even
  if you run a second API container, and Admin › Jobs says so when you start
  one that is already running. The self-hosting docs now state that an
  instance runs a single API container.
- Landing page: the title, description and opening line now say what Loomkeep
  is (a free, open-source, self-hostable media tracker), in English, French
  and Italian, and the sitemap dates each page; the docs get a `robots.txt`
  pointing to it.
- Calendar and activity feed subscriptions show every link in full, each
  with its own copy button, and « Regenerate » now sits at the bottom.
- The stats rankings unfold and fold smoothly on « See all ».

### Fixed

- Admin › Cache: a purge keeps a work that sits in a list or that someone
  watched an episode of, and no longer fails when a review arrives mid-purge.
  Deleting a tracked work straight from the database now fails instead of
  wiping members' libraries.
- A book or game marked finished with a past date counts for that date's
  year (reading goal included), not the day it was logged.
- A page typed by hand on a book you're reading is kept when you log your
  next session, and can't go past the edition's last page.
- Admin › Backup: a restore now runs in one go (a broken file leaves the
  database as it was) after saving the current database, which stays listed
  until the next restore; a file cut short is refused, and large backups
  download and restore without running out of memory. Restoring from the
  admin now needs `BACKUP_ENCRYPTION_PUBLIC_KEY`, like the nightly backups.
- The reply and mark-read buttons of a message notification work once, not
  again after you've read the conversation.
- The data export now includes the discussions you follow, where you were
  mentioned, your message reactions and poll votes, reports about your
  content (never who sent them) and your past loans.
- Self-hosting: the docs explain how to recover from a migration that failed
  during an upgrade.
- Feeds and profiles no longer keep the activity of a deleted list.
- Messages: a shared work later removed from the instance keeps its card,
  marked as no longer available, instead of linking to an empty page.
- Home: a quick link with an invalid web address now says so, instead of a
  generic error.
- Marking a whole season or series watched now unlocks episode achievements
  right away, as a single episode does, instead of at the nightly check.
- A book finished from a reading session now earns what marking it read
  does: XP sized by its length instead of a flat amount, and the series and
  reading goal rewards it completes.
- After an action made of several steps fails half-way (creating a list and
  adding to it, saving from a shared link), the screen now shows what was
  saved instead of the old state, and trying again creates no duplicate.
- Turning the app lock on or off no longer fails silently when the phone
  refuses.
- A failed manual search in the import review shows an error instead of « no
  results », and a slow answer can no longer replace a later search.
- Admin: a push broadcast to every account no longer slows the whole instance
  or stops at the first account that fails.
- One failing account no longer stops the nightly achievement sweep or the
  inactivity warnings for every account after it.
- Reordering a list while someone else adds or removes an item now asks you
  to refresh, instead of failing or leaving two items on the same rank. Long
  lists reorder without timing out.
- A domain you turned off, or one an admin closed, can no longer be written
  to through the API: adding, editing, sessions and detail pages included,
  and reviews or list items of its works.
- Re-importing over your library keeps the dates, ratings, progress and notes
  you set in Loomkeep and only fills in what was missing; a book only moves
  forward, never back to the export's status.
- An import analysis stays ready to confirm for 15 minutes; after that, the
  app asks you to analyze the file again.
- An import keeps going when one title can't be written, and the report
  counts it as failed.
- Import reviews, reports and history read in your own language: the
  server no longer sends French or English labels.
- A request that never gets an answer gives up after 30 seconds (5 minutes
  for an upload or an export) with a clear message, instead of spinning.
- An album MusicBrainz couldn't fully load is fetched again on the next
  visit, and keeps the tracks it already had.
- A book finished on New Year's Eve evening counts toward the reading goal
  of the year it already is where you live.
- A Steam import writes the status it proposed for a recently played game,
  and refuses a profile entry that is neither an id, a name nor its URL.
- Saving a review twice at once, or reporting the same thing twice at once,
  no longer duplicates it.
- Voting on or reporting a review you can't see is refused as not found.
- A free account can no longer go past its saved views quota by creating
  several at once.
- The newsletter records when you unsubscribe, and the data export includes
  it.
- Usernames are saved in lowercase, so two accounts can no longer differ
  only by case and signing in with a passkey ignores case too.
- Release dates no longer show as the day before in the Americas: album
  pages and saga timelines read them as calendar days.
- Search keeps loading results when a whole page was hidden as 18+.
- An IMDb episode link opens its series.
- Finishing a book earns XP by its catalogued length, whatever page count
  the edition was given.
- Asking twice at once to delete your account no longer breaks the first
  cancel link emailed.
- An account without 18+ content can no longer add an 18+ title to its
  library.
- An account keeps push notifications on its 20 latest devices.
- Downloading all your data now asks you to confirm it's you, and that
  confirmation no longer uses up the hourly download.
- Books imported as read without a date no longer count as finished on the
  import day in your stats and reading goal.
- An invitation whose email failed to send is no longer shown as sent.
- An editor removed from a list and invited again gets notified again.
- A review reaching 10 upvotes notifies its author even when two votes land
  at once.
- Starting an import with a wrong file keeps the analysis you had reviewed.
- A work's year no longer shows the year before for a 1 January release.
- Changing your password or two-step verification now signs your other
  devices out at once, instead of up to 15 minutes later.
- Reopening the authenticator app setup while it is already on no longer
  breaks the codes of your current app.
- Works added to a shared list at the same moment keep their own place in
  it.
- Adding or removing a work from its page now shows in your library right
  away.
- Self-hosting: `/api/health` no longer fails, and no longer rolls a deploy
  back, when the API uses a lot of memory; `/api/health/live` answers as
  long as the process runs.
- Calendar: episodes airing the same day now always appear in order (7, 8, 9…)
  instead of sometimes being reversed.
- Admin › Backup: a backup larger than 2 GB is now recorded instead of
  failing.
- Imported ratings off the half-point scale (e.g. a 7.3) are rounded to the
  nearest half point.
- Deleting a game session no longer takes your total play time below zero
  when you had lowered it by hand.
- An episode tapped twice, or sent again after a lost connection, is logged
  once, not as a rewatch with its experience points counted twice.
- Editing down or deleting the reading session that finished a book reopens
  the reading instead of leaving the book read.
- Two episodes ticked at the same moment no longer leave a finished series
  one episode short and still "watching".
- A notification's button acts once: pressing it again, or after reading the
  notification, does nothing. "Plan" no longer moves a work you have tracked
  since back to "planned".
- Changing two things on an entry within a second (its status, then its
  rating) saves both instead of dropping the second.

## 1.15.0 — Admin overhaul, premieres calendar and instance hardening

### Breaking changes

- **Self-hosting: your instance now tells loomkeep.app it exists.** The
  daily update check asks loomkeep.app for the latest version and sends a
  random instance id and the version, nothing else, so self-hosted instances
  can be counted. To opt out, set `TELEMETRY_ENABLED=false` or turn off
  Admin › Instance settings › Count this instance. Details:
  [Telemetry](https://docs.loomkeep.app/self-hosting/telemetry/).
- **Self-hosting: `ADMIN_EMAIL` now waits for a verified address.** When
  email is set up, that account becomes admin once its address is verified
  (the link in the welcome email). Without SMTP, nothing changes.
- **Self-hosting: on/off variables also read `1`/`0`, `yes`/`no`,
  `on`/`off`.** `REGISTRATION_ENABLED=0` now closes registration and
  `SOCIAL_ENABLED=1` turns social on, where they used to do the opposite.
  A value Loomkeep can't read is ignored, with a warning in the logs.
- **Self-hosting: the `MAINTENANCE_<DOMAIN>` Unleash flags no longer do
  anything.** To take a domain out, turn it off in Admin › Instance settings
  › Domains, or set `MEDIA_DOMAIN_ENABLED`, `GAMES_DOMAIN_ENABLED`,
  `BOOKS_DOMAIN_ENABLED` or `MUSIC_DOMAIN_ENABLED` to `false`. Catalogue keys
  are optional: without `TMDB_API_TOKEN`, films and series are off; without
  the Twitch keys, games are.

### Added

- Administrators get an alert (email, push optional) when someone's import
  fails, with a link to the failed imports in Admin › Imports.
- An optional "How did you hear about Loomkeep?" at the end of the welcome
  tour, with the answers in Admin › Stats. Off by default: turn it on in
  Admin › Instance settings or with `ASK_ACQUISITION_SOURCE=true`.
- Admin › Instance settings › Domains: turn a domain off for the whole
  instance, with the number of accounts that use it. It disappears from the
  app for everyone, and the libraries come back when it's turned on again.
- Admin › Users: each account opens on its own page, with its journey,
  sign-in security, devices, API keys, preferences, imports and moderation
  history. The table adds library size, domains and second factor columns,
  sorting, and filters for suspended, inactive and not onboarded accounts.
- Admin dashboard: the Users tile shows how many accounts are online right
  now, refreshed live.
- Calendar › Premieres: the series starting over the next eight weeks on the
  main streamers and channels, week by week, with this week's headliner and a
  "My services" filter.
- Premium: subscribe to the series premieres from "Add to my calendar", with
  the same personal link as the release calendar.
- Book library › Filters: "Free to read online" keeps the books an edition
  of which anyone can read for free on the Internet Archive.
- Ownership › Physical now asks for the format: DVD, Blu-ray, 4K or VHS for
  films and series, boxed, loose, sealed or collector's edition for games,
  pocket, paperback, hardcover or box set for books, vinyl, CD or cassette
  for albums.
- Self-hosting: the Docker images carry a signed provenance and an SBOM, so
  you can check where an image comes from and what it contains. See
  "Checking an image" in the upgrade docs.

### Changed

- Book, game and album pages open at once for a title someone on the
  instance already tracks, from what Loomkeep keeps of it, then fill in the
  rest (editions, ratings, similar titles…) as the catalogue answers.

### Fixed

- Rewatching a series finished with "season watched" no longer counts
  every episode as already seen again.
- The monthly "paused" reminder and the stale-series list now include
  series followed by ticking episodes, not only imported ones.
- Signing out turns off push on that device, so a shared browser stops
  showing the previous account's notifications.
- An import with "overwrite" that fails part-way no longer leaves the
  library missing every title it hadn't rewritten yet.
- An import cut short by a server restart now appears in the history as
  failed, and its progress screen says the server restarted.
- Book and Steam imports list the titles the catalogue no longer has, and
  a catalogue outage fails the import instead of using up the free one.
- Self-hosting: the offsite backup no longer stops at the first missing
  add-on database or at an unquoted `SMTP_FROM` in `.env`; it uploads what
  it could, checks the upload and pings the health check's `/fail` on error.
- A series with many seasons no longer fails to add when one season can't
  be read from TMDB.
- Importing a Goodreads, StoryGraph or Babelio CSV saved with Excel no longer
  comes out empty.
- An inactive account now gets at least 30 days between the reminder email
  and its deletion, even when it was already past the 36 months.
- A saga sequel announcement is no longer emailed again every hour after a
  failed scan.
- Admin: downloading or deleting a backup, changing someone's role, deleting
  an account and saving the instance settings now ask you to confirm your
  identity first, as restoring a backup already did.
- Opening Loomkeep on a new device no longer shows statuses, menus and
  settings labels in the browser's language next to the rest of the app in
  your account's.
- Admin dashboard: the Users tile counted only today's signups under
  "this week"; it now shows the last 7 days.
- Admin › Users: the "Active session" filter listed accounts that hadn't
  opened the app in weeks; it now only keeps sessions used in the last 24 hours.

## 1.14.0 — Person, author and studio pages, rewatching, and a reworked phone app

### Breaking changes

- **Self-hosting over HTTPS without the HTTPS override: set
  `MFA_ENCRYPTION_KEY` before upgrading.** Once `WEB_ORIGIN` starts with
  `https://`, the API hardens itself even with `NODE_ENV` unset: it refuses
  to start without `MFA_ENCRYPTION_KEY`, marks session cookies `Secure`, and
  admin accounts need a second factor (authenticator app, emailed code or
  security key) to open the admin panel. A plain-http `WEB_ORIGIN` (an
  instance on your home network) is unaffected.

### Added

- Person pages: open a film's director, a series' creator or a cast member
  to see everything they've made, role by role, with your status on each
  title. Appearances on talk shows and in documentaries are listed apart. On
  a computer, resting the pointer on their name gives a quick look first.
- Author pages: open a book's author to see their books, series first, the
  best known on top, with your reading status on each.
- Studio and network pages: open a film's production company or a series'
  network (A24, HBO…) to browse its catalogue, best known first, with your
  status on each title.
- Rewatching: mark an episode of a show you've finished as seen again and
  Loomkeep asks whether you're rewatching it. If so, the show goes back to
  in progress and into To watch with its ticks cleared (rewatch counts
  stay), picking up after the episode you've just seen, until every episode
  is seen again. A movie you've seen can go back to To watch from its "…"
  menu.
- Messages on a phone: press and hold a conversation, or a work's
  discussion, to mark it read, mute it, pin it, open the profile or the
  title, or remove it from your list (it comes back with the next message,
  history included).
- Admin › Users: the account panel shows the reason given when a deletion
  is scheduled, and each library tile (movies, series, anime, games, books,
  albums) opens the list of works behind its counter.
- Admin › Jobs now lists the security log, invitations and notifications
  clean-ups, with a run button and an optional Healthchecks.io variable each
  (`HEALTHCHECKS_SECURITY_PURGE_URL`, `HEALTHCHECKS_INVITATIONS_PURGE_URL`,
  `HEALTHCHECKS_NOTIFICATIONS_PURGE_URL`).
- Self-hosting behind Cloudflare's proxy: a `docker-compose.cloudflare.yml`
  override makes the API see visitors' real addresses, so they no longer
  share Cloudflare's sign-in and request limits. See "Behind Cloudflare" in
  the docs.

### Changed

- Phone navigation: a central Library tab fans out your domains, Alerts and
  Messages move to a movable edge tab, and the menu opens by pulling the
  bar up. The Profile tab shows your avatar.
- Phone home: its own page, apart from the desktop grid — a poster shelf per
  domain, then the week's releases, with your level and streak up top. Its
  editor is a list: drag to reorder, add any widget, choose posters or rows.
  A new account's home opens on one screen: find a title or import your
  history.
- Phone layout: pages open on a compact title bar (no back arrow on a tab's
  own page), sections become filled blocks with their title above, and
  subtitles that only repeated the page are gone. Empty screens show an
  amber line drawing, one sentence and what to do next; small text no
  longer drops below 11px.
- Libraries: status pills on one sticky bar, everything else (favorites,
  sort, saved views, display) in a single Filters panel with active filters
  removable from the bar. Posters are borderless, three per row on a phone;
  a long press opens favorite, status and review.
- Video, game and book libraries show only what's still ahead (in progress,
  to watch, paused, ghost…) until a status is picked: finished and dropped
  titles appear once their own pill is selected, and their pills come last,
  past a divider. Music still shows everything.
- Video library: sorted by recent activity, a title not watched yet now sits
  where it was added among the series you're watching, instead of after all
  of them.
- Sagas view: the search sits beside the Works/Sagas switch as in the works
  view, and type and sort move into the Filters panel.
- Game, book and album pages take the video page's layout: full-width image
  header, the same sticky action bar (with the discussion), then the
  tracking, with the details in a side column on desktop. Sessions show as
  one progress line with the session button and timer; the week, totals and
  history open in "My sessions".
- Title pages: the tagline and ratings stay readable on a bright backdrop,
  and the trailer button moves to the top corner.
- Video page: a seen movie shows how many times you've watched it; a
  finished title no longer offers "Drop", and a dropped title never started
  offers "Put back in To watch" instead of "Resume".
- Reading sessions: the reading time is optional. Leave the duration empty
  to log only the pages you read, when adding or editing a session.
- Profile: counters on one line (comments dropped), labelled Edit and Share
  buttons, and "Member since" moved to the bottom of the page.
- Settings › Visibility: who sees each domain's library and activity is one
  table, with an "All domains" row that sets a whole column at once.
- First-run welcome: full screen on phone and desktop, swipeable steps, a new
  optional profile step (photo, username, visibility), streaming services
  and notifications that ask the device's permission, and a membership card
  that flies into your avatar as the home lands. Settings › Help can replay
  it. Albums join the intro, and release alerts are described as the digest
  they are. An empty library also offers to import your history.
- After sign-up, "Check your email" sits on the poster wall with a sealed
  envelope, opens your webmail (Gmail, Outlook…) in one tap, and turns to
  "Address confirmed" by itself once the link is opened, on any device.
- Android app: 18+ films, anime and games show no poster, cover, backdrop
  or trailer, as Google Play requires. The website is unchanged.
- Android app: a larger system font now grows the text without swelling
  bars and spacing; tab labels stop at 130% and page titles wrap instead of
  being cut.
- Android app lock: a redrawn lock screen, touch the fingerprint to unlock,
  and its setting now sits above "Go further" in Settings › Security.
- Landing page: a clearer promise under the title, "free · no ads · full
  export" next to the main button, shorter, plainer section texts, and a
  questions section answering what people ask before signing up.
- Wording: the footer no longer promises an instant account deletion (it is
  final after 14 days), settings drop "instance" and environment-variable
  jargon, and push notifications and the welcome email read more plainly.
- Docs: a home that leads with the hosted service, and Guide › Your data
  explains how to have an account deleted when you can't sign in anymore.
- Self-hosting: the nightly achievements sweep now covers accounts active
  in the last two days, and every account on Sundays.
- Self-hosting: the games and books catalogue refreshes ask much less of
  IGDB and Open Library, and an ended or canceled series is refreshed once a
  week instead of every day.
- GitHub releases are named `X.Y.Z`; the CHANGELOG heading's subtitle opens
  the notes.

### Fixed

- The open notifications panel no longer refreshes itself non-stop.
- The home's "To watch" strip no longer scrolls a few pixels vertically.
- A slow IGDB answer no longer fails the whole games catalogue refresh.
- The catalogue refresh no longer stalls behind titles a provider stopped
  serving, and a refresh where every title failed shows as failed in
  Admin › Jobs instead of "Nothing to refresh".
- When TMDB, IGDB, Open Library or MusicBrainz is down, you can still add
  or rate a title someone already tracks: Loomkeep uses its saved copy.
- A review or list set to public on a private profile is visible to friends
  again, as a friends-only one is; strangers still don't see it.
- Passkeys created or used in the Android app are no longer rejected with
  "Security key verification failed" (the API now reads `ANDROID_APP_LINKS`
  too).
- Selecting episodes by dragging scrolls at full speed near the list's edges,
  without a jump when the finger lifts.
- Email confirmation and account-deletion cancel links no longer turn to
  "invalid link" after they worked.
- Empty video, game and music libraries name what to add in your language
  instead of always in French.
- Unticking an episode, or removing a show, no longer takes the "season
  completed" XP away from everyone else who finished that season.
- A dropped connection, a busy server or an update in progress no longer
  signs you out: only an expired or revoked session does.
- The release calendar shows the next six months of episodes, instead of
  stopping after 60 when you follow daily shows, and starts at midnight in
  your time zone rather than the server's.
- Marking a selection of long series as completed at once no longer times
  out: each series is now marked in one pass.

### Security

- Calendar, release and activity feed tokens no longer appear in the API's
  and Caddy's access logs.
- A session caught reusing a stolen refresh token is cut off at once,
  including its live connection, instead of up to 15 minutes later.
- A failed import no longer sends the server's internal error text to the
  browser; it stays in the logs and the import history.
- After three runs of wrong two-factor codes within an hour, an account
  refuses codes for 15 minutes (security keys still work), so a password
  thief can no longer guess them through endless new sign-ins.

## 1.13.0 — Home-screen widgets, actionable notifications, and a phone-first app

### Breaking changes

- **Self-hosting: drop your reverse proxy's `Content-Security-Policy`.** The
  web app now enforces its own (nonces, no `'unsafe-inline'` scripts); a
  proxy's header stacks with it. Integration origins are read from the env
  already set (`PUBLIC_API_URL`, `PUBLIC_UMAMI_SCRIPT_URL`, …).
- **Mobile bottom bars reset to the defaults**: the `mobileNavShortcuts`
  column is dropped, shortcuts now live in each device's `localStorage`.
- `POST /api/security/csp-report` is removed.

### Added

- **Home-screen widgets** (Android, Glance): To watch (✓ marks the next
  episode), Releases, Chrono (drives the session timer), Streak and level,
  Search; posters or ticket list, 2 × 2 to 5 × 5. Fed by
  `/api/home-screen-widgets` with a session-bound token.
- **Actionable notifications** (Android): reply, mark read, accept a follow,
  follow back, add a sequel, from the notification
  (`POST /api/notifications/actions`, per-device signed tokens).
- **App lock** (Android 10+, `BiometricPrompt`) in Settings › Security.
- **Self-hosted instances open in the app** through `loomkeep://open`, after
  confirming the instance switch.
- **Episodes rework**: seasons as swipeable tabs (100 episodes per tab),
  one-tap marking, multi-selection for bulk mark/rewatch/unmark with a 5 s
  undo. New `POST /library/episodes/watches/batch` and `/undo`.
- **Card-less sign-in, sign-up and two-step pages**, with a poster wall on
  wide screens fed by the public `GET /api/showcase` (trending covers,
  computed daily). Two-step codes get one box per digit and submit on
  completion.
- Recent searches (six, stored on the device), a "System" theme, back
  buttons on phone pages, haptic feedback on marking and unlocks.
- Passkeys in the Android app (WebView WebAuthn + Credential Manager
  `assetlinks.json` grant), and a one-time passkey offer after a password
  re-confirmation.
- Admin › Communications › Push sends any alert as a sample.

### Changed

- **Phone-first web**: menus and filters as bottom sheets, swipe between
  tabs, pull to refresh, compact header bar, tab positions kept, larger touch
  areas, pressed states, page transitions.
- Bottom bar: up to six shortcuts, Messages and Alerts included.
- Work pages lead with progress, synopsis and episodes; streaming services
  show as a row of logos. The calendar lists only days with releases, one row
  per release.
- Android shell: continuous launch screen, branded offline page, native
  pickers in Séance colours, grouped notifications with avatars and posters,
  portrait on phones, haptics through Android's own feedback (needs the
  1.13.0 APK).
- Statistics: a single locked block for free accounts instead of one per
  section.
- web-audit runs Pa11y, Lighthouse and ZAP over every page; every component
  test ends with an axe pass.

### Fixed

- Desktop home: no more empty scroll under a long activity feed.
- Phone menu keeps Home, Search, Messages and Alerts reachable when they're
  out of the bottom bar.
- Android: no gap or black band above the keyboard, back button in Messages
  and side panels, context-appropriate keyboard Enter actions.
- Long works no longer widen the page past the bottom bar (carousel dots).
- Newsletter unsubscribe page no longer reports a server error on success.
- Screen-reader fixes found by axe and Pa11y (names, table headers, skip
  link, relative dates), and better contrast in the mobile navigation.
- Releases get their APK again: created as drafts, published once the APK is
  attached (1.12.0 has none).

### Security

- Content-Security-Policy enforced (see Breaking changes); `img-src` narrowed
  to the catalogs' hosts and the instance's API.
- `glob` 14.0.2 in the images (CVE-2026-118773, CVE-2026-118764).

## 1.12.0 — The Android app, imports from every tracker, and commands in Messages

### Before upgrading a self-hosted instance

- **Ports stay on the machine.** Without the HTTPS override, ports 8080 and
  3000 are published on `127.0.0.1` only: Docker's published ports bypass
  `ufw`, so `0.0.0.0` exposed a plain-HTTP API on any server with a public
  address. An instance reached from another device (a NAS) needs
  `LOOMKEEP_BIND_ADDRESS=0.0.0.0` in `.env`.
- **`latest` is now the last release**, no longer every commit on `main`.
  Images are also tagged `1.12.0`, `1.12` and `1`; `edge` follows `main`.
  `IMAGE_TAG` picks one (docs › Upgrades & backups).
- **Out of search engines by default.** `robots.txt` answers `Disallow: /`
  and pages carry `noindex` unless `PUBLIC_SEARCH_INDEXING=true`.
- **The API container runs as `node`**, not root; its entrypoint hands the
  existing backup volume over at startup. The web container runs as `node`
  too.
- **`PUBLIC_IS_BETA` is read as a boolean**: only `"true"` shows the beta
  badge, where compose's default `"false"` used to show it everywhere.
- **arm64 images exist for the API too.** Each platform is built natively;
  the emulated arm64 API build had always failed, silently.

### Android app

- **A Capacitor shell for Android** (`apps/mobile`) that loads the
  instance's `/app` rather than bundling the web: back button, icon and
  launch screen, share sheet for exports and links, App Links for
  loomkeep.app URLs, app icon shortcuts, status bar in the app's theme.
  Its data stays out of Android backups and device transfers.
- **Native push** through Firebase Cloud Messaging (MOB-04/05), and
  **native ISBN and profile QR scanning**
  with Google's code scanner (MOB-07/19).
- **Simkl connects in an in-app tab** whose redirect returns to the app
  (MOB-09), and other apps can share links to Loomkeep (MOB-18).
- **Another instance than loomkeep.app** can be picked at runtime, from
  the login page or the offline page (MOB-15). The offline page's Retry
  only follows an `http(s)` address: a link opening it with a
  `javascript:` one ran script in the page (CodeQL `js/xss`).
- **Releases**: a signed APK per version, attached to the GitHub release
  with a Sigstore provenance attestation; `android-dev-<n>` pre-releases
  of `main` for testing, followable in Obtainium. The landing page and the
  docs present the app. The web only calls a native plugin once
  `Capacitor.isPluginAvailable()` says the installed APK has it.

### Imports

- **Letterboxd and IMDb imports**, and an **AniList** list by user name.
- **Trakt and TV Time bring everything they hold**: ratings (season and
  episode ones included, and titles rated but never watched), favourites,
  custom lists, statuses, memos and add dates. The preview shows the rated
  seasons, episodes and lists before committing. TV Time shut down on
  2026-07-15: its import reads an export made before then.

### Messages and social

- **Commands**: `/review` and `/list` attach a review or a list,
  `/poll` asks the conversation, `/saga` shows a series in order, `/pick`
  rolls through the pile before landing on a work, `/where` finds where to
  stream a film or series, and `:emoji:` completes emoji.
- **Live formatting in the composer** (SOC-09): a CodeMirror field whose
  markdown markers only show while the caret is inside them. Emoji alone
  show large, and comments complete emoji too.
- **Friends on a work's page** (SOC-03): who tracks it and where they stand.

### Library and works

- **Unified work search** across every enabled domain, as a "Tout" tab
  first in search and in the home quick search, behind `/reco` and `#` in
  Messages, and on a list's page to add a work without tracking it.
- **Episodes and seasons rework**: stills, synopses, scores and
  translations stored per episode; a seasons strip, richer rows and an
  episode panel with a timeline and arrow-key navigation.
- **Completion estimates** for series and games, from the viewer's pace.
- **A note on each list item** (UX-05) and **the platform a game is played
  on** (UX-03).
- **Paused works are recalled** after a while, by an alert of their own.
- The media library ranks and filters on progress kept by Postgres
  triggers (`LibraryEntry.watchedEpisodes`/`lastWatchedAt`,
  `MediaItem.episodeCount`) instead of aggregating every watch per page.
- Book series are kept in the database, and film sagas' translated titles
  too, instead of asking Open Library or TMDB again.

### Account, security and notifications

- **Account deletion is deferred**: a self-deletion is scheduled and can be
  cancelled from the email it sends, before it runs.
- **Confirm it's you** (TRU-05): sensitive actions ask a recent sign-in
  check (`@RequireRecentAuth`) in a modal.
- **Notifications**: a reworked bell and a history page; read
  notifications are kept 90 days instead of deleted. Admins are alerted
  when a newer Loomkeep version is out.
- Two tabs refreshing at once keep their session, and a sign-in no longer
  ends another machine's session. Passwordless login options answer
  stable decoys for unknown accounts, reported content changed before
  moderation is flagged, and a self-host's mail replies no longer default
  to Loomkeep's mailbox. Caddy's admin API stays on loopback, metrics move
  to `:2020`. The nightly backup streams from `pg_dump` through `age`.
- `/.well-known/security.txt` lists where to report a vulnerability.

### Site, accessibility and SEO

- The legal pages declare their French text as French, the admin area no
  longer nests a second `<main>`, the app has a skip-to-content link, the
  landing's rotating verb pauses on hover and reads as one sentence to
  screen readers, and the light theme's amber reaches 4.5:1 on every
  surface.
- Italian is kept from the boot script on (`<html lang>`, manifest).
- The maintenance page is in English with a French switch, without
  JavaScript.
- Each public page has its own description, canonical URLs drop their
  query string, the landing carries `SoftwareApplication` structured data
  and credits the catalogues with TMDB's notice, the comparator's facts
  are dated, the poster wall weighs half as much, and the Latin fonts are
  preloaded.
- Documentation search (Pagefind).

## 1.11.0 — Messages, sagas, and a unified notifications registry

- **Friends can exchange private messages.** Conversations exist between
  two accounts that follow each other, behind the `chatEnabled` instance
  setting (`CHAT_ENABLED`). Messages carry restricted markdown, can be
  edited, deleted (tombstoned), reacted to and reported; typing, presence
  and read receipts travel over the socket, the last two as reciprocal
  per-account settings. A push goes out only when the recipient has the app
  open nowhere, and never carries the text. Reported messages reach the
  moderation queue with their surrounding context and can be taken down
  (`MESSAGE_REMOVED`); a deleted account's messages are erased and
  conversations are part of the data export. Messages can carry work cards
  (a `MessageEmbed` snapshot, so display costs no lookup) attached by hand or
  resolved from up to three links, never for 18+ titles. A work's "…" menu
  gains Share (friends first, system share sheet, link, QR code), which
  sends through `POST /chat/recommendations` after checking every recipient.
  Conversations also support pins (fifty at most), forwarding without naming
  the author, mark-as-unread with a "New" line, search, a ledger of shared
  works, `#` work mentions and episode codes. A feedback launcher now needs
  `PUBLIC_QUACKBACK_URL` and can be hidden per account.
- **Work discussions are followed from Messages.** The "Œuvres" tab lists
  the discussions a member wrote in or was mentioned in, with unread counts
  kept in `CommentThreadRead`; discussions can be muted, marked unread from
  a comment, and searched (`GET /comments/:type/:id/search`). Comments reuse
  the Messages composer (`CommentComposer`, spoilers, `#` mentions, `@`
  people), render through the same message text component, and gain the
  same reaction and action pills. Comment reactions and review upvotes get
  their own push switch, off by default, sent once at the threshold.
- **Sagas group the works of a franchise.** A film's TMDB collection, an
  anime's main line (prequels and sequels walked from the viewed work), a
  game's IGDB series (main games only) and a book's Open Library series
  (whole numbered volumes only) resolve to one saga model (`Saga`,
  `GameSaga`, `MediaItem.sagaKey`, `BookItem.seriesKey`), served by
  `GET /media/:type/:id/saga` and `GET /library/sagas`. Work pages show a
  saga block and offer the sequel on finishing; libraries gain a
  Works/Sagas switch listing sagas in progress, waiting on an announcement,
  then finished. The stale-media refresh re-reads tracked sagas, and a newly
  announced sequel raises `SAGA_SEQUEL_ANNOUNCED` (bell, push, email opt-in)
  for those who finished a work of the saga. The saga block and view are
  domain-agnostic components fed by a per-domain mapping.
- **Upcoming releases are tracked precisely.** Movies get regional release
  reminders. IGDB's `date_format` gives each game a release precision (day,
  month, quarter, year, TBD) dated to the start of its period instead of
  December 31st; an unreleased game is held in "À venir", keeps its status,
  ownership and ratings, and offers a release reminder (`NEW_GAME` joins the
  release digest, the calendar, the `.ics` feed and the RSS/Atom release
  feed, which now also lists movies and games). Calendar day tiles count
  releases rather than episodes. A not-yet-aired AniList anime is treated
  like an unreleased film, refused for completion, rating and reviews with
  `library.anime_not_aired`. A Ghost filter (180+ days) separates abandoned
  shows from paused ones, and every domain shares one status icon badge.
- **Every alert is declared once.** `ALERTS` (`packages/shared/src/alerts.ts`)
  lists each alert's channels (bell, web push, email), which ones an account
  can switch and their defaults, stored in `User.alertPrefs`. Settings ›
  Communications and the docs' Notifications page are drawn from it, and
  tests fail on a notification type or mail template it omits. Push is now
  per alert and per device; existing accounts keep their activity pushes on
  while new ones start with them off. New alerts cover security changes
  (second factor, security key, passwordless, recovery codes, lockout), an
  account-deletion confirmation, API key expiry, finished imports, accepted
  invitations and reviews reaching 10 upvotes; administrators receive
  reports, failing jobs, quotas and new accounts by email and push. Digest
  pushes are written in the recipient's language and name each show once;
  the VAPID subject falls back to the instance's HTTPS `WEB_ORIGIN` instead
  of a maintainer address. Séance emails and the admin email gallery were
  reworked alongside.
- **XP is auditable and sized by what was done.** The level card opens a
  day-by-day XP history; revoked entries are stamped `revokedAt` instead of
  deleted and each entry snapshots what earned it. First finishes of games
  and books are now credited and revoked per cycle, which un-finishing used
  to miss. The daily cap is a rolling 24 hours rather than a calendar day.
  Finishes pay by size (book pages, IGDB time to beat, episodes per season,
  seasons per series, half for replays), `SAGA_COMPLETED` and
  `READING_GOAL_REACHED` pay progressively, and new achievements cover sagas,
  pages read, hours played and finishing a work three times. Behaviour
  achievements only read activity dated after account creation, so an
  imported history no longer unlocks them.
- **Moderation covers lists and profiles; audiences are applied
  consistently.** Lists and profiles can be reported, with a "noncompliant
  account" category and new offence and image-rights motifs. Moderators can
  edit or delete a reported list, and on a profile remove the picture, clear
  the bio, rename, suspend (`suspendedUntil`, sign-in refused with the end
  date, sessions and API keys cut) or delete; each measure is its own
  decision row under one notice. `LEGAL_VERSION` is bumped and the terms and
  privacy policy updated. On the privacy side, list activity is gated on the
  list's owner rather than the editor who added the item, a review's rating
  must pass the review's own audience, season and episode reviews resolve to
  their show, profile activity facets gate their own domain's share, and
  only "hide my progression" hides XP. A viewer's disabled domains are
  respected on the profile, lists, reviews and the bell, with a shared
  domain-off mark instead of a dead link. The profile's "En chiffres" card
  and its queries were removed, the streak staying.
- **Account deletion and export were audited.** Deletion now closes the
  account's sessions, clears the notifications it caused for others, strips
  emails, device names and import details from what it leaves, and is shown
  as a step-by-step timeline. The export adds film rewatches, consents,
  photo, activity, progression, sign-in methods, every playthrough and
  reading, sessions, pending changes and items added to others' lists. The
  inactivity scan no longer deletes a dormant account whose warning email
  did not actually go out.
- **Admin tooling gains search, status and detail.** The admin shell has a
  shared search, an attention summary, filter bars and a reworked drawer.
  The jobs page shows running, next and overdue runs from the scheduler
  registry; imports record their selection and outcome (`details`) and list
  in-flight runs; invitations filter by state and text. The reviews page
  gains search, sorting and domain filters, and the report, add-to-list,
  followers and collaborators modals were reworked.
- **AniList episodes are named correctly.** Streaming episode titles are
  matched by the number parsed from their title instead of list position,
  a later cour's absolute numbering is shifted back, a single-season entry
  is named after the entry, and names a franchise copied across entries are
  dropped.
- **Outbound requests are bounded and the audit's findings are resolved.**
  Turnstile, OMDb, Simkl, Steam, Healthchecks, Quackback and Cover Art
  Archive calls share a deadline instead of hanging a worker. Following
  `docs/audit-refacto.md`, date helpers, token generation, pagination
  (`parsePageQuery`/`toPagedResult`), field-length limits, session mappers
  and web-origin handling were unified across API, web and
  `packages/shared`, fixing the copies that had diverged. Production error
  reporting moves to Sentry v11 with safe GlitchTip handling, and the
  report-only CSP allows the feature-flag and feedback hosts.
- **Platform, CI and docs.** The web moves to SvelteKit 3, adapter-node and
  MSW 3; images are published for linux/arm64 as well, with the amd64 push
  no longer blocked by it. CI cuts the web job roughly in half (per-locale
  Paraglide module, Lighthouse moved to the weekly web audit, cached OpenAPI
  document, Trivy scanning the images CI already built). The READMEs' setup
  guides moved to docs.loomkeep.app, which the app now links, counts with
  Umami when configured, and exposes the public API under readable
  `operationId`s. Backloggd is no longer a planned import. Wizard steps
  animate, and routine dependency bumps landed.

## 1.10.0 — Customizable libraries, tracking sessions, and the public API

- **The home page is an account-persisted widget grid.** `User.homeLayout`
  stores a 12-column layout edited from Settings > Appearance, with drag,
  resize, widget settings and mobile stacking. A null layout derives the
  default from enabled domains. Widgets include quick search, favorites,
  lists and saved library views, dormant shows, a daily watchlist pick,
  "on this day", reading goals, notes and social/gamification summaries.
- **Libraries gain display modes and bulk editing.** Table, wall and
  compact layouts share the same filtering and sorting; display mode and
  visible columns persist per device. Rows support inline status,
  ownership and rating actions. Bulk endpoints accept explicit ids or the
  current filters, reuse single-entry lifecycle operations for XP and
  activity consistency, and expose selection controls with keyboard
  navigation and a timed undo before deletion. Named saved views retain
  filters and order, can feed a home widget, and are included in exports.
- **Games and books now keep dated sessions and tracking cycles.** Manual
  sessions and timers record duration, reading progress and notes, with
  editable history and weekly summaries. `GamePlaythrough` and
  `BookReading` separate successive playthroughs and rereads; deliberately
  history-only sessions retain a null cycle relation. Tracking panels and
  resume controls share the resulting session-based presentation.
- **Remaining-work estimates use richer catalogue data.** Episode runtime,
  overview and still are persisted from TMDB; watch-time calculations use
  the episode length, title average, then domain default. Series with no
  provider average use the median of known episode lengths. IGDB completion
  estimates are stored only with at least three submissions, and stale
  tracked games refresh through a six-hourly job. Library pile endpoints
  follow the active filters and count unwatched aired episodes, remaining
  game time, book pages or album duration. Book refreshes backfill ISBNs;
  anime format distinguishes films for migration exports.
- **Discovery and the release calendar became more personal.** Regional
  streaming-provider preferences prioritize selected services without
  hiding other offers, including free and ad-supported tiers. The calendar
  adds a weekly overview, filters, tonight's cards and episode backlog.
  Per-series alert muting leaves calendar entries visible and prevents
  muted episodes from resurfacing in a later digest. Shared or pasted
  catalogue links resolve to a quick-add panel; supported ids are parsed
  without fetching arbitrary URLs, and Loomkeep links resolve within the
  current instance.
- **Social progression and data portability expand.** Achievement rarity
  is snapshotted per tier among eligible active members, with minimum
  population and holder thresholds to avoid identifying individuals.
  `SEASON_FINISHED` records a season's actual completion transition.
  A token-protected, entitlement-checked Atom feed exposes the owner's
  activity. Migration exports produce Letterboxd diary/watchlist CSVs and
  Goodreads-compatible book CSVs, including optional reviews but never
  private notes.
- **A scoped, read-only public API is available under `/api/v1`.** Personal
  keys are hashed at rest and accepted only on explicitly opted-in routes.
  Public DTOs cover libraries and history, calendar, lists, statistics,
  reviews, profile, achievements, notifications and the complete export.
  Account-level request quotas span all keys, return rate-limit headers
  and typed 429 responses, and limit the full export once per hour.
  Key creation/revocation enters the security log; maintenance warns before
  expiry and removes keys unused for a year. Checksummed keys reported by
  signed GitHub secret-scanning alerts are revoked and their owners notified.
  Public API CORS permits bearer-key requests from other origins while
  internal routes retain their existing cookie/origin rules.
- **Operators gain invitations and persistent instance settings.** Closed
  registration accepts address-bound or multi-seat invitations, redeemed
  atomically during account creation and manageable from the admin UI.
  `InstanceSettings` centralizes social, gamification, registration, public
  API availability and quotas; initial values come from the environment,
  whose overrides still take priority and lock the corresponding controls.
  Job failures and recovery notify admins without repeating every failure,
  and the services page covers more instance dependencies. Docker now
  forwards `ADMIN_EMAIL` and instance-setting variables to the API.
  A social-gated public transparency page reports moderation by year.
- **Documentation now has its own site at `docs.loomkeep.app`.** Starlight
  hosts user, import, security, self-hosting and contributor guides; Scalar
  renders the v1-only OpenAPI reference with descriptions, examples,
  response errors and quota headers. Generation rejects undocumented
  public fields. The site includes integration recipes, link validation,
  theme/reduced-motion support and GitHub Pages deployment. Scalar assets
  are served locally with hosted extras disabled, and an rxjs peer
  declaration fixes API startup after the docs joined the workspace.
- **Italian joins the shipped locales across web and API copy.** Language
  pickers derive from the supported-locale list, API copy uses a shared
  fallback rule, and catalogue tests enforce locale and file consistency.
  Settings, site, admin and gamification messages were reorganized and
  duplicate/dead keys removed; Italian covers emails, notifications and
  feeds as well as the interface.
- **Component tests and accessibility fixes harden the web UI.** A Vitest
  happy-dom project exercises components through Testing Library, MSW and
  a reactive navigation fake. It caught spaced-code paste truncation,
  saved-view selection loss, unsafe login redirect prefix checks and a
  tooltip that ignored reduced motion. Shared components improve focus,
  keyboard behavior, semantics and long-content layouts. Library lists
  rank light rows before loading a page, push applicable filtering/sorting
  into SQL, escape literal search wildcards and aggregate media progress.
  Email and Simkl links now use the first configured web origin.
  Newsletter rendering recognizes the new `electric_plug`, `books` and
  `house` aliases in HTML and plain text; dependency and CI updates round
  out the release.

## 1.9.0 — Real-time push, the open-core `ee/` split, and passkeys

- **Real-time push over WebSocket.** A single socket.io `EventsGateway`
  replaces the notification badge's 20s poll and the comment/import polling:
  a per-user room for private pushes (notifications, admin report counts,
  achievement unlocks, import progress, onboarding, follow requests) and
  joined rooms for shared resources (comment threads, collaborative lists),
  gated by the same rules as their REST endpoints. The gateway lives under
  `/api/socket.io` so the `Path=/api` access cookie reaches the handshake,
  runs websocket-only (Fastify never completes engine.io's polling upgrade),
  and the global `JwtAuthGuard`/`ThrottlerGuard` now no-op outside HTTP
  contexts. Session revocation and list-editor removal evict live sockets;
  Prometheus gets `ws_connections_active` and `ws_connection_rejections_total`.
- **The first premium features move to `ee/` under `LICENSE-EE`** (option B
  of ADR 0001). The iCal subscription, the Dock/Board navigation styles and
  the advanced/temporal/social stats now live in `apps/api/src/ee` /
  `apps/web/src/lib/ee`; the core never imports them (ESLint-enforced) and
  ee/ hands itself to the core at startup, so routes and DTOs are unchanged.
  An offline-signed annual `LOOMKEEP_LICENSE_KEY` is required only once
  `premium-features` is on — without it ee/ routes 404 and the web locks
  their screens — and a self-host (`--instance`) key makes every account of
  its instance premium. Contributors now sign a CLA (CLA Assistant) so
  contributions can ship under both licenses.
- **Accounts gained passkeys and an activity history.** WebAuthn joins TOTP
  and email as an MFA method, with optional passwordless sign-in once a key
  is registered. Auth tokens moved to encrypted `HttpOnly` cookies, session
  revocation now takes effect immediately (sid checked against a cached live
  session) instead of after the access token expires, and a new "Account
  activity" settings screen lists every sensitive action of the last year
  with its device and IP (IPs purged after a year and on account deletion).
- **Settings became an index plus one route per section**, driven by a single
  `nav.ts` model with keyword search (⌘K), a shared `SettingRow`, new
  `GET /library/domain-counts` and `GET /import/last-run` endpoints, and
  redirects for legacy `/app/settings#…` anchors.
- **Social and community surfaces grew.** Shared lists are collaborative
  (per-item author, editor notifications with per-list mute, editors picked
  among friends); reviews were redesigned (rating slider, community summary,
  spoiler tags, reporting, and a `REVIEW_REMOVED` moderation measure);
  comment discussions were redesigned and go live; the activity feed filters
  by domain (and now hides disabled/locked domains everywhere); the XP
  leaderboard gains an all-time tab; a gamified onboarding checklist ends on
  the "première séance" achievement.
- **More ways in and out of the library.** MyAnimeList (XML) and Babelio
  (CSV) imports; a manual, language-based Open Library edition selector on
  book pages (`GET /books/:source/:sourceId/editions`); and RSS/Atom feeds
  of recent episodes (`/library/releases.{atom,rss}`) behind the iCal token.
- **Operators got new levers.** A `NEWS_BANNER` Unleash flag drives a live,
  translated maintenance/degraded-service (or custom) banner; admins are
  emailed (and GlitchTip alerted) when OMDb, Simkl, Steam or SMTP reach 80%
  and 100% of their daily quota, with counters now counting every HTTP retry;
  admins can adjust a user's XP by hand (`ADMIN_ADJUSTMENT` ledger entries);
  every registered admin job can actually be run; Postgres metrics and
  `pg_stat_statements` join the observability stack.
- **Mobile audit cleared end to end.** One JS-selected app shell instead of
  two CSS-hidden trees, `viewport-fit=cover`, `svh`/`dvh` full-height
  surfaces, pinned modal action footers, scrollable bottom sheets, an 11px
  floor for running text, per-screen `<title>`s, theme-following status bar,
  no logout on a dropped connection, and a French catalogue settled on "tu"
  and "critique" (spec-enforced).
- **Four internal audit rounds** fixed provider-throttle and XP daily-cap
  races, batched episode sync and XP reconciliation, turned the hourly
  notification scan episode-driven, pushed stats filtering into Postgres,
  re-encode uploaded avatars through sharp (dropping EXIF/GPS), release import
  parse models once committed, require library ownership to record a watch,
  keep the Twitch secret out of query strings, and slim `/api/health`. The
  four library domains now share one entry lifecycle
  (`common/entry-lifecycle.util.ts`), persisted API copy follows the
  recipient's locale (operator-facing strings are English), argument-less
  validation failures return 400 instead of 500, and knip plus type-aware
  promise rules became blocking CI gates. The e2e suite was split per flow
  (MFA, import, social) with a shared bootstrap.

## 1.8.0 — Gamification, complete localization, and security hardening

- **Gamification is now a broad product surface.** An append-only
  XP ledger and materialized score power the shared level curve and the full
  cross-domain reward schedule, with live awards at every supported action
  and a nightly reconciliation job as an integrity backstop. Progress appears
  on profiles with the same privacy controls as activity, and the entire
  module remains gated by `GAMIFICATION_ENABLED` for self-hosters.
- **Achievements span evaluation, presentation, and reward feedback.** The
  code-defined catalogue contains 66 tier entries collapsed into roughly 42
  cards, masks locked secrets server-side, and has its own responsive
  `/app/achievements` screen. Unlocks and level-ups now run through an ordered
  animation queue; users can also explicitly equip up to three non-secret
  achievement tiers on their profile without automatic or privacy-sensitive
  defaults.
- **A new XP leaderboard** ranks the current month or year globally or among
  friends, with shared ranks for ties, a top-100 cut plus the viewer's own row,
  and privacy-aware avatar handling. It is gated by both the social and
  gamification feature switches.
- **French/English coverage is complete across the frontend and transactional
  email.** Translation catalogues were consolidated and audited, PWA startup
  now honors the selected locale, and generated manifest screenshots show
  real product views. The domain search control was also redesigned as
  keyboard-accessible tabs, with studio/franchise search for games and ISBN
  search for books.
- **The generated API contract now covers substantially more of the app.**
  Response DTOs and typed web requests were expanded across auth, config,
  notifications, reviews, social, lists, comments, admin, catalog, and the
  library domains, including typed query strings and convention tests that
  keep the OpenAPI boundary honest.
- **Security-sensitive flows were hardened after an internal audit.** Push
  endpoints are restricted to known providers to close an SSRF path;
  password checks now protect sensitive account and admin actions; login and
  MFA verification avoid timing and recovery-code abuse; sensitive endpoints
  have dedicated throttles; malformed ZIP offsets and oversized imports are
  rejected; backup restores call the runtime Prisma binary correctly; and
  both SvelteKit and Caddy emit additional isolation/security headers.
- **CI and dependency gates were modernized.** Lighthouse, Pa11y, and ZAP run
  against disposable stacks and publish useful results, Codecov combines the
  API unit/E2E and web suites by flag, Vitest moved to v5, vulnerable
  transitive dependencies were constrained, Corepack was pinned, and
  workflow permissions were narrowed.
- Fixed the library-list navigation loop, concurrent list reordering, broken
  cross-origin avatar delivery, reward-context rendering, and health-check
  regressions; reusable component extraction and smaller presentation helpers
  reduced duplication without changing unrelated behavior.

## 1.7.0 — MFA, premium entitlements, and translatable API errors

- **MFA for all users (LK-C17)**: TOTP and email one-time codes, independently
  toggleable in Settings, backed by bcrypt-hashed recovery codes shown once
  on activation. Login gains an intermediate challenge step (method picker
  when both are active). Admin routes 403 with `MFA_REQUIRED` when the
  account has no active method, checked live with no grace period — skipped
  outside `NODE_ENV=production` to avoid dev/staging friction.
- **Premium becomes a real seam, not just a flag.** New `UserEntitlement`/
  `Subscription` tables back `EntitlementService` (self-healing FREE default
  on every read), replacing the never-read `User.entitlements` Json field —
  see [docs/adr/0001-open-core-agpl.md](docs/adr/0001-open-core-agpl.md) for
  the managed-service positioning this unblocks. Gated behind it: iCal export
  and early-access domains (MUSIC/PODCASTS/BOARDGAMES), advanced stats
  (redacted server-side, with a blurred fake-data preview via a new
  `PremiumTeaser` component instead of just visually hiding real numbers),
  daily notification digests (weekly stays free), and a premium nav/dock
  styling option. An admin plan selector (`PATCH /admin/users/:userId/plan`)
  is the only way to grant premium today — no billing wired up yet.
- **API errors are now translatable codes, not raw English strings** — closes
  out a 4-phase migration across every domain (auth/MFA, library/import,
  catalog/providers, then the remaining tail) plus per-field validation
  errors (`class-validator` messages translated and shown under the
  relevant input instead of dumped in one banner). `AppException` +
  `ErrorCode` (`packages/shared/src/error-codes.ts`) replace bare NestJS
  exceptions API-wide; a `no-restricted-syntax` ESLint rule now errors on a
  regression. 5xx bodies never leak internals — the detail stays in logs,
  keyed by `requestId`.
- **Centralized API layer**: `createApiQuery`/`createApiMutation`/
  `createApiInfiniteQuery` (thin TanStack Query wrappers) replace hand-rolled
  `try/catch` + local `error`/`loading` state across nearly the entire web
  app, fixing several real unhandled-rejection bugs uncovered along the way
  (ProfileView's follow/block actions, review casting, stats drill-downs).
  Every paginated list endpoint now shares one `page`/`limit` +
  `PagedResult<T>` contract.
- **Notification digests** replace instant push/email on new episodes with a
  per-channel cadence (weekly free, daily premium) timed at each user's
  local hour.
- **Catalog detail pages enriched and made locale-aware** across all four
  domains: TMDB (native rating, tagline, director/creator, trailer, content
  rating — plus a new `MediaItemTranslation` per-locale cache so a page
  browsed in French no longer shows a stale cached English title), AniList
  (Japanese voice actor pairing with a split cast photo and its own cast
  modal, director, trailer, studios, related titles, tags), Open Library
  (ISBN, series, language-matched edition, first sentence, external links),
  and IGDB (franchise, age ratings, trailer, multiplayer modes).
- **Compliance pass**: traceable CGU acceptance with a re-acceptance prompt
  on version changes (LK-C03), an illicit-content notice procedure (LK-C10),
  an inactive-account retention policy — reminder at 24 months, deletion at
  36 (LK-C06), reporter notifications on report outcome (LK-C07), an
  exhaustive GDPR data export (LK-C11), anonymised security/import audit
  identifiers on account deletion (LK-C04), and several documentation
  corrections (retention durations, age certification, a11y).
- **Backups are now encrypted at rest and shipped offsite**: every dump is
  age-encrypted before touching disk (only the public key lives on the
  instance), plus a VPS-cron script shipping encrypted dumps of every
  datastore to Cloudflare R2.
- Admin dashboards (Grafana/Portainer/GlitchTip/Unleash/Homepage) now sit
  behind a Cloudflare Tunnel + Access (GitHub SSO + MFA) instead of a
  directly-reachable origin fronted by Authelia (kept for self-hosters
  without Cloudflare).
- Proactive rate limiting for IGDB and AniList providers, instead of only
  reacting to a 429 after the fact.
- Motion/transition polish across the app (page transitions, modals,
  loading states) and free-account import quota management.

## 1.6.0 — Trakt & Simkl import, Open Library, and the new landing page

- **Trakt and Simkl join TV Time as import sources.** Trakt started out as an
  API-based import, but Trakt now gates creating an API application behind
  VIP (confirmed live, contradicting the docs) — a dead end for a self-hosted
  app, so it was replaced with a file-based import off Trakt's own account
  data export, reverse-engineered against a real populated export (no docs
  exist for that ZIP shape). Simkl has no such export in its free tier, so it
  goes through a real OAuth authorization-code flow instead — the
  `simkl.com/oauth/authorize` link is now built and followed client-side
  after a same-origin `/api/simkl/connect` redirect turned out to be silently
  swallowed by the browser (SvelteKit's link handling or the PWA service
  worker are the prime suspects). Shared analyze/resolve/commit mechanics
  were extracted into `MediaImportSource` (TvTimeImportSource now only
  supplies CSV parsing), and `GET /import/availability` greys out
  Steam/Trakt/Simkl with an "Indisponible" badge when their required env key
  isn't set, instead of leading into a wizard that can only fail.
- **Movie rewatches, favorites and ratings now import too.** A new
  `MovieReplay` model (mirrors `GameReplay`/`BookReplay`) lets a movie be
  rewatched more than once; `ImportMovie` gains a required `watchedAt: Date |
null` so every parser makes a real decision instead of silently omitting
  it, and `lists-favorites.json`/`ratings-*.json` feed `LibraryEntry.favorite`
  and `Review` from Trakt's export.
- **Reworked Séance landing page shipped to production**, replacing the
  marketing homepage assembled from several `/home-test` prototypes: full
  paraglide i18n (fr/en), auth-aware CTAs, SEO/OG head and Umami event
  tracking matching the page it replaces. Also adds a themed `+error.svelte`
  so unmatched routes stop falling back to SvelteKit's bare default page.
- **Library and search cards uniformized across all four domains** (movies/
  shows, books, games, music): a hover-to-favorite star replaces the
  always-static one, movies get a watched-status label and books a
  reading-progress bar (both previously tracked but never surfaced), and
  search result cards share one top-right +/check affordance. Filters, sort
  and search state now persist across back navigation — first attempted via
  `replaceState` from `$app/navigation`, which patches the raw history entry
  but not SvelteKit's own router state, so `page.url` stayed stale; fixed by
  switching to `goto(url, { replaceState: true, noScroll, keepFocus })`.
- **Provider attribution (LK-P01)**: a new `provider-brands.ts` +
  `ProviderMark.svelte` render official logo marks for TMDB, Open Library,
  OMDb, AniList, IGDB and MusicBrainz, plus a new Settings → "Sources de
  données" section centralizing their full legal notices — TMDB and Open
  Library require a logo/notice wherever their data shows, OMDb's CC BY-NC
  4.0 license requires attribution next to the scores it feeds.
- Added an Unleash feature-flag service (backend + frontend) for gradually
  rolling out future features.
- Adds trackable CTAs to previously link-less transactional emails
  (password-changed, new-device-login, email-changed, welcome) via
  configurable Umami Link short-URLs, and replaces per-send newsletter
  unsubscribe tokens with a stable per-user one plus a public `/unsubscribe`
  page reachable without logging in. Also adds Umami analytics to the app
  itself.
- Docker images now pull pre-built GHCR images instead of building on the
  VPS, and were shrunk further on top of that.
- DSA art. 17: comment takedowns and admin account deletions now persist a
  `ModerationDecision` record and notify the sanctioned user by email (+
  in-app when the account still exists); CGU §9 now only lists the two
  sanctions actually implemented.
- Smaller items: a logout button on the desktop nav rail and mobile menu, a
  hover bookmark shortcut on library poster cards, a beta badge next to the
  app version, the Ko-fi donation modal switched from an iframe embed to a
  plain outbound link (the iframe let Ko-fi deposit cookies before consent),
  and several privacy-policy disclosure updates (Cloudflare/CDN/push/
  donation flows, email tracking, a newsletter-consent timestamp).

- **Books now come from [Open Library](https://openlibrary.org/)** instead of
  the Google Books API. The new `OpenLibraryProvider` uses `/search.json`
  (Solr) for both search and a work's aggregate metadata — page count,
  publishers, subjects, rating — and `/works/{id}.json` for the description
  Solr doesn't carry. Merged works are served as redirect stubs, so details
  follow them and key off the canonical work id rather than the alias that was
  requested. Same-author suggestions now resolve through `author_key` instead
  of matching a display name, and crowd-sourced subjects are filtered down to
  genre-shaped ones (machine tags, sentence-long entries and case variants are
  dropped).
- **No API key, no quota, no branding requirement.** `GOOGLE_BOOKS_API_KEY` is
  gone — one less mandatory key for self-hosters — along with the free tier's
  1,000 requests/day ceiling and the "Powered by Google" marks the Google
  Books API terms required next to every result; plain courtesy attribution
  takes their place. `MUSICBRAINZ_CONTACT` becomes `API_CONTACT`, shared by
  both keyless providers (Open Library and MusicBrainz) for the identifying
  `User-Agent` their usage policies ask for.
- `BookSource.GOOGLE_BOOKS` → `OPEN_LIBRARY`, addressed by work id
  ("OL893414W") rather than a Google volume id. Since `BookItem` is an
  on-demand cache, the migration drops every cached book instead of converting
  it, together with everything referencing one through a polymorphic (FK-less)
  target — book reviews, comments, list items, activity events and the
  moderation rows resolved through them. **Breaking for self-hosters**: book
  library entries do not survive the upgrade (they hang off the cache through
  `BookEntry.bookItemId`); the other domains are untouched.
- **Books lose their adult signal**: Open Library exposes no equivalent of
  Google's `MATURE` maturity rating, so `BookItem.isAdult` is always false for
  now. The column and its per-account gate stay in place for the day a source
  provides one.
- Fixes the seed writing its book call counter under `google_books` while
  `QuotaTrackerService` wrote `googleBooks`, which left the row unlabelled on
  /admin/stats.

## 1.5.0 — Onboarding wizard, collaborative lists & account security

- **Mandatory first-run onboarding wizard**: guides new (and existing,
  pre-feature) users through picking their content domains, appearance and
  notification settings, and a domain-conditional import CTA, gated behind a
  new `User.onboardedAt` field. Introduces a reusable Wizard/Stepper shell
  and a `dismissable` escape hatch on Modal/Drawer for the one-shot,
  non-closable flow. Accounts now start with `enabledDomains=[]` (previously
  all domains enabled by default), set by the wizard itself.
- **Collaborative lists**: adds `ListMember`, a directed grant mirroring
  Follow/Block — the owner can add editors by username, who can add/remove/
  reorder items and edit title/description, but never delete the list,
  change its visibility, or manage members. Reorder takes an optimistic lock
  on `List.updatedAt` so concurrent editors get a 409 instead of clobbering
  each other's order. Ownership transfers to the earliest-added editor if
  the owner deletes their account, editors can leave a list themselves, and
  the invited user gets a notification.
- **Annual reading goal**: users can set a yearly target ("30 books in
  2026") and track progress via a gauge chip beside the `/books` title and a
  card on the home dashboard, computed on read from books finished that
  year (rereads included). `BookEntry.finishedAt` is now synced when a book
  is marked READ, which it previously wasn't — the goal would otherwise
  have silently undercounted.
- **New-device login alerts**: a durable per-user `UserDevice` table
  (independent of `RefreshToken`, which gets pruned) keyed on a normalized
  browser+OS label emails the account and logs a `NEW_DEVICE_LOGIN`
  `SecurityEvent` the first time a device is seen.
- **Breached-password check**: new passwords are checked against Have I
  Been Pwned's range API (k-anonymity, only a 5-char SHA-1 prefix ever
  leaves the server) on register, password reset and password change; fails
  open on any network error so an HIBP outage or offline self-host never
  blocks auth.
- **Account deletion made non-destructive for shared content**:
  `Review.userId`, `Comment.authorId` and `Report.reporterId` are now
  nullable with `onDelete: SetNull` instead of `Cascade`, so deleting an
  account detaches authorship instead of destroying content other users can
  still see or reply to — the UI falls back to a "Utilisateur supprimé"
  placeholder. A new `GET /users/me/deletion-summary` endpoint powers a
  collapsible per-category breakdown (deleted vs. anonymized) in the danger
  zone's confirmation modal.
- Settings/auth UX polish: login/register errors render in a `Banner` with
  clearer French copy, username availability check gets fuller messages and
  a check/cross glyph, email verified/unverified status moves to a small
  icon, and the adult-content toggle is fully hidden (not just disabled)
  when the account isn't eligible.
- Admin: per-domain library stats added to the users section.
- Fixed the Collection grid's delete button being hover-only, leaving touch
  users no way to remove an item — long-press now opens a focus overlay
  (same pattern as comment threads) with a confirmation step.
- Button styles refactored across components for consistency, with a new
  compact modifier.
- Dead-code cleanup: unused shared DTOs, an unused `getMyLists` helper,
  `knip` config, and various imports/constants consolidated across
  components and routes.

## 1.4.0 — Public landing page & app routing overhaul

- **Public landing page** at `/`: a prerendered marketing page (hero, the six
  libraries, feature grid, hosted-instance vs self-hosting) replacing the
  redirect-to-login that used to greet anonymous visitors. Copy lives in
  `messages/{fr,en}.json` under `landing_*`; the only session-dependent part
  is the CTA, which becomes "Ouvrir l'app" once bootstrap resolves.
- **Routes restructured around an `/app` prefix**: every signed-in screen
  moved under `routes/app/` (`/app`, `/app/media/…`, `/app/settings`,
  `/app/admin/…`, `/app/u/:username`). Auth is now enforced by layout
  nesting instead of the hand-maintained `PUBLIC_ROUTES`/`AUTH_ROUTES`
  arrays in the root layout — `app/+layout.svelte` guards the app and owns
  its chrome, `(auth)/+layout.svelte` does the mirror redirect for
  already-signed-in visitors, and `(verification)/` holds the two
  email-verification screens that are reachable in either state. Auth URLs
  (`/login`, `/register`, `/forgot-password`, `/reset-password`,
  `/verify-email`) and `/legal/*` deliberately stay at the root.
- `ssr = false` moved off the root layout onto the three signed-in groups, so
  the landing page and the legal documents are prerendered (indexable, no
  blank frame) while the app itself stays a pure SPA. The one-shot
  session+config bootstrap moved out of the root layout into
  `src/lib/bootstrap.svelte.ts`, which the nested layouts gate on.
- API-emitted web paths (`Notification.url`, activity/report `href`, admin
  digest and preference links in emails), the PWA manifest `start_url` and
  shortcuts, and the service worker's notification-click fallback all carry
  the `/app` prefix now.
- Fixed a pre-existing type error in `SupportSection.svelte` (`recommended`
  was missing from three of the four support tiles, so the union type didn't
  expose it).
- Fixed a deep link being lost on login: the redirect to `/login` now carries
  the original path as `redirectTo`, and a successful login sends the user
  back there instead of always landing on `/app`.

## 1.3.0 — Calendar sync, feedback board & legal pages

- **Calendar subscription (.ics)**: `CalendarSubscribeModal` plus new API
  endpoints to fetch and regenerate a per-user calendar token — subscribe to
  your Loomkeep release calendar from Google/Apple Calendar rather than
  checking the in-app one.
- **Feedback board (Quackback)**: self-hosted Quackback instance
  (feedback.loomkeep.app) wired into the app — `WidgetIdentify.svelte`
  authenticates the visitor via a signed SSO token so the widget knows who's
  asking. Three boards (Feature Requests, Bug Reports, both public;
  Internal Roadmap, team-only for business-sensitive backlog), two roadmaps
  and a changelog feed mirroring this file in user-facing language — see
  "Feedback board (Quackback)" in `CLAUDE.md` for the full setup and
  conventions.
- **Help & Feedback**: a new `/settings` section and home page card
  surfacing the feedback board (suggest an idea, report a bug, view the
  roadmap, see what's new) plus a button to open the support chat directly
  — the always-available entry point now that the floating launcher is
  hidden on mobile (see below).
- **Legal pages**: CGU (terms of service) and privacy policy documents
  added, legal links updated to open in a new tab.
- **Password requirements**: a new `PasswordRequirements` component and
  centralized password-validation module show live strength feedback on
  signup/change forms instead of a plain reject-after-submit.
- `NewBadge` component: a reusable "New" badge (paired with
  `feature-badges.ts`'s time-based `isFeatureNew()`) now used consistently
  across nav items, settings toggles and home cards instead of one-off
  markup per feature.

## 1.2.0 — Multilingual, release changelog & push onboarding

- **Paraglide i18n**: the web app is now translatable — English ships as the
  second locale alongside French, `User.locale` persists the choice across
  devices, and a language picker lives in Réglages → Apparence. Migrated
  component by component (transverse/nav/auth, settings, profile/social,
  admin layout/jobs/schema/services, admin stats) rather than in one pass,
  extracting shared `common_*` keys along the way.
- **Release changelog & newsletter**: a new `ChangelogEntry` model (version/
  title/highlights, admin-authored via `/admin/changelog`) feeds a public
  `/changelog` page — linked from the `Loomkeep vX.Y.Z` footer on `/settings`
  and `/admin` — and an opt-in `notifyNewsletter` email. `MailService` gained
  a `newsletter` template (admin gallery, new `multiline` field support for
  the highlights textarea) and `sendNewsletter()`; sending is a deliberate
  per-entry admin action (`POST /admin/changelog/:id/send`, resendable), never
  automatic on entry creation.
- **Push notification onboarding**: a one-time explanation prompt on app open
  (root layout), gated on `Notification.permission === "default"` plus a
  per-device localStorage flag — the two together distinguish "never asked"
  from "our own intro already shown and answered", since the browser
  permission alone can't tell those apart.
- **Notification bell popover**: `/notifications` is gone, replaced by a
  global bell popover reachable from anywhere (bottom-right on mobile); the
  last `readAt`/`notifyInApp` remnants from the old page were removed.
- **Self-host**: a file-toggled maintenance mode in Caddy, a
  `REGISTRATION_ENABLED` flag to close signups on an instance, and Cloudflare
  Turnstile bot protection on registration (installs without a Turnstile key
  see no widget, and the API no-ops the check the same way).

## 1.1.0 — Profile pictures & profile sharing

- **Profile picture upload**: `User.avatar` (bytes, stored in-row so it rides
  along with `pg_dump` backups rather than needing a separate volume) plus
  `avatarMimeType`/`avatarUpdatedAt`. New endpoints `PATCH`/`DELETE
/users/me/avatar` (size + magic-byte validated) and a public `GET
/users/:id/avatar` (no auth — a plain `<img src>` can't send the JWT kept
  in localStorage; cuids are unguessable enough). The web client resizes to a
  square (canvas, WebP) before upload. `avatarUrl` is now carried on
  `UserDto`/`UserSummaryDto`/`SocialProfileDto`/`ActivityActorDto`/
  `AdminUserDto`; a Figurant (Ghost mode) never exposes their real avatar —
  same anonymization path as their username/pseudonym.
- **Profile sharing**: a "Partager" action (Paramètres → Profil, and on your
  own public profile page) opens the native OS share sheet
  (`navigator.share`) where supported, falling back to a link-copy + QR code
  modal otherwise. A separate always-available "QR code" action covers the
  in-person case (someone scanning your screen) on every device, mobile
  included. The QR encodes the plain profile URL (`/u/username`), so it's
  scannable by any camera, not just the app. New dependency: `qrcode`
  (client-side SVG generation, no external calls).

## 1.0.1 — Rebrand: Tracklore → Loomkeep

The project is renamed to **Loomkeep** (loom — weaving together everything you
watch, read, play and listen to; keep — safekeeping), matching the
`loomkeep.app` domain. No behaviour changes: this release is a rename across
every surface, verified by a full build, the API unit suite and
`svelte-check`.

- **Workspace scope** renamed `@tracklore/*` → `@loomkeep/*` (root package
  `tracklore` → `loomkeep`), touching all three workspaces and every
  cross-package import, plus the `--filter` invocations in both Dockerfiles,
  the CI workflow, `.husky/pre-push` and the `/admin/schema` command hints.
- **Defaults** in `docker-compose.yml`, `docker-compose.prod.yml`,
  both `.env.example` files, and the CI Postgres service: database user/name
  are now `loomkeep`, and `SMTP_FROM` defaults to
  `Loomkeep <noreply@loomkeep.app>`. Safe to change wholesale — no
  production instance exists yet, so there is nothing to migrate. An existing
  local `tracklore-dev-db` container keeps its own name and credentials until
  it is recreated.
- **User-facing strings**: page title, sidebar wordmark, PWA manifest
  `name`/`short_name`, the version line in `/settings` and `/admin`, admin
  push/broadcast placeholders, and all transactional email copy (subjects,
  bodies and the shared mail header/footer).
- **Stored keys and generated filenames**: the localStorage token key
  (`tracklore.tokens` → `loomkeep.tokens` — logs existing sessions out once,
  acceptable pre-launch), the service-worker notification tag, the
  MusicBrainz `User-Agent`, the Swagger title, and the `loomkeep-*` prefixes
  on data exports and database backups.
- **Docs** (`README.md`, `CLAUDE.md`, `SECURITY.md`, `MONETIZATION-IDEAS.md`)
  updated. Historical changelog entries are deliberately left untouched —
  each documents what shipped under the name in use at the time. The GitHub
  and Codecov badge URLs still point at `Logan2234/tracklore` and will be
  updated once the repository itself is renamed.

## 1.0.0 — Stats overhaul: /stats, /profile, /admin/stats & ops pages

The roadmap has now shipped P1 through P4 with the app stable enough to call
finished — this is the first release reserved for that milestone (see
`CLAUDE.md` → Conventions), not a specific commit.

- New personal **`/stats` dashboard** ("La Régie"): a sticky domain/period
  filter console drives a cross-domain overview (totals, completion/abandon
  rates, rating distribution and decade-of-release histograms — both
  clickable through to the underlying works) plus a dedicated deep section
  per domain — Vidéo (total time, movie/series/anime split, longest binge,
  ghost/paused series), Jeux (playtime, never-launched, replays, rating by
  platform/genre), Livres (pages read, top authors by pages, rereads),
  Musique (listen duration — a new `MusicItem.durationMin` field captured
  from MusicBrainz — release-type split, top artists). A "Vidéo — activité
  dans le temps" section adds a GitHub-style calendar heatmap, day-of-week
  and hour-of-day curves, and monthly/yearly totals, since `EpisodeWatch` is
  the only true per-event log in the app today. A **Social** section (gated
  `SOCIAL_ENABLED`) covers reviews/comments/lists written, your rating vs the
  community's on works you both rated, new followers and social activity per
  month, and a contribution streak.
- **`/profile` "Intégré"**: per-domain totals and favorites, a streak badge
  (🎬N, shown wherever a pseudo appears — profile header, reviews, comments —
  never for a Figurant), first/last activity, a stats strip (time watched /
  most active year), top genres, inline social counters, and a mini
  consumption-heatmap teaser linking to the full `/stats` page.
- **`/admin/stats` rebuilt** as "Salle des machines": a KPI strip (accounts,
  active 24h/30j, cached works, DB size, pending reports) atop four dense
  sections — Comptes & engagement (new-account trend, retention cohorts,
  domains-enabled split, profile-privacy split, account health), Catalogue &
  cache (per-domain cache table with growth sparklines, most-popular works
  across the whole instance, cache mutualization/orphans), Social (totals,
  a reviews+comments activity trend, instance-wide rating distribution, top
  contributors, the reports queue's pending/resolved/median-delay/founded
  rate), and Système (DB size per table, API calls per provider, notification
  read rate, push subscriptions, login failures, last backup). The former
  `AdminStatsService`/`AdminStatsDto` — a single endpoint mixing four
  unrelated aggregate blocks for two unrelated pages — is gone, replaced by
  this dedicated page plus a small `AdminOverviewService` serving just the
  handful of counters the `/admin` dashboard and `/admin/communications`
  actually need.
- Every remaining operational admin page (Jobs, Import, Services, Cache,
  Signalements, Sécurité, Communications, Sauvegarde) gained a small
  summary-metrics header: failure rate/avg duration per job, import
  success rate and items-by-source, quota-bound vs unlimited service
  providers, top reporters and founded-rate on the reports queue, login
  failures by 24h/7j/30j, active push subscriptions by browser family, and
  backup regularity (median interval between dumps). Cache's own page
  already exposed staleness/orphans and was left untouched.
- Reviews and comments now show a streak badge next to any non-anonymized
  author's pseudo, computed with a single batched query per request rather
  than one per author.

## 0.8.0 — Reviews: votes & season/episode critiques, admin polish

- Reviews can now be upvoted/downvoted by other users (Reddit-style: one
  active vote per person, re-voting the same direction removes it). The net
  score shows on every review, including your own; voting is a social
  interaction (requires `SOCIAL_ENABLED`) and you can't vote on your own
  review.
- A season or episode can now get its own critique (rating + text + audience,
  votes included) directly from its row in the episodes list — the same
  "Mes reviews" component already used on the 4 work-detail pages, opened in
  a discreet icon-triggered modal (same pattern already used for its comment
  thread).
- Automatic daily backups (admin "Sauvegarde"): dumps are now persisted to
  disk (a dedicated Docker volume in self-host) instead of a one-off ad-hoc
  download, kept as the 7 most recent, listed/downloadable/deletable from the
  admin page, with a scheduled 3h job (also triggerable on demand from
  `/admin/jobs`).
- Admin dashboard redesign ("Poste de contrôle"): a status strip of the 4
  numbers an admin actually checks at a glance (accounts, services, jobs,
  backups), each linking to its page, plus every admin destination grouped by
  concern instead of one flat grid.
- `/admin/emails` and `/admin/push` merged into a single `/admin/communications`
  page (two tabs — preview/test-send a template, test/broadcast a push —
  instead of two separate nav entries for the same admin gesture).
- Home page redesign: a responsive card-grid dashboard (one card per enabled
  domain, always shown — even empty, with its own "voir plus" shortcut — so
  the layout never silently drops a section), a "Bientôt" teaser card for
  Podcasts/Jeux de société once opted into, and the activity feed teaser
  folded into the grid instead of sitting above/below it.
- Fixed: a Figurant's derived pseudonym avatar was seeded on their real,
  constant user id — the same identicon resurfaced on every thread they
  posted in even though the displayed pseudonym differed, defeating the
  point of not being able to correlate their activity across threads. Now
  seeded on the pseudonym itself (caught by a `frontend-design` pass).
- Dev/self-host: `WEB_ORIGIN` now accepts a comma-separated list (e.g. to
  allow both `localhost`).

## 0.7.0 — P4: lists & Figurant mode

- Figurant/ghost mode (P4, increment 6 — closes P4): switching a profile to
  `GHOST` now applies immediately — incoming followers removed, outgoing
  follows/requests toward non-public profiles cancelled, shared lists
  downgraded to Privé, all behind a confirmation modal showing live counts of
  what will change. A Figurant's comments and reviews are shown to others
  under a derived pseudonym ("Figurant n°…", computed at render, nothing
  stored) instead of being hidden — a Figurant can no longer follow a
  non-public profile, share a list, or be `@mentioned`. Moderation
  (`/admin/reports`) still sees the real identity.
- Lists (P4, increment 5): cross-domain `List`/`ListItem` (a work can be a
  movie, game, book or album, mixed freely in one list), two kinds — `RANKED`
  (drag-to-reorder "top 10", numbered) and `COLLECTION` (unordered grid).
  Own explicit visibility (Privé/Amis/Public, defaults to Privé) — like
  reviews, never inherited from the per-domain visibility facets; managing
  your own lists works with social off, only reading someone else's shared
  list is social-gated. An "Ajouter à une liste" button on every work page
  opens a checklist of your lists; a "Listes" carousel appears on profiles
  (own and others', visibility-filtered) linking out to `/lists` to manage
  your own. New activity events for list creation, items added (aggregated)
  and sharing a previously-private list. Drag-and-drop reordering uses a new
  dependency, `svelte-dnd-action`, also adopted for reordering the mobile
  bottom-bar shortcuts in Réglages (previously up/down buttons).
- Fixed: a movie/series' comment thread stayed permanently spoiler-blurred
  even after finishing it — `LibraryEntry.finishedAt` was never set
  automatically (only an explicit field nothing in the UI ever sent). It now
  tracks completion automatically (movies follow the status flip to
  "vu", series/anime follow watch progress reaching the end).
  - Activity feed: episode watches now emit an aggregated `PROGRESS` event,
    and logging a game/book replay emits `REWATCHED` (both were modelled but
    never wired to an emitter).
- Comments no longer dominate a work's detail page: the thread is now
  collapsed behind a toggle button showing the comment count, matching how
  discreet the reviews section is. New comments are rate-limited to one per
  5 seconds per user.

## 0.6.0 — P4: activity feed & comments

- CI pipeline (GitHub Actions): lint/build/test/e2e/Docker build gates,
  Dependabot, CodeQL, Codecov.
- Social follow-ups (P4): private profiles now return a locked identity-only
  preview (with a request/cancel affordance) instead of a 404 — GHOST/blocked
  still 404, and no content leaves the server. A "Mon profil" nav entry opens
  your own profile as others see it. "Mes reviews" rows link to the work and
  support bulk delete / audience changes; the revision history shows each
  version's text. `/notifications` gained a followers/following network view.
- Social notifications: a generic `Notification` model powers in-app alerts for
  new followers, follow requests and approvals (alongside new-episode alerts).
- Reviews on detail pages: rate + write a critique (with audience) and read the
  community's reviews directly on each media/game/book/album page. The default
  review audience is now configurable from "Mes reviews".
- Profile bio is now editable from account settings (it was displayed but had
  no input).
- Activity feed (P4, increment 3): a materialised `ActivityEvent` log records
  library milestones (started/finished/dropped/added/favourited) and reviews
  across all four domains. A home feed at `/feed` (people you follow, binge-
  aggregated), a "Dernières activités" teaser on the home page, and a "Activité
  récente" timeline on each profile (visibility-filtered by the Activité facet).
- Comments (P4, increment 4): threaded discussion (flat + one reply level) on
  any work and, for series/anime, their individual seasons/episodes. Automatic
  spoiler masking compares the viewer's own progress (per-episode for
  season/episode targets, a binary "finished" gate for movies/games/books —
  albums are never masked, nothing to spoil), stacked with a manual tag; the
  reader can reveal a single blurred comment or turn off masking for the whole
  thread. Fixed 6-emote reactions (one per user/comment), @mentions and reply
  notifications reuse the existing `Notification` model and respect blocks.
  Reports are a polymorphic `Report` model (comments today, reviews/profiles
  ready for later) feeding a new `/admin/reports` moderation queue with a
  pending-count badge. The web app's first shared data-fetching layer,
  `@tanstack/svelte-query`, drives the thread (5s poll on the open thread only,
  paused when the tab is backgrounded).

## 0.5.0 — P4: social foundation & reviews

All of it is gated behind the runtime `SOCIAL_ENABLED` flag (off by default; a
single Docker image serves both modes), exposed to the web via `GET /api/config`.

- **Foundation**: `User.bio`/`profileAccess` (PUBLIC/PRIVATE/GHOST) and a
  `VisibilitySetting` matrix (per-domain × facet audience).
- **Social graph & profiles**: `Follow` (with private-profile approval) + `Block`,
  a central `VisibilityService`, public profiles at `/u/:username`, member search,
  and the account "Confidentialité" screen. Reusable identicon `Avatar`.
- **Reviews**: a `Review` model (mandatory /10 rating + optional text + audience)
  with edit history is now the single source of truth for ratings — the `rating`
  column was removed from every entry and projected from `Review` instead
  (rating your own items still works with social off). A "Mes reviews" management
  screen (`/reviews`) lists, edits and deletes them.
- Deferred within P4: social notifications (needs a generic `Notification` model),
  bio-editing UI, and the activity feed / comments / lists / Figurant increments.

## 0.4.0 — P3: games, books & music

- Games module (IGDB catalogue): library, statuses, playtime, Steam import,
  community ratings.
- Books module (Google Books catalogue): library, reading progress,
  StoryGraph/Goodreads import.
- Music module (MusicBrainz catalogue): library, listen status.
- Unified global search across all domains; `enabledDomains` enforced
  server-side on search/stats, and filters notifications.
- Unified async import framework — all sources (TV Time, StoryGraph,
  Goodreads, Steam) on one job engine with manual match-correction.

## 0.1.0 — P1 MVP, P1.5 TV Time import, P2 notifications

- P1: auth, search, tracking, episode progress, PWA, Docker self-host.
- P1.5: interactive TV Time import (analyze → review collection by
  collection → commit), matched through TVDB IDs, source-agnostic pipeline.
- P2: in-app notifications, periodic scan of tracked shows, Web Push,
  transactional/notification email via SMTP, PWA mobile access.
  Native (Capacitor) wrapper still outstanding.
