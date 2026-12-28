<script lang="ts">
  import FieldError from "../ui/FieldError.svelte";
  import type { SelectOption } from "#lib/types/select-option.js";
  import SegmentedControl from "../ui/SegmentedControl.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { ModerationLegalBasis } from "@loomkeep/shared/enums";
  let {
    reasonText = $bindable(""),
    legalBasis = $bindable<ModerationLegalBasis>("TOS_BREACH"),
    tosClause = $bindable(""),
    idPrefix,
    reasonPlaceholder,
    clausePlaceholder,
    disabled = false,
    fieldErrors = {},
    inlineErrors = false,
    reasonMargin = "mt-4",
    factsLabel = m.admin_moderation_facts(),
    factsHint,
    clauseLabel = m.admin_moderation_terms_clause(),
  }: {
    reasonText?: string;
    legalBasis?: ModerationLegalBasis;
    tosClause?: string;
    idPrefix: string;
    reasonPlaceholder: string;
    clausePlaceholder: string;
    disabled?: boolean;
    fieldErrors?: Record<string, string>;
    inlineErrors?: boolean;
    reasonMargin?: string;
    factsLabel?: string;
    /** Beside the label, quieter. */
    factsHint?: string;
    clauseLabel?: string;
  } = $props();
</script>

<label
  class="{reasonMargin} mb-1.5 block text-sm font-semibold"
  for="{idPrefix}-reason">
  {factsLabel}
  {#if factsHint}
    <span class="text-dim font-normal">{factsHint}</span>
  {/if}
</label>
<textarea
  id="{idPrefix}-reason"
  name="reasonText"
  bind:value={reasonText}
  {disabled}
  rows="3"
  class="input mt-0 text-base"
  placeholder={reasonPlaceholder}></textarea>
{#if inlineErrors}<FieldError
    message={fieldErrors.reasonText}
    class="mt-1" />{/if}

<span class="mt-4 mb-1.5 block text-sm font-semibold" aria-hidden="true">
  {m.admin_reports_basis_label()}
</span>
<SegmentedControl
  label={m.admin_moderation_basis()}
  options={[
    { value: "TOS_BREACH", label: m.admin_reports_basis_terms() },
    { value: "ILLEGAL_CONTENT", label: m.admin_reports_basis_law() },
  ] satisfies SelectOption<ModerationLegalBasis>[]}
  value={legalBasis}
  onChange={(value) => (legalBasis = value)} />

{#if inlineErrors}<FieldError
    message={fieldErrors.legalBasis}
    class="mt-1" />{/if}
{#if legalBasis === "TOS_BREACH"}
  <label
    class="mt-4 mb-1.5 block text-sm font-semibold"
    for="{idPrefix}-clause">
    {clauseLabel}
  </label>
  <input
    id="{idPrefix}-clause"
    type="text"
    name="tosClause"
    bind:value={tosClause}
    {disabled}
    class="input mt-0 text-base"
    placeholder={clausePlaceholder} />
  {#if inlineErrors}<FieldError
      message={fieldErrors.tosClause}
      class="mt-1" />{/if}
{/if}
