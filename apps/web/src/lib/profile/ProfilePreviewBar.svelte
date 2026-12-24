<script lang="ts">
  import { goto } from "$app/navigation";
  import { m } from "#lib/paraglide/messages.js";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { ProfilePreviewAudience } from "@loomkeep/shared/enums";
  import { profilePreviewHref } from "./profile-preview.js";

  let {
    username,
    audiences,
    current,
  }: {
    username: string;
    audiences: ProfilePreviewAudience[];
    current: ProfilePreviewAudience;
  } = $props();

  const LABEL: Record<ProfilePreviewAudience, () => string> = {
    STRANGER: m.profile_preview_stranger,
    FRIEND: m.profile_preview_friend,
  };
</script>

<div
  class="border-accent/40 bg-accent/10 v2:mb-10 v2:rounded-xl v2:border-transparent v2:md:mr-14 mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-4 py-3 text-sm">
  <p class="min-w-0 font-semibold">
    {#if audiences.length === 0}
      {m.profile_preview_nobody()}
    {:else if current === ProfilePreviewAudience.FRIEND}
      {m.profile_preview_as_friend()}
    {:else}
      {m.profile_preview_as_stranger()}
    {/if}
  </p>
  <div class="flex flex-wrap items-center gap-2">
    {#if audiences.length > 1}
      <SegmentedControl
        label={m.profile_preview_audience_label()}
        options={audiences.map((a) => ({ label: LABEL[a](), value: a }))}
        value={current}
        onChange={(a) =>
          goto(profilePreviewHref(username, a), {
            replace: true,
            reset: false,
          })} />
    {/if}
    <a href="/app/settings/privacy#profile-access" class="btn btn-ghost">
      {m.profile_preview_quit()}
    </a>
  </div>
</div>
