<script lang="ts">
  let { class: cls = "" }: { class?: string } = $props();
</script>

<!-- Leans left, to sit on the first letter or bar of the logo. -->
<svg
  viewBox="0 0 32 32"
  class="{cls} -rotate-12"
  aria-hidden="true"
  data-testid="holiday-hat">
  <path
    d="M7 23C8 13 13 6 20 6c5 0 8 4 8 10-3-3-5-3-6-2 2 3 3 6 3 9Z"
    fill="#d13b3b" />
  <rect
    x="4"
    y="21"
    width="24"
    height="6.5"
    rx="3.25"
    fill="#fff"
    stroke="#a89f8f"
    stroke-width="1" />
  <circle
    cx="28"
    cy="17"
    r="3.2"
    fill="#fff"
    stroke="#a89f8f"
    stroke-width="1" />
</svg>
