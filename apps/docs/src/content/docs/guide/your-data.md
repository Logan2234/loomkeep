---
title: Your data
description: What you can export, in which format and for what, and how to delete your account.
---

Your data is yours: you can take all of it out, in open formats, at any
time, and delete it for good.

## What you can export

All from **Settings › Export**:

| Export                      | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | When to use it                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| **Complete archive** (JSON) | Everything: profile and photo, settings and consents, every library, history (film rewatches included), every playthrough and reading with their sessions, reviews, comments and the discussions you follow, messages sent and received (with your reactions and poll votes), lists and what you added to others', loans, follows, where others mentioned you, reports about your content (never who sent them), activity, XP and achievements, signed-in sessions, security log | A full backup, or to keep your data before leaving |
| **One library** (CSV)       | One domain as a flat table, one title per row                                                                                                                                                                                                                                                                                                                                                                                                                                    | A spreadsheet, or another app that imports CSV     |
| **For Letterboxd** (CSV)    | Your films seen, rewatches included, and your watchlist                                                                                                                                                                                                                                                                                                                                                                                                                          | Moving your films to Letterboxd                    |
| **For Goodreads** (CSV)     | Your books with their shelves and rereads; abandoned books on a "did-not-finish" shelf                                                                                                                                                                                                                                                                                                                                                                                           | Moving your books to Goodreads                     |

The complete archive lists your API keys, passkeys and the browsers that get
your notifications, but never their secrets: no key, no password hash, no
private link.

Your conversations come with the messages you received too, with their
author's username: they are half of the exchange. Nothing else about the
other member is in it, nor the messages they deleted or the moderation
removed.

The Letterboxd and Goodreads files can include your review texts if you ask:
they then become public there, even the ones you keep to your friends here.
Your private notes are never in them.

## Automatic backups

To save the complete archive every night without thinking about it, use the
[API](/api/recipes/backup/): it serves the same JSON.

## Deleting your account

**Settings › Delete my account** schedules the deletion of your account
**14 days** later, after you
[confirm it's you](/guide/security/#confirming-its-you). Until then nothing
changes: the account keeps working, an email gives you a one-click link to
cancel, a reminder comes 48 hours before, and the banner at the top of the
app or the same settings page lets you cancel too. You can say why you are
leaving if you like: only the reason is kept, with nothing linking it to
you. Before confirming, you can see exactly what will be deleted and what
stays:

- **On the day**: every session is closed; API keys and passkeys stop
  working.
- **Deleted**: your profile, libraries, history, playthroughs, readings and
  their sessions, a running timer, lists only you edit, follows, blocks,
  votes and reactions, notifications, activity, XP and achievements, saved
  views, settings, devices, API keys, passkeys, two-factor methods and
  recovery codes, push subscriptions, any premium plan and the earlier
  versions of your reviews. Notifications other members got about you go
  too, and so does the text of every message you sent: your friends keep
  their own messages, read-only.
- **Kept without your name**: your reviews as they last stood, comments, the works you added to other members' lists, your reports and
  your import history (without its details), shown as from a "Deleted
  user", so what others took part in still makes sense.
- **Handed over**: a list you edit with others passes to its earliest
  editor instead of disappearing.
- **Kept by the instance**: the security log, stripped of IP addresses and
  of details such as a former email address or a device name, and any
  moderation decision about you — with the copy of a comment it removed —
  without your identity. Failed sign-in attempts are the exception: they
  keep the email or username that was typed and the IP address they came
  from, to spot attacks on accounts, and go after a year like the rest of
  the log. An invitation sent to your address forgets it. Backups erase
  themselves within 30 days and are never used to bring an account back.

Once the 14 days are over there is no undo: export first if you might want
your data back. An administrator can cancel a scheduled deletion for you if
you ask them before the date.

### If you can't sign in anymore

You don't need the app or the website to ask for a deletion:

1. Try **Forgot password** on the sign-in page first: once back in, delete
   the account yourself as above.
2. If that doesn't work (lost access to your email, or to your two-factor
   method), write to the instance's administrator from the address your
   account uses and ask for its deletion. On loomkeep.app, that's
   [contact@loomkeep.app](mailto:contact@loomkeep.app).

The same data is deleted and kept as listed above, but right away: there are
no 14 days to change your mind, so export first if you can still get in.

## Inactive accounts

An account left unused for **two years** gets an email: it will be deleted
a year later unless you sign in once before then.
