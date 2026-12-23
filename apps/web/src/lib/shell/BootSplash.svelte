<script lang="ts">
  // Shown while the one-shot bootstrap (session + runtime config) resolves,
  // so a reload lands on something rather than an empty page. It only ever
  // appears before the first `bootstrap.ready` — SPA navigations don't re-run
  // the bootstrap — and on an explicit reconnect retry. The share target
  // reuses it, with a message, while it looks the shared link up.
  import { Capacitor } from "@capacitor/core";
  import { m } from "#lib/paraglide/messages.js";
  import BrandMark from "../ui/BrandMark.svelte";
  import Wordmark from "#lib/ui/Wordmark.svelte";
  import HolidayHat from "./HolidayHat.svelte";
  import HolidaySnow from "./HolidaySnow.svelte";
  import { isHolidaySeason } from "./holiday-season";

  let {
    message,
    class: cls = "min-h-[100svh]",
  }: {
    /** Said under the reel; without one, only screen readers hear "loading". */
    message?: string;
    /** Height: full screen by default, less when shown under the app chrome. */
    class?: string;
  } = $props();

  // In the Android app it takes over from the launch screen, which only gives
  // way this long after a slow start: same mark, same place, no delay.
  const takesOver = Capacitor.isNativePlatform() && !message;
  const holidays = isHolidaySeason(new Date());
</script>

{#if takesOver}
  <div
    class="relative grid {cls} place-items-center overflow-hidden"
    role="status"
    aria-live="polite">
    {#if holidays}<HolidaySnow />{/if}
    <div class="relative">
      <BrandMark class="h-[9.3rem] w-[9.3rem]" />
      {#if holidays}
        <HolidayHat class="absolute -top-12 -left-7 h-20 w-20" />
      {/if}
    </div>
    <span class="sr-only">{m.common_loading()}</span>
  </div>
{:else}
  <div
    class="boot-splash relative flex {cls} flex-col items-center justify-center gap-8 overflow-hidden px-6"
    role="status"
    aria-live="polite">
    {#if holidays}<HolidaySnow />{/if}
    <p class="font-display relative text-2xl font-extrabold tracking-tight">
      <Wordmark />
      {#if holidays}
        <HolidayHat class="absolute -top-3.5 -left-3 h-6 w-6" />
      {/if}
    </p>

    <svg viewBox="0 0 100 100" class="boot-reel h-16 w-16" aria-hidden="true">
      <g class="boot-reel-body">
        <circle cx="50" cy="50" r="45" />
        <circle cx="50" cy="24" r="11" />
        <circle cx="72.5" cy="63" r="11" />
        <circle cx="27.5" cy="63" r="11" />
        <circle class="boot-reel-hub" cx="50" cy="50" r="7" />
      </g>
    </svg>

    {#if message}
      <p class="timecode -mt-2 text-sm">{message}</p>
    {:else}
      <span class="sr-only">{m.common_loading()}</span>
    {/if}
  </div>
{/if}

<style>
  /* Held back so a warm cache doesn't flash the splash for 80ms — it only
     becomes visible once the bootstrap is actually taking a moment. */
  .boot-splash {
    opacity: 0;
    animation: boot-splash-in 200ms ease-out 250ms forwards;
  }

  .boot-reel-body {
    fill: none;
    stroke: var(--accent);
    stroke-width: 3;
    transform-origin: 50% 50%;
    animation: boot-spin 2.4s linear infinite;
  }

  .boot-reel-hub {
    fill: var(--accent);
  }

  @keyframes boot-splash-in {
    to {
      opacity: 1;
    }
  }

  @keyframes boot-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .boot-splash {
      animation-duration: 1ms;
    }

    /* The reel sits still rather than turning. */
    .boot-reel-body {
      animation: none;
    }
  }
</style>
