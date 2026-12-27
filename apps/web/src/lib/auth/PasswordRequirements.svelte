<script lang="ts">
  import {
    PASSWORD_DIGIT_RE,
    PASSWORD_MIN_LENGTH,
    PASSWORD_SPECIAL_RE,
    PASSWORD_UPPERCASE_RE,
  } from "@loomkeep/shared/rules";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";

  let { value }: { value: string } = $props();

  const rules = $derived([
    {
      met: value.length >= PASSWORD_MIN_LENGTH,
      glyph: `${PASSWORD_MIN_LENGTH}+`,
      label: m.password_requirement_length({ min: PASSWORD_MIN_LENGTH }),
    },
    {
      met: PASSWORD_UPPERCASE_RE.test(value),
      glyph: "Aa",
      label: m.password_requirement_uppercase(),
    },
    {
      met: PASSWORD_DIGIT_RE.test(value),
      glyph: "123",
      label: m.password_requirement_digit(),
    },
    {
      met: PASSWORD_SPECIAL_RE.test(value),
      glyph: "#!?",
      label: m.password_requirement_special(),
    },
  ]);
  const metCount = $derived(rules.filter((rule) => rule.met).length);
</script>

<ul class="grid grid-cols-2 gap-x-3.5 gap-y-2 pt-1 text-[0.9375rem]">
  {#each rules as rule (rule.glyph)}
    <li
      class="flex items-center gap-2 transition-colors duration-200 {rule.met
        ? 'text-fg'
        : 'text-dim'}">
      <span
        class="grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full transition-[background-color,box-shadow] duration-200 {rule.met
          ? 'bg-success text-bg'
          : 'shadow-[inset_0_0_0_1.5px_var(--field)]'}"
        aria-hidden="true">
        <Icon
          name="check"
          class="h-3 w-3 transition-transform duration-200 motion-reduce:transition-none {rule.met
            ? 'scale-100'
            : 'scale-0'}" />
      </span>
      {rule.label}
      <span class="sr-only">{rule.met ? "✓" : "✗"}</span>
    </li>
  {/each}
</ul>
<span class="sr-only" aria-live="polite">
  {m.password_requirement_progress({ met: metCount, total: rules.length })}
</span>
