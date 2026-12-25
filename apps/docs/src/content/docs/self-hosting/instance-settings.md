---
title: Instance settings
description: What's open to every account on your instance, set from Admin › Instance settings.
---

**Admin › Instance settings** decides what every account of the instance can
use. Changes apply the next time each visitor loads the app; no restart, no
redeploy.

| Setting                  | Default | What it does                                                                                        |
| ------------------------ | ------- | --------------------------------------------------------------------------------------------------- |
| Social                   | off     | Follows, friends, activity feed, shared lists and other people's reviews.                           |
| Messages                 | off     | Private messages between friends (needs Social). Stored unencrypted in your database.               |
| Gamification             | off     | XP, levels, achievements and leaderboard.                                                           |
| Open registration        | off     | When off, only an [invitation](/self-hosting/administration/#invitations) lets someone sign up.     |
| Public API               | on      | Personal API keys and `/api/v1`. When off, the API answers `api.disabled`; existing keys are kept.  |
| Requests per minute      | 60      | Public API requests per minute and per account.                                                     |
| Update check             | on      | Looks up the latest version once a day and flags a newer one in Admin › Services.                   |
| Count this instance      | on      | Sends a random id and the version with the update check: see [Telemetry](/self-hosting/telemetry/). |
| Delete inactive accounts | off     | Warns an account by email after 24 months without a sign-in, deletes it after 36.                   |
| Instance name            | empty   | Replaces the “Loomkeep” logo atop the home page, sign-in pages and emails.                          |
| Welcome message          | empty   | A few lines for visitors, as plain text.                                                            |
| Contact address          | empty   | Shown to members, and the `Reply-To` of emails.                                                     |
| Go straight to sign-in   | off     | Signed-out visitors skip the home page.                                                             |
| Terms of service address | empty   | Your own terms, linked at sign-up and in the footers.                                               |
| Privacy policy address   | empty   | Your own privacy policy, same places.                                                               |
| Domains                  | on      | One switch per domain (films and series, games, books, music, podcasts): see [below](#domains).     |

A new instance starts with registration off, but still takes its first
account, so you can sign up before inviting anyone. With `ADMIN_EMAIL` set,
that first account is the one with that address. An instance created before
this default keeps the setting it had.

A family instance often keeps registration closed once everyone has an
account, and leaves social on so lists can be shared.

## Terms and privacy

A self-hosted instance serves none of loomkeep.app's legal pages. Publish
your own wherever you like and set their addresses: sign-up then asks to
accept them. With neither address, there is nothing to accept. Members who
already have an account are not asked again.

## The announcement strip

A strip at the top of every page, beside the navigation in the app, to warn
people ahead of a maintenance or tell them something is wrong. Write it in **Admin › Communications ›
Banner**: it shows within a couple of minutes for everyone, with no redeploy,
and **Remove** takes it down.

Pick a message:

- **Scheduled maintenance**: the start and end of the work, shown in each
  reader's time zone.
- **Degraded service**: a fixed sentence saying some services are disrupted.
- **Your own text**, one box per language. A reader gets their language, else
  English, else the first one you filled in.

Each message is translated into the reader's language, except your own text.
You also choose how important it is, which pages show it (signed-in pages,
public pages or both), whether visitors can close it, a window of dates
during which it shows, and a link that adds a "Learn more" button (a page of
your site, or a full `https://` address). Saving again brings the strip back
for those who closed the previous one.

It comes from your instance's API, so it is not shown while the API itself
is down. To take the whole site down for a while, see
[Feature flags](/self-hosting/optional-services/feature-flags/#taking-the-whole-site-down).

## Domains

Each domain (films and series, games, books, music, podcasts) can be turned
off for the whole instance. A domain that is off disappears from the app for every
account: navigation, search, home page, statistics, alerts. Library entries
are kept, still appear in exports, and come back when the domain is turned
on again. At least one domain stays on.

A domain whose [catalogue key](/self-hosting/catalogues/) is missing is off
whatever its switch says, and the admin page names the missing key: films
and series need `TMDB_API_TOKEN`, games `TWITCH_CLIENT_ID` and
`TWITCH_CLIENT_SECRET`, podcasts `PODCASTINDEX_API_KEY` and
`PODCASTINDEX_API_SECRET`. Books and music need no key.

## Setting them from the environment

Each setting can also come from an environment variable in `.env`. A
variable that is set **wins**: the admin page then shows the setting as
locked ("Set by …"). Leave them commented out to manage everything from the
page.

| Setting                  | Variable                            |
| ------------------------ | ----------------------------------- |
| Social                   | `SOCIAL_ENABLED`                    |
| Messages                 | `CHAT_ENABLED`                      |
| Gamification             | `GAMIFICATION_ENABLED`              |
| Open registration        | `REGISTRATION_ENABLED`              |
| Public API               | `PUBLIC_API_ENABLED`                |
| Free limit               | `API_RATE_LIMIT_FREE`               |
| Premium limit            | `API_RATE_LIMIT_PREMIUM`            |
| Update check             | `UPDATE_CHECK_ENABLED`              |
| Count this instance      | `TELEMETRY_ENABLED`                 |
| Delete inactive accounts | `INACTIVE_ACCOUNT_DELETION_ENABLED` |
| Instance name            | `INSTANCE_NAME`                     |
| Welcome message          | `INSTANCE_WELCOME_MESSAGE`          |
| Contact address          | `MAIL_SUPPORT_ADDRESS`              |
| Go straight to sign-in   | `REDIRECT_VISITORS_ENABLED`         |
| Terms of service address | `TERMS_URL`                         |
| Privacy policy address   | `PRIVACY_URL`                       |
| Films and series         | `MEDIA_DOMAIN_ENABLED`              |
| Games                    | `GAMES_DOMAIN_ENABLED`              |
| Books                    | `BOOKS_DOMAIN_ENABLED`              |
| Music                    | `MUSIC_DOMAIN_ENABLED`              |
| Podcasts                 | `PODCASTS_DOMAIN_ENABLED`           |

The first time the instance starts with this page, its values are taken from
these variables. After that, remove a variable from `.env` to unlock its
setting.
