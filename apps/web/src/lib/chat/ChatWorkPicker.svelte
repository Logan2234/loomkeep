<script lang="ts">
  import { debouncedValue } from "#lib/ui/debounced-value.svelte.js";
  import type { MessageWorkDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { searchWorks } from "#lib/api/search.js";
  import { foundWorks } from "#lib/chat/work-search.js";
  import Poster from "#lib/work/Poster.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { MessageWorkKind } from "@loomkeep/shared/contracts";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { loadRecentWorks } from "#lib/chat/recent-works.js";
  import { workDomain } from "#lib/chat/work-library.js";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import {
    isDomainEnabled,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import ChatPicker from "./ChatPicker.svelte";
  import { workKindLabel } from "./conversation-presentation";

  let {
    query,
    onpick,
    oncancel,
    holdsEnter = true,
    kinds,
  }: {
    /** What follows `/reco ` or `#`. */
    query: string;
    onpick: (work: MessageWorkDto) => void;
    oncancel: () => void;
    /**
     * Enter with nothing to pick still belongs to the picker: `/reco …` is no
     * message to send. A `#` that matches nothing is just text, though.
     */
    holdsEnter?: boolean;
    /** Only these kinds of works (`/where`: films and series). */
    kinds?: readonly MessageWorkKind[];
  } = $props();

  const MIN_LENGTH = 2;
  const isSquare = (work: MessageWorkDto) =>
    hasSquareCovers(workDomain(work.kind));

  const settled = debouncedValue(() => query.trim(), 300, "");
  const searched = $derived(settled.current);
  let picker = $state<{ handleKey: (event: KeyboardEvent) => boolean } | null>(
    null,
  );

  // What the instance knows answers at once; the catalogues' fuller answer
  // takes its place when it comes.
  const localQuery = createApiQuery(() => ({
    key: keys.search.works(searched, "local"),
    fetch: () => searchWorks(searched, "local"),
    enabled: searched.length >= MIN_LENGTH,
    keepPreviousData: true,
  }));
  const allQuery = createApiQuery(() => ({
    key: keys.search.works(searched, "all"),
    fetch: () => searchWorks(searched, "all"),
    enabled: searched.length >= MIN_LENGTH,
  }));
  const answer = $derived(allQuery.data ?? localQuery.data);
  const works = $derived(
    searched.length >= MIN_LENGTH && answer
      ? foundWorks(answer).filter((work) => !kinds || kinds.includes(work.kind))
      : [],
  );

  // Before anything is typed, the V2 offers what was added last: it is often
  // what one wants to talk about.
  const offersRecent = $derived(isUiV2() && holdsEnter && query.trim() === "");
  const domains = $derived(
    orderedDomains(auth.user?.domainOrder).filter(isDomainEnabled),
  );
  const recentQuery = createApiQuery(() => ({
    key: keys.chat.recentWorks(domains.join(), kinds?.join() ?? ""),
    fetch: () => loadRecentWorks(domains, kinds),
    enabled: offersRecent,
  }));
  const recent = $derived(offersRecent ? (recentQuery.data ?? []) : []);

  /** The composer's keys while the picker is open; true when handled here. */
  export function handleKey(event: KeyboardEvent): boolean {
    if (picker?.handleKey(event)) return true;
    return holdsEnter && event.key === "Enter";
  }
</script>

<ChatPicker
  bind:this={picker}
  items={recent.length > 0 ? recent : works}
  strip={recent.length > 0}
  title={recent.length > 0 ? m.chat_recent_title() : undefined}
  hint={recent.length > 0 ? m.chat_recent_hint() : undefined}
  key={(work) => work.href}
  label={m.common_works()}
  empty={searched.length < MIN_LENGTH
    ? m.chat_reco_prompt()
    : allQuery.loading
      ? m.common_loading()
      : m.common_no_results()}
  {onpick}
  {oncancel}>
  {#snippet row(work)}
    {#if recent.length > 0}
      <span class="block">
        <span class="block w-full overflow-hidden rounded-[10px]">
          <Poster
            src={work.imageUrl}
            title={work.title}
            alt=""
            caption={false}
            square={isSquare(work)} />
        </span>
      </span>
      <span class="mt-1.5 block truncate text-[0.84375rem] font-semibold">
        {work.title}
      </span>
    {:else}
      <span
        class="v2:w-10 v2:rounded-[7px] w-[26px] shrink-0 overflow-hidden rounded">
        <Poster
          src={work.imageUrl}
          title={work.title}
          alt=""
          caption={false}
          square={isUiV2() && isSquare(work)} />
      </span>
      <span class="min-w-0">
        <span class="v2:text-base block truncate text-sm font-semibold">
          {work.title}
        </span>
        <span
          class="text-dim text-micro v2:text-soft v2:font-sans v2:text-sm v2:normal-case block font-mono uppercase">
          {workKindLabel(work.kind)}{work.year
            ? `${isUiV2() ? "," : " ·"} ${work.year}`
            : ""}
        </span>
      </span>
    {/if}
  {/snippet}
</ChatPicker>
