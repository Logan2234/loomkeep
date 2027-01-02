<script lang="ts">
  import { page } from "$app/state";
  import { getAuthorProfile, getPersonPage } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import PageError from "#lib/ui/PageError.svelte";
  import { landing, pendingPortrait } from "#lib/share/shared-poster.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { CreatorSource } from "@loomkeep/shared/contracts";
  import PersonPage from "./components/PersonPage.svelte";
  import { createPersonCredits } from "./person-credits.svelte.js";
  import StageSkeleton from "#lib/work/stage/StageSkeleton.svelte";

  const source = $derived((page.params.source ?? "") as CreatorSource);
  const id = $derived(page.params.id ?? "");
  const isAuthor = $derived(source === "openlibrary");
  const isArtist = $derived(source === "musicbrainz");
  const home = $derived(
    isAuthor ? "/app/books" : isArtist ? "/app/music" : "/app/media",
  );
  const orderOptions = $derived([
    ...(isAuthor || isArtist
      ? [{ label: m.creator_order_known(), value: "known" }]
      : []),
    { label: m.creator_order_newest(), value: "newest" },
    { label: m.creator_order_oldest(), value: "oldest" },
  ]);

  const personQuery = createApiQuery(() => ({
    key: keys.creators.person(source, id),
    fetch: () => getPersonPage(source, id),
    enabled: !!source && !!id,
  }));
  // An author's books take seconds to read: who they are shows first.
  const profileQuery = createApiQuery(() => ({
    key: keys.creators.authorProfile(id),
    fetch: () => getAuthorProfile(id),
    enabled: isAuthor && !!id,
  }));
  const person = $derived(personQuery.data ?? profileQuery.data);
  // Open Library's first-publication years are often wrong: an author's
  // books open on the most published ones instead.
  const credits = createPersonCredits(
    () => person,
    () => (isAuthor ? "known" : "newest"),
  );
</script>

<svelte:head>
  <title
    >{person
      ? `${person.name} · ${m.common_loomkeep()}`
      : m.common_loomkeep()}</title>
</svelte:head>

{#if personQuery.error && !person}
  <PageError message={personQuery.error} icon="user" backHref={home} />
{:else if person && !landing.held}
  <PersonPage
    {person}
    {credits}
    {home}
    {orderOptions}
    worksPending={!personQuery.data && !personQuery.error}
    worksError={personQuery.error}
    shownKey={keys.creators.person(source, id)} />
{:else}
  <StageSkeleton
    backHref={home}
    backLabel={m.common_back()}
    imageUrl={pendingPortrait.src}
    portrait
    actions={false} />
{/if}
