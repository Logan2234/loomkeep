<script lang="ts">
  import Combobox from "../ui/Combobox.svelte";
  import FieldError from "../ui/FieldError.svelte";
  import { MODERATION_LEGAL_BASIS_LABELS } from "#lib/constants/report-labels.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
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
  class="{reasonMargin} v2:mb-1.5 block text-sm font-semibold"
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
  class="input v2:mt-0 v2:text-base mt-1 text-sm"
  placeholder={reasonPlaceholder}></textarea>
{#if inlineErrors}<FieldError
    message={fieldErrors.reasonText}
    class="mt-1" />{/if}
{#if isUiV2()}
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
{:else}
  <span class="mt-3 block text-sm font-semibold">
    {m.admin_moderation_basis()}
  </span>
  <Combobox
    label={m.admin_moderation_basis()}
    name="legalBasis"
    options={Object.entries(MODERATION_LEGAL_BASIS_LABELS).map(
      ([value, label]) => ({ value, label }),
    )}
    values={[legalBasis]}
    {disabled}
    onChange={(v) => (legalBasis = v[0] as ModerationLegalBasis)} />
{/if}
{#if inlineErrors}<FieldError
    message={fieldErrors.legalBasis}
    class="mt-1" />{/if}
{#if legalBasis === "TOS_BREACH"}
  <label
    class="v2:mt-4 v2:mb-1.5 mt-3 block text-sm font-semibold"
    for="{idPrefix}-clause">
    {clauseLabel}
  </label>
  <input
    id="{idPrefix}-clause"
    type="text"
    name="tosClause"
    bind:value={tosClause}
    {disabled}
    class="input v2:mt-0 v2:text-base mt-1 text-sm"
    placeholder={clausePlaceholder} />
  {#if inlineErrors}<FieldError
      message={fieldErrors.tosClause}
      class="mt-1" />{/if}
{/if}
