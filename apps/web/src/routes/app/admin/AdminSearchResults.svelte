<script lang="ts">
  import { searchAdminSections } from "#lib/admin/admin-search.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { adminSearch } from "./admin-search.svelte";

  let { onclear }: { onclear: () => void } = $props();

  const groups = $derived(searchAdminSections(adminSearch.query));
</script>

<section aria-label={m.common_results()} aria-live="polite" class="space-y-6">
  <div class="flex items-center justify-between gap-3">
    <h1 class="font-display text-xl font-bold">{m.common_results()}</h1>
    <button class="btn btn-ghost btn-sm" onclick={onclear}>
      {m.common_clear()}
    </button>
  </div>
  {#each groups as group (group.label)}
    <section>
      <h2 class="text-dim mb-2 text-sm font-semibold">{group.label}</h2>
      <ul class="setting-list">
        {#each group.items as item (item.href)}
          <li>
            <a
              href={item.href}
              onclick={() => (adminSearch.query = "")}
              class="setting-link hover:bg-surface-2 v2:px-3 v2:py-2.5 flex items-center gap-3 p-4">
              <span class="setting-mark">
                <Icon name={item.icon} class="text-accent h-5 w-5 shrink-0" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block font-semibold">{item.label}</span>
                <span class="text-dim text-sm">{item.description}</span>
              </span>
              <Icon
                name="chevron-right"
                class="go-chevron text-dim h-5 w-5 shrink-0" />
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {:else}<p class="text-dim py-8">
      {m.admin_search_empty({ query: adminSearch.query })}
    </p>{/each}
</section>
