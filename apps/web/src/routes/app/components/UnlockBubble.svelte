<script lang="ts">
  // Achievement unlocks arrive live through `achievement-unlocked`. Level-ups
  // have no server push and therefore surface only when this mounts.
  import { goto } from "$app/navigation";
  import {
    getAchievements,
    getMyProgression,
    getPendingAchievements,
    markAchievementDisplayed,
  } from "#lib/api/gamification.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { formatNumber } from "#lib/ui/format.js";
  import {
    ENTER_MS,
    EXIT_MS,
    UnlockQueue,
    type UnlockBubble,
  } from "#lib/gamification/unlock-queue.js";
  import {
    compareToLastKnown,
    readLastKnown,
    writeLastKnown,
  } from "#lib/ui/last-known.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { successFeedback } from "#lib/native/haptics.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { onRealtimeEvent } from "#lib/realtime/socket.js";
  import { levelForXp } from "@loomkeep/shared/rules";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { backOut } from "svelte/easing";
  import { fly } from "svelte/transition";
  import AchievementMedallion from "#lib/gamification/AchievementMedallion.svelte";
  import { achievementName, entryIcon } from "../achievements/labels";

  const queryClient = useQueryClient();

  const reduced = prefersReducedMotion();
  const v2 = isUiV2();

  // Nothing is rendered or requested while gamification is disabled.
  const enabled = $derived(appConfig.gamificationEnabled && auth.isLoggedIn);

  const levelKey = $derived(`level:${auth.user?.id ?? ""}`);

  const queue = new UnlockQueue({
    onDisplayed: (bubble) => {
      if (bubble.kind === "achievement") markAchievementDisplayed(bubble.id);
      // The level has no server-side "seen" marker (it isn't even stored —
      // it's derived from XP), so the local high-water mark only moves once
      // its bubble has actually played. Closing the app before then simply
      // replays it next time.
      else writeLastKnown(levelKey, bubble.level);
    },
  });

  let current = $state<UnlockBubble | null>(null);
  $effect(() =>
    queue.subscribe((value) => {
      if (value) successFeedback();
      current = value;
    }),
  );
  $effect(() => () => queue.destroy());

  const pendingQuery = createApiQuery(() => ({
    key: keys.gamification.pending(),
    fetch: getPendingAchievements,
    enabled,
  }));
  const pending = $derived(pendingQuery.data ?? []);

  // Pushed live by EventsGateway (see AchievementService.grant()) — an
  // achievement unlocked while the app is open pops the bubble right away
  // instead of waiting for the next visit.
  $effect(() => {
    if (!enabled) return;
    return onRealtimeEvent("achievement-unlocked", () => {
      void queryClient.invalidateQueries({
        queryKey: keys.gamification.pending(),
      });
    });
  });

  // The pending rows carry a bare key; the name, the glyph and the tier ring
  // all live on the catalogue projection, so it is fetched — only when there
  // is actually something to announce. Same query key as the achievements
  // screen, so landing there after a click costs no second round trip.
  const catalogueQuery = createApiQuery(() => ({
    key: keys.gamification.achievements(),
    fetch: getAchievements,
    enabled: enabled && pending.length > 0,
  }));
  const byKey = $derived(
    new Map(
      (catalogueQuery.data ?? [])
        .filter((entry) => entry.key !== null)
        .map((entry) => [entry.key!, entry]),
    ),
  );

  $effect(() => {
    if (pending.length === 0 || byKey.size === 0) return;
    queue.enqueue(
      // An unknown key means the catalogue and the unlock disagree — skip it
      // rather than show a bubble naming a raw registry key. It stays
      // pending, so it gets another chance next time.
      pending
        .filter((row) => byKey.has(row.key))
        .map((row) => ({
          kind: "achievement" as const,
          id: row.id,
          key: row.key,
          xp: row.xpAwarded,
        })),
    );
  });

  // Level-up detection. No mutation returns XP and none is going to start:
  // the level is compared at startup against the last one seen on this
  // device. Reads GET /gamification/me rather than the social profile so a
  // SOCIAL_ENABLED=false instance still gets its levels ("solo first").
  const progressionQuery = createApiQuery(() => ({
    key: keys.gamification.progression(),
    fetch: getMyProgression,
    enabled: enabled && !!auth.user,
  }));

  $effect(() => {
    const xp = progressionQuery.data?.xp;
    if (xp === null || xp === undefined || !auth.user) return;

    const key = levelKey;
    const level = levelForXp(xp);
    const change = compareToLastKnown(readLastKnown(key), level);

    if (change === "up") {
      queue.enqueue([{ kind: "level", id: `level:${level}`, level }]);
    } else if (change !== "same") {
      // "first" (nothing to compare against yet) and "down" (XP is
      // reversible by design) both record the new level without a word —
      // announcing a loss is explicitly out of bounds.
      writeLastKnown(key, level);
    }
  });

  const entry = $derived(
    current?.kind === "achievement" ? (byKey.get(current.key) ?? null) : null,
  );

  function open() {
    const bubble = current;
    if (!bubble) return;

    // A click ends the whole run — the user has decided where to look.
    queue.stop();
    void goto(
      bubble.kind === "achievement"
        ? // Point to the card that fired instead of the whole catalogue.
          `/app/achievements?unlocked=${encodeURIComponent(bubble.key)}`
        : // A level isn't an achievement — it lives on the profile, where
          // the reel shows it.
          "/app/profile",
    );
  }

  // Swipe up to dismiss, the gesture that matches where the bubble goes.
  // Coarse on purpose (start/end only, no drag-follow): it competes with
  // page scrolling, so anything more elaborate would fight the page.
  const SWIPE_THRESHOLD = 24;
  let touchStartY: number | null = null;

  function ontouchstart(event: TouchEvent) {
    touchStartY = event.touches[0]?.clientY ?? null;
  }

  function ontouchend(event: TouchEvent) {
    const start = touchStartY;
    touchStartY = null;
    const end = event.changedTouches[0]?.clientY;
    if (start === null || end === undefined) return;
    if (start - end > SWIPE_THRESHOLD) queue.dismiss();
  }
</script>

{#if enabled && current}
  <div
    class="pointer-events-none fixed inset-x-0 top-0 z-70 flex justify-center px-4 pt-[calc(0.75rem+env(safe-area-inset-top))]"
    role="status"
    aria-live="polite">
    <!-- The whole bubble is the target: clicking it opens what it announced
         and ends the run. No dismiss button — a prize doesn't ship with a
         "no thanks". Swipe up still dismisses on touch. -->
    <button
      type="button"
      {ontouchstart}
      {ontouchend}
      onclick={open}
      in:fly={{ y: -90, duration: reduced ? 0 : ENTER_MS, easing: backOut }}
      out:fly={{ y: -90, duration: reduced ? 0 : EXIT_MS }}
      class="unlock-bubble pointer-events-auto relative flex w-full max-w-sm items-center overflow-hidden text-left {v2
        ? 'unlock-bubble-v2 bg-surface-2 gap-4 rounded-[19px] py-3 pr-5 pl-3.5'
        : 'border-accent/60 bg-surface gap-3 rounded-xl border py-2.5 pr-4 pl-3 shadow-[0_12px_36px_rgba(0,0,0,.32)] backdrop-blur'} {reduced
        ? ''
        : 'unlock-bubble-animated'}">
      <!-- A single sweep of light across the card, once, just after it lands
           — the "something was won" beat. Purely decorative. -->
      <span class="unlock-shine" aria-hidden="true"></span>

      <span class="unlock-medal shrink-0">
        {#if v2}
          <span
            class="medal font-display grid h-13.5 w-13.5 place-items-center rounded-full text-[1.4rem] font-extrabold"
            data-tier={entry?.tier ?? "gold"}>
            {#if current.kind === "level"}
              {current.level}
            {:else if entry}
              <Icon name={entryIcon(entry)} class="h-6.5 w-6.5" />
            {/if}
          </span>
        {:else}
          {#if current.kind === "achievement" && entry}
            <!-- `?? "gold"` because an untiered achievement carries no tier at
               all, and the medallion's neutral ring is its *locked* look —
               the one thing this bubble must never show. -->
            <AchievementMedallion
              icon={entryIcon(entry)}
              tier={entry.tier ?? "gold"} />
          {:else if current.kind === "level"}
            <!-- The level's own insignia in the medallion's place: same
               footprint, same ring weight, the number instead of a glyph. -->
            <span
              class="border-accent text-accent bg-bg font-display grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 text-base font-extrabold">
              {current.level}
            </span>
          {/if}
        {/if}
      </span>

      {#if v2}
        <span class="relative flex min-w-0 flex-1 flex-col">
          <span class="text-soft text-sm">
            {current.kind === "achievement"
              ? m.gamification_bubble_unlocked()
              : m.gamification_bubble_level_reached()}
          </span>
          <span class="font-display text-fg truncate text-[1.2rem] font-bold">
            {current.kind === "level"
              ? m.gamification_level({ level: current.level })
              : entry
                ? achievementName(entry)
                : ""}
          </span>
        </span>
        {#if current.kind === "achievement"}
          <span
            class="unlock-reward text-accent relative shrink-0 font-bold tabular-nums">
            {m.gamification_xp_award({ xp: formatNumber(current.xp) })}
          </span>
        {:else}
          <Icon name="chevron-right" class="text-dim h-4.5 w-4.5" />
        {/if}
      {:else}
        <span class="flex min-w-0 flex-col">
          {#if current.kind === "achievement"}
            <span
              class="text-accent text-micro font-semibold tracking-widest uppercase">
              {m.gamification_bubble_unlocked()}
            </span>
            <span class="font-display text-fg truncate text-base font-bold">
              {entry ? achievementName(entry) : ""}
            </span>
            <span class="unlock-reward timecode text-accent text-xs">
              {m.gamification_xp_award({ xp: formatNumber(current.xp) })}
            </span>
          {:else}
            <span
              class="text-accent text-micro font-semibold tracking-widest uppercase">
              {m.gamification_bubble_level_reached()}
            </span>
            <span class="font-display text-fg truncate text-base font-bold">
              {m.gamification_level({ level: current.level })}
            </span>
            <!-- No XP line here: the level *is* the XP, restating it would
               say the same thing twice. -->
          {/if}
        </span>
      {/if}
    </button>
  </div>
{/if}

<style>
  /* The celebration, in three beats after the bubble lands: the ring pulses,
     the medal drops into place, the reward arrives last. Everything is
     opt-in through .unlock-bubble-animated, which the component leaves off
     under prefers-reduced-motion — the bubble still appears and is still
     marked as displayed, it just doesn't perform. */
  .unlock-bubble-v2 {
    background-image: radial-gradient(
      circle at 2.6rem 50%,
      color-mix(in srgb, var(--btn) 25%, transparent),
      transparent 46%
    );
    box-shadow:
      0 22px 60px rgb(0 0 0 / 0.45),
      0 0 44px -10px color-mix(in srgb, var(--btn) 62%, transparent);
  }

  .medal {
    color: #33230a;
    background: radial-gradient(
      circle at 34% 26%,
      #ffe29a,
      #f5b942 46%,
      #b77d16
    );
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.4);
  }

  .medal[data-tier="silver"] {
    color: #1d232b;
    background: radial-gradient(circle at 34% 26%, #fff, #cbd3de 46%, #8c96a5);
  }

  .medal[data-tier="bronze"] {
    background: radial-gradient(
      circle at 34% 26%,
      #f1be88,
      #c98a4b 46%,
      #8a4e1e
    );
  }

  .unlock-bubble-animated:not(.unlock-bubble-v2) {
    animation: unlock-glow 1.4s ease-out 120ms;
  }

  @keyframes unlock-glow {
    0% {
      box-shadow:
        0 12px 36px rgb(0 0 0 / 0.32),
        0 0 0 0 color-mix(in srgb, var(--accent) 55%, transparent);
    }
    35% {
      box-shadow:
        0 12px 36px rgb(0 0 0 / 0.32),
        0 0 26px 4px color-mix(in srgb, var(--accent) 45%, transparent);
    }
    100% {
      box-shadow:
        0 12px 36px rgb(0 0 0 / 0.32),
        0 0 0 0 transparent;
    }
  }

  .unlock-shine {
    position: absolute;
    inset: 0 auto 0 0;
    width: 45%;
    background: linear-gradient(
      100deg,
      transparent,
      color-mix(in srgb, var(--accent) 22%, transparent),
      transparent
    );
    transform: translateX(-140%);
    pointer-events: none;
  }

  .unlock-bubble-animated .unlock-shine {
    animation: unlock-sweep 900ms ease-out 260ms;
  }

  @keyframes unlock-sweep {
    to {
      transform: translateX(320%);
    }
  }

  .unlock-bubble-animated .unlock-medal {
    animation: unlock-medal 620ms cubic-bezier(0.2, 1.5, 0.4, 1) 100ms backwards;
  }

  @keyframes unlock-medal {
    from {
      transform: scale(0.4) rotate(-18deg);
      opacity: 0;
    }
    to {
      transform: scale(1) rotate(0);
      opacity: 1;
    }
  }

  /* The reward lands after the name has been read, so it registers as the
     consequence rather than as one more line of the same block. */
  .unlock-bubble-animated .unlock-reward {
    animation: unlock-reward 420ms ease-out 520ms backwards;
  }

  @keyframes unlock-reward {
    from {
      transform: translateY(6px);
      opacity: 0;
    }
    to {
      transform: translateY(0);
      opacity: 1;
    }
  }
</style>
