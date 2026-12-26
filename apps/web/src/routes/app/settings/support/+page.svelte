<script lang="ts">
  import { page } from "$app/state";
  import { m } from "#lib/paraglide/messages.js";
  import {
    FEEDBACK_BUG_REPORTS_URL,
    GITHUB_REPO_URL,
  } from "#lib/constants/external-links.js";
  import { canShareLink, shareLink } from "#lib/share/share.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";
  import BlockRow from "../components/BlockRow.svelte";
  import SettingsSection from "../components/SettingsSection.svelte";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";

  const BRAND_ICONS = {
    kofi: {
      color: "#FF6433",
      path: "M11.351 2.715c-2.7 0-4.986.025-6.83.26C2.078 3.285 0 5.154 0 8.61c0 3.506.182 6.13 1.585 8.493 1.584 2.701 4.233 4.182 7.662 4.182h.83c4.209 0 6.494-2.234 7.637-4a9.5 9.5 0 0 0 1.091-2.338C21.792 14.688 24 12.22 24 9.208v-.415c0-3.247-2.13-5.507-5.792-5.87-1.558-.156-2.65-.208-6.857-.208m0 1.947c4.208 0 5.09.052 6.571.182 2.624.311 4.13 1.584 4.13 4v.39c0 2.156-1.792 3.844-3.87 3.844h-.935l-.156.649c-.208 1.013-.597 1.818-1.039 2.546-.909 1.428-2.545 3.064-5.922 3.064h-.805c-2.571 0-4.831-.883-6.078-3.195-1.09-2-1.298-4.155-1.298-7.506 0-2.181.857-3.402 3.012-3.714 1.533-.233 3.559-.26 6.39-.26m6.547 2.287c-.416 0-.65.234-.65.546v2.935c0 .311.234.545.65.545 1.324 0 2.051-.754 2.051-2s-.727-2.026-2.052-2.026m-10.39.182c-1.818 0-3.013 1.48-3.013 3.142 0 1.533.858 2.857 1.949 3.897.727.701 1.87 1.429 2.649 1.896a1.47 1.47 0 0 0 1.507 0c.78-.467 1.922-1.195 2.623-1.896 1.117-1.039 1.974-2.364 1.974-3.897 0-1.662-1.247-3.142-3.039-3.142-1.065 0-1.792.545-2.338 1.298-.493-.753-1.246-1.298-2.312-1.298",
    },
    liberapay: {
      color: "#F6C915",
      path: "M2.32 0A2.321 2.321 0 0 0 0 2.32v19.36A2.321 2.321 0 0 0 2.32 24h19.36A2.32 2.32 0 0 0 24 21.68V2.32A2.32 2.32 0 0 0 21.68 0zm9.208 3.98l-2.27 9.405a2.953 2.953 0 0 0-.073.539.853.853 0 0 0 .09.432.7.7 0 0 0 .334.302c.157.077.378.126.661.147l-.49 2.008c-.772 0-1.38-.1-1.82-.3-.441-.203-.757-.477-.947-.826a2.391 2.391 0 0 1-.278-1.2c.005-.452.068-.933.188-1.445l2.074-8.67zm3.9 3.888c.61 0 1.135.092 1.576.277.44.185.802.438 1.085.76.283.32.493.696.629 1.126.136.43.204.89.204 1.379v.001c0 .794-.13 1.52-.392 2.179a5.16 5.16 0 0 1-1.086 1.706 4.84 4.84 0 0 1-1.665 1.118c-.648.267-1.353.4-2.114.4-.37 0-.74-.033-1.11-.098l-.735 2.956H9.403l2.71-11.298c.435-.13.934-.248 1.494-.351a10.045 10.045 0 0 1 1.821-.155zm-.31 2.041a4.67 4.67 0 0 0-.98.098l-1.143 4.752c.185.044.413.065.685.065.425 0 .812-.079 1.16-.237a2.556 2.556 0 0 0 .89-.661c.244-.283.435-.623.571-1.02a4.03 4.03 0 0 0 .204-1.315c0-.468-.104-.865-.31-1.192-.207-.326-.566-.49-1.077-.49z",
    },
    bmc: {
      color: "#FFDD00",
      path: "M20.216 6.415l-.132-.666c-.119-.598-.388-1.163-1.001-1.379-.197-.069-.42-.098-.57-.241-.152-.143-.196-.366-.231-.572-.065-.378-.125-.756-.192-1.133-.057-.325-.102-.69-.25-.987-.195-.4-.597-.634-.996-.788a5.723 5.723 0 00-.626-.194c-1-.263-2.05-.36-3.077-.416a25.834 25.834 0 00-3.7.062c-.915.083-1.88.184-2.75.5-.318.116-.646.256-.888.501-.297.302-.393.77-.177 1.146.154.267.415.456.692.58.36.162.737.284 1.123.366 1.075.238 2.189.331 3.287.37 1.218.05 2.437.01 3.65-.118.299-.033.598-.073.896-.119.352-.054.578-.513.474-.834-.124-.383-.457-.531-.834-.473-.466.074-.96.108-1.382.146-1.177.08-2.358.082-3.536.006a22.228 22.228 0 01-1.157-.107c-.086-.01-.18-.025-.258-.036-.243-.036-.484-.08-.724-.13-.111-.027-.111-.185 0-.212h.005c.277-.06.557-.108.838-.147h.002c.131-.009.263-.032.394-.048a25.076 25.076 0 013.426-.12c.674.019 1.347.067 2.017.144l.228.031c.267.04.533.088.798.145.392.085.895.113 1.07.542.055.137.08.288.111.431l.319 1.484a.237.237 0 01-.199.284h-.003c-.037.006-.075.01-.112.015a36.704 36.704 0 01-4.743.295 37.059 37.059 0 01-4.699-.304c-.14-.017-.293-.042-.417-.06-.326-.048-.649-.108-.973-.161-.393-.065-.768-.032-1.123.161-.29.16-.527.404-.675.701-.154.316-.199.66-.267 1-.069.34-.176.707-.135 1.056.087.753.613 1.365 1.37 1.502a39.69 39.69 0 0011.343.376.483.483 0 01.535.53l-.071.697-1.018 9.907c-.041.41-.047.832-.125 1.237-.122.637-.553 1.028-1.182 1.171-.577.131-1.165.2-1.756.205-.656.004-1.31-.025-1.966-.022-.699.004-1.556-.06-2.095-.58-.475-.458-.54-1.174-.605-1.793l-.731-7.013-.322-3.094c-.037-.351-.286-.695-.678-.678-.336.015-.718.3-.678.679l.228 2.185.949 9.112c.147 1.344 1.174 2.068 2.446 2.272.742.12 1.503.144 2.257.156.966.016 1.942.053 2.892-.122 1.408-.258 2.465-1.198 2.616-2.657.34-3.332.683-6.663 1.024-9.995l.215-2.087a.484.484 0 01.39-.426c.402-.078.787-.212 1.074-.518.455-.488.546-1.124.385-1.766zm-1.478.772c-.145.137-.363.201-.578.233-2.416.359-4.866.54-7.308.46-1.748-.06-3.477-.254-5.207-.498-.17-.024-.353-.055-.47-.18-.22-.236-.111-.71-.054-.995.052-.26.152-.609.463-.646.484-.057 1.046.148 1.526.22.577.088 1.156.159 1.737.212 2.48.226 5.002.19 7.472-.14.45-.06.899-.13 1.345-.21.399-.072.84-.206 1.08.206.166.281.188.657.162.974a.544.544 0 01-.169.364zm-6.159 3.9c-.862.37-1.84.788-3.109.788a5.884 5.884 0 01-1.569-.217l.877 9.004c.065.78.717 1.38 1.5 1.38 0 0 1.243.065 1.658.065.447 0 1.786-.065 1.786-.065.783 0 1.434-.6 1.499-1.38l.94-9.95a3.996 3.996 0 00-1.322-.238c-.826 0-1.491.284-2.26.613z",
    },
    github: {
      color: "#EA4AAA",
      path: "M17.625 1.499c-2.32 0-4.354 1.203-5.625 3.03-1.271-1.827-3.305-3.03-5.625-3.03C3.129 1.499 0 4.253 0 8.249c0 4.275 3.068 7.847 5.828 10.227a33.14 33.14 0 0 0 5.616 3.876l.028.017.008.003-.001.003c.163.085.342.126.521.125.179.001.358-.041.521-.125l-.001-.003.008-.003.028-.017a33.14 33.14 0 0 0 5.616-3.876C20.932 16.096 24 12.524 24 8.249c0-3.996-3.129-6.75-6.375-6.75zm-.919 15.275a30.766 30.766 0 0 1-4.703 3.316l-.004-.002-.004.002a30.955 30.955 0 0 1-4.703-3.316c-2.677-2.307-5.047-5.298-5.047-8.523 0-2.754 2.121-4.5 4.125-4.5 2.06 0 3.914 1.479 4.544 3.684.143.495.596.797 1.086.796.49.001.943-.302 1.085-.796.63-2.205 2.484-3.684 4.544-3.684 2.004 0 4.125 1.746 4.125 4.5 0 3.225-2.37 6.216-5.048 8.523z",
    },
  } as const;

  const TILES = [
    {
      key: "kofi",
      name: "Ko-fi",
      href: "https://ko-fi.com/loomkeep",
      accountRequired: false,
      recommended: true,
    },
    {
      key: "bmc",
      name: "Buy Me a Coffee",
      href: "https://buymeacoffee.com/loomkeep",
      accountRequired: false,
      recommended: false,
    },
    {
      key: "liberapay",
      name: "Liberapay",
      href: "https://liberapay.com/loomkeep/donate",
      accountRequired: true,
      recommended: false,
    },
    {
      key: "github",
      name: "GitHub Sponsors",
      href: "https://github.com/sponsors/Logan2234",
      accountRequired: true,
      recommended: false,
    },
  ] as const;

  const KOFI = TILES[0];
  const LOOMKEEP_URL = "https://loomkeep.app";
  const BLOCK = "bg-surface rounded-2xl p-1";
  const TITLE = "font-display mt-9 mb-3 text-xl font-bold";

  const v2 = isUiV2();
  const copied = new CopyFeedback();
  $effect(() => () => copied.reset());

  const share = () =>
    canShareLink()
      ? shareLink({ title: "Loomkeep", url: LOOMKEEP_URL })
      : copied.copy(LOOMKEEP_URL, true);
</script>

{#snippet accountBadge(accountRequired: boolean)}
  <span class="chip hover:text-dim text-micro px-2 py-0.5">
    {accountRequired
      ? m.settings_support_account_required()
      : m.settings_support_no_account()}
  </span>
{/snippet}

<SettingsSection slug="support">
  {#if v2}
    <a
      id="support-kofi"
      use:flashAnchor={{ anchor: "support-kofi", hash: page.url.hash }}
      href={KOFI.href}
      target="_blank"
      rel="noopener noreferrer"
      class="group/kofi bg-surface relative flex items-center gap-6 overflow-hidden rounded-[20px] p-5 md:px-7 md:py-6.5">
      <span
        aria-hidden="true"
        class="kofi-glow absolute inset-0 transition-opacity duration-300 group-hover/kofi:opacity-100 md:opacity-75"
      ></span>
      <span class="relative min-w-0 flex-1">
        <span class="font-display block text-[1.4rem] leading-tight font-bold">
          {m.settings_support_coffee_title()}
        </span>
        <span class="text-soft mt-1.5 mb-4 block">
          {m.settings_support_coffee_body()}
        </span>
        <span class="btn btn-primary">{m.settings_support_coffee_give()}</span>
      </span>
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        class="relative hidden h-26 w-26 shrink-0 transition-transform duration-300 ease-out group-hover/kofi:scale-105 group-hover/kofi:-rotate-8 motion-reduce:transition-none sm:block"
        fill={BRAND_ICONS.kofi.color}>
        <path d={BRAND_ICONS.kofi.path} />
      </svg>
    </a>

    <h2 class={TITLE}>{m.settings_support_elsewhere()}</h2>
    <div class={BLOCK}>
      {#each TILES.filter((tile) => tile !== KOFI) as tile (tile.key)}
        <BlockRow
          anchor="support-{tile.key}"
          title={tile.name}
          detail={tile.accountRequired
            ? m.settings_support_account_required()
            : m.settings_support_no_account()}
          href={tile.href}>
          {#snippet mark()}
            <svg
              viewBox="0 0 24 24"
              class="h-6 w-6"
              fill={BRAND_ICONS[tile.key].color}
              aria-hidden="true">
              <path d={BRAND_ICONS[tile.key].path} />
            </svg>
          {/snippet}
        </BlockRow>
      {/each}
    </div>

    <h2 class={TITLE}>{m.settings_support_free_title()}</h2>
    <div class={BLOCK}>
      <BlockRow
        icon="share"
        title={m.settings_support_free_share()}
        detail={m.settings_support_free_share_hint()}
        onclick={share}>
        {#snippet aside()}
          <span class="link-accent shrink-0">
            {copied.value
              ? m.common_link_copied()
              : canShareLink()
                ? m.common_share()
                : m.common_copy()}
          </span>
        {/snippet}
      </BlockRow>
      <BlockRow
        icon="flag"
        title={m.common_report_bug()}
        href={FEEDBACK_BUG_REPORTS_URL} />
      <BlockRow
        icon="star"
        title={m.settings_support_free_star()}
        href={GITHUB_REPO_URL} />
    </div>
  {:else}
    <section class="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {#each TILES as tile (tile.key)}
        <a
          id={`support-${tile.key}`}
          use:flashAnchor={{
            anchor: `support-${tile.key}`,
            hash: page.url.hash,
          }}
          href={tile.href}
          target="_blank"
          rel="noopener noreferrer"
          class="inset-card hover:border-accent hover:bg-surface-2 flex items-start gap-2.5 p-4 text-left text-sm font-semibold transition-[border-color,background-color]">
          <svg
            viewBox="0 0 24 24"
            class="mt-0.5 h-4 w-4 shrink-0"
            fill={BRAND_ICONS[tile.key].color}
            aria-hidden="true">
            <path d={BRAND_ICONS[tile.key].path} />
          </svg>
          <span
            class="flex w-full flex-wrap items-center justify-between gap-4">
            <span class="flex flex-row items-center gap-1.5">
              {tile.name}
              {#if tile.recommended}
                <svg
                  viewBox="0 0 24 24"
                  class="text-accent h-3.5 w-3.5 shrink-0"
                  fill="currentColor"
                  role="img">
                  <title>
                    {m.settings_support_recommended()} — {m.settings_support_recommended_reason()}
                  </title>
                  <path
                    d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 17l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
                </svg>
              {/if}
            </span>
            {@render accountBadge(tile.accountRequired)}
          </span>
        </a>
      {/each}
    </section>
  {/if}
</SettingsSection>

<style>
  .kofi-glow {
    background: radial-gradient(
      circle at 88% 50%,
      color-mix(in srgb, #ff6433 26%, transparent),
      transparent 58%
    );
  }

  @media (width < 40rem) {
    .kofi-glow {
      background: radial-gradient(
        circle at 50% 0,
        color-mix(in srgb, #ff6433 24%, transparent),
        transparent 62%
      );
    }
  }
</style>
