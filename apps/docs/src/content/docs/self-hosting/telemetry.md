---
title: Telemetry
description: The one thing your instance tells loomkeep.app, why, and how to turn it off.
---

Loomkeep has no way to know how many instances run outside loomkeep.app.
To find out, the daily [update check](/self-hosting/scheduled-jobs/) asks
loomkeep.app for the latest version, and sends two values along with the
question.

## What is sent

Once a day, at 5:30 a.m. server time, and whenever an administrator clicks
**Check now** in Admin › Services, one `POST` to
`https://loomkeep.app/api/instances/ping` with:

| Field        | Example                                | What it is                                                                                                         |
| ------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `instanceId` | `0b6f3c3e-8d4a-4f7e-9a51-2c1d5e7f9a10` | A random id your instance generates the first time it sends one. Nothing about the server or its users goes in it. |
| `version`    | `1.15.0`                               | The Loomkeep version the instance runs.                                                                            |

Nothing else: no address, domain, account, library or usage figure. The
answer is the latest version, shown in **Admin › Services**.

## What is kept

loomkeep.app keeps, for each id, the version and when it was first and last
seen. It counts the ids seen in the last 30 days, by version, and
deletes an id once it hasn't been seen for 90 days.

Your IP address isn't stored: neither in the database nor in the API's or
the reverse proxy's logs. Like any request to loomkeep.app, it goes through
its hosting network, which sees the address in transit.

The id is random but stays the same from one day to the next, so it is
pseudonymous rather than anonymous: it tells instances apart without saying
whose they are.

## Turning it off

- **Admin › Instance settings › Count this instance**, or
  `TELEMETRY_ENABLED=false` in `.env`. The update check then reads the
  version from a public file on GitHub instead, sending nothing.
- `UPDATE_CHECK_ENABLED=false` turns off the update check itself: the
  instance then makes no request of its own to loomkeep.app or GitHub, apart
  from the survey below if an administrator chooses to send it.

If loomkeep.app doesn't answer, the update check falls back to GitHub too.

## The "Thanks for hosting" survey

Separately from the update check, an administrator is offered a short
survey about three days after the instance is first opened in Admin. It is
asked once per instance, never on loomkeep.app, and it is optional: **Later**
only keeps a reminder on the Admin home page, and **Don't offer it again**
ends it.

Nothing leaves your server until an administrator clicks **Send**, and
the dialog lists what will be sent first (**What will be sent**):

| Field                              | What it is                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| Who it is for, where it runs       | Multiple-choice answers, each optional.                                               |
| How you heard, why, what's tracked | Multiple-choice answers, each optional.                                               |
| What is missing                    | Free text, 280 characters at most.                                                    |
| E-mail                             | Optional, only to write back. Kept apart from the answers.                            |
| Version and language               | Added automatically: the Loomkeep version and the administrator's interface language. |

No instance id, domain, IP address, account or library figure goes with it,
and the answers can't be tied to the update check's id. loomkeep.app keeps
the answers with a date to the day, and deletes an e-mail address after
12 months.

The survey is a one-time, administrator-chosen message, not telemetry: it
works even if **Count this instance** is off, and `UPDATE_CHECK_ENABLED=false`
doesn't hide it. If your instance has no outbound access, sending fails and
you can simply close it.
