<script lang="ts">
  import { profilePath } from "@loomkeep/shared/rules";
  import { m } from "#lib/paraglide/messages.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade } from "svelte/transition";
  import { createMemberSearch } from "./member-search.svelte.js";

  const SHOWN = 4;

  let { query, onshowall }: { query: string; onshowall: () => void } = $props();

  const reduced = prefersReducedMotion();
  const search = createMemberSearch(() => query);
  const members = $derived(search.members?.slice(0, SHOWN) ?? []);
</script>

{#if members.length > 0}
  <section class="mt-8" in:fade={{ duration: reduced ? 0 : 160 }}>
    <h2
      class="text-dim v2:text-fg v2:font-display v2:text-xl v2:font-bold mb-2.5 text-sm font-semibold">
      {m.members_title()}
    </h2>
    <ul class="flex flex-wrap items-center gap-2">
      {#each members as member (member.id)}
        <li>
          <a
            href={profilePath(member.username)}
            class="group/chip bg-surface hover:bg-surface-2 v2:rounded-[10px] v2:pl-1.5 flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm font-semibold transition-colors duration-150">
            <Avatar seed={member.username} url={member.avatarUrl} size={28} />
            <span
              class="max-w-40 truncate underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 group-hover/chip:decoration-current">
              {member.displayName}
            </span>
          </a>
        </li>
      {/each}
      <li>
        <button
          type="button"
          class="group/all btn btn-ghost btn-sm"
          onclick={onshowall}>
          {m.members_show_all()}
          <Icon
            name="chevron-right"
            class="h-3.5 w-3.5 transition-[translate] duration-150 group-hover/all:translate-x-0.5" />
        </button>
      </li>
    </ul>
  </section>
{/if}
