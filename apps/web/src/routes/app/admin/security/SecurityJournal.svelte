<script lang="ts">
  import type { SecurityEventDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { formatDate } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { Tone } from "#lib/ui/tone.js";
  import { DAY_MS } from "#lib/ui/date.js";
  import { slide } from "svelte/transition";
  import { securityJournal } from "./security-journal";

  let {
    events,
    labels,
    tones,
    copiedId,
    oncopy,
  }: {
    events: SecurityEventDto[];
    labels: Record<SecurityEventDto["type"], string>;
    tones: Record<SecurityEventDto["type"], Tone>;
    copiedId: string | null;
    oncopy: (event: SecurityEventDto) => void;
  } = $props();

  const days = $derived(securityJournal(events));
  let open = $state<string[]>([]);

  const DOT: Partial<Record<Tone, string>> = {
    success: "bg-success",
    danger: "bg-danger",
    warning: "bg-warning",
    accent: "bg-btn",
  };

  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - DAY_MS).toDateString();
  function dayLabel(day: string): string {
    if (day === today) return m.common_today();
    if (day === yesterday) return m.common_yesterday();
    const label = formatDate(new Date(day), {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  const time = (iso: string) =>
    formatDate(iso, { hour: "2-digit", minute: "2-digit" });

  const toggle = (id: string) =>
    (open = open.includes(id) ? open.filter((o) => o !== id) : [...open, id]);
</script>

{#each days as { day, lines } (day)}
  <section class="mb-7">
    <h2 class="text-soft mb-2 font-semibold">{dayLabel(day)}</h2>
    <ul class="data-list">
      {#each lines as line (line.events[0].id)}
        {@const event = line.events[0]}
        {@const shown = open.includes(event.id)}
        <li class="border-border @container border-b last:border-b-0">
          <button
            type="button"
            aria-expanded={shown}
            aria-controls="security-{event.id}"
            onclick={() => toggle(event.id)}
            class="fold-row flex min-h-13 w-full items-center gap-3.5 py-2 text-left">
            <span
              class="h-2.5 w-2.5 shrink-0 rounded-full {DOT[
                tones[event.type]
              ] ?? 'bg-dim'}"></span>
            <span
              class="grid min-w-0 flex-1 gap-x-4 @min-[560px]:grid-cols-[18rem_minmax(0,1fr)]">
              <span class="font-semibold">{labels[event.type]}</span>
              <span class="text-soft min-w-0 truncate">
                {event.identifier ?? ""}
                {#if line.events.length > 1}
                  <span class="text-dim ml-1.5 text-sm">
                    {m.admin_security_times({ count: line.events.length })}
                  </span>
                {/if}
                {#if !event.userId}
                  <span class="text-dim ml-1.5 text-sm">
                    {m.admin_deleted_account()}
                  </span>
                {/if}
              </span>
            </span>
            <span class="text-dim shrink-0 text-[0.9375rem] tabular-nums">
              {time(event.createdAt)}
            </span>
            <Icon
              name="chevron-down"
              class="fold-chevron text-dim h-4 w-4 shrink-0 {shown
                ? 'rotate-180'
                : ''}" />
          </button>
          {#if shown}
            <div
              id="security-{event.id}"
              transition:slide={{ duration: prefersReducedMotion() ? 0 : 200 }}>
              <ul class="mb-3 grid gap-2">
                {#each line.events as attempt (attempt.id)}
                  <li
                    class="bg-bg flex flex-wrap items-start gap-x-4 gap-y-2 rounded-xl px-4 py-3">
                    <span class="text-soft text-[0.9375rem] tabular-nums">
                      {time(attempt.createdAt)}
                    </span>
                    <div class="min-w-0 flex-1 basis-60 text-[0.9375rem]">
                      {#if attempt.detail}
                        <p class="break-words">{attempt.detail}</p>
                      {/if}
                      {#if attempt.userAgent}
                        <p class="text-dim text-sm break-words">
                          {attempt.userAgent}
                        </p>
                      {/if}
                    </div>
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      onclick={() => oncopy(attempt)}>
                      {copiedId === attempt.id
                        ? m.common_copied()
                        : m.common_copy()}
                    </button>
                  </li>
                {/each}
              </ul>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/each}
