<script lang="ts">
  // What a long press on a saga opens on a phone: every work with its status,
  // each leading to its page, then the saga's two actions.
  import TrackingStatusBadge from "#lib/library/TrackingStatusBadge.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import {
    sagaUnfinished,
    type LibrarySagaView,
    type SagaFinishing,
  } from "#lib/sagas/saga.js";
  import Drawer from "#lib/ui/Drawer.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";

  let {
    saga,
    finishing,
    onAdd,
    onFinish,
    onclose,
  }: {
    saga: LibrarySagaView;
    finishing: SagaFinishing;
    /** Adds the next work; undefined when it's in the library already. */
    onAdd?: () => void;
    onFinish: () => void;
    onclose: () => void;
  } = $props();

  let drawer = $state<Drawer | null>(null);
  const titleId = "saga-sheet-title";
  const ACTION =
    "active:bg-surface-2 flex min-h-13 w-full items-center gap-3.5 px-5 text-left font-medium";

  function then(action: () => void) {
    return () => {
      action();
      drawer?.close();
    };
  }
</script>

<Drawer bind:this={drawer} {onclose} labelledby={titleId}>
  <div class="px-5 pb-3">
    <h2 id={titleId} class="font-display text-xl font-bold">{saga.title}</h2>
    <p class="text-dim text-sm">
      {finishing.progress({ seen: saga.seen, total: saga.released })}
    </p>
  </div>

  <div data-drawer-scroll class="min-h-0 flex-1 touch-pan-y overflow-y-auto">
    <ul>
      {#each saga.members as member (member.id)}
        <li>
          <a
            href={member.href}
            class="active:bg-surface-2 flex items-center gap-3.5 px-5 py-2">
            <div
              class="w-9 shrink-0 overflow-hidden rounded-md {member.upcoming
                ? 'opacity-50'
                : ''}">
              <Poster
                src={member.coverUrl}
                title={member.title}
                alt=""
                caption={false} />
            </div>
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold">{member.title}</span>
              <span class="text-dim block truncate text-sm">{member.meta}</span>
            </span>
            {#if member.badge}<TrackingStatusBadge {...member.badge} />{/if}
          </a>
        </li>
      {/each}
    </ul>
  </div>

  <div
    class="border-border shrink-0 border-t pt-1 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
    {#if sagaUnfinished(saga.members).length > 0}
      <button type="button" class={ACTION} onclick={then(onFinish)}>
        <Icon name="check-check" class="text-accent h-5 w-5" />
        {finishing.label}
      </button>
    {/if}
    {#if onAdd}
      <button type="button" class={ACTION} onclick={then(onAdd)}>
        <Icon name="plus" class="text-dim h-5 w-5" />
        {m.library_saga_add_next()}
      </button>
    {/if}
  </div>
</Drawer>
