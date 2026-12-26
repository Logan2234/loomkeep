<script lang="ts" module>
  import { type AlertChannel } from "@loomkeep/shared/catalog";

  import type { AlertKey } from "@loomkeep/shared/catalog";

  export interface AlertGroupRows {
    /** Left out for a matrix short enough to need no sections. */
    label?: string;
    alerts: {
      key: AlertKey;
      label: string;
      hint?: string;
    }[];
  }
</script>

<script lang="ts">
  import { updateMe } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Switch from "#lib/ui/Switch.svelte";
  import { TABLET_QUERY } from "#lib/constants/media-queries.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import {
    ALERTS,
    type AlertDefinition,
    isAlertEnabled,
    isAlertToggleable,
  } from "@loomkeep/shared/catalog";
  import type { Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import SettingRow from "../components/SettingRow.svelte";

  let {
    anchor,
    title,
    description,
    groups,
    columns,
    pushBlocked = false,
    notice,
  }: {
    anchor: string;
    title: string;
    description: string;
    groups: AlertGroupRows[];
    columns: ("bell" | AlertChannel)[];
    /** No device receives push: the choices are kept, but can't take effect. */
    pushBlocked?: boolean;
    /** Shown above the matrix, e.g. where push currently arrives. */
    notice?: Snippet;
  } = $props();

  // scope alone doesn't tie a cell to its group header for every screen
  // reader: with a row-group level, each cell lists its headers by id.
  const componentId = $props.id();
  const headerId = (...parts: (string | number)[]) =>
    [componentId, ...parts].join("-");

  const COLUMNS: Record<
    "bell" | AlertChannel,
    { label: string; icon: IconName }
  > = {
    bell: { label: m.settings_communications_bell(), icon: "bell" },
    push: { label: m.settings_communications_push(), icon: "smartphone" },
    email: { label: m.common_email(), icon: "mail" },
  };

  const wide = new MediaQuery(TABLET_QUERY);

  const mutation = createApiMutation(() => ({
    mutate: (change: {
      key: AlertKey;
      channel: AlertChannel;
      value: boolean;
    }) =>
      updateMe({
        alertPrefs: { [change.key]: { [change.channel]: change.value } },
      }),
  }));
</script>

<SettingRow {anchor} label={title} heading={!!title} {description} {mutation}>
  {@render notice?.()}
  {#if isUiV2() && !wide.current}
    {@render tiles()}
  {:else}
    <div class="setting-panel v2:mt-3 v2:py-2">{@render table()}</div>
  {/if}
</SettingRow>

{#snippet tiles()}
  {#each groups as group, index (group.label ?? index)}
    {#if group.label}
      <h3
        class="text-soft mb-2.5 text-[0.9375rem] font-semibold {index === 0
          ? 'mt-3'
          : 'mt-6'}">
        {group.label}
      </h3>
    {/if}
    <ul class="setting-rows">
      {#each group.alerts as alert (alert.key)}
        <li>
          <p class="font-semibold">{alert.label}</p>
          {#if alert.hint}
            <p class="text-soft text-[0.9375rem]">{alert.hint}</p>
          {/if}
          <div class="mt-3 flex flex-wrap gap-2">
            {#each columns as column (column)}
              {#if column === "bell"}
                {#if (ALERTS[alert.key] as AlertDefinition).bell}
                  <span
                    class="text-dim inline-flex h-10 items-center gap-1.5 pr-1.5 text-[0.9375rem]">
                    <Icon name="bell" class="h-4.5 w-4.5" />
                    {COLUMNS.bell.label}
                    <span class="sr-only">
                      {m.settings_communications_always()}
                    </span>
                  </span>
                {/if}
              {:else if isAlertToggleable(alert.key, column)}
                {@const on = isAlertEnabled(
                  auth.user?.alertPrefs,
                  alert.key,
                  column,
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label="{alert.label} · {COLUMNS[column].label}"
                  disabled={column === "push" && pushBlocked}
                  onclick={() =>
                    mutation.mutate({
                      key: alert.key,
                      channel: column,
                      value: !on,
                    })}
                  class="inline-flex h-10 items-center gap-1.5 rounded-[10px] px-3 text-[0.9375rem] font-semibold transition-[background-color,color,transform] duration-150 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40 {on
                    ? 'bg-btn text-btn-fg'
                    : 'bg-surface-2 text-soft'}">
                  <Icon name={COLUMNS[column].icon} class="h-4.5 w-4.5" />
                  {COLUMNS[column].label}
                </button>
              {/if}
            {/each}
          </div>
        </li>
      {/each}
    </ul>
  {/each}
{/snippet}

{#snippet table()}
  <table class="v2:mt-0 mt-2 w-full table-fixed border-collapse text-sm">
    <colgroup>
      <col />
      {#each columns as column (column)}
        <col class="w-17" />
      {/each}
    </colgroup>
    <thead>
      <tr>
        <td></td>
        {#each columns as column (column)}
          <th
            id={headerId("col", column)}
            scope="col"
            class="text-dim pb-1.5 text-center text-xs font-normal">
            <Icon name={COLUMNS[column].icon} class="mx-auto mb-0.5 h-4 w-4" />
            {COLUMNS[column].label}
          </th>
        {/each}
      </tr>
    </thead>
    {#each groups as group, index (group.label ?? index)}
      <tbody>
        {#if group.label}
          <tr>
            <th
              id={headerId("group", index)}
              scope="rowgroup"
              colspan={columns.length + 1}
              class="text-accent v2:text-dim v2:font-sans v2:text-[0.9375rem] v2:font-semibold v2:tracking-normal v2:normal-case text-micro pb-1 text-left font-mono font-normal tracking-[0.12em] uppercase
                {index === 0 ? 'pt-1' : 'v2:pt-6 pt-4'}">
              <span class="flex items-center gap-2">
                {group.label}
                <span class="bg-border v2:hidden h-px flex-1" aria-hidden="true"
                ></span>
              </span>
            </th>
          </tr>
        {/if}
        {#each group.alerts as alert, row (alert.key)}
          <tr
            class="border-border border-t {group.label && row === 0
              ? 'v2:border-t-0'
              : ''}">
            <th
              id={headerId("row", alert.key)}
              scope="row"
              class="v2:text-base v2:font-semibold py-3 pr-2 text-left font-normal">
              {alert.label}
              {#if alert.hint}
                <span
                  class="text-dim v2:text-soft v2:text-[0.9375rem] v2:font-normal block text-xs">
                  {alert.hint}
                </span>
              {/if}
            </th>
            {#each columns as column (column)}
              <td
                headers={[
                  headerId("col", column),
                  group.label && headerId("group", index),
                  headerId("row", alert.key),
                ]
                  .filter(Boolean)
                  .join(" ")}
                class="py-3 text-center align-middle">
                {#if column === "bell"}
                  {#if (ALERTS[alert.key] as AlertDefinition).bell}
                    <span
                      class="text-dim inline-flex"
                      title={m.settings_communications_always()}>
                      <Icon name="check" class="h-4 w-4" />
                      <span class="sr-only">
                        {m.settings_communications_always()}
                      </span>
                    </span>
                  {/if}
                {:else if isAlertToggleable(alert.key, column)}
                  <span
                    class="inline-flex transition-opacity"
                    class:opacity-40={column === "push" && pushBlocked}>
                    <Switch
                      label="{alert.label} · {COLUMNS[column].label}"
                      checked={isAlertEnabled(
                        auth.user?.alertPrefs,
                        alert.key,
                        column,
                      )}
                      disabled={column === "push" && pushBlocked}
                      onChange={(value) =>
                        mutation.mutate({
                          key: alert.key,
                          channel: column,
                          value,
                        })} />
                  </span>
                {:else}
                  <span class="text-dim" aria-hidden="true">—</span>
                {/if}
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    {/each}
  </table>
{/snippet}
