<!-- Lies on the poster's top edge, and falls in three lumps once the pointer
     is over it. -->
<div
  class="drift pointer-events-none absolute inset-0 overflow-hidden"
  aria-hidden="true"
  data-testid="poster-snow">
  <svg viewBox="0 0 34 12" preserveAspectRatio="none" class="lump">
    <path d="M0 0H34V6C31 6 30 9 26 9S20 7 17 8 10 12 6 11 2 8 0 8Z" />
  </svg>
  <svg viewBox="0 0 34 12" preserveAspectRatio="none" class="lump">
    <path d="M0 0H34V8C31 8 30 11 25 11S19 6 15 6 9 9 6 9 2 6 0 6Z" />
  </svg>
  <svg viewBox="0 0 34 12" preserveAspectRatio="none" class="lump">
    <path d="M0 0H34V7C32 7 31 10 28 10S22 7 18 7 11 11 7 11 2 8 0 8Z" />
  </svg>
</div>

<style>
  .drift {
    container-type: size;
    display: flex;
    align-items: flex-start;
  }

  .lump {
    /* Overlapping, or a hairline shows between two lumps. */
    width: calc(33.4% + 2px);
    margin-right: -2px;
    flex-shrink: 0;
    height: 7cqh;
    /* Bluish on the light theme, whose blocks are white already. */
    fill: #dce8f2;
    transition:
      transform 300ms ease-out,
      opacity 300ms ease-out;
  }

  :global(.dark) .lump {
    fill: #fff;
  }

  @media (hover: hover) {
    :global([data-work-poster]:hover) .lump {
      transform: translateY(100cqh);
      opacity: 0;
      transition:
        transform 450ms ease-in,
        opacity 150ms ease-in 300ms;
    }

    :global([data-work-poster]:hover) .lump:nth-child(2) {
      transition-delay: 60ms, 360ms;
    }

    :global([data-work-poster]:hover) .lump:nth-child(3) {
      transition-delay: 25ms, 325ms;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .lump {
      transition: none;
    }
  }
</style>
