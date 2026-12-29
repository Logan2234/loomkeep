<script lang="ts">
  import type { PodcastProgressDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import CountUp from "#lib/ui/CountUp.svelte";
  import { formatDate, formatNumber, formatRuntime } from "#lib/ui/format.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";

  // What a show has been to the viewer, in a few figures.
  let {
    progress,
    since,
  }: {
    progress: Pick<PodcastProgressDto, "heard" | "listenedMin" | "favorites">;
    /** When they started following it (ISO). */
    since: string;
  } = $props();

  const figures = $derived([
    ...(progress.listenedMin > 0
      ? [
          {
            value: formatRuntime(progress.listenedMin),
            label: m.podcast_figure_time(),
          },
        ]
      : []),
    {
      value: formatNumber(progress.heard),
      label:
        progress.heard === 1
          ? m.podcast_figure_heard_one()
          : m.podcast_figure_heard_many(),
    },
    ...(progress.favorites > 0
      ? [
          {
            value: formatNumber(progress.favorites),
            label:
              progress.favorites === 1
                ? m.podcast_figure_starred_one()
                : m.podcast_figure_starred_many(),
          },
        ]
      : []),
  ]);
</script>

<SideBlock title={m.podcast_your_listening()}>
  <dl class="grid grid-cols-2 gap-x-3 gap-y-4">
    {#each figures as { value, label } (label)}
      <div class="flex flex-col-reverse">
        <dt class="text-dim text-sm">{label}</dt>
        <dd class="font-display text-xl leading-tight font-extrabold">
          <CountUp text={value} />
        </dd>
      </div>
    {/each}
    <div class="flex flex-col-reverse">
      <dt class="text-dim text-sm">{m.podcast_figure_since()}</dt>
      <dd class="font-display text-xl leading-tight font-extrabold">
        {formatDate(since, { month: "short", year: "numeric" })}
      </dd>
    </div>
  </dl>
</SideBlock>
