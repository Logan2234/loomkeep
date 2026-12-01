<script lang="ts">
  import type { UserDto } from "#lib/api/generated/contracts.js";
  import { USER_LIMITS } from "@loomkeep/shared/contracts";

  import { updateMe } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import Modal from "../ui/Modal.svelte";

  let {
    displayName: initialDisplayName,
    bio: initialBio,
    onSaved,
    onclose,
  }: {
    displayName: string;
    bio: string | null;
    onSaved: (user: UserDto) => void;
    onclose: () => void;
  } = $props();

  let displayName = $state(initialDisplayName);
  let bio = $state(initialBio ?? "");

  const saveMut = createApiMutation(() => ({
    mutate: () =>
      updateMe({ displayName: displayName.trim(), bio: bio.trim() || null }),
    coveredFields: ["displayName", "bio"],
    onSuccess: (user) => {
      onSaved(user);
      onclose();
    },
  }));

  function save() {
    if (!displayName.trim() || saveMut.loading) return;
    saveMut.mutate();
  }
</script>

<Modal title={m.profile_edit()} {onclose}>
  <div class="flex flex-col gap-4">
    <label class="block">
      <span class="mb-1.5 block text-sm font-semibold">
        {m.common_display_name()}
      </span>
      <input
        type="text"
        name="displayName"
        class="input"
        minlength="1"
        maxlength={USER_LIMITS.displayName}
        bind:value={displayName} />
    </label>

    {#if appConfig.socialEnabled}
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">{m.common_bio()}</span>
        <textarea
          name="bio"
          class="input min-h-20 resize-y"
          rows="3"
          maxlength={USER_LIMITS.bio}
          placeholder={m.profile_bio_placeholder()}
          bind:value={bio}></textarea>
      </label>
    {/if}

    {#if saveMut.error}
      <p class="text-danger text-sm">{saveMut.error}</p>
    {/if}
  </div>

  {#snippet actions()}
    <button
      class="btn btn-primary w-full"
      disabled={saveMut.loading || !displayName.trim()}
      onclick={save}>
      {m.common_save()}
    </button>
  {/snippet}
</Modal>
