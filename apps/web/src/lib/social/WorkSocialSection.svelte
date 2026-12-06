<script lang="ts">
  import { appConfig } from "#lib/shell/config.svelte.js";
  import ReviewsSection from "../reviews/ReviewsSection.svelte";
  import CommentsPanel from "../comments/CommentsPanel.svelte";
  import DiscussionPreview from "../comments/DiscussionPreview.svelte";
  let {
    targetType,
    reviewTargetId,
    commentTargetId,
    title,
    meta,
    imageUrl,
    canParticipate,
    finished,
  }: {
    targetType: "GAME" | "BOOK" | "MUSIC";
    reviewTargetId: string | null;
    commentTargetId: string | null;
    title: string;
    meta: string;
    imageUrl: string | null;
    canParticipate: boolean;
    finished: boolean;
  } = $props();
</script>

{#snippet comments()}
  {#if appConfig.socialEnabled && commentTargetId}
    <CommentsPanel
      {targetType}
      targetId={commentTargetId}
      {title}
      {canParticipate} />
  {/if}
{/snippet}

{#if appConfig.socialEnabled && commentTargetId}
  <DiscussionPreview
    {targetType}
    targetId={commentTargetId}
    {title}
    {canParticipate}
    {finished} />
{/if}

{#if reviewTargetId}
  <ReviewsSection
    {targetType}
    targetId={reviewTargetId}
    workTitle={title}
    workMeta={meta}
    workImageUrl={imageUrl}>
    {#snippet actions()}
      {@render comments()}
    {/snippet}
  </ReviewsSection>
{:else}
  {@render comments()}
{/if}
