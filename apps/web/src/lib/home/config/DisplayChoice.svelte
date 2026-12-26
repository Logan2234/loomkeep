<script lang="ts">
  // How a widget shows its works, each way drawn rather than named only.
  import { m } from "#lib/paraglide/messages.js";
  import type { HomeWidgetDisplay } from "@loomkeep/shared/contracts";

  let {
    choices,
    value,
    onchange,
  }: {
    choices: HomeWidgetDisplay[];
    value: HomeWidgetDisplay;
    onchange: (value: HomeWidgetDisplay) => void;
  } = $props();

  const LABELS: Record<HomeWidgetDisplay, () => string> = {
    featured: m.home_config_display_featured,
    posters: m.home_config_display_posters,
    rows: m.home_config_display_rows,
  };
</script>

<div
  role="group"
  aria-label={m.home_config_display_legend()}
  class="grid auto-cols-fr grid-flow-col gap-2">
  {#each choices as choice (choice)}
    <button
      type="button"
      aria-pressed={choice === value}
      class="display-choice bg-bg text-soft aria-pressed:text-fg aria-pressed:ring-btn hover:bg-surface-2 hover:text-fg grid content-end justify-items-center gap-2 rounded-[14px] px-2 pt-2.5 pb-2 text-sm leading-tight font-semibold ring-2 ring-transparent transition-[background-color,color,box-shadow,scale] duration-150 ring-inset active:scale-97"
      onclick={() => onchange(choice)}>
      <span class="drawing {choice}" aria-hidden="true">
        {#if choice === "featured"}
          <i></i><span><i></i><i></i><i></i></span>
        {:else}
          <i></i><i></i><i></i>
        {/if}
      </span>
      {LABELS[choice]()}
    </button>
  {/each}
</div>

<style>
  .drawing {
    display: flex;
    gap: 4px;
    align-items: end;
    justify-content: center;
    width: 74px;
    height: 46px;
  }

  i {
    border-radius: 4px;
    background: var(--surface-2-hover);
    transition:
      background-color 200ms,
      translate 260ms var(--ease-pop),
      rotate 260ms var(--ease-pop),
      scale 260ms var(--ease-pop);
  }

  [aria-pressed="true"] i {
    background: color-mix(in srgb, var(--btn) 62%, transparent);
  }

  .posters i {
    width: 21px;
    height: 33px;
  }

  .featured {
    align-items: center;
    gap: 6px;
  }

  .featured > i {
    width: 29px;
    height: 43px;
    transform-origin: 50% 100%;
  }

  .featured span {
    display: grid;
    flex: 1;
    gap: 5px;
  }

  .featured span i {
    height: 6px;
    transform-origin: 0 50%;
  }

  .featured span i:last-child {
    width: 60%;
    height: 9px;
  }

  .rows {
    flex-direction: column;
    align-items: stretch;
    gap: 5px;
  }

  .rows i {
    height: 10px;
  }

  /* Pointed at, a drawing does what its display does to the works. */
  @media (hover: hover) {
    button:hover .posters i {
      translate: 0 -4px;
    }

    button:hover .posters i:nth-child(1) {
      rotate: -6deg;
    }

    button:hover .posters i:nth-child(2) {
      translate: 0 -7px;
      transition-delay: 40ms;
    }

    button:hover .posters i:nth-child(3) {
      rotate: 6deg;
      transition-delay: 80ms;
    }

    button:hover .featured > i {
      scale: 1.14;
      rotate: -3deg;
    }

    button:hover .featured span i {
      translate: 4px 0;
    }

    button:hover .featured span i:nth-child(2) {
      transition-delay: 50ms;
    }

    button:hover .featured span i:last-child {
      scale: 1.35 1.15;
      transition-delay: 100ms;
    }

    button:hover .rows i {
      translate: 6px 0;
    }

    button:hover .rows i:nth-child(2) {
      transition-delay: 50ms;
    }

    button:hover .rows i:nth-child(3) {
      transition-delay: 100ms;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    i {
      transition: background-color 200ms;
    }

    button:hover .drawing i {
      rotate: none;
      scale: none;
      translate: none;
    }
  }
</style>
