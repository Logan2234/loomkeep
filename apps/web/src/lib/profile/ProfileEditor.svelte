<script lang="ts">
  import { deleteAvatar, updateMe, uploadAvatar } from "#lib/api/client.js";
  import type {
    UploadAvatarDto,
    UserDto,
  } from "#lib/api/generated/contracts.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import {
    AVATAR_MAX_DIMENSION,
    AVATAR_MIME_TYPES,
    USER_LIMITS,
  } from "@loomkeep/shared/contracts";
  import { fly } from "svelte/transition";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { centered, drawFramed, type Framing } from "./crop";
  import PhotoCropper from "./PhotoCropper.svelte";

  // One window for who one is: the photo, the name and the bio, seen above the
  // fields as the profile will show them. The photo has its own view; nothing
  // is sent before "Save".
  let {
    user,
    view: firstView = "profile",
    photoOnly = false,
    onSaved,
    onclose,
  }: {
    user: Pick<UserDto, "username" | "displayName" | "avatarUrl"> & {
      bio: string | null;
    };
    view?: "profile" | "photo";
    /** The welcome tour asks the name on its own page. */
    photoOnly?: boolean;
    onSaved: (user: UserDto) => void;
    onclose: () => void;
  } = $props();

  const reduced = prefersReducedMotion();

  // svelte-ignore state_referenced_locally
  let view = $state(firstView);
  // svelte-ignore state_referenced_locally
  let displayName = $state(user.displayName);
  // svelte-ignore state_referenced_locally
  let bio = $state(user.bio ?? "");

  /** The photo to send, "none" to remove the current one. */
  let photo = $state.raw<
    { url: string; body: UploadAvatarDto } | "none" | null
  >(null);
  let source = $state.raw<ImageBitmap | null>(null);
  let framing = $state<Framing>({ zoom: 1, x: 0, y: 0 });
  let unreadable = $state(false);
  let picker = $state<HTMLInputElement>();

  const shownUrl = $derived(photo === null ? user.avatarUrl : null);
  const hasPhoto = $derived(
    photo === null ? !!user.avatarUrl : photo !== "none",
  );

  async function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    unreadable = false;
    try {
      const bitmap = await createImageBitmap(file);
      framing = centered(bitmap);
      source = bitmap;
    } catch {
      unreadable = true;
    }
  }

  /** The framed square, at the size the server keeps. */
  function cut(bitmap: ImageBitmap) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = AVATAR_MAX_DIMENSION;
    drawFramed(canvas, bitmap, framing);
    const url = canvas.toDataURL("image/webp", 0.85);
    const [header, data] = url.split(",");
    const mimeType = (header.match(/data:(.*);base64/)?.[1] ??
      "image/webp") as UploadAvatarDto["mimeType"];
    return { url, body: { mimeType, data } };
  }

  function keepFraming() {
    if (source) photo = cut(source);
    source = null;
    if (photoOnly) saveMut.mutate();
    else view = "profile";
  }

  function removePhoto() {
    photo = user.avatarUrl ? "none" : null;
    source = null;
    if (photoOnly) saveMut.mutate();
    else view = "profile";
  }

  function leavePhoto() {
    source = null;
    unreadable = false;
    if (photoOnly) onclose();
    else view = "profile";
  }

  const saveMut = createApiMutation(() => ({
    mutate: async () => {
      let saved: UserDto | null = null;
      if (!photoOnly) {
        saved = await updateMe({
          displayName: displayName.trim(),
          bio: bio.trim() || null,
        });
      }

      if (photo === "none") saved = await deleteAvatar();
      else if (photo) saved = await uploadAvatar(photo.body);
      return saved;
    },
    onSuccess: (saved) => {
      if (saved) onSaved(saved);
      onclose();
    },
  }));

  const ready = $derived(!!displayName.trim() && !saveMut.loading);
</script>

{#snippet face(size: number)}
  {#if photo && photo !== "none"}
    <img
      src={photo.url}
      alt=""
      width={size}
      height={size}
      class="rounded-[inherit]" />
  {:else}
    <Avatar
      seed={user.username}
      url={shownUrl}
      {size}
      class="rounded-[inherit]! border-0" />
  {/if}
{/snippet}

<Modal
  title={view === "photo" ? m.profile_photo() : m.profile_edit()}
  {onclose}>
  {#if view === "profile"}
    <form
      id="profile-editor"
      class="flex flex-col gap-4"
      in:fly={{ x: -18, duration: reduced || firstView === view ? 0 : 220 }}
      onsubmit={(e) => {
        e.preventDefault();
        if (ready) saveMut.mutate();
      }}>
      <div class="bg-bg flex items-center gap-4 rounded-2xl p-3.5">
        <button
          type="button"
          class="relative h-22 w-22 shrink-0 overflow-hidden rounded-[20px] transition-[scale] duration-150 hover:scale-103 active:scale-97 motion-reduce:transition-none"
          aria-label={m.profile_avatar_change()}
          onclick={() => (view = "photo")}>
          {@render face(88)}
          <span
            class="absolute right-1.5 bottom-1.5 grid h-8 w-8 place-items-center rounded-[10px] bg-black/80 text-white">
            <Icon name="camera" class="h-4.5 w-4.5" />
          </span>
        </button>
        <div class="min-w-0 flex-1">
          <p class="font-display truncate text-xl font-extrabold">
            {displayName.trim() || user.username}
          </p>
          <p class="text-dim text-sm">@{user.username}</p>
          {#if bio.trim() && appConfig.socialEnabled}
            <p class="text-soft mt-1 line-clamp-3 text-sm wrap-anywhere">
              {bio.trim()}
            </p>
          {/if}
        </div>
      </div>
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">
          {m.common_display_name()}
        </span>
        <input
          type="text"
          name="displayName"
          class="input"
          required
          maxlength={USER_LIMITS.displayName}
          bind:value={displayName} />
      </label>
      {#if appConfig.socialEnabled}
        <label class="block">
          <span class="mb-1.5 block text-sm font-semibold">
            {m.common_bio()}
          </span>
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
        <p class="text-danger text-sm" role="alert">{saveMut.error}</p>
      {/if}
    </form>
  {:else}
    <div
      class="flex flex-col items-center gap-4"
      in:fly={{ x: 18, duration: reduced || firstView === view ? 0 : 220 }}>
      {#if source}
        <PhotoCropper photo={source} bind:framing />
      {:else}
        <div class="overflow-hidden rounded-3xl">{@render face(240)}</div>
      {/if}
      {#if unreadable || (photoOnly && saveMut.error)}
        <p class="text-danger text-center text-sm" role="alert">
          {unreadable ? m.profile_photo_unreadable() : saveMut.error}
        </p>
      {/if}
      <div class="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          class="btn {source || hasPhoto ? 'btn-ghost' : 'btn-primary'}"
          disabled={saveMut.loading}
          onclick={() => picker?.click()}>
          <Icon name="camera" class="h-4.5 w-4.5" />
          {source || hasPhoto
            ? m.profile_photo_pick_other()
            : m.profile_photo_pick()}
        </button>
        {#if hasPhoto && !source}
          <button
            type="button"
            class="btn btn-ghost"
            disabled={saveMut.loading}
            onclick={removePhoto}>
            <Icon name="trash" class="h-4.5 w-4.5" />
            {m.profile_photo_remove()}
          </button>
        {/if}
      </div>
      <input
        bind:this={picker}
        type="file"
        name="avatar"
        accept={AVATAR_MIME_TYPES.join(",")}
        hidden
        aria-label={m.profile_photo_pick()}
        onchange={pick} />
    </div>
  {/if}

  {#snippet actions()}
    <div class="flex justify-end gap-2">
      {#if view === "photo"}
        <button
          type="button"
          class="btn btn-ghost"
          disabled={saveMut.loading}
          onclick={leavePhoto}>
          {photoOnly ? m.common_cancel() : m.common_back()}
        </button>
        {#if source}
          <button
            type="button"
            class="btn btn-primary"
            disabled={saveMut.loading}
            onclick={keepFraming}>
            {photoOnly ? m.common_save() : m.profile_photo_keep()}
          </button>
        {/if}
      {:else}
        <button type="button" class="btn btn-ghost" onclick={onclose}>
          {m.common_cancel()}
        </button>
        <button
          type="submit"
          form="profile-editor"
          class="btn btn-primary"
          disabled={!ready}>
          {m.common_save()}
        </button>
      {/if}
    </div>
  {/snippet}
</Modal>
