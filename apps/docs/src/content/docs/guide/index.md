---
title: Key concepts
description: Domains, statuses, rewatches, sessions and cycles — what Loomkeep tracks and how.
---

What Loomkeep tracks, and the words it uses for it. Once you know them, the
rest of the guide (imports, the calendar, your data) reads straight through.

## Domains

Loomkeep tracks four domains, each with its own library:

| Domain               | Catalogue    |
| -------------------- | ------------ |
| Films, series, anime | TMDB         |
| Games                | IGDB         |
| Books                | Open Library |
| Music (albums)       | MusicBrainz  |

Podcasts are in early access. You follow a show and tick its episodes: only the
ones out since you follow it count as "to listen to", and older ones can still
be marked; a star keeps the ones to find again. The catalogue, Podcast Index, gives the latest 1,000 episodes of a
show. Your subscriptions come in from an [OPML file](/guide/imports/opml/).
Turn on the bell of a show to
find its new episodes in your release summary.

Turn on only the ones you use in **Settings › Domains**; the others disappear
from menus, search and stats. Catalogues are searched live: a title is only
copied into Loomkeep once someone tracks it.

## Statuses

Every title in your library has a status. Each domain has its own:

| Domain               | Not started | Under way                | Finished             | Given up |
| -------------------- | ----------- | ------------------------ | -------------------- | -------- |
| Films, series, anime | To watch    | In progress, Rewatching  | Completed, Caught up | Dropped  |
| Games                | Backlog     | Playing, Ongoing, Paused | Completed            | Dropped  |
| Books                | To read     | Reading, Paused          | Read                 | Dropped  |
| Music                | To listen   | —                        | Listened             | —        |
| Podcasts             | To discover | Following                | Finished             | Stopped  |

For films, series and anime, the status **follows from what you watch**:
tick episodes and a series moves to In progress, then Completed. **Caught up**
means you have seen every episode out so far, and more are expected: one that
is only announced doesn't count as left to watch. **Paused** is a series in
progress you haven't watched for over 30 days: the next episode you tick puts
it back. **Rewatching** is a series you see again (see below). Only **Dropped**
is set by hand, and not on a series you have completed.

For games and books, you choose the status, since not everyone logs every
session. A first one starts what you hadn't begun:

- **Paused** is what you set aside and mean to take up again. Logging a new
  session does it for you; one you add long after the fact doesn't. What you
  have left still counts in your time to play or pages to read.
- **Ongoing** is for games without an end: online, sandbox, one more run. They
  have no time left, can't be paused and never ask for it, but you can still
  complete or drop them.

A game or book in progress without a session for over 30 days stays in
progress: its card says how long it has been, and its page proposes to pause
it.

## Rewatches and cycles

Watching a film again, replaying a game or rereading a book starts a new
**cycle**: the first viewing, playthrough or reading stays in your history,
and the new one is counted separately. For series, each episode keeps every
time you watched it, and the series counts once more each time a rewatch
reaches the end. The library shows how many times on the poster (**3×**), and
the title's page lists them all under **My tracking**, where you can add a past
one.

Only a series you completed or caught up on can be rewatched. The rewatch
covers what you had seen when it began: a season out since isn't part of it,
and the series goes back to In progress for it afterwards. It ends by itself
once every episode is seen again. From the status on the series' page, you can
also **finish** it early, episodes skipped or not, and it counts, or **stop**
it, and it doesn't.

A film you want to see again goes back to To watch, until you mark it watched.

While you rewatch a series, its card shows how far the rewatch has got, but
the library's **Progress** sort still goes by the series as a whole. A series
being rewatched is never **Paused**.

## Sessions

For games and books, you can log **sessions**: a date, a length, pages read
for a book, and notes. Sessions belong to the playthrough or reading under
way, add up to your time spent and feed your stats. The timer
logs one for you while you play or read.

Logging sessions is optional: a book marked Read without any session still
counts as finished.

## Private notes

Each title you track has a private note, that only you can read, under **My
tracking** on its page. It is saved when you leave the field, and holds up to
5,000 characters.

It understands the same formatting as [Messages](/guide/messages/#writing)
(bold, italic, quotes, `- ` lists, code…), plus, at the start of a line:

| Type                | Shows                     |
| ------------------- | ------------------------- |
| `# `, `## `, `### ` | a heading, in three sizes |
| `1. `               | a numbered list           |
| `- [ ] `, `- [x] `  | a box to tick, or ticked  |
| `---` alone         | a separator               |

`[a name](https://…)` names a link, anywhere in the text.

The buttons under the field do the same for the line you are on. **Enter**
goes on with a list or a quote, and leaves it on an empty line. In a series'
note, an episode code such as `S02E05` opens that episode. The notes of your [sessions](#sessions) are
written the same way.

## History

Everything you watch, play, read and listen to is dated, so your history and
stats show when, not just what. Imported titles sometimes come without dates:
they still count, but can't show up on a given day.
