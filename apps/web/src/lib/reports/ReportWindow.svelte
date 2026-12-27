<script lang="ts">
  import {
    REPORT_CATEGORY_ORDER,
    REPORT_MOTIF_LABELS,
    REPORT_PROFILE_PARTS,
  } from "#lib/constants/report-labels.js";
  import { m } from "#lib/paraglide/messages.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import {
    REPORT_MOTIFS_REQUIRING_REASON,
    REPORT_PROFILE_PART_CATEGORIES,
    isReportCategoryAllowed,
    reportMotifsFor,
  } from "@loomkeep/shared/catalog";
  import { REPORT_REASON_MAX_LENGTH } from "@loomkeep/shared/contracts";
  import type {
    ReportCategory,
    ReportMotif,
    ReportProfilePart,
    ReportTargetType,
  } from "@loomkeep/shared/enums";
  import { fade, slide } from "svelte/transition";
  import { reportTiles, type ReportTile } from "./report-tiles";

  let {
    title,
    targetType,
    subject,
    onClose,
    onSubmit,
  }: {
    title: string;
    targetType: ReportTargetType;
    subject?: {
      title: string;
      detail?: string | null;
      avatar?: { seed: string; url: string | null };
    };
    onClose: () => void;
    onSubmit: (report: {
      category: ReportCategory;
      motif?: ReportMotif;
      reason?: string;
      profilePart?: ReportProfilePart;
    }) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const isProfile = $derived(targetType === "USER");

  let profilePart = $state<ReportProfilePart | null>(null);
  let picked = $state<ReportCategory[] | null>(null);
  let motif = $state<ReportMotif | null>(null);
  let reason = $state("");

  const tiles = $derived(
    isProfile && !profilePart
      ? []
      : reportTiles(
          REPORT_CATEGORY_ORDER.filter(
            (category) =>
              isReportCategoryAllowed(category, targetType) &&
              (!profilePart ||
                REPORT_PROFILE_PART_CATEGORIES[profilePart].includes(category)),
          ),
        ),
  );
  const motifsOf = (category: ReportCategory) =>
    reportMotifsFor(category, targetType);
  const motifs = $derived((picked ?? []).flatMap(motifsOf));
  // The motif says which of the tile's categories it is.
  const category = $derived(
    picked?.find((option) => motif && motifsOf(option).includes(motif)) ??
      (motifs.length === 0 ? picked?.[0] : undefined),
  );

  const reasonRequired = $derived(
    category === "OTHER" ||
      (motif !== null && REPORT_MOTIFS_REQUIRING_REASON.includes(motif)),
  );
  const reasonPlaceholder = $derived(
    category === "OTHER"
      ? m.report_reason_placeholder()
      : reasonRequired
        ? m.report_law_placeholder()
        : m.report_detail_placeholder(),
  );
  const canSubmit = $derived(
    category !== undefined && (!reasonRequired || reason.trim().length > 0),
  );

  function pick(tile: ReportTile | null) {
    picked = tile?.categories ?? null;
    // A single motif leaves nothing to choose.
    motif = motifs.length === 1 ? motifs[0] : null;
  }

  function choosePart(next: ReportProfilePart) {
    profilePart = next;
    pick(null);
  }

  const isPicked = (tile: ReportTile) =>
    picked !== null && tile.categories[0] === picked[0];

  function submit() {
    if (!category || !canSubmit) return;
    onSubmit({
      category,
      motif: motif ?? undefined,
      reason: reason.trim() || undefined,
      profilePart: profilePart ?? undefined,
    });
  }
</script>

<Modal {title} onclose={onClose}>
  <div class="flex flex-col gap-4">
    {#if subject}
      <div class="bg-surface-2 flex items-center gap-3 rounded-[14px] p-3.5">
        {#if subject.avatar}
          <Avatar {...subject.avatar} size={40} />
        {/if}
        <div class="min-w-0">
          <p class="truncate font-semibold">{subject.title}</p>
          {#if subject.detail}
            <p class="text-soft line-clamp-2 text-sm">{subject.detail}</p>
          {/if}
        </div>
      </div>
    {/if}

    {#if isProfile}
      <div>
        <p class="mb-2 font-semibold">{m.report_part_question()}</p>
        <SegmentedControl
          class="w-full [&>*]:flex-1 [&>*]:justify-center"
          label={m.report_part_question()}
          options={REPORT_PROFILE_PARTS}
          value={profilePart ?? ("" as ReportProfilePart)}
          onChange={choosePart} />
      </div>
    {/if}

    {#if picked}
      {@const tile = tiles.find(isPicked)}
      {#if tile}
        <button
          type="button"
          aria-pressed="true"
          class="ring-accent bg-surface-2 hover:bg-surface-2-hover flex items-center gap-3 rounded-[14px] p-3.5 text-left ring-2 transition-[background-color,scale] duration-150 active:scale-98"
          in:fade={{ duration: reduced ? 0 : 180 }}
          onclick={() => pick(null)}>
          <Icon name={tile.icon} class="text-accent h-5.5 w-5.5 shrink-0" />
          <span class="min-w-0 flex-1 font-semibold">{tile.label}</span>
          <span class="text-soft text-sm font-semibold">
            {m.common_change()}
          </span>
        </button>
      {/if}
    {:else if tiles.length > 0}
      <div
        class="grid grid-cols-2 gap-2"
        in:fade={{ duration: reduced ? 0 : 180 }}>
        {#each tiles as tile (tile.categories[0])}
          <button
            type="button"
            class="group bg-surface-2 hover:bg-surface-2-hover flex flex-col items-start rounded-[14px] p-3.5 text-left transition-[background-color,scale] duration-150 active:scale-98"
            onclick={() => pick(tile)}>
            <Icon
              name={tile.icon}
              class="text-dim group-hover:text-fg mb-1.5 h-5.5 w-5.5 transition-colors duration-150" />
            <span class="leading-tight font-semibold">{tile.label}</span>
            <span class="text-soft mt-0.5 text-sm leading-snug">
              {tile.hint}
            </span>
          </button>
        {/each}
      </div>
    {/if}

    {#if picked}
      <div
        class="flex flex-col gap-3"
        in:slide={{ duration: reduced ? 0 : 220 }}>
        {#if motifs.length > 1}
          <div role="radiogroup" aria-label={m.report_motif_question()}>
            <p class="mb-1 font-semibold">{m.report_motif_question()}</p>
            {#each motifs as option (option)}
              <label
                class="hover:bg-hover -mx-2 flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-150">
                <input
                  type="radio"
                  name="report-motif"
                  value={option}
                  class="accent-accent h-4.5 w-4.5 shrink-0"
                  checked={motif === option}
                  onchange={() => (motif = option)} />
                {REPORT_MOTIF_LABELS[option]}
              </label>
            {/each}
          </div>
        {/if}
        {#if category}
          <textarea
            name="reason"
            aria-label={reasonPlaceholder}
            aria-required={reasonRequired}
            class="input min-h-20 resize-y"
            rows="3"
            placeholder={reasonPlaceholder}
            maxlength={REPORT_REASON_MAX_LENGTH}
            bind:value={reason}></textarea>
        {/if}
      </div>
    {/if}
  </div>

  {#snippet actions()}
    <div class="flex min-h-11 items-center justify-between gap-4">
      <p class="text-soft text-sm">{m.report_anonymous()}</p>
      {#if picked}
        <button
          type="button"
          class="btn btn-danger shrink-0"
          disabled={!canSubmit}
          in:fade={{ duration: reduced ? 0 : 150 }}
          onclick={submit}>
          {m.common_report()}
        </button>
      {/if}
    </div>
  {/snippet}
</Modal>
