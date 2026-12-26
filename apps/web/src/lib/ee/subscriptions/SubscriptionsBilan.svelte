<script lang="ts">
  import { DAY_MS } from "#lib/ui/date.js";
  import type {
    SubscribedServiceDto,
    WatchProviderDto,
  } from "#lib/api/generated/contracts.js";

  import { getWatchProviderCatalog } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import {
    clearSubscriptionPrice,
    getSubscriptions,
    setSubscriptionPrice,
  } from "#lib/ee/api.js";
  import { useEeLock } from "#lib/ee/license.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import {
    formatDate,
    formatHours,
    formatPercent,
    formatRegion,
    formatRelative,
    joinMeta,
  } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade, scale } from "svelte/transition";
  import { visibleOthers } from "./bilan-others.js";
  import { logoColor } from "./logo-color.js";
  import {
    amountInput,
    costPerHour,
    CURRENCIES,
    formatMoney,
    monthlyTotals,
    parseAmount,
    regionCurrency,
  } from "./subscription-money.js";

  // A service unwatched this long is pointed out as one to reconsider.
  const IDLE_DAYS = 60;

  const v2 = isUiV2();
  const locale = getLocale();
  const reduced = prefersReducedMotion();
  const eeLock = useEeLock();

  const picked = $derived(auth.user?.watchRegion ?? null);
  const bilanKey = keys.ee.subscriptions();

  const bilanQuery = createApiQuery(() => ({
    key: bilanKey,
    fetch: getSubscriptions,
    enabled: !eeLock.locked,
  }));
  const bilan = $derived(bilanQuery.data);

  const catalogQuery = createApiQuery(() => ({
    key: keys.catalog.watchProviders(picked),
    fetch: () => getWatchProviderCatalog(picked ?? undefined),
    enabled: !eeLock.locked,
  }));
  const providers = $derived(
    new Map<number, WatchProviderDto>(
      (catalogQuery.data?.providers ?? []).map((p) => [p.id, p]),
    ),
  );
  const nameOf = (providerId: number) =>
    providers.get(providerId)?.name ?? `#${providerId}`;

  // Services picked in another country stay picked, for coming back to it,
  // but the region's catalog doesn't know them: there's nothing to show.
  const services = $derived(
    (bilan?.services ?? []).filter((s) => providers.has(s.providerId)),
  );
  const elsewhere = $derived((bilan?.services.length ?? 0) - services.length);
  const active = $derived(services.filter((s) => !isIdle(s)));
  const asleep = $derived(services.filter((s) => isIdle(s)));
  const others = $derived(
    visibleOthers(bilan?.others ?? [], (id) => providers.get(id)?.name),
  );
  const maxMinutes = $derived(
    Math.max(1, ...services.map((s) => s.minutesLast30Days)),
  );

  const priced = $derived(services.filter((s) => s.price));
  const totals = $derived(monthlyTotals(services.map((s) => s.price)));
  const total = $derived(
    totals
      .map((t) => formatMoney(t.amountMinor, t.currency, locale))
      .join(" + "),
  );
  const watchedMinutes = $derived(
    services.reduce((sum, s) => sum + s.minutesLast30Days, 0),
  );
  // One figure per hour only when every price shares a currency.
  const overallPerHour = $derived(
    totals.length === 1
      ? costPerHour(
          totals[0].amountMinor,
          priced.reduce((sum, s) => sum + s.minutesLast30Days, 0),
        )
      : null,
  );

  // The service under the pointer, in its row or in the total's bar.
  let hovered = $state<number | null>(null);
  // The bar names the service only when it's the one pointed at: under a
  // hovered row's own name, the label would cover the first rows.
  let hoveredInBar = $state(false);

  let colors = $state<Record<number, string | null>>({});
  $effect(() => {
    for (const service of priced) {
      const url = providers.get(service.providerId)?.logoUrl;
      if (!url || service.providerId in colors) continue;
      void logoColor(url).then((color) => {
        colors[service.providerId] = color;
      });
    }
  });
  // A black and white logo has no colour to lend: each gets its own, away from
  // the accent that says "press me".
  const PLAIN_LOGO_COLORS = ["#8b6cf0", "#4f8fe8", "#d9689f", "#5fa86b"];
  const plainLogos = $derived(
    priced.filter((s) => !colors[s.providerId]).map((s) => s.providerId),
  );
  function colorOf(providerId: number): string {
    const color = colors[providerId];
    if (color) return color;
    if (!v2) return "var(--color-accent)";
    const index = plainLogos.indexOf(providerId);
    return index < 0
      ? "var(--soft)"
      : PLAIN_LOGO_COLORS[index % PLAIN_LOGO_COLORS.length];
  }

  let editing = $state<number | null>(null);
  let draftAmount = $state("");
  let draftCurrency = $state("EUR");
  let invalid = $state(false);

  const saveMut = createApiMutation(() => ({
    mutate: ({
      providerId,
      amountMinor,
      currency,
    }: {
      providerId: number;
      amountMinor: number | null;
      currency: string;
    }) =>
      amountMinor === null
        ? clearSubscriptionPrice(providerId)
        : setSubscriptionPrice(providerId, { amountMinor, currency }),
    invalidates: invalidate.shown(bilanKey),
    onSuccess: () => (editing = null),
  }));

  function startEditing(service: SubscribedServiceDto) {
    const currency =
      service.price?.currency ?? regionCurrency(bilan?.region ?? "");
    editing = service.providerId;
    draftCurrency = currency;
    draftAmount = service.price
      ? amountInput(service.price.amountMinor, currency, locale)
      : "";
    invalid = false;
  }

  function save(providerId: number) {
    if (draftAmount.trim() === "") {
      saveMut.mutate({
        providerId,
        amountMinor: null,
        currency: draftCurrency,
      });
      return;
    }
    const amountMinor = parseAmount(draftAmount, draftCurrency);
    invalid = amountMinor === null;
    if (amountMinor !== null) {
      saveMut.mutate({ providerId, amountMinor, currency: draftCurrency });
    }
  }

  // Never watched isn't idle: the service may be newly picked, or its titles'
  // offers not checked yet.
  function isIdle(service: SubscribedServiceDto): boolean {
    if (!service.lastWatchedAt) return false;
    const days =
      (Date.now() - new Date(service.lastWatchedAt).getTime()) / DAY_MS;
    return days > IDLE_DAYS;
  }

  function sinceMonth(iso: string): string {
    const date = new Date(iso);
    return new Intl.DateTimeFormat(locale, {
      month: "long",
      year:
        date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    }).format(date);
  }

  function inPile(count: number): string {
    return count === 1
      ? m.settings_streaming_bilan_pile_one({ count })
      : m.settings_streaming_bilan_pile_many({ count });
  }

  /** "watched yesterday" within the week, then "watched on 16 December". */
  function lastWatched(iso: string): string {
    return Date.now() - new Date(iso).getTime() < 7 * DAY_MS
      ? m.settings_streaming_bilan_last_watched({
          when: formatRelative(iso, locale),
        })
      : m.settings_streaming_bilan_last_watched_on({
          date: formatDate(iso, { day: "numeric", month: "long" }, locale),
        });
  }

  function rowMeta(service: SubscribedServiceDto): string {
    const last = service.lastWatchedAt;
    if (v2) {
      return [
        inPile(service.pileTitles),
        last &&
          (isIdle(service)
            ? m.settings_streaming_bilan_idle_since({ month: sinceMonth(last) })
            : lastWatched(last)),
      ]
        .filter(Boolean)
        .join(", ");
    }
    return joinMeta(
      m.settings_streaming_bilan_pile({ count: service.pileTitles }),
      last &&
        (isIdle(service)
          ? m.settings_streaming_bilan_idle_since({ month: sinceMonth(last) })
          : m.settings_streaming_bilan_last_watched({
              when: formatRelative(last, locale),
            })),
    );
  }

  function hoursLine(service: SubscribedServiceDto): string {
    const price = service.price;
    const perHour = price
      ? costPerHour(price.amountMinor, service.minutesLast30Days)
      : null;
    if (v2) {
      const hours = formatHours(service.minutesLast30Days);
      return price && perHour !== null
        ? m.settings_streaming_bilan_hours_cost({
            hours,
            price: formatMoney(perHour, price.currency, locale),
          })
        : hours;
    }
    return joinMeta(
      m.settings_streaming_bilan_hours({
        hours: formatHours(service.minutesLast30Days),
      }),
      price && perHour !== null
        ? m.settings_streaming_bilan_per_hour({
            price: formatMoney(perHour, price.currency, locale),
          })
        : null,
    );
  }

  function inputId(providerId: number) {
    return `bilan-price-${providerId}`;
  }
</script>

{#snippet logo(providerId: number, size: string)}
  {@const provider = providers.get(providerId)}
  <span class="bg-surface-2 block shrink-0 overflow-hidden {size}">
    {#if provider?.logoUrl}
      <img
        src={provider.logoUrl}
        alt=""
        loading="lazy"
        class="h-full w-full object-cover"
        decoding="async" />
    {/if}
  </span>
{/snippet}

{#snippet row(service: SubscribedServiceDto, dimmed: boolean)}
  {@const isEditing = editing === service.providerId}
  <li
    class="border-border -mx-3 grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-2 px-3 py-3 transition-colors duration-150 md:grid-cols-[2.25rem_minmax(0,1fr)_12rem_9rem] {v2
      ? 'ruled-row'
      : 'rounded-lg border-t'} {hovered === service.providerId
      ? v2
        ? 'bg-hover'
        : 'bg-surface-2/60'
      : ''}"
    onmouseenter={() => (hovered = service.providerId)}
    onmouseleave={() => (hovered = null)}
    onfocusin={() => (hovered = service.providerId)}
    onfocusout={() => (hovered = null)}>
    {@render logo(service.providerId, "h-9 w-9 rounded-lg")}
    <div class="min-w-0">
      <p class="truncate font-semibold {dimmed && !v2 ? 'text-dim' : ''}">
        {nameOf(service.providerId)}
      </p>
      <p class="text-dim text-micro v2:text-soft v2:text-sm">
        {rowMeta(service)}
      </p>
    </div>
    <div
      class="col-span-2 col-start-2 row-start-2 grid gap-1 md:col-span-1 md:col-start-3 md:row-start-1">
      <span class="bg-surface-2 block h-1.5 overflow-hidden rounded-full">
        <span
          class="block h-full rounded-full transition-[width,background-color] duration-200"
          style:width="{(service.minutesLast30Days / maxMinutes) * 100}%"
          style:background-color={colorOf(service.providerId)}></span>
      </span>
      <span class="text-dim text-micro v2:text-soft v2:text-sm">
        {hoursLine(service)}
      </span>
    </div>
    <div
      class="justify-self-end text-right {isEditing
        ? 'col-span-full row-start-3 md:col-span-1 md:col-start-4 md:row-start-1'
        : 'col-start-3 row-start-1 md:col-start-4'}">
      {#if isEditing}
        <!-- One field: the global focus ring would draw a box inside it, so
             the field's own border shows the focus instead. -->
        <form
          class="border-border focus-within:border-accent focus-within:ring-accent/25 bg-bg inline-flex h-9 items-center rounded-lg border transition-[border-color,box-shadow] duration-150 focus-within:ring-2"
          in:scale={{ start: 0.96, duration: reduced ? 0 : 180 }}
          onsubmit={(event) => {
            event.preventDefault();
            save(service.providerId);
          }}>
          <label class="sr-only" for={inputId(service.providerId)}>
            {m.settings_streaming_bilan_price_label({
              service: nameOf(service.providerId),
            })}
          </label>
          <!-- svelte-ignore a11y_autofocus -->
          <input
            id={inputId(service.providerId)}
            class="placeholder:text-dim/60 h-full w-20 bg-transparent pr-1.5 pl-3 text-right text-sm font-semibold tabular-nums outline-none!"
            inputmode="decimal"
            autocomplete="off"
            placeholder="0,00"
            autofocus
            aria-invalid={invalid}
            bind:value={draftAmount}
            onkeydown={(event) => {
              if (event.key === "Escape") editing = null;
            }} />
          <select
            class="text-dim hover:text-fg border-border h-5 cursor-pointer border-l bg-transparent pr-1 pl-2 text-xs transition-colors duration-150 outline-none!"
            aria-label={m.settings_streaming_bilan_currency_label()}
            bind:value={draftCurrency}>
            {#each CURRENCIES as currency (currency)}
              <option value={currency}>{currency}</option>
            {/each}
          </select>
          <button
            type="submit"
            class="bg-accent text-accent-fg mr-1 grid h-7 w-7 place-items-center rounded-md transition-[filter,transform] duration-150 hover:brightness-110 active:scale-95 disabled:opacity-50 motion-reduce:transition-none"
            aria-label={m.common_save()}
            disabled={saveMut.loading}>
            <Icon name="check" class="h-4 w-4" />
          </button>
        </form>
        {#if invalid}
          <p class="text-danger text-micro mt-1">
            {m.settings_streaming_bilan_invalid_price()}
          </p>
        {:else if saveMut.error}
          <p class="text-danger text-micro mt-1">{saveMut.error}</p>
        {/if}
      {:else}
        <button
          type="button"
          class="rounded-lg border border-transparent px-2 py-1 whitespace-nowrap tabular-nums transition-colors duration-150 {service.price
            ? 'hover:border-border font-semibold'
            : 'text-dim hover:border-accent hover:text-accent v2:text-accent v2:font-semibold text-sm'}"
          aria-label={m.settings_streaming_bilan_price_label({
            service: nameOf(service.providerId),
          })}
          onclick={() => startEditing(service)}>
          {service.price && v2
            ? formatMoney(
                service.price.amountMinor,
                service.price.currency,
                locale,
              )
            : service.price
              ? m.settings_streaming_bilan_per_month({
                  price: formatMoney(
                    service.price.amountMinor,
                    service.price.currency,
                    locale,
                  ),
                })
              : m.settings_streaming_bilan_add_price()}
        </button>
      {/if}
    </div>
  </li>
{/snippet}

{#snippet shares()}
  {#if totals.length === 1}
    <div class="mt-4 flex h-2 gap-0.5" aria-hidden="true">
      {#each priced as service, index (service.providerId)}
        {@const isHovered = hovered === service.providerId}
        {@const amount = service.price?.amountMinor ?? 0}
        <span
          role="presentation"
          class="relative block h-full transition-[flex-grow] duration-200"
          style:flex-grow={amount}
          onmouseenter={() => {
            hovered = service.providerId;
            hoveredInBar = true;
          }}
          onmouseleave={() => {
            hovered = null;
            hoveredInBar = false;
          }}>
          <span
            class="block h-full rounded-full transition-[transform,opacity,background-color] duration-200 motion-reduce:transition-none"
            style:background-color={colorOf(service.providerId)}
            style:opacity={hovered === null || isHovered ? 1 : 0.35}
            style:transform={isHovered
              ? "translateY(-3px) scaleY(1.5)"
              : "none"}></span>
          {#if isHovered && hoveredInBar}
            <span
              class="bg-surface-2 border-border pointer-events-none absolute top-full z-10 mt-3 rounded-lg border px-2.5 py-1 text-sm font-semibold whitespace-nowrap shadow-lg {index ===
              0
                ? 'left-0'
                : index === priced.length - 1
                  ? 'right-0'
                  : 'left-1/2 -translate-x-1/2'}"
              transition:fade={{ duration: reduced ? 0 : 150 }}>
              {joinMeta(
                nameOf(service.providerId),
                formatMoney(amount, totals[0].currency, locale),
                formatPercent(
                  (amount / totals[0].amountMinor) * 100,
                  { maximumFractionDigits: 0 },
                  locale,
                ),
              )}
            </span>
          {/if}
        </span>
      {/each}
    </div>
  {/if}
{/snippet}

{#snippet figure(value: string, label: string)}
  <div class="figure-tile">
    <p class="font-display text-2xl leading-tight font-extrabold">{value}</p>
    <p class="mt-0.5">{label}</p>
  </div>
{/snippet}

{#if eeLock.locked && auth.isPremiumLocked}
  <p class="setting-block text-dim text-sm">
    {m.settings_streaming_bilan_locked()}
  </p>
{:else if !eeLock.locked}
  <section
    id="streaming-bilan"
    class="setting-block"
    aria-labelledby="streaming-bilan-title">
    <h2 id="streaming-bilan-title" class="setting-title">
      {m.settings_streaming_bilan_title()}
      {#if isFeatureNew("subscriptions-bilan")}<NewBadge />{/if}
    </h2>
    <p class="text-dim mt-1 max-w-xl text-sm">
      {v2
        ? m.settings_streaming_bilan_body_short()
        : m.settings_streaming_bilan_body()}
    </p>

    {#if bilanQuery.error}
      <p class="text-danger mt-4 text-sm">{bilanQuery.error}</p>
    {:else if catalogQuery.error}
      <p class="text-danger mt-4 text-sm">{catalogQuery.error}</p>
    {:else if !bilan || !catalogQuery.data}
      <p class="timecode mt-4 text-xs">{m.common_loading()}</p>
    {:else if services.length === 0}
      <p class="text-dim mt-4 text-sm">
        {elsewhere > 0
          ? m.settings_streaming_bilan_elsewhere({
              count: elsewhere,
              region: formatRegion(bilan.region),
            })
          : m.settings_streaming_bilan_none()}
      </p>
    {:else}
      {#if totals.length > 0}
        {#if v2}
          <div class="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <div class="figure-tile col-span-2">
              <p class="font-display text-2xl leading-tight font-extrabold">
                {total}
              </p>
              <p class="mt-0.5">
                {m.settings_streaming_bilan_per_month_label()},
                <span class="text-dim">
                  {m.settings_streaming_bilan_priced_short({
                    priced: priced.length,
                    count: services.length,
                  })}
                </span>
              </p>
              {@render shares()}
            </div>
            {#if overallPerHour !== null}
              {@render figure(
                formatMoney(overallPerHour, totals[0].currency, locale),
                m.settings_streaming_bilan_overall_per_hour(),
              )}
            {/if}
            {@render figure(
              formatHours(watchedMinutes),
              m.settings_streaming_bilan_watched_label(),
            )}
          </div>
        {:else}
          <div class="mt-5 flex flex-wrap items-end gap-x-3.5 gap-y-1">
            <p
              class="font-display leading-none font-extrabold tracking-tight tabular-nums {totals.length >
              1
                ? 'text-2xl md:text-3xl'
                : 'text-4xl md:text-5xl'}">
              {total}
            </p>
            <p class="text-dim pb-1 text-sm">
              {joinMeta(
                m.settings_streaming_bilan_per_month_label(),
                m.settings_streaming_bilan_priced({
                  priced: priced.length,
                  count: services.length,
                }),
              )}
              {#if overallPerHour !== null}
                ·
                <span class="text-fg font-semibold">
                  {formatMoney(overallPerHour, totals[0].currency, locale)}
                </span>
                {m.settings_streaming_bilan_overall_per_hour()}
              {/if}
            </p>
          </div>
          {@render shares()}
        {/if}
      {:else}
        <p class="text-dim mt-4 text-sm">
          {m.settings_streaming_bilan_no_price()}
        </p>
      {/if}

      <ul class="mt-4">
        {#each active as service (service.providerId)}
          {@render row(service, false)}
        {/each}
      </ul>

      {#if asleep.length > 0 && v2}
        <div class="bg-warning/10 mt-4 rounded-2xl px-4 pt-3.5 pb-1">
          <p>
            <span class="font-semibold">
              {m.settings_streaming_bilan_reconsider()}
            </span>
            <span class="text-soft">
              {m.settings_streaming_bilan_reconsider_sentence()}
            </span>
          </p>
          <ul>
            {#each asleep as service (service.providerId)}
              {@render row(service, true)}
            {/each}
          </ul>
        </div>
      {:else if asleep.length > 0}
        <div class="mt-5 flex items-baseline gap-2">
          <span
            class="bg-warning inline-block h-1.5 w-1.5 shrink-0 -translate-y-px rounded-full"
          ></span>
          <p class="text-sm">
            <span class="font-semibold">
              {m.settings_streaming_bilan_reconsider()}
            </span>
            <span class="text-dim">
              {m.settings_streaming_bilan_reconsider_hint()}
            </span>
          </p>
        </div>
        <ul class="mt-2">
          {#each asleep as service (service.providerId)}
            {@render row(service, true)}
          {/each}
        </ul>
      {/if}

      {#if others.length > 0}
        <p
          class="text-dim v2:text-fg v2:mt-7 v2:text-base mt-6 text-sm font-semibold">
          {m.settings_streaming_bilan_others_title()}
        </p>
        <ul class="mt-2 flex flex-wrap gap-2">
          {#each others as other (other.providerId)}
            <li
              class="bg-surface-2 v2:bg-surface v2:gap-2.5 v2:rounded-xl v2:p-2 v2:pr-3.5 v2:text-base v2:font-semibold inline-flex items-center gap-2 rounded-full py-0.5 pr-3 pl-0.5 text-sm">
              {@render logo(
                other.providerId,
                v2 ? "h-7.5 w-7.5 rounded-lg" : "h-6 w-6 rounded-full",
              )}
              {other.name}
              <span
                class="text-dim text-micro v2:text-soft v2:text-sm v2:font-normal">
                {v2
                  ? inPile(other.pileTitles)
                  : m.settings_streaming_bilan_other_titles({
                      count: other.pileTitles,
                    })}
              </span>
            </li>
          {/each}
        </ul>
      {/if}

      {#if elsewhere > 0}
        <p class="text-dim mt-5 text-sm">
          {m.settings_streaming_bilan_elsewhere({
            count: elsewhere,
            region: formatRegion(bilan.region),
          })}
        </p>
      {/if}

      {#if bilan.pendingTitles > 0}
        <p class="text-dim mt-5 text-sm">
          {m.settings_streaming_bilan_pending({ count: bilan.pendingTitles })}
        </p>
      {/if}

      <p class="text-dim text-micro v2:mt-4 v2:text-sm mt-3 max-w-2xl">
        {m.settings_streaming_bilan_footnote({
          region: formatRegion(bilan.region),
        })}
      </p>
    {/if}
  </section>
{/if}
