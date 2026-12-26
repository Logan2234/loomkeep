<script lang="ts">
  // The links of a widget: put in order, renamed, and one field that adds
  // either a page of the app or a site, whichever is typed.
  import type { HomeQuickLinkBody } from "#lib/api/generated/contracts.js";
  import { matchingTitle } from "#lib/chat/attachments.js";
  import { currentHomeGate } from "#lib/home/gate.js";
  import {
    appDestinations,
    describeQuickLink,
    webAddress,
  } from "#lib/home/quick-links.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { HOME_LAYOUT_LIMITS } from "@loomkeep/shared/contracts";
  import { untrack } from "svelte";
  import { dndzone } from "svelte-dnd-action";
  import { slide } from "svelte/transition";
  import LinkIcon from "../LinkIcon.svelte";
  import LinkIconPicker from "./LinkIconPicker.svelte";

  let {
    links,
    onchange,
  }: {
    links: HomeQuickLinkBody[];
    onchange: (links: HomeQuickLinkBody[]) => void;
  } = $props();

  const MAX = HOME_LAYOUT_LIMITS.quickLinks;
  const reduced = prefersReducedMotion();
  const gate = $derived(currentHomeGate());

  // svelte-dnd-action wants its own `id` on every row (a link's `id` is the
  // screen it points to) and reassigns the rows mid-drag; the row ids only
  // live as long as the panel.
  type Row = { id: number; link: HomeQuickLinkBody };
  let nextId = 0;
  const toRow = (link: HomeQuickLinkBody): Row => ({ id: nextId++, link });
  let rows = $state<Row[]>(untrack(() => links.map(toRow)));
  let sent = untrack(() => JSON.stringify(links));

  // Undone from the editor's bar: the rows follow.
  $effect(() => {
    const now = JSON.stringify(links);
    if (now === sent) return;
    sent = now;
    rows = untrack(() => links.map(toRow));
  });

  function commit(next: Row[]) {
    rows = next;
    const changed = $state.snapshot(next).map((row) => row.link);
    const now = JSON.stringify(changed);
    if (now === sent) return;
    sent = now;
    onchange(changed);
  }

  const patch = (row: Row, link: Partial<HomeQuickLinkBody>) =>
    commit(
      rows.map((r) =>
        r.id === row.id ? { ...r, link: { ...r.link, ...link } } : r,
      ),
    );

  function rename(row: Row, input: HTMLInputElement) {
    const label = input.value.trim();
    if (label) patch(row, { label });
    else input.value = row.link.label ?? "";
  }

  const full = $derived(rows.length >= MAX);
  const used = $derived(
    new Set(rows.filter((r) => r.link.kind === "app").map((r) => r.link.id)),
  );

  let typed = $state("");
  let field = $state<HTMLInputElement>();
  let adding = $state(false);
  const address = $derived(webAddress(typed));
  const pages = $derived(
    appDestinations(gate).filter(
      (page) => !used.has(page.id) && matchingTitle(page.label(), typed),
    ),
  );

  function add(link: HomeQuickLinkBody) {
    commit([...rows, toRow(link)]);
    typed = "";
    field?.focus();
  }

  const addSite = (url: string) =>
    add({
      kind: "url",
      url,
      label: new URL(url).hostname
        .replace(/^www\./, "")
        .slice(0, HOME_LAYOUT_LIMITS.labelLength),
    });

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      if (address) addSite(address);
      else if (typed.trim() && pages[0]) add({ kind: "app", id: pages[0].id });
    } else if (event.key === "Escape" && typed) {
      // Empties the field before it closes the panel.
      event.preventDefault();
      typed = "";
    }
  }
</script>

<div>
  <h4 class="text-dim mb-2 text-sm font-semibold">
    {m.home_quick_links_config_yours()}
  </h4>
  {#if rows.length === 0}
    <p class="text-dim text-sm">{m.home_quick_links_empty()}</p>
  {:else}
    <ul
      class="bg-bg rounded-[14px]"
      use:dndzone={{
        items: rows,
        flipDurationMs: reduced ? 0 : 150,
        dropTargetStyle: {},
      }}
      onconsider={(e) => (rows = e.detail.items)}
      onfinalize={(e) => commit(e.detail.items)}>
      {#each rows as row, index (row.id)}
        {@const described = describeQuickLink(row.link, index)}
        <li
          class="group/link bg-bg after:bg-border relative flex min-h-12.5 items-center gap-2.5 rounded-[14px] py-1 pr-1.5 pl-2.5 after:absolute after:inset-x-3.5 after:bottom-0 after:h-px last:after:hidden">
          <Icon
            name="grip"
            class="text-dim group-hover/link:text-fg h-4 w-4 shrink-0 cursor-grab transition-colors duration-150" />
          {#if row.link.kind === "url"}
            <LinkIconPicker
              value={row.link.icon}
              name={row.link.label ?? ""}
              onpick={(icon) => patch(row, { icon })} />
            <span class="min-w-0 flex-1">
              <input
                class="hover:bg-surface-2 focus:bg-surface-2 -ml-1.5 w-full rounded-md bg-transparent px-1.5 text-[0.95rem] font-semibold transition-colors duration-150"
                aria-label={m.home_quick_links_rename({
                  name: row.link.label ?? "",
                })}
                maxlength={HOME_LAYOUT_LIMITS.labelLength}
                value={row.link.label}
                onkeydown={(event) => {
                  // The row would take them for its own keys, to be moved.
                  event.stopPropagation();
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
                onblur={(event) => rename(row, event.currentTarget)} />
              <span class="text-dim block truncate text-sm">
                {row.link.url?.replace(/^https?:\/\/|\/$/g, "")}
              </span>
            </span>
          {:else}
            <span class="flex w-9 shrink-0 justify-center">
              <LinkIcon icon={described?.icon ?? "link"} />
            </span>
            <span
              class="min-w-0 flex-1 truncate text-[0.95rem] font-semibold {described?.reachable(
                gate,
              )
                ? ''
                : 'text-dim'}">
              {described?.label ?? row.link.id}
            </span>
          {/if}
          <button
            type="button"
            class="btn-icon hover:text-danger h-9 w-9 shrink-0"
            aria-label={m.home_quick_links_remove({
              name: described?.label ?? row.link.id ?? "",
            })}
            onclick={() => commit(rows.filter((r) => r.id !== row.id))}>
            <Icon name="x" class="h-4 w-4" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<div
  onfocusin={() => (adding = true)}
  onfocusout={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null))
      adding = false;
  }}>
  <h4 class="text-dim mb-2 text-sm font-semibold">{m.common_add()}</h4>
  {#if full}
    <p class="text-dim text-sm">
      {m.home_quick_links_config_limit({ count: MAX })}
    </p>
  {:else}
    <input
      bind:this={field}
      bind:value={typed}
      class="input bg-bg"
      name="link"
      autocomplete="off"
      autocapitalize="off"
      maxlength={HOME_LAYOUT_LIMITS.urlLength}
      enterkeyhint="done"
      aria-label={m.home_quick_links_add_label()}
      placeholder={m.home_quick_links_add_placeholder()}
      {onkeydown} />
    {#if adding || typed}
      <div
        transition:slide={{ duration: reduced ? 0 : 180 }}
        class="bg-bg mt-2 max-h-56 overflow-y-auto rounded-[14px]">
        {#if address}
          <button
            type="button"
            class="add-row group/add"
            onclick={() => addSite(address)}>
            <Icon name="globe" class="text-soft h-5 w-5 shrink-0" />
            <span class="min-w-0 flex-1 truncate">
              {m.home_quick_links_add_site({
                site: new URL(address).hostname,
              })}
            </span>
            <Icon name="plus" class="text-dim h-4.5 w-4.5 shrink-0" />
          </button>
        {:else}
          {#each pages as page (page.id)}
            <button
              type="button"
              class="add-row"
              onclick={() => add({ kind: "app", id: page.id })}>
              <Icon name={page.icon} class="text-soft h-5 w-5 shrink-0" />
              <span class="min-w-0 flex-1 truncate">{page.label()}</span>
              <Icon name="plus" class="text-dim h-4.5 w-4.5 shrink-0" />
            </button>
          {:else}
            <p class="text-dim px-3.5 py-3 text-sm">
              {m.home_quick_links_add_none()}
            </p>
          {/each}
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  @reference "../../../app.css";

  .add-row {
    @apply after:bg-border hover:bg-surface-2 relative flex min-h-11.5 w-full items-center gap-3 px-3.5 text-left text-[0.95rem] font-medium transition-colors duration-150 after:absolute after:inset-x-3.5 after:bottom-0 after:h-px last:after:hidden;
  }
</style>
