# Visual identity

Two interfaces ship side by side until the V2 is finished. The V2 replaces the
V1 screen by screen, for the accounts listed in Admin › Feature flags
only; everything
after its section describes the V1, still what everyone else sees.

## V2 (in progress, behind a flag)

**Concept:** dark first, clean and quiet; the posters give the light and the
colour. No loom or weaving imagery.

**Rules of the redesign**

- A V2 screen keeps every function of its V1. Whatever adds, removes, moves or
  renames something is listed and decided by Logan before it is coded.
- Nothing assumes four domains. Podcasts, board games and manga are coming: a
  row of domains wraps, a table takes seven columns, a sentence doesn't list
  or count them by hand. A planned domain shows its icon and its name in
  `dim`, says it is planned, and gets its hue when it opens.
- The V1 must not change: check it when a shared component is touched.
- Tokens and shared classes live in `src/ui-v2.css`. Inside a component, a
  `v2:` utility restyles, and `v2:hidden` / `hidden v2:block` swap markup.
- The flag can only follow the signed-in device: the docs, the app icon and the
  share image change for everyone on launch day.

**Palette**: amber is the main action, progress and the active item, nothing
else.

| Token            | Dark                  | Light     | Use                                    |
| ---------------- | --------------------- | --------- | -------------------------------------- |
| `bg`             | `#0E0F13`             | `#F7F5F3` | page                                   |
| `surface`        | `#15171D`             | `#FFFFFF` | block                                  |
| `hover`          | `#1A1C23`             | `#EFECE6` | hovered row or chip, segmented track   |
| `surface-2`      | `#23262F`             | `#EBE8E2` | secondary button, selected chip        |
| `border`         | `#2A2D37`             | `#DEDAD2` | separator inside a block               |
| `--field`        | `#6D7282`             | `#8A8172` | field and switch outline, 3:1 at least |
| `fg`             | `#F1EFE9`             | `#1C1712` | text                                   |
| `soft`           | `#C9CCD4`             | `#4A4338` | secondary text, unselected control     |
| `dim`            | `#A3A8B5`             | `#645C4E` | metadata                               |
| `accent`         | `#F5B841`             | `#7F5708` | progress, active item, link            |
| `btn` / `btn-fg` | `#F5B841` / `#1A1406` | same      | main action                            |

Success, danger, warning, the domain hues and the tiers are the V1's. A domain
hue always comes with its icon and its name: games and books are too close for
some colour-blind readers.

**Type**: Bricolage Grotesque for titles, Hanken Grotesk for the rest, with
tabular figures. No mono voice: `font-mono` and `.timecode` render in Hanken,
only `code`, `kbd` and `pre` stay monospaced. Sizes are 13 (`text-xs`,
`.text-micro`), 15 (`text-sm`), 16, 20 (`text-xl`), 28 (`text-3xl`) and 44 px
(`text-5xl`); a redone screen uses no other, the landing's headline aside.
Titles are in sentence case, never small capitals.
On a computer the root is 15px: these become 12, 14, 15, 19, 26 and 41, read
from further away but on a screen that holds more. So a size is always in rem
(`text-sm`, `text-[1.05rem]`), never in px, which would ignore this and the
density setting; `text-sizes.spec.ts` checks it. Spacing and page widths are in
px and don't move.

**Shapes**: space separates blocks, not lines; a block gets a background when
it can be moved or clicked. Radius 10px for controls, 44px high at least on
their own (`.btn-sm` and `.btn-icon` extend their touch area instead).

**Icons** (`lib/ui/Icon.svelte`, both versions): one hand. A 24 px grid, a
1.75 stroke with round ends, corners of 3 on a container and 1.6 on a bar, the
drawing within 3 to 21. One icon per meaning: the crown is the leaderboard,
the cup an achievement, the piece board games. The five shortcuts of the
installed app (`static/shortcut-*.svg`, and their Android glyphs) repeat them.

**Fields**: a text field, a checkbox and a radio answer the pointer (the outline
brightens), the press (a box shrinks to 0.9, its tick springs in) and the focus.
The focus ring hugs the border, so both share one curve; a button keeps a gap
around its own, and a bare link gets 6px corners.

**Logo**: a poster beside a cover (`BrandMark`), and the name in one colour
(`Wordmark`).

**Motion**: what the V1 section says under "Motion", plus: a control shrinks to
0.96 when pressed, the main button glows when hovered. An animation explains a
change (progress, XP, a season finished) and never plays under reduced motion.
What can be pressed always answers the pointer, the same way for the same thing;
the classes are at the end of `ui-v2.css`:

- What leads somewhere (`.setting-link`, `.go-row`) lights up, its mark
  (`.go-mark`) leans and its chevron (`.go-chevron`) moves on. A line that
  unfolds (`.fold-row`, `.fold-chevron`) lights up and slides open.
- What is chosen among several has one mark that slides to it
  (`createSlidingMark`: `SegmentedControl`, `Tabs`). A picture to choose
  (`ThemePreview`, `NavStylePreview`) rises and plays what it stands for; its
  tick (`PickedTick`) pops in.
- A face or a medal that opens a page grows within a ring (`.face`; any avatar
  directly in a link to a profile has it). A link (`.ink-link` in a text,
  `.link-accent`, `.btn-text`) fills its line from the left.
- A file to drop: the arrow falls into the tray (`.drop-zone`).
- The icon of a button makes the gesture of what it does: a plus turns, a lid
  lifts, an arrow goes down. One rule per icon in `icon-motion.css`, by its
  `data-icon`: nothing to add in the markup. It plays when the icon is a direct
  child of a button or a link, or in the menu. A new icon of an action gets its
  own; one that only marks a state has none.
- A password that shows comes from the left as a bar crosses the eye.
- What waits keeps its size: `BusyLabel` in a button, `.skeleton` for content.

What can't be used stays still under the pointer: `hover:` and `active:` skip
what is disabled (`app.css`), and a hover written by hand says it itself.

What moves by itself says that a value changed, once, and never when it first
shows (`lib/ui/pop.ts`): a star bursts (`FavoriteStar`), a bell rings
(`AlertBell`), a count pops when it grows (`MenuCount`), a word rolls
(`SwapText`, `CopyLabel`, `EmoteCount`). A large figure is the exception: it
counts up when it comes on screen (`CountUp`). Windows, toasts and messages
come with a little momentum and leave faster (`lib/ui/entrances.ts`). Going
from one page to another on a wide screen isn't animated.

A cover pointed at (`CoverFrame`, everywhere) glows in its own colours and comes
closer inside its frame: the frame, and what lies over it, don't move.
A container that would cut that light keeps room for it (`Carousel`), and a bar
above covers has a background only once they scroll under it (`LibraryToolbar`).

**Dialogs, menus, messages**: labels in sentence case above their field, rows
straight on the dialog, no box per row; a tile to pick is a lighter surface, the
picked one ringed in amber. A menu is one step lighter than a surface, without
an outline. A banner, an error and a toast are quiet surfaces: only their icon
takes the color of what they say. A page whose subject can't load says so in its
middle, with another try and the way back (`PageError`). A destructive button is
tinted, never outlined.

**Leaving a page**: nothing fades out with it, the next page would show under it
(`page-exit.spec.ts`).

**Loading**: placeholders stand for what isn't known yet only; the way back is
real and works at once (`StageBack`).

**Landing** (`routes/components/LandingV2.svelte`): the server reads the `lk-ui`
cookie and loads one version only. Sections in order: hero, playable demo,
import, domains, "what if it stops", phone, questions, final call; a
self-hosted instance drops the ones that speak for loomkeep.app.

- The wall wears the sign-in wall's trending covers (`landing-wall.ts`), each in
  the place of a work of the same catalog, so books and albums keep their share.
  Without an answer, it shows the covers picked by hand.
- The poster wall is lit by a projector that follows the mouse; still on a
  touch screen and under reduced motion. Scrims keep the text on a near-solid
  ground wherever the light goes.
- The demo gives the XP the app really gives (`landing-demo.ts`), and casts
  the light of the poster it shows.
- What an import brings or leaves behind repeats its guide in `apps/docs`.

**Sign-in, errors, legal pages**: the sign-in wall drifts slowly under the same
projector (`lib/ui/projector.ts`), the form on `surface` beside it. A field's
name sits above it, never in its placeholder (`AuthField`). An error says what
happened in plain words: no cinema vocabulary, someone may only track books.
Its number is on an amber ticket (`ErrorTicket`): whole and "valid nowhere" for
a 404, torn as the page arrives for any failure, which also offers a retry.

**Legal pages** (`routes/legal/LegalShell`): the mark and the way back, the other
documents as tabs, and the contents beside the text (folded on a phone), read
from its titles. The texts are never touched by the design. The server renders
them: what the V1 doesn't show is hidden with `v2:`, never branched on.

**Windows**: a window says what it does with what the app already knows, rather
than with an empty field.

- A number is set between a minus and a plus (`.number-big`), with a sentence on
  what it means: a goal's pace, the episode it leads to.
- A code is always six boxes (`OtpInput`), sent by the last digit.
- The answers to a question are filled and turn light once picked (`.answer`).
  A `.chip` has no ground at rest: it filters a list, it answers nothing.
- A list of people goes from the furthest to the least far, the viewer among
  them (`WorkFriendsReel`).
- Selecting anything brings the same floating bar, its actions in words.
- A new password is typed once: the eye checks it.
- Removing or overwriting shows what goes and what stays, before the button.
- A question (`ConfirmationModal`) is centred, under a picture of what it is
  about: the work, the person, else an icon. No cross: its two buttons answer it.
- A choice that opens another folds the rest: the tile picked in a report stays
  alone, with "Change", above what it asks next.
- Paper is the home's Note widget only: a work's note in a list is a quiet filled
  field, next to an amber button.
- Who may do something is one list to tick, the search above it, never a tab for
  those who can and a tab for the others.
- Large images: thumbnails instead of dots, the place in the set at the top.
- Every window is in Admin › Components with made-up data, and
  `windows/examples.spec.ts` fails when one is missing: that list is the
  inventory to go through when the design changes.

**Menu** (the V1 components, restyled with `v2:`):

- Desktop: the menu blends into the page, without panel or rule. Section
  titles in sentence case ("Library", "Tracking"), "Activity feed" for the
  feed. The amber ground keeps sliding to the active item. Messages (with its
  count) joins the list; the chat bubble stays, with a setting to hide it (kept
  on the device). Hidden, it still shows beside an open panel, to close it.
- Settings, Admin and the profile (name, level, sign out) stay at the bottom of
  the screen, apart from the list: they don't move when a domain is turned off.
- The menu is open or folded, never unfolded by hovering. Its one button shows
  under the pointer: in place of the logo when folded, right of the name when
  open. The choice is kept on the device; without one, it starts open from
  1024px. The settings, which have a column of their own, fold it.
- Messages and the bell come right after Search, before the works: they say what
  waits for an answer. The admin's list keeps the bell in the same place.
- Folded, a line takes the place of each section title: the entries move up
  rather than leaving a hole.
- The bell's panel opens beside
  the menu (`bell.svelte.ts`), and nothing floats over the page's top any more.
- The first-steps pill and the three navigation styles stay; the V2 menu takes the place of Marquee. Dock sizes its buttons on
  the height of the window, so seven domains still fit.
- Phone: "Library" and "Profile" get short labels (`tabLabel`), the avatar stays. The active
  tab's amber disc, the menu handle and the edge tab (alerts and messages)
  don't change: icons beside a long page title don't fit.

**Home** (`lib/home/`, the V1's blocks and grid):

- Covers sit straight on the page, lined up with its title. What is only read
  (days, figures, names: `isFilled`) gets a ground, and the filled blocks
  stacked with the same edges share one, parted by a rule: `stackedJoints` finds
  them, there is nothing to set. The frames come back while customising. On a
  phone each keeps its own ground.
- A title keeps its icon and loses the domain prefix ("Games in progress"); in a
  narrow block it stays at 16px. A chevron at its end leads to the page.
- `CoverShelf` is the body of every block of works: covers side by side when
  there is room, rows when it is narrow or low, both saying the same things
  (`ShelfItem`). A work has one button, on its cover: a tick.
- Each says where you stand, then what is left: "S04E07, 4 left", "21 h of
  23 h", "102 pages left" and the percentage, the episodes waiting. The game
  first in line is shown large, a book has its figures beside its cover.
- "To watch" has a third display, `featured`: one large work, its next step and
  the others as thumbnails. It is the default of a home never customised; a
  customised home keeps its row of posters until its owner picks it. The page
  then glows with the poster's colour (`glow.svelte.ts`).
- "This week": the days first (`WeekDays`), seven columns when it is wide.
- Reading goal: a shelf, a spine per book, filled once read; a bar past 24.
- Level and streak: a medal ringed by what is left before the next level, a
  flame per active day (UTC, like the streak; sent to the profile's owner only).
  No sentence that nudges. The XP gained floats up on both shells.
- Podium: steps in gold, silver and bronze; wide, the ranking and what is
  missing to pass the one above.
- An album's record slides out of its sleeve when pointed at; lists open like a
  hand of covers; a ranked list wears its ranks as large as its covers.
- "What to watch tonight?" shows the day's pick over the whole block, with its
  length, its rating and where to watch it, then "Another idea" goes through the
  others, each once.
- "A year ago" is the same day of the five years before, each year named once.
- A note is a sheet of paper, the same in both themes, its first line as a
  title; touching it opens the private notes' editor.
- A horizontal divider can carry a title, for the blocks under it.
- Default page: level, week and goal share the ground of the right column, then
  tonight's pick and music; quick links, as tiles, across the bottom. The search
  ("Search" is one click away in the menu), "A year ago" and the version number
  are left out; the search block can still be added.
- A link to a site wears an icon of the set or an emoji.
- "Customize home" is a quiet link at the very end of the home, on both shells:
  it serves twice a year, so it takes no room at the top.
- Customising happens on the home itself (`/app?customize`, where the settings
  lead), saved as you go with an undo (`layout-autosave.svelte.ts`). The title
  names the mode, one line under it says what matters now, and the actions float
  in a bar at the bottom, like a selection's: nothing crosses the page. A phone
  edits its own home as a list.
- A widget is set beside itself (`WidgetPanel`, a sheet on a phone): the page
  stays in view and the widget answers each choice, saved at once and undone
  from the bar. No "Apply". A display is chosen on a drawing, which under the
  pointer does what the display does; kinds are chips, none picked meaning all;
  more than three orders, a list or a view are lines (`ChoiceRows`). Quick links
  have one field, for a page of the app or an address.
- Phone: a block is only as tall as what it shows. The level and streak pills,
  the first-steps card and the dots under a row stay.

**Library** (`lib/library/`, `lib/sagas/`):

- Works/Sagas sits against the title. "10 titles · 81 h to watch" stays under it.
- On the page: the saved views, a line of their own above the statuses (none
  until there is one); a count beside each status, which follows the search and
  the filters; four icons for the display mode; an icon for selecting. "Sorted
  by" opens a small sort menu in place.
- Cards: the progress bar under the poster, only once started (the room stays,
  so titles line up). A work not started says its length, or its status when
  the length is unknown. Paused and ghost come first, with their icon ("On
  hold, 16 / 20"). Hover: `CoverFrame`, and the favourite star.
- Table: no frame, status as text, progress under its count. Every column, sort,
  star and in-place edit stays. Release year becomes a sort and a hidden column.
- Wall: eight or ten a row, with progress, star and title on hover.
- Compact: titles on several columns, with their progress and star.
- A finished work says its rating, or the day it was finished, without a bar. A
  game says its hours played, a book "Page 212 of 544"; an album keeps its
  artist and drops its status.
- Statuses are evenly spaced. When they and the icons don't fit side by side, the
  icons join the sort's line, the statuses tighten and the search shrinks.
- Filters open beside the works, which close up without dimming, and stay open:
  the panel slides in and every poster glides to its new place, both ways. Under
  1024px they open over the page.
  Yes/no filters are buttons with an icon. Every sort, both orders, the loans and
  the table's columns stay; the size of the posters (cards and wall) joins
  them.
- Selecting: a round tick at the top right and a ring around the poster; the star
  hides meanwhile. One centred bar holds every action and "Select all".
- Sagas: a large fan of posters without a frame, the count, the next work and its
  button. One segment per work keeps its status colour and leads to the work;
  pointing at one brings its poster to the front. A line filters by state (in
  progress, waiting, finished), and the sections stay. "Mark all as seen", for
  every work already out, is in a menu on the row and on a work's page; with
  nothing left to mark, there is no menu.
- Artists: round pictures (the latest album's cover: the library has no portraits)
  in a grid, ringed by the share of the discography heard. Sections, next album
  and its button stay.
- Phone: search and filters are icons on the title's row, Works/Sagas is beside
  the count, and the statuses take the full width. Saved views stay on the page;
  display and selection stay in the filters. A long press on a saga with
  something left to mark opens its works and its actions.

**Work pages** (`lib/work/stage/`, one page component per domain):

- The route keeps the queries, the mutations and the windows; `MediaPage`,
  `GamePage`, `BookPage` and `MusicPage` only lay them out. The sentence and the
  bar under the header come from one plain function per domain
  (`media-progress.ts`…), tested on its own.
- Header: the poster on the left with its glow, the picture sliding under the
  menu. Only a picture gives it a minimum height: without one, it is as tall
  as what it says. The status is the only solid pill and opens a small menu to change it;
  the other pills, the ratings and the back button are dark glass, in both
  themes. On a phone, no poster over a picture; a cover alone is centred.
- One yellow button per page: the next step ("S3 E1 watched", "Reading
  session"). Done, it turns quiet ("Rewatch"). Not tracked, "Add to my library"
  stands with lists, the discussion and sharing only (listing a work doesn't
  track it). A small bar repeats the title and
  the actions once the header is out of sight.
- One bar the width of the page, in amber, with friends where they stand and the
  percentage on hover. Up to date and finished, it is green; up to date, its end
  is dashed. A film or an album has no bar, only its sentence. A game's runs to
  100% and marks the usual lengths; without a known length there is none.
- Right column: rating, where to watch, friends, tracking, details. A block with
  nothing to say isn't drawn. A phone gets one column, what the page is opened
  for first and the details last.
- "My tracking" (`TrackingBlock`): one block, a line per thing kept (how it is
  owned, who has it, the platform, the note). Each line is changed where it
  stands, with no edit mode; "Returned" takes one press. An empty line invites
  in the same place its fact will take.
- Rating: the wave (`RatingWave`), twenty bars for half points. It is a slider:
  arrows, drag or tap.
- Sessions (`lib/sessions/stage/`): a week of bars (time for a game, pages for a
  book), the latest ones, then the history in a window. Logging asks for one
  large number, already set; the rest is optional.
- Rewards: "+XP" beside the tick, the segments of a finished season lighting up
  in turn, and the poster's gleam for a finished season only. "+XP" goes with
  gamification, and nothing moves with reduced motion.
- Private and session notes (`NoteEditor`, `NoteText`): written on one block with its toolbar
  at the foot, which wears a field's outline and focus; read on a `surface`
  block, formatted, folded after eight lines.
- A physical copy is named by its format alone ("Vinyl").
- What unfolds ("See more", "View all") stays unfolded: its button goes away.
- On a wide screen the "Up next" bar leaves at the end of the episode list; on a
  phone it stays above the tab bar.
- A text link that leaves the app ends with ↗; a service with its logo needs none.

**Search** (`lib/search/`):

- The field is the page's title, the domains are pills under it (they filter one
  same search). "All" answers with the best match, large, in its cover's light,
  the people and studios beside it, then a list per domain with the domain's icon
  in its colour. A person, studio or franchise named exactly as typed is the best
  match, unless a work has that very title.
- A light spreads behind the field in use, amber or in the open domain's colour,
  then in the colours of the best match; the glass takes the domain's icon and a
  line runs while the catalogues answer. The empty field names what it can find,
  in turn.
- Three people beside the best match, no taller than its cover; "See more" opens
  the others across the page, under both, not down the column.
- A tick for "already in the library" is amber; the best match says it in words.
- The best match shows once every catalogue answered: it never jumps.
- A domain's results: its filter, or how many there are, and the round icon that
  starts a selection, as in the library. A long press and X still do.
- `WorkTile` is a catalogue's work everywhere: a cover without a frame, the
  status in words, and "+" always visible when it isn't tracked.
- A list of members has quiet buttons: the page keeps its one yellow button.

**Settings, account and admin settings** (`.setting-rows`, `.setting-list`):

- One rule for all of them: a section's title and its sentence on the page, its
  lines in one block on a wide screen, parted by a rule, and a tile each on a
  phone. Neither a line nor a page sets its own padding. A menu of links
  (`.setting-plain`) stays straight on the page.
- `.setting-panel` is the same block for what isn't lines: a table, the themes,
  the services. A control on a block sits on the page's colour (`--track`), a
  menu on `surface-2` (`--picker`), or neither would show.
- A line's icon sits on a tile (`.setting-mark`), in its domain's colour when it
  stands for one. A line that leads somewhere is clickable to its edges
  (`.setting-link`).
- A switch that is on tints its tile on a phone. The domains keep their own
  colour instead.
- Alerts: a table on a wide screen, each channel under its icon and its name; on
  a phone a tile per alert, with a button per channel.

**Dates** (`lib/ui/Calendar.svelte` and the fields around it):

- A day (`DateField`) is typed, its slashes put in, or picked; a period
  (`DateRangeField`) takes two clicks in one calendar; an hour is typed under it
  (`DateTimeField`). The month's name opens the years, then the months.
- A phone keeps its own wheel: these fields are the browser's there.
- A date of birth is three boxes (`BirthDateField`): a full one moves on to the
  next, erasing in an empty one goes back.
- Order, week and letters follow the reader's language.

**Person, studio and franchise pages** (`lib/creators/`, on `WorkStage`):

- Same header as a work, in the colours of the portrait, or of the best known
  work: a logo on white gives none. The logo stays on white in both themes.
- Tabs, not pills, switch between trades: the content changes, nothing is
  filtered. "5 of 12 watched" follows the open tab, short films and announcements
  aside, and only shows from the first one on. None for a studio or a franchise,
  whose works come a page at a time.
- Biography, details and links on the right; the photo's credit at the bottom.

# Seasons (V1 and V2)

A few weeks a year, the app dresses up (`src/lib/seasons/`). The current season
fills fixed places (`SeasonSlot`: loading screen, logo, home title, home posters,
avatars, public poster wall) through `<SeasonDecor slot="…" />`, which draws
nothing out of season. Screens never name a season.

- **Adding one**: a folder beside `christmas/`, exporting a `Season` (its dates,
  its components by place), and its line in `SEASONS` (`seasons.ts`). Leave out
  the places it doesn't decorate. On overlapping dates, the first of the list wins.
- **Dates** are the viewer's own, and come back every year (`between("12-01",
"01-01")`); a movable feast writes its own `Period`. One place can have a
  shorter period: Christmas puts hats on avatars on the 24th and 25th only.
- **Progress bars**: the home carries `data-season`; the season's stylesheet sets
  `--season-progress` there, an image over the amber. Other pages keep the amber.
- Decorations are `aria-hidden`, let clicks through, never move the layout's
  blocks around, hold still under reduced motion, and are checked in both themes.
  Nothing falls endlessly inside the app: only on the loading screen and the
  public walls. A season may use its own colours, red included.

**Achievements, leaderboard, reviews, lists**:

- Achievements: a medal (`Medal`) in the metal reached, its ring the way to the
  next tier; a blank when nothing is earned. The goal shows on hover, the tiers,
  rarity and pin once opened. On top, the badges worn on the profile with their
  free places, then the three nearest to being earned.
- Leaderboard: a podium, then rows whose bar compares the XP to the leader's.
  The level is the account's, whatever the period.
- Reviews: one column, the rating large. The bars above count each rating, and
  keep the reviews that have it. The domains are pills: they filter.
- Lists: a hand of covers (`ListFan`), the first work in front. A list's page has
  a work's header. Ranked, every work is a row with its number, all the same
  size; the domain is only said when there are several. What can be done to a
  work shows when pointed at, or by holding a finger on it. Nothing about the
  viewer's own library.

**Calendar** (`routes/app/calendar`):

- The week is seven tiles in the light of what comes out on them, today ringed.
  A day leads to its section; past the tiles, a phone keeps a thin row of them.
- Today's releases stand in large with their light ("Tonight" when an episode
  airs), then a row per release, day by day. Past the week, two stretches, "Next
  week" and "Later", where each row says its date.
- Filters by kind, only those that match something, and "All" to drop them.
- An episode is written "Season 1, episode 12". A backlog and a season finale are
  words in amber, not badges.
- Premieres: the most awaited across the page over its own picture, then rows of
  `WorkTile` by week, with "+" on each.

**Activity feed, notifications, discussions** (`routes/app/feed`,
`routes/app/notifications`, `lib/notifications`, `lib/comments`):

- The feed is filed by day, a frameless row per activity: the sentence, the
  rating in large amber figures, the cover. "You may know" closes the day the
  third activity falls in; its follow buttons are quiet, a row of amber ones
  would outshine the feed.
- An unread notification is an amber wash and an amber time, no dot. Times are
  the shortest there are ("12 min", "3 h", `formatAge`), and make way for the
  menu on hover. The bell's panel holds the same rows on its own surface
  (`--row-base`).
- A follow request says "Accept" in words; declining is a cross.
- Under a comment, reacting and replying are always in sight; what's rare stays
  in the "…" of the hover. The level beside a name is grey (`LevelBadge quiet`).
- A comment is written on one line that grows, with a send icon. The count only
  shows near the limit.
- Choosing a domain on a page of one's own (feed, statistics) is underlined tabs
  with the domain's icon, whatever is under them. `Tabs pills` is for a filter
  that isn't a domain (unread notifications).

**Messages** (`lib/chat`, `routes/app/messages`), one markup for the page, the
floating window and the phone's sheet:

- The list is frameless rows under underlined tabs; the one being read is filled.
  Works are searched too.
- The floating window is one column, the phone's sheet in a frame
  (`ChatColumn`): the list, then the conversation over it, with a way back. The
  full screen is the one with two columns.
- The bubble that opens it is grey: amber is for its count and for the page's
  main button. It turns into the cross that closes the window.
- What's written is in a bubble, the viewer's in an amber wash. A card (work,
  poll, review…) is never in a bubble: it is one itself. A work's card opens
  whole, and says what adding does in its domain's words ("To read").
- The header is the friend (picture and name, one link to the profile), the
  search and "…", which holds the shared works. Searching takes the header's
  place, the results that of the messages, with the words found marked.
- Shared works are covers, by month, with who shared them under the title.
- The pinned message is in a band under the header: alone, it is reached and unpinned there; several open their list.
- "+" opens the commands, and gives back what was being written. Typing "/"
  still does.
- The commands lead with what they do, `/reco` and the like under it. Each picker
  opens on something to choose (the works added last, before a title is typed)
  and lines up with the field. A poll is written whole in its own panel, which
  takes the field's place.
- `/spoiler` is a mark beside the field, never a word in the text. Received, its
  bubble has the length of the text, not its letters; once read it can be hidden
  again.
- A command's card says who it comes from and leads with its answer: the service
  both have, the work each one is at, the rating over the picture.
- "Seen at" takes the place of the time. Days and the unread line are plain
  words.

**Tags** (`TAG_V2`: `Pill`, `NewBadge`, `EarlyAccessBadge`, `BetaBadge`): one
shape wherever a word qualifies what it sits beside, a feature or a state. 13px,
in lower case, on a tint of its own colour, never outlined.

**Pages of links** (help, support, data sources): sorted by what one comes for,
never one grid of equal tiles. What matters most is a tile, the rest are
`BlockRow`s, whose closing icon says whether another site opens. Copy speaks in
the first person singular or not at all: there is one developer, never "we".
What an instance sends itself (emails, notifications) says neither.

**Keys** (`KeyCap`): one cap per key, lit when a shortcut is being shown.

**Starter deck** (`lib/starter`): the title is never over the cover, which bears
its own. Nothing in it is a cinema's: it also deals books and albums.

**Floating bars** (`LibraryBulkBar`, `SearchSelectionBar`): `surface-2`, no
border, a deep shadow. On a phone every action keeps its name, under its icon,
on a line of its own.

**Nothing found** (`LibraryCatalogPreview`): what sorts and counts goes with the
works; what's left says where to look next. Suggestions stay while one of them
is being added.

**Reacting** (`lib/social/ActivityReaction*`): beside the line's cover, never
over it. Held on a phone, the line stays lit, its emotes above and the private
reply right below.

**Moments** (`UnlockBubble`, `StarterTierUp`): the metal itself (gradient and
halo) carries the reward, with the name in the display face; no label in
capitals, no outline.

**Missing data** (`InsufficientDataNotice`): how far along, and a link to
exactly what's left to fill in.

**Lines of a block** (`.ruled-row`): parted by a rule that stops short of the
edges, so that the line pointed at keeps its rounded corners.

**Personal links** (`lib/ee/feeds`): pick the app, then two or three numbered
steps, one thing to press in each. The address isn't shown, unless the browser
refuses to copy it.

**Statistics** (`routes/app/stats`, `lib/stats`):

- "All" sums up; each domain keeps its detail in its own tab, one card away. The
  tab is in the URL.
- Figures are large, each on its own filled tile (`.figure-tile`, in `Figure`,
  `OverviewFigure` and `KpiStrip`). A tile that leads somewhere wears a chevron;
  one without it is not tappable.
- Values are bars, not curves (`Columns`): days and hours don't run into each
  other. All in the same amber; the one under the pointer says its number.
- The period only narrows "When do you watch?": most figures have no date.
- What's social is on "All" only, its essentials first, the rest unfolded.

**Profile** (`lib/profile`):

- Editing it is one window (`ProfileEditor`): the photo, the name and the bio,
  seen above the fields as others will see them. The photo is dragged and zoomed
  in its own view; nothing is sent before "Save".
- A choice with consequences shows them before and after, with their real
  numbers (`GhostSwitchModal`), never as a paragraph.
- Who they are sits straight on the page; the level is the only framed block.
- A domain is named once (`ProfileDomains`): what it holds, then what was made of
  it.
- The level block holds the medals put forward and links to achievements, history
  and leaderboard. It doesn't show them again.
- Lines of activity don't repeat whose profile it is (`FeedRow anonymous`).
- One amber button at most: follow, or message once followed.

**Settings** (`routes/app/settings`):

- A subject is a title and its rows straight on the page, set apart by space:
  `.setting-block`, `.setting-title`, `.setting-rows`, `.setting-list` and
  `.setting-heading` in `app.css` carry the frame of the V1 and the space of the
  V2, so a page writes neither.
- Only what is picked or opened keeps a surface: a style, a tile, a link out.
- "Saved" shows beside the control that changed, never at the top: these pages
  are long.
- The menu doesn't print its shortcuts; they are on the shortcuts page.
- A phone's list says each section's state under its name. No status chips above.
- Nothing is previewed that already applies at once.

**Imports** (`routes/app/settings/import`, `lib/import`):

- What can be imported today is a tile; what is coming is one line of names.
- A file is analyzed as soon as it is given: nothing is written before the last
  step, which the three steps on top say.
- The review has one tab per group of the export, and "To match" for what found
  nothing. Its bar follows, with what will be imported.
- Overwriting is neutral until it is ticked, red after.
- The history only marks failures.

**Links from an email** (`LinkOutcome`): the sign-in screen, and the envelope the
link came in, sealed with the answer: cream paper in the dark, kraft in the
light, never the color of the panel. A dead link says what to do instead of
naming its token; a failure that isn't the link's offers to try again. Someone
signed in is sent to the app, not to the sign-in page.

**Sharing to Loomkeep** (`QuickAddPanel` with `shared`): a work's page in small,
lit by its cover, which stays once added. Up to six lists are chips. A link
Loomkeep doesn't know leaves a search field.

**Arriving** (`OnboardingWizard`): the steps in a plain rail, a check once done,
no numbers and no dashed lines. A chosen domain is a tile filled with its own
color.

**First steps** (`FirstSteps`, on the home page only): one block, one thing to do
at a time. The starter deck comes first while the library is thin, then the
checklist; "Later" puts the deck off and leaves it in the list, "Skip" is for
good. No floating pill on the other pages.

**Emails** (`MailLayoutV2`, API): a card on the page, no banner, the mark drawn
with cells so that it shows without images. Light by default; the dark twin only
where the mail app reads `prefers-color-scheme`. One amber button, on the left.
Works come with their cover, times in the account's own zone. They go to the
accounts that have the V2.

**Administration**: the settings' quietness, for tables. Figures on their tiles
(as in Statistics), one line per thing with a colored dot for its state, details
opened under the line when there are any. A list is a `.data-list`: the settings'
blocks, one on a wide screen, a tile per line on a phone. Repeated failures fold
into one line that keeps every attempt. The search field is on the overview only; Ctrl K
brings it on the other pages.

An account's page has a part per tab, kept in the address, under its figures; its
state is written in words under the name, and what is out of the ordinary
(suspended, about to be deleted) sits in banners above the tabs. Its panels are
drawn with `account-snippets.svelte`.

What asks for a hand comes first: services down or missing above those that run,
the optional ones folded; reports to decide on as large cards with the content
to read, the decided ones as lines below. The statistics show one subject per
tab. A tool's controls hold in one bar above what they act on, the rest opening
under it (the e-mails' sample and test).

# V1 — "Séance"

Validated 2026-07-02 and reconciled with the shipped tokens on 2026-09-12.
Applies to the whole `apps/web` front. The semantic custom properties in
`src/app.css` are the source of truth; this document records their intent and
current values.

**Concept:** the two themes mean something — dark = "la salle" (lights off,
poster glows), light = "le programme" (paper). Signature devices: metadata as
a **timecode in a mono font** (year, `S01E04`, `2:46:00`, `12 / 24`), thin
**letterbox** hairline rules, rating shown as an **amber "marquee" cartouche**.

**Typography** (self-hosted via `@fontsource`, no runtime external calls):

- Display / titles: **Bricolage Grotesque** (chosen over Fraunces).
- Body / UI: **Hanken Grotesk** (replaces the old Inter).
- Data / timecodes: **Space Mono**.

**Smallest readable size** — running text that carries information (a cast
role, a legal notice, a caption) uses `.text-micro`: 11px on a phone, 12px
once there is room.

Pills are the exception and stay at `text-[0.6rem]`: a badge is read as a
shape and a colour before it is read as a word (ADMIN, PREMIUM, DÉBLOQUÉ,
NOUVEAU), and at 12px they stop reading as pills at all.

**Phone type scale** (SHL-07): four sizes, no arbitrary ones in between —
`.text-micro`/12px for metadata, 14px (`text-sm`) for secondary text, 16px
(`text-base`) for body and rows, 20px and up for titles. Space Mono is for
short metadata only (`S01E04`, `2:46:00`, `12 / 24`), never for a sentence
such as "Released on 05/10/1994 · In cinemas".

**Blocks on a phone** (SHL-06): a group is a filled, borderless block, its
title above it, one markup for both shells. `.panel` / `.panel-head` /
`.panel-body` when the title is a heading (home widgets, stats),
`.inset-card` when the title is the group's first row (settings). A poster
strip (`.panel-bleed`) stays out of the block. `.card` remains for objects
that stand apart.

**Page headers** (SHL-03): on a phone, `PageHeader` is a 56dp app bar —
icon, 20px title, actions at its end, a chevron only when the page isn't a
tab's own. The large title is the home screen's alone (`hero`). A subtitle
says what the page doesn't show already: a rule, a side effect, never a
rephrasing of the title.

**Empty states** (SHL-08): `EmptyState` with an `art` line drawing
(`EmptyArt`, traced once in amber), a title, one sentence, one action —
`compact` for a widget or a section. A filter with no match or an admin
table keeps a plain sentence. No dashed boxes.

**Palette** — single ownable accent = **projector amber**.

| Token     | Dark ("la salle") | Light ("le programme")                                    |
| --------- | ----------------- | --------------------------------------------------------- |
| bg        | `#0C0D10`         | `#F7F5F3` (warm paper; cards carry the visual lift)       |
| surface   | `#15171C`         | `#FFFFFF`                                                 |
| surface-2 | `#1E2128`         | `#EDEAE3`                                                 |
| border    | `#2A2E38`         | `#D3C7A8`                                                 |
| fg        | `#ECECEA`         | `#1C1712`                                                 |
| dim       | `#9AA0AE`         | `#6B6354`                                                 |
| accent    | `#F5B841`         | `#8A5F0A` (deep gold, AA-compliant as both text and fill) |
| accent-fg | `#1A1406`         | `#FFFFFF`                                                 |
| button    | `#F5B841`         | `#1C1712`                                                 |
| button-fg | `#1A1406`         | `#FFFFFF`                                                 |
| success   | `#5BD6A0`         | `#257E58`                                                 |
| danger    | `#F0647C`         | `#C73C57`                                                 |
| warning   | `#FFA552`         | `#AB590D`                                                 |

Primary button is asymmetric: amber fill in dark, ink fill in light.
Green/red are semantic only (success/danger), never decoration.

**Themes:** both light and dark shipped (toggle + system pref).

**Navigation:** collapsible icon **rail** on desktop (toggle button at top
expands it to a labelled sidebar; user avatar at bottom) + fixed **bottom tab
bar** on mobile. No horizontal top nav.

**Motion** — part of the feature, never a later polish pass: every UI change
ships the transitions of what it adds.

- What moves: anything that appears, disappears, expands or collapses
  (sections, modals, menus, toasts), and every state change a pointer or a key
  causes (hover, focus, pressed, selected, a chevron turning).
- Character: warm and lively, never loud, like the light of a projector
  coming up — fades, short slides, a slight scale (never below 0.95), colour
  and brightness shifts. A small playful touch is welcome where it rewards
  the user (a card lifting under the cursor, a badge or a level arriving, a
  count rolling up): a light overshoot of a few pixels or a few percent that
  settles at once. What stays out is the loud: big or repeated bounces,
  elastic wobble, spinning or shaking icons, long travel across the screen,
  anything still moving once attention has moved on, and anything that slows
  down an action repeated many times in a row (marking episodes, scrolling).
- Timing: ~150 ms for hover, press and colour; 180–250 ms for entering,
  leaving, expanding; ease-out in, ease-in out. Nothing past 300 ms except a
  deliberate one-off moment (a level reached, a count-up), and those stay
  under 500 ms.
- How: CSS transitions (`transition-colors`, `transition-transform`,
  `duration-150`/`200`) for state changes; Svelte's `fade`/`slide`/`scale` for
  what enters or leaves the DOM. Animate opacity, transform, colour and
  filter — not layout, so nothing around the movement shifts (Svelte's
  `slide` is the one exception, for unfolding content).
- Pressed, on touch: a phone has no hover, so whatever is tapped must answer
  the finger. Anything tappable without a pressed state of its own dims to
  70 % while pressed (`app.css`, base layer); a component that wants better
  (a scale, a fill) gives itself an `active:` utility, which opts it out.
- Reduced motion: Svelte transitions take their duration from
  `prefersReducedMotion()` (`#lib/ui/motion`, `duration: reduced ? 0 : 200`), and
  spatial CSS ones (transform) add `motion-reduce:transition-none`. Colour
  fades may stay.

Implementation: Tailwind v4 (`@tailwindcss/vite`), semantic light/dark tokens
in `src/app.css`, shared component classes (`.btn`, `.input`, `.card`,
`.chip`, `.timecode`).
