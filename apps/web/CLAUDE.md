# apps/web

SvelteKit PWA. Root rules: [../../CLAUDE.md](../../CLAUDE.md). Visual
identity and motion: [DESIGN.md](DESIGN.md).

## Structure

- App under `/app`, public site at the root. Auth comes from layout nesting:
  a screen under `app/` is gated automatically.
- `src/lib/` is sorted by domain like the API's modules (`books/`, `lists/`…),
  plus `ui/` (generic components, reuse before writing one), `shell/` (the
  app's frame) and technical layers (`api/`, `native/`…). Never a file flat in
  `lib/`.
- Core screens import `#lib/ee/…` directly and gate it with `useEeLock()`.

## API calls

- Types come from `#lib/api/generated/contracts.js` (generated, gitignored:
  `pnpm generate` after an API change). `typedRequest` types the body too.
- Calls go through `createApiQuery`, `createApiMutation` or
  `createApiInfiniteQuery`, never a hand-rolled `try`/`catch` with a
  `loading` state. `mutate()` drops only a call identical to one still
  pending. Deliberate exceptions: `CommentThread.svelte`, the held bulk
  delete of `LibraryBrowser.svelte`, the optimistic notification actions,
  the list page's `getMyList` → `getList` fallback.
- Query keys come from `src/lib/api/keys.ts`. A mutation's `invalidates`
  takes only what `invalidate` (`src/lib/api/invalidations.ts`) builds, one
  entry per thing touched; a new screen showing an entity is added there.

## UI

- Every string through `m()`; a key's prefix picks its catalog file
  (`settings_`, `admin_`…, `src/catalogs.spec.ts`), in `en`, `fr` and `it`.
- A success toast is only for an undo that saves something from being lost, or
  for what the screen doesn't already show (a report sent, a text copied).
  An action confirmed in a window goes out at once, with no undo on top: a
  passkey it asks for would only open once the toast left.
- A removal behind an undo toast (`deferUndoable`) that the user can write over
  meanwhile declares its `scope`; the API client's writes settle it first
  (`settleDeferred`).
- Check the mobile viewport on every UI change, and ship its transitions.
- A "Nouveau" badge is for a headline feature: a new capability with its own
  entry point (page, nav item, tab) or a whole new section (a settings
  section or subsection, a block of a page) that took real work and would open
  a release's notes. A filter, toggle, option, pill or extra inside an existing
  section gets none (the changelog covers it). One badge per feature, on its
  entry point or section title, registered in
  `src/lib/shell/feature-badges.ts` (21 days). Unsure: no badge.
- The installed APK can be releases behind: reach a native plugin only
  through `src/lib/native/`, whose wrappers check
  `Capacitor.isPluginAvailable()`. A new plugin goes in `apps/web` and
  `apps/mobile` at the same version.

## Tests

- Vitest `unit` (`*.spec.ts`, Node) and `component` (`*.svelte.spec.ts`,
  happy-dom + Testing Library). Logic that can live in a plain `.ts` is tested
  there first.
- Query by role or label, expect text from `m.*()`. The API is stubbed with
  msw (`src/lib/test/msw.ts`), never `vi.mock` of `#lib/api/*`; render with
  `renderWithQuery()`. An axe pass runs after every component test.
- A new route with a parameter needs a value or an exclusion in
  `.github/web-audit/pages.mjs`.
- No coverage threshold, no snapshot tests.
