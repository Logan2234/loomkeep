<script lang="ts">
  import AlertBell from "#lib/ui/AlertBell.svelte";
  import type { ListDetailDto } from "#lib/api/generated/contracts.js";
  import {
    LIST_KIND_LABEL,
    LIST_VISIBILITY_LABEL,
    workCountLabel,
  } from "#lib/constants/list-labels.js";
  import ListAddWorkButton from "#lib/lists/ListAddWorkButton.svelte";
  import ListFan from "#lib/lists/ListFan.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import WorkStage from "#lib/work/stage/WorkStage.svelte";
  import type { ListVisibility } from "@loomkeep/shared/enums";
  import { profilePath } from "@loomkeep/shared/rules";

  let {
    list,
    covers,
    inList,
    muting,
    onMembers,
    onMute,
    onEdit,
    menu,
  }: {
    list: ListDetailDto;
    covers: (string | null)[];
    /** The pages of the works already there, for the search that adds some. */
    inList: Set<string>;
    muting: boolean;
    /** Each one left out hides its button: what the viewer may not do. */
    onMembers?: () => void;
    onMute?: () => void;
    onEdit?: () => void;
    menu: {
      label: string;
      icon: IconName;
      danger?: boolean;
      onSelect: () => void;
    }[];
  } = $props();

  const VISIBILITY_ICON: Record<ListVisibility, IconName> = {
    PRIVATE: "lock",
    FRIENDS: "users",
    PUBLIC: "globe",
  };

  const canAdd = $derived(
    list.viewerRole === "OWNER" || list.viewerRole === "EDITOR",
  );
  const first = $derived(covers.find((url) => url !== null) ?? null);
</script>

{#snippet iconButton(
  icon: IconName,
  label: string,
  onclick: () => void,
  disabled = false,
)}
  <button
    type="button"
    class="stage-icon"
    aria-label={label}
    title={label}
    {disabled}
    {onclick}>
    {#if icon === "bell" || icon === "bell-off"}
      <AlertBell on={icon === "bell"} class="h-5 w-5" />
    {:else}
      <Icon name={icon} class="h-5 w-5" />
    {/if}
  </button>
{/snippet}

<WorkStage
  title={list.title}
  backdropUrl={null}
  coverUrl={first}
  backHref="/app/lists"
  backLabel={m.lists_title()}
  summary={workCountLabel(list.items.length)}>
  {#snippet art()}
    <span class="mb-1 flex shrink-0 pl-1.5">
      <ListFan {covers} large />
    </span>
  {/snippet}

  {#snippet pills()}
    <span class="stage-pill">
      <Icon name={list.kind === "RANKED" ? "trophy" : "list"} class="h-4 w-4" />
      {LIST_KIND_LABEL[list.kind]}
    </span>
    {#if appConfig.socialEnabled}
      <span class="stage-pill">
        <Icon name={VISIBILITY_ICON[list.visibility]} class="h-4 w-4" />
        {LIST_VISIBILITY_LABEL[list.visibility]}
      </span>
    {/if}
    {#if list.viewerRole !== "OWNER"}
      <a
        href={profilePath(list.author.username)}
        class="stage-pill pl-1.5 transition-colors hover:bg-[#2a2d37]">
        <Avatar
          seed={list.author.username}
          url={list.author.avatarUrl}
          size={22} />
        {list.viewerRole === "EDITOR"
          ? m.list_owned_by_editor({ name: list.author.displayName })
          : list.author.displayName}
      </a>
    {/if}
  {/snippet}

  <p class="text-dim mt-2.5">{workCountLabel(list.items.length)}</p>
  {#if list.description}
    <p class="text-soft mt-2 max-w-[60ch] wrap-anywhere whitespace-pre-line">
      {list.description}
    </p>
  {/if}

  {#snippet actions({ bar })}
    <div class="flex items-center gap-1 {bar ? 'shrink-0' : 'flex-wrap'}">
      {#if canAdd}
        <span class="mr-1.5">
          <ListAddWorkButton
            listId={list.id}
            title={list.title}
            {inList}
            placement={bar ? "end" : "start"}
            class={bar
              ? "btn btn-primary min-h-10 gap-2 px-3 py-0"
              : "btn btn-primary h-12 gap-2 px-5"} />
        </span>
      {/if}
      {#if !bar}
        {#if onMembers}
          {@render iconButton("users", m.list_members_title(), onMembers)}
        {/if}
        {#if onMute}
          {@render iconButton(
            list.notificationsMuted ? "bell-off" : "bell",
            list.notificationsMuted ? m.list_unmute() : m.list_mute(),
            onMute,
            muting,
          )}
        {/if}
        {#if onEdit}
          {@render iconButton("edit", m.lists_edit(), onEdit)}
        {/if}
        {#if menu.length > 0}
          <Dropdown placement="bottom-end" class="min-w-56">
            {#snippet trigger({ open, toggle, onkeydown })}
              <button
                type="button"
                class="stage-icon"
                aria-label={m.common_more_actions()}
                title={m.common_more_actions()}
                aria-haspopup="menu"
                aria-expanded={open}
                {onkeydown}
                onclick={toggle}>
                <Icon name="dots-horizontal" class="h-5 w-5" />
              </button>
            {/snippet}
            {#snippet children({ close })}
              {#each menu as action (action.label)}
                <button
                  role="menuitem"
                  type="button"
                  class="menu-item {action.danger ? 'menu-item-danger' : ''}"
                  onclick={() => {
                    close();
                    action.onSelect();
                  }}>
                  <Icon name={action.icon} class="h-4 w-4" />
                  {action.label}
                </button>
              {/each}
            {/snippet}
          </Dropdown>
        {/if}
      {/if}
    </div>
  {/snippet}
</WorkStage>
