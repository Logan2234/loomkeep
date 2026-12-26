<script lang="ts">
  import type {
    ImportMatchDto,
    ImportPlanDto,
    ImportPlanItemDto,
  } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { SelectOption } from "#lib/types/select-option.js";
  import TabPanels from "#lib/ui/TabPanels.svelte";
  import Tabs from "#lib/ui/Tabs.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import ImportPlanItems from "./ImportPlanItems.svelte";
  import { importGroupLabel, importListSubtitle } from "./import-presentation";
  import type { useMatchSearch } from "./match-search.svelte";

  // The V2's review: one tab per group of the export, and one for what found
  // no match, wherever it comes from.
  let {
    plan,
    included,
    statuses,
    statusOptions,
    matchOf,
    search,
    ontoggle,
    onsetall,
    onchoose,
    tab = $bindable(),
  }: {
    plan: ImportPlanDto;
    included: ReadonlySet<string>;
    statuses: Map<string, string>;
    statusOptions: SelectOption[];
    matchOf: (item: ImportPlanItemDto) => ImportMatchDto | null;
    search: ReturnType<typeof useMatchSearch>;
    ontoggle: (key: string) => void;
    onsetall: (items: ImportPlanItemDto[], on: boolean) => void;
    onchoose: (key: string, match: ImportMatchDto) => void;
    /** A group's id, "todo" or "lists"; the first group when unset. */
    tab?: string;
  } = $props();

  const all = $derived(plan.groups.flatMap((group) => group.items));
  const todo = $derived(all.filter((item) => !matchOf(item)));
  // It stays once everything is matched, rather than vanishing under the hand.
  const hadTodo = $derived(all.some((item) => !item.match));

  const tabs = $derived([
    ...(hadTodo
      ? [{ value: "todo", label: m.import_tab_todo(), count: todo.length }]
      : []),
    ...plan.groups.map((group) => ({
      value: group.id,
      label: importGroupLabel(group.id),
      count: group.items.length,
    })),
    ...(plan.lists
      ? [
          {
            value: "lists",
            label: m.import_lists_heading(),
            count: plan.lists.length,
          },
        ]
      : []),
  ]);
  const current = $derived(tab ?? plan.groups[0]?.id ?? "lists");
  const items = $derived(
    current === "todo"
      ? todo
      : (plan.groups.find((group) => group.id === current)?.items ?? []),
  );
  const selected = $derived(
    items.filter((item) => included.has(item.key)).length,
  );
</script>

<Tabs
  {tabs}
  {current}
  onSelect={(value) => (tab = value)}
  label={m.import_review_tabs()}
  idPrefix="import-review"
  class="mb-4" />

<TabPanels {current} idPrefix="import-review">
  {#if current === "lists" && plan.lists}
    <p class="text-soft text-[0.9375rem]">{m.import_lists_hint()}</p>
    <ul class="mt-2">
      {#each plan.lists as list, i (i)}
        <li class="flex items-baseline justify-between gap-3 py-2.5">
          <span class="min-w-0 font-semibold wrap-anywhere">{list.name}</span>
          <span class="text-dim shrink-0 text-sm">
            {importListSubtitle(list)}
          </span>
        </li>
      {/each}
    </ul>
  {:else if current === "todo" && todo.length === 0}
    <p class="text-soft py-10 text-center">{m.import_all_matched()}</p>
  {:else}
    {#if current !== "todo"}
      <div class="flex items-center gap-4 text-[0.9375rem]">
        <span class="text-soft flex-1">
          {m.import_tab_selected({
            selected: formatNumber(selected),
            total: formatNumber(items.length),
          })}
        </span>
        <button
          type="button"
          class="link-accent"
          onclick={() => onsetall(items, true)}>
          {m.common_all()}
        </button>
        <button
          type="button"
          class="link-accent"
          onclick={() => onsetall(items, false)}>
          {m.common_none()}
        </button>
      </div>
    {/if}
    <ImportPlanItems
      {items}
      {included}
      {statuses}
      {statusOptions}
      {matchOf}
      {search}
      {ontoggle}
      {onchoose} />
  {/if}
</TabPanels>
