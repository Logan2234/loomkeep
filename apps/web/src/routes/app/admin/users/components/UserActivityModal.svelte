<script lang="ts">
  import Pill from "#lib/ui/Pill.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import { profilePath } from "@loomkeep/shared/rules";
  import { type ActivityKind } from "./activity-kind";

  import type {
    getAdminUserComments,
    getAdminUserFollowers,
    getAdminUserFollowing,
    getAdminUserLists,
    getAdminUserReportsAgainst,
    getAdminUserReviews,
  } from "#lib/api/admin.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import {
    REPORT_CATEGORY_LABELS,
    REPORT_MOTIF_LABELS,
    REPORT_STATUS_TONES,
    REPORT_STATUS_LABELS,
  } from "#lib/constants/report-labels.js";
  import { formatDate, formatNumber, formatRating } from "#lib/ui/format.js";
  import { reportTargetLabel } from "#lib/reports/report-target-label.js";
  import { m } from "#lib/paraglide/messages.js";

  let {
    kind,
    loading,
    error,
    owner,
    count,
    reviews,
    comments,
    followers,
    following,
    lists,
    reportsAgainst,
    onRetry,
    onClose,
  }: {
    kind: ActivityKind;
    loading: boolean;
    error: string | null;
    /** Whose activity, and how much of it in all. */
    owner: string;
    count: number;
    reviews: Awaited<ReturnType<typeof getAdminUserReviews>>;
    comments: Awaited<ReturnType<typeof getAdminUserComments>>;
    followers: Awaited<ReturnType<typeof getAdminUserFollowers>>;
    following: Awaited<ReturnType<typeof getAdminUserFollowing>>;
    lists: Awaited<ReturnType<typeof getAdminUserLists>>;
    reportsAgainst: Awaited<ReturnType<typeof getAdminUserReportsAgainst>>;
    onRetry: () => void;
    onClose: () => void;
  } = $props();

  const description = $derived(owner);
  const ROW =
    "border-border rounded-none border-0 px-0 text-base not-first:border-t p-3 ";
</script>

{#snippet total()}
  <span class="text-dim text-base font-normal">{formatNumber(count)}</span>
{/snippet}

{#snippet queryState()}
  {#if loading}
    <div class="space-y-2" aria-label={m.common_loading()}>
      <div class="skeleton h-16 rounded-lg"></div>
      <div class="skeleton h-16 rounded-lg"></div>
    </div>
  {:else if error}
    <QueryErrorBanner message={error} {onRetry} />
  {/if}
{/snippet}

{#snippet emptyState(empty: boolean)}
  {#if !loading && !error && empty}
    <p class="text-dim py-4 text-center text-sm">{m.common_no_results()}.</p>
  {/if}
{/snippet}

{#if kind === "reviews"}
  <Modal
    title={m.admin_users_reviews()}
    badge={total}
    {description}
    onclose={onClose}>
    {@render queryState()}
    {@render emptyState(reviews.length === 0)}
    {#if !loading && !error && reviews.length > 0}<ul class="space-y-0">
        {#each reviews as r (r.id)}
          <li class={ROW}>
            <div class="flex items-start gap-4">
              <div class="min-w-0 flex-1">
                {#if r.target?.href}
                  <a
                    href={r.target.href}
                    class="font-semibold underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 hover:decoration-current">
                    {r.target.title}
                  </a>
                {:else}
                  <span class="font-semibold">
                    {r.target?.title ?? m.admin_users_deleted_work()}
                  </span>
                {/if}

                <p class="text-soft mt-0.5 line-clamp-2 text-sm">
                  {r.text || m.reviews_no_text()}
                </p>
              </div>

              <span
                class="font-display text-accent text-xl leading-none font-extrabold">
                {formatRating(r.rating)}
              </span>
            </div>
          </li>
        {/each}
      </ul>{/if}
  </Modal>
{:else if kind === "comments"}
  <Modal
    title={m.common_comments()}
    badge={total}
    {description}
    onclose={onClose}>
    {@render queryState()}
    {@render emptyState(comments.length === 0)}
    {#if !loading && !error && comments.length > 0}<ul class="space-y-0">
        {#each comments as c (c.id)}
          <li class={ROW}>
            {#if c.href}
              <a
                href={c.href}
                class="underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 hover:decoration-current">
                {c.excerpt}
              </a>
            {:else}
              <p>{c.excerpt}</p>
            {/if}
            <p class="text-soft mt-1 text-sm">
              {formatDate(c.createdAt)}
            </p>
          </li>
        {/each}
      </ul>{/if}
  </Modal>
{:else if kind === "followers" || kind === "following"}
  <Modal
    title={kind === "followers"
      ? m.profile_connections_followers_title()
      : m.profile_connections_following_title()}
    badge={total}
    {description}
    onclose={onClose}>
    {@render queryState()}
    {@render emptyState(
      (kind === "followers" ? followers : following).length === 0,
    )}
    {#if !loading && !error && (kind === "followers" ? followers : following).length > 0}<ul
        class="space-y-1">
        {#each kind === "followers" ? followers : following as u (u.id)}
          <li>
            <a
              href={profilePath(u.username)}
              class="hover:bg-surface-2 flex items-center gap-3 rounded-lg px-2 py-2">
              <Avatar seed={u.username} url={u.avatarUrl} size={36} />
              <span class="min-w-0">
                <span class="text-fg block truncate text-sm font-semibold">
                  {u.displayName}
                </span>
                <span class="text-soft block truncate text-sm">
                  @{u.username}
                </span>
              </span>
            </a>
          </li>
        {/each}
      </ul>{/if}
  </Modal>
{:else if kind === "lists"}
  <Modal title={m.common_lists()} badge={total} {description} onclose={onClose}>
    {@render queryState()}
    {@render emptyState(lists.length === 0)}
    {#if !loading && !error && lists.length > 0}<ul class="space-y-0">
        {#each lists as l (l.id)}
          <li class={ROW}>
            <div class="flex items-center gap-2">
              <span class="text-fg font-semibold">{l.title}</span>
              <span class="text-dim text-xs">
                · {l.itemCount}
                {m.admin_items_suffix()}
              </span>
              {#if l.role === "EDITOR"}
                <span class="text-dim text-xs">
                  {m.admin_users_invited_by()}
                  {l.author.displayName}
                </span>
              {/if}
            </div>
            <p class="text-soft mt-0.5 text-sm">
              {l.kind} · {l.visibility}
            </p>
          </li>
        {/each}
      </ul>{/if}
  </Modal>
{:else if kind === "reports"}
  <Modal
    title={m.admin_users_reports_received()}
    badge={total}
    {description}
    onclose={onClose}>
    {@render queryState()}
    {@render emptyState(reportsAgainst.length === 0)}
    {#if !loading && !error && reportsAgainst.length > 0}<ul class="space-y-0">
        {#each reportsAgainst as r (r.id)}
          <li class={ROW}>
            <div class="flex items-center gap-2">
              <Pill tone={REPORT_STATUS_TONES[r.status]}>
                {REPORT_STATUS_LABELS[r.status]}
              </Pill>
              <span class="text-soft ml-auto text-sm">
                {formatDate(r.createdAt)}
              </span>
            </div>
            {#if r.target}
              {#if r.target.href}
                <a
                  href={r.target.href}
                  class="mt-1.5 block underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 hover:decoration-current">
                  {reportTargetLabel(r.targetType, r.target)}
                </a>
              {:else}
                <p class="mt-1.5">
                  {reportTargetLabel(r.targetType, r.target)}
                </p>
              {/if}
            {/if}
            {#if r.category}
              <p class="text-soft mt-1 text-sm">
                {REPORT_CATEGORY_LABELS[r.category]}
                {#if r.motif}· {REPORT_MOTIF_LABELS[r.motif]}{/if}
              </p>
            {/if}
            {#if r.reason}
              <p class="text-soft mt-1 text-sm">
                « {r.reason} »
              </p>
            {/if}
          </li>
        {/each}
      </ul>{/if}
  </Modal>
{/if}
