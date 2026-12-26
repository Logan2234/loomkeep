<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import BirthDateField from "#lib/ui/BirthDateField.svelte";
  import { addDays, today } from "#lib/ui/calendar.js";
  import Calendar from "#lib/ui/Calendar.svelte";
  import DateField from "#lib/ui/DateField.svelte";
  import DateRangeField from "#lib/ui/DateRangeField.svelte";
  import DateTimeField from "#lib/ui/DateTimeField.svelte";

  let day = $state(today());
  let moment = $state(`${today()}T09:00`);
  let birth = $state("1990-05-12");
  let from = $state(addDays(today(), -6));
  let to = $state(today());
</script>

<div class="flex flex-wrap items-start gap-8">
  <div class="grid w-72 gap-3">
    <DateField label={m.session_date()} recent max={today()} bind:value={day} />
    <DateTimeField
      label={m.admin_announcement_window_start()}
      bind:value={moment} />
    <BirthDateField
      label={m.common_birthdate()}
      max={today()}
      bind:value={birth} />
    <div>
      <DateRangeField
        {from}
        {to}
        emptyLabel={m.admin_all_dates()}
        onchange={(first, last) => {
          from = first;
          to = last;
        }} />
    </div>
  </div>
  <Calendar from={day} onpick={(picked) => (day = picked)} />
</div>
