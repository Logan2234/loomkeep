<script lang="ts">
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";

  import { listLibrary } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Poster from "#lib/work/Poster.svelte";
  import { dailyIdeas, localDayNumber } from "#lib/home/daily-pick.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade } from "svelte/transition";
  import WidgetShell from "../WidgetShell.svelte";
  import { mediaHref } from "./media";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.tonightPick;
  const ANOTHER_HEIGHT = 44;
  const reduced = prefersReducedMotion();

  const plannedQuery = createApiQuery(() => ({
    key: keys.home.tonightPick(),
    fetch: () =>
      listLibrary({ statuses: ["PLANNED"] }).then((r) =>
        // Nothing still to come can be watched tonight.
        r.items.filter((e) => !e.mediaItem.upcoming),
      ),
    enabled: !!auth.user,
  }));

  // Sorted by id so the pick doesn't depend on the order the API sends.
  // Nothing picked means every type.
  const types = $derived(widget.config?.mediaTypes ?? []);
  const candidates = $derived(
    (plannedQuery.data ?? [])
      .filter((e) => types.length === 0 || types.includes(e.mediaItem.type))
      .sort((a, b) => a.id.localeCompare(b.id)),
  );
  const ideas = $derived(
    dailyIdeas(
      candidates.length,
      auth.user?.id ?? "",
      localDayNumber(new Date()),
    ),
  );
  let further = $state(0);
  const pick = $derived(candidates[ideas[further % ideas.length]] ?? null);

  // Poster beside the text when there's room, above it otherwise; either
  // way as tall as the widget allows.
  const body = $derived(bodyOf(size));
  const side = $derived(body.width >= (isUiV2() ? 270 : 300));
  const another = $derived(isUiV2() && candidates.length > 1);
  const posterHeight = $derived(
    side
      ? body.height
      : isUiV2()
        ? Math.min(
            body.height - (another ? ANOTHER_HEIGHT : 0),
            body.width * 0.68,
          )
        : Math.max(80, body.height - 64),
  );
</script>

{#snippet anotherButton(cls: string)}
  {#if another}
    <button
      type="button"
      class="btn btn-ghost btn-sm h-9 gap-2 px-3 {cls}"
      onclick={() => further++}>
      <Icon name="refresh" class="h-4 w-4" />
      {m.home_tonight_pick_another()}
    </button>
  {/if}
{/snippet}

<WidgetShell icon={def.icon} title={def.title()}>
  {#if plannedQuery.loading}
    <div class="flex h-full gap-3">
      <div
        class="skeleton shrink-0 rounded-lg"
        style:height={`${posterHeight}px`}
        style:width={`${(posterHeight * 2) / 3}px`}>
      </div>
    </div>
  {:else if pick && isUiV2()}
    <div class="flex h-full flex-col justify-center gap-2">
      <div class="flex items-center {side ? 'gap-4' : 'gap-3'}">
        {#key pick.id}
          <a
            href={mediaHref(pick.mediaItem)}
            tabindex="-1"
            aria-hidden="true"
            class="shrink-0 overflow-hidden rounded-[10px]"
            style:height={`${posterHeight}px`}
            style:width={`${(posterHeight * 2) / 3}px`}
            in:fade={{ duration: reduced ? 0 : 200 }}>
            <Poster
              src={pick.mediaItem.coverUrl}
              title={pick.mediaItem.title}
              alt=""
              seasonal />
          </a>
        {/key}
        <div class="min-w-0" aria-live="polite">
          <a
            href={mediaHref(pick.mediaItem)}
            class="hover:text-accent line-clamp-3 font-semibold transition-colors">
            {pick.mediaItem.title}
          </a>
          <p class="text-dim text-sm">
            {MEDIA_TYPE_LABEL[pick.mediaItem.type]}
          </p>
          {#if side}{@render anotherButton("mt-3")}{/if}
        </div>
      </div>
      {#if !side}{@render anotherButton("w-full")}{/if}
    </div>
  {:else if pick}
    <a
      href={mediaHref(pick.mediaItem)}
      class="group flex h-full gap-3 {side
        ? 'items-stretch'
        : 'flex-col items-center text-center'}">
      <div
        class="card group-hover:border-accent shrink-0 overflow-hidden transition-[border-color]"
        style:height={`${posterHeight}px`}
        style:width={`${(posterHeight * 2) / 3}px`}>
        <Poster
          src={pick.mediaItem.coverUrl}
          title={pick.mediaItem.title}
          alt=""
          seasonal />
      </div>
      <div class="flex min-w-0 flex-col {side ? 'justify-center' : ''}">
        <p class="timecode text-micro uppercase">
          {MEDIA_TYPE_LABEL[pick.mediaItem.type]}
        </p>
        <p
          class="font-display group-hover:text-accent line-clamp-2 font-bold transition-colors">
          {pick.mediaItem.title}
        </p>
        {#if side}
          <p class="text-dim mt-2 text-xs">{m.home_tonight_pick_tomorrow()}</p>
        {/if}
      </div>
    </a>
  {:else}
    <p
      class="text-dim v2:items-start v2:justify-start v2:text-left flex h-full items-center justify-center text-center text-sm">
      {m.home_tonight_pick_empty()}
    </p>
  {/if}
</WidgetShell>
