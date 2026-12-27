# CLAUDE.md

Loomkeep: self-hosted media tracker (series, movies, anime, games, books,
music, and podcasts in early access), open-core under AGPL-3.0 with premium code in `ee/`
([ADR 0001](docs/adr/0001-open-core-agpl.md)). pnpm monorepo:

- `apps/api`: NestJS + Prisma + PostgreSQL. Its own rules: [apps/api/CLAUDE.md](apps/api/CLAUDE.md).
- `apps/web`: SvelteKit PWA. Its own rules: [apps/web/CLAUDE.md](apps/web/CLAUDE.md).
- `apps/docs`: docs.loomkeep.app (Astro Starlight + Scalar, from the public
  API's `openapi-v1.json`).
- `apps/mobile`: Capacitor Android shell that loads the instance's `/app`.
- `packages/shared`: what both apps read, behind `/contracts`, `/enums`,
  `/rules` and `/catalog` (no root import). The API reads its built `dist/`:
  run `pnpm build:package` after changing it.

Two destinations: Logan's hosted VPS (auto-deployed by `ci.yml` on `main`)
and self-hosting via `docker/`.

Structural decisions live in [docs/adr/](docs/adr/README.md): read the one
that applies before changing what it decided; a decision of that size gets
its own.

## Commands

```sh
pnpm dev                                       # api :3000 + web :5173
pnpm test                                      # all tests
pnpm build:package                             # after a change in packages/shared
pnpm generate                                  # OpenAPI + web types, after a DTO change
pnpm --filter @loomkeep/api exec vitest <file> # one API test file
pnpm --filter @loomkeep/api test:e2e           # API flow, `e2e` schema of the dev Postgres
pnpm --filter @loomkeep/web exec vitest --project component
pnpm --filter @loomkeep/api exec prisma migrate dev --name <name>
pnpm dev:docs                                  # docs :4321 (needs generate:openapi)
```

- `generate:openapi` exits silently without `JWT_ACCESS_SECRET` and
  `JWT_REFRESH_SECRET` (32+ characters each) and needs `apps/api` built.

## How to work here

- **Don't lint, format, typecheck or run the whole suite to verify.**
  `pre-commit` and `pre-push` do it, CI runs what a PR touches. Run a test
  only for new or changed logic, or a bug fix.
- **Architecture rules are specs**, not prose: `module-layers`,
  `table-ownership`, `trigger-columns`, `common-boundary`, `domain-parity`,
  `shared-contracts` (API), and ESLint rules. When one fails, its comment says
  why and what to do; never add to its list of exceptions.
- No new runtime dependency without asking.
- Never edit an applied Prisma migration: write a new one.
- Code, comments and commits in English. The UI is English-first (French,
  Italian), through Paraglide `m()`, never a hardcoded string.

## Pull requests

- Fill `.github/PULL_REQUEST_TEMPLATE.md`.
- A change someone outside the code would notice adds a one- or two-line
  bullet under `## [Unreleased]` in `CHANGELOG.md`. A breaking change for
  self-hosters (env var, default, port, removed route, migration that deletes
  data) goes first, under `### Breaking changes`, worded as what to do.
- Versions: the six `package.json` stay in lockstep, bumped with the
  `version-bump` skill in their own PR; merging it is the release. Publishing
  the Quackback changelog draft sends the newsletter: Logan's go-ahead only.
- Feedback and roadmap live on Quackback (feedback.loomkeep.app), not GitHub
  Issues (`.claude/skills/quackback-ticket`).

## Cross-cutting rules

- **Premium is a seam**: call `EntitlementService.isEffectivelyPremium()`,
  never `hasPremium()` (ESLint lists the two exceptions). A whole premium
  feature lives in `ee/` (API and web); the API core never imports it.
- **Errors are typed codes** (`packages/shared/src/catalog/error-codes.ts`),
  thrown as `AppException` and translated by the web
  (`apps/web/src/lib/api/errors.ts`): never show API-supplied text, a new
  failure mode is a new code.
- **Every alert** (bell, push, email) is declared once in `ALERTS`
  (`packages/shared/src/catalog/alerts.ts`).
- **Flags vs settings**: a flag is temporary, on Admin › Feature flags, and
  removed once its rollout is over (none today; how to add one:
  [ADR 0009](docs/adr/0009-in-app-feature-flags.md));
  permanent configuration is a setting, on Admin › Settings (an env var of the
  same name wins and locks it). Both live in `InstanceSettings`.
- **Social features** are gated by the `socialEnabled` setting;
  `SocialFeatureGuard` answers 404, never 403.
- **The API emits `/app/…` links** (push, email), saved with notifications and
  messages: a work's, a profile's or a list's comes from `workPath()`,
  `profilePath()` or `listPath()` (`packages/shared/src/rules/app-paths.ts`);
  for any other, grep before renaming a web route.
- **Docker**: every compose file is in `docker/`; the VPS picks its overrides
  in its own `.env` (`COMPOSE_FILE`). Logs never contain auth headers or
  request bodies.
