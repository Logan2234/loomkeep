<script lang="ts">
  import { sagaMemberStatus, type SagaMemberView } from "#lib/sagas/saga.js";
  import Carousel from "#lib/ui/Carousel.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { joinMeta } from "#lib/ui/format.js";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Poster from "#lib/work/Poster.svelte";

  // A saga on a V2 work's page: its works side by side, in order, the one on
  // screen ringed, each with where the viewer stands.
  let {
    title,
    members,
    currentId,
    adding,
    onAdd,
    addLabel,
    square,
  }: {
    title: string;
    members: SagaMemberView[];
    currentId: string;
    adding: boolean;
    onAdd: (member: SagaMemberView) => void;
    addLabel: (title: string) => string;
    square: boolean;
  } = $props();

  let strip = $state<HTMLElement>();
  // Opens on the work the page is about, without moving the page itself.
  $effect(() => {
    void currentId;
    const card = strip?.querySelector<HTMLElement>("[data-here]");
    const row = card?.closest<HTMLElement>('[role="region"]');
    if (!card || !row) return;
    row.scrollLeft = Math.max(
      0,
      card.offsetLeft - (row.clientWidth - card.offsetWidth) / 2,
    );
  });
</script>

<div bind:this={strip}>
  <Carousel items={members} keyOf={(x) => x.id} label={title}>
    {#snippet card(member)}
      {@const here = member.id === currentId}
      <div
        class="group relative isolate w-28 sm:w-32"
        data-here={here ? "" : undefined}>
        <div class={member.upcoming && !here ? "opacity-55" : ""}>
          <CoverFrame
            src={member.coverUrl}
            class="rounded-xl {here ? 'ring-btn ring-2' : ''}">
            <Poster
              src={member.coverUrl}
              title={member.title}
              alt=""
              {square} />
          </CoverFrame>
        </div>
        <p class="mt-2 line-clamp-2 text-sm leading-snug font-semibold">
          {#if here}
            <span aria-current="true">{member.title}</span>
          {:else}
            <!-- Stretched over the card, so the card is the link. -->
            <a
              href={member.href}
              class="focus-visible:after:outline-accent after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2">
              {member.title}
            </a>
          {/if}
        </p>
        <p
          class="text-sm {member.seen
            ? 'text-success'
            : member.dropped
              ? 'text-danger'
              : 'text-dim'}">
          {joinMeta(sagaMemberStatus(member), member.meta)}
        </p>
        {#if !member.badge && !here}
          <button
            type="button"
            class="absolute top-2 right-2 z-10 grid h-9 w-9 place-items-center rounded-[10px] bg-[#15171d]/92 text-[#f1efe9] transition-[background-color,transform] after:absolute after:-inset-1 hover:bg-[#2a2d37] active:scale-95 disabled:opacity-50"
            aria-label={addLabel(member.title)}
            title={addLabel(member.title)}
            disabled={adding}
            onclick={() => onAdd(member)}>
            <Icon name="plus" class="h-4.5 w-4.5" />
          </button>
        {/if}
      </div>
    {/snippet}
  </Carousel>
</div>
