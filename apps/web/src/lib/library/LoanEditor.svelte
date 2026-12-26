<script lang="ts">
  import DateField from "#lib/ui/DateField.svelte";
  import { getChatFriends } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { LOAN_PERSON_MAX_LENGTH } from "@loomkeep/shared/contracts";
  import Combobox from "../ui/Combobox.svelte";
  import type { EntryLoan, EntryLoanPatch } from "./loan";

  // Who has it or lent it, and since when.
  let {
    borrowed,
    loan,
    onChange,
  }: {
    borrowed: boolean;
    loan: EntryLoan;
    onChange: (patch: EntryLoanPatch) => void;
  } = $props();

  const LABEL =
    "timecode text-micro v2:text-fg v2:mb-0.5 v2:font-sans v2:text-sm v2:font-semibold v2:tracking-normal v2:normal-case tracking-[0.18em] uppercase";

  const today = new Date().toISOString().slice(0, 10);

  const friendsQuery = createApiQuery(() => ({
    key: keys.chat.friends(""),
    fetch: () => getChatFriends(""),
    enabled: appConfig.socialEnabled,
  }));
  const friendNames = $derived(
    [...new Set((friendsQuery.data ?? []).map((f) => f.displayName))].sort(),
  );

  // Friends are suggestions, not a closed list: whatever is typed can be kept
  // as is, offered first unless it is a friend's name already.
  const personLabel = $derived(
    borrowed ? m.ownership_borrowed_from() : m.ownership_lent_to(),
  );
  let personQuery = $state("");
  const typedName = $derived(
    personQuery.trim().slice(0, LOAN_PERSON_MAX_LENGTH),
  );
  const personOptions = $derived.by(() => {
    const typed = typedName.toLowerCase();
    const friends = friendNames.filter((name) =>
      name.toLowerCase().includes(typed),
    );
    return [
      ...(typedName && !friends.some((name) => name.toLowerCase() === typed)
        ? [
            {
              value: typedName,
              label: m.ownership_loan_use_name({ name: typedName }),
            },
          ]
        : []),
      ...friends.map((name) => ({ value: name, label: name })),
      ...(loan.loanPerson && !typedName
        ? [{ value: "", label: m.common_none() }]
        : []),
    ];
  });

  const sinceId = $props.id();

  function savePerson([value = ""]: string[]) {
    if (value !== (loan.loanPerson ?? ""))
      onChange({ loanPerson: value || null });
  }

  function saveSince(value: string) {
    if (value !== (loan.loanSince ?? ""))
      onChange({ loanSince: value || null });
  }
</script>

<div class="flex min-w-0 flex-col gap-1">
  <span aria-hidden="true" class={LABEL}>
    {personLabel}
  </span>
  <Combobox
    label={personLabel}
    options={personOptions}
    values={loan.loanPerson ? [loan.loanPerson] : []}
    searchable
    searchPlaceholder={m.ownership_loan_person_placeholder()}
    selectedLabel={loan.loanPerson ?? m.ownership_loan_person_placeholder()}
    onSearch={(query) => (personQuery = query)}
    onChange={savePerson} />
</div>
<div class="flex min-w-0 flex-col gap-1">
  <label class={LABEL} for={sinceId}>
    {m.ownership_loan_since()}
  </label>
  <DateField
    id={sinceId}
    recent
    label={m.ownership_loan_since()}
    max={today}
    value={loan.loanSince ?? ""}
    onchange={saveSince} />
</div>
<p class="text-dim v2:text-soft v2:text-sm text-xs sm:col-span-2">
  {m.ownership_loan_private()}
</p>
