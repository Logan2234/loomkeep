<script lang="ts">
  // A figure of the overview, leading to the page that explains it.
  let {
    href,
    value,
    label,
    hint,
    tone = "plain",
  }: {
    href: string;
    value: string;
    label: string;
    hint: string;
    /** What the number asks for: nothing, a look, or an action. */
    tone?: "plain" | "warning" | "danger";
  } = $props();

  const TONE = {
    plain: "",
    warning: "text-warning",
    danger: "text-danger",
  };
</script>

<a
  {href}
  class="hover:bg-surface -m-3 min-w-0 rounded-2xl p-3 transition-colors duration-150">
  <span
    class="font-display block text-[1.75rem] leading-tight font-extrabold tracking-tight {TONE[
      tone
    ]}">
    {value}
  </span>
  <span class="mt-0.5 block">{label}</span>
  <span class="text-dim block text-sm">{hint}</span>
</a>
