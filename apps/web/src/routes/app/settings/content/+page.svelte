<script lang="ts">
  import BirthDateField from "#lib/ui/BirthDateField.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { isAdult } from "@loomkeep/shared/rules";
  import { type SelectOption } from "#lib/types/select-option.js";

  import { localDateInput } from "#lib/ui/date.js";
  import { updateMe } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import Switch from "#lib/ui/Switch.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { SpoilerSensitivity } from "@loomkeep/shared/enums";
  import SettingRow from "../components/SettingRow.svelte";
  import SettingsSection from "../components/SettingsSection.svelte";

  const SPOILER_OPTIONS: SelectOption<SpoilerSensitivity>[] = [
    { label: m.settings_spoiler_auto(), value: SpoilerSensitivity.AUTO },
    {
      label: m.settings_spoiler_always_hidden(),
      value: SpoilerSensitivity.ALWAYS_HIDDEN,
    },
    {
      label: m.settings_spoiler_always_revealed(),
      value: SpoilerSensitivity.ALWAYS_REVEALED,
    },
  ];

  let birthDate = $state(auth.user?.birthDate ?? "");
  let birthDateInvalid = $state(false);

  // Today, formatted for the date input's `max` bound (no future birth dates).
  const todayIso = localDateInput();

  const saveBirthDateMut = createApiMutation(() => ({
    mutate: () => updateMe({ birthDate: birthDate || null }),
  }));

  let isAdultEligible = $derived(isAdult(auth.user?.birthDate ?? null));

  const toggleAdultContentMut = createApiMutation(() => ({
    mutate: (allowAdultContent: boolean) => updateMe({ allowAdultContent }),
  }));

  function toggleAdultContent() {
    if (!auth.user || !isAdultEligible) return;
    toggleAdultContentMut.mutate(!auth.user.allowAdultContent);
  }

  const spoilerSensitivityMut = createApiMutation(() => ({
    mutate: (spoilerSensitivity: SpoilerSensitivity) =>
      updateMe({ spoilerSensitivity }),
  }));
</script>

<SettingsSection slug="content">
  {#if auth.user}
    {@const user = auth.user}
    <section class="setting-block">
      <div class="setting-rows">
        <SettingRow
          anchor="birthdate"
          label={m.common_birthdate()}
          description={m.settings_birthdate_description()}
          controlId="settings-birth-date"
          error={birthDateInvalid ? m.common_date_invalid() : null}
          mutation={saveBirthDateMut}>
          {#snippet control()}
            {#if isUiV2()}
              <BirthDateField
                id="settings-birth-date"
                label={m.common_birthdate()}
                max={todayIso}
                describedBy="settings-birth-date-description"
                bind:value={birthDate}
                bind:invalid={birthDateInvalid}
                onchange={() => saveBirthDateMut.mutate()} />
            {:else}
              <input
                type="date"
                id="settings-birth-date"
                name="birthDate"
                autocomplete="bday"
                class="input w-auto"
                max={todayIso}
                aria-describedby="settings-birth-date-description"
                bind:value={birthDate}
                onchange={() => saveBirthDateMut.mutate()} />
            {/if}
          {/snippet}
        </SettingRow>

        {#if isAdultEligible}
          <SettingRow
            anchor="adult-content"
            label={m.settings_adult_content_label()}
            description={m.settings_adult_content_description()}
            mutation={toggleAdultContentMut}>
            {#snippet control()}
              <Switch
                label={m.settings_adult_content_label()}
                checked={user.allowAdultContent}
                onChange={toggleAdultContent} />
            {/snippet}
          </SettingRow>
        {/if}

        <SettingRow
          anchor="spoiler-sensitivity"
          label={m.settings_spoiler_sensitivity_label()}
          description={m.settings_spoiler_sensitivity_description()}
          mutation={spoilerSensitivityMut}>
          {#snippet control()}
            <Combobox
              label={m.settings_spoiler_sensitivity_label()}
              options={SPOILER_OPTIONS}
              values={[user.spoilerSensitivity]}
              onChange={(v) =>
                spoilerSensitivityMut.mutate(v[0] as SpoilerSensitivity)} />
          {/snippet}
        </SettingRow>
      </div>
    </section>
  {/if}
</SettingsSection>
