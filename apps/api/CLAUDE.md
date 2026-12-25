# apps/api

NestJS + Prisma + PostgreSQL. Root rules: [../../CLAUDE.md](../../CLAUDE.md).

## Modules

- Modules sit in layers (infra, platform, community, domains, cross-domain,
  features) and import only their layer or below; a new module goes in
  `src/module-layers.spec.ts`. The same goes for file imports, except
  `.events`, `.writer`, `.queries`, `.util` files and `work/`. To tell a higher layer something, publish an
  event (`<module>.events.ts`, `emitAsync()`, `@OnEvent` in a `*.listener.ts`)
  ([ADR 0004](../../docs/adr/0004-api-structure.md)).
- A library write publishes the shared entry events (`work/entry.events.ts`);
  XP and activity rules live in their listeners
  ([ADR 0004](../../docs/adr/0004-api-structure.md)).
- One table set per domain; what the four share lives in `src/work/`
  ([ADR 0003](../../docs/adr/0003-data-model.md)), and a
  module reading every domain goes through `DomainRegistry`
  ([ADR 0004](../../docs/adr/0004-api-structure.md)).
- `common/` is infrastructure and pure helpers, importing no module.
- File names: a module file is named after its folder
  (`lists/lists.module.ts`, a second one names itself:
  `lists/list-works.module.ts`); a row-to-DTO function lives in
  `<subject>.mapper.ts`; a type only the API reads in `<subject>.types.ts`.
- No repository layer: services call Prisma. A query shape other modules
  reuse lives in its owner's `<model>.queries.ts`
  ([ADR 0004](../../docs/adr/0004-api-structure.md)).

## Contracts

- A request or response shape is its Nest class in `src/<module>/dto/`, with
  class-validator and a JSDoc per field: the web types itself from the
  generated OpenAPI ([ADR 0005](../../docs/adr/0005-shared-and-contracts.md)).
  Never a `…Dto` in `packages/shared`.
- Every field of a public (`/api/v1`) DTO needs a description and an
  `@example`: `generate:openapi` fails on a gap.
- Paginated `GET` lists take `page`/`limit` (`parsePageQuery`) and return
  `PagedResult<T>`.

## Prisma

- One schema file per owning module in `prisma/schema/` (`games.prisma`…);
  only that module writes its tables. Shared enums sit in `schema.prisma`.
- A query shape kept in a constant is `satisfies Prisma.UserSelect` (or the
  matching type), never `as const`: Prisma's types miss an unknown key next to
  a valid one, so a dropped column fails only at runtime. After moving or
  renaming a column, grep it across `src` and `test`.
- No `GENERATED ALWAYS` column: Prisma reads the expression as a default and
  every `migrate dev` tries to drop it. Fill the column from a trigger and
  guard it with a `CHECK` (see `WorkTarget`).
- Columns kept by triggers are never written by the app: progress counters
  ([ADR 0003](../../docs/adr/0003-data-model.md)),
  `WorkTarget` and `ActivityEvent.workType`/`listId`
  ([ADR 0003](../../docs/adr/0003-data-model.md)).
- A table that targets a work, season or episode keeps
  `targetType`/`targetId` as a composite foreign key to `WorkTarget` and gets
  the `work_target_ensure` trigger (ADR 0003).
- Shared enums (`packages/shared/src/enums.ts`) mirror Prisma's values: cast
  at the boundary, no mapping function.
- To try a migration, a local Postgres works:
  `/usr/lib/postgresql/16/bin/initdb` then `prisma migrate deploy`, and
  `prisma migrate diff --from-config-datasource --to-schema prisma/schema --script`
  must print an empty migration.

## Catalog

- Catalog rows are created when a user first tracks a work
  (`upsertFromSource()`), and a refresh drops a season or episode the
  source withdrew only when nothing points at it
  ([ADR 0003](../../docs/adr/0003-data-model.md)).
- TMDB movie and TV ids are separate namespaces: every call carries a
  `MediaType`. An anime is a TMDB show TMDB files as a Japanese animation
  (`isTmdbAnime`), stored `SERIES` or `ANIME`, never both: look it up with
  `storedTypesFor()` ([ADR 0007](../../docs/adr/0007-anime-from-tmdb.md)). TVDB ids are kept because the TV Time import reconciles on
  them.
- Import sources share a base class per domain (`MediaImportSource`,
  `BookCsvSource`): a new source only parses.

## Auth

- Access JWT (15 min) and rotating refresh tokens in encrypted `HttpOnly`
  cookies. `JwtAuthGuard` is global (`@Public()` opts out); personal API keys
  (`Bearer lk_…`) only on `@AllowApiKey()` routes.
- MFA has three second factors (TOTP, emailed code, WebAuthn): "has MFA?"
  counts all three. Sensitive actions use `@RequireRecentAuth`.
- Every `ee/` controller carries `EeLicenseGuard`, except `EeStatusController`.

## Runtime

- One API process per instance: imports, throttling, socket.io and the session
  cache live in memory; a new in-memory state adds a row to
  [ADR 0002](../../docs/adr/0002-one-api-process.md). A scheduled job goes
  through `JobRunService.record()`, which runs it once across replicas.
- A flag read on the API takes a fallback, so an unconfigured Unleash never
  locks a feature out.
- An email is a `build…()` in `src/mail/templates/<theme>.ts` drawn with
  `MailLayout` (`MailLayoutV2` for the accounts on the V2: check both), a line
  in `mail-templates.ts` and its sample in `mail-gallery.ts`; `MailService.send(template, recipient, …)` sends it,
  `sendRequired()` when the user is waiting on it.
