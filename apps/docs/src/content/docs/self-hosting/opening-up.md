---
title: Opening it to others
description: What to set up, and what you take on, before other people use your instance.
---

An instance for yourself needs little care. As soon as friends, family or
strangers have an account, a few things matter more.

## What you take on

Under the GDPR, you become the **data controller** for their accounts: you
answer for what is stored, for how long, and for their requests to see or
delete it.

Your instance serves none of loomkeep.app's legal pages. Write your own terms
and privacy policy, publish them, and set their addresses in
[Instance settings](/self-hosting/instance-settings/#terms-and-privacy):
sign-up then asks to accept them. loomkeep.app's
[privacy policy](https://loomkeep.app/legal/privacy-policy) is a starting point
to adapt; it is in French.

## Before you open it

- **[A domain with HTTPS](/self-hosting/https/)**: people will want the app
  on their phone, which needs it.
- **[Email](/self-hosting/email-and-push/)**: without SMTP, a forgotten
  password goes through an administrator, who passes the reset link on by
  hand.
- **[Backups](/self-hosting/upgrades-and-backups/#backups)**, copied off the
  server, and restored once to be sure they work.
- **Two-factor authentication** for every administrator. With the HTTPS
  override, the Admin area requires it.

## Choosing who gets in

In [instance settings](/self-hosting/instance-settings/):

- **Registration open**: anyone who finds the address can sign up. Add
  [Turnstile](/self-hosting/cloudflare/#turnstile-on-sign-up) against bots.
- **Registration closed** (the default of a new instance): only an
  [invitation](/self-hosting/administration/#invitations), by email or by a
  link, lets someone in, apart from the very first account. The right choice
  for a family or a group of friends.

## Search engines

An instance stays out of search results by default: its `robots.txt` turns
every crawler away and each page carries a `noindex` tag, so its address
and its copy of the Loomkeep landing page don't show up when people search.
Being reachable from the internet is enough for the people you give the
address to.

To be found by search engines (a public instance open to sign-ups, say),
set `PUBLIC_SEARCH_INDEXING=true` in `.env` and restart the `web` and `api`
services: the landing page and the legal pages become indexable, and
`robots.txt` points crawlers to the sitemap. The app itself, behind sign-in,
is never indexed.

It also gives a link to a work, shared in a chat or on a social network, a
preview with its title, synopsis and image. Anyone with such a link can then
tell that your instance knows the work, though not who tracks it. Adult works
are left out.

## Social features

With social features on, people see each other's activity, reviews and
lists, within the privacy settings each one chooses. Turn on **Messages** in
[Instance settings](/self-hosting/instance-settings/) as well and friends can
write to each other; their messages sit unencrypted in your database, so say
so to the people you open the instance to. They can also report what others
post, messages included: reports reach **Admin › Reports**, and administrators get
a daily email while some are pending. Someone has to look at them: see
[Moderation](/self-hosting/administration/#moderation).

## What happens on its own

- **Inactive accounts**, only if you turn the rule on, are warned by email
  after two years without use and deleted after three.
- **API keys** unused for a year are deleted.
- **The security log** keeps a year of sign-ins and sensitive actions.

The full list is in [Scheduled jobs](/self-hosting/scheduled-jobs/). Each
person can [export or delete](/guide/your-data/) their own data at any time,
without asking you.
