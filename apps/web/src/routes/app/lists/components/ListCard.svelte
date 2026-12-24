<script lang="ts">
  import type { MyListDto } from "#lib/api/generated/contracts.js";
  import {
    LIST_KIND_LABEL,
    LIST_VISIBILITY_LABEL,
    workCountLabel,
  } from "#lib/constants/list-labels.js";
  import ListFan from "#lib/lists/ListFan.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { listPath } from "@loomkeep/shared/rules";

  let { list }: { list: MyListDto } = $props();

  const facts = $derived(
    [
      LIST_KIND_LABEL[list.kind],
      workCountLabel(list.itemCount),
      appConfig.socialEnabled ? LIST_VISIBILITY_LABEL[list.visibility] : null,
      list.role === "EDITOR"
        ? m.list_owned_by_editor({ name: list.author.displayName })
        : null,
    ].filter((fact) => fact !== null),
  );
</script>

<a
  href={listPath(list.id)}
  class="group focus-visible:outline-accent block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-8">
  <span class="flex pl-1.5"><ListFan covers={list.previewImageUrls} /></span>
  <b
    class="font-display mt-4 line-clamp-2 text-lg leading-snug font-bold wrap-anywhere">
    {list.title}
  </b>
  <span class="text-dim mt-1 flex items-start gap-1.5 text-sm">
    <Icon
      name={list.kind === "RANKED" ? "trophy" : "list"}
      class="mt-0.5 h-4 w-4 shrink-0" />
    {facts.join(" · ")}
  </span>
</a>
