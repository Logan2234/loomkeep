<script lang="ts">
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
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import {
    formatHours,
    formatRegion,
    formatRelative,
    joinMeta,
  } from "#lib/ui/format.js";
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

  const locale = getLocale();
  const eeLock = useEeLock();

  const picked = $derived(auth.user?.watchRegion ?? null);
  const providerIds = $derived(auth.user?.watchProviderIds ?? []);
  const bilanKey = $derived(keys.ee.subscriptions(picked, providerIds));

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

  const totals = $derived(
    monthlyTotals(bilan?.services.map((s) => s.price) ?? []),
  );
  const pricedCount = $derived(
    bilan?.services.filter((s) => s.price).length ?? 0,
  );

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
      (Date.now() - new Date(service.lastWatchedAt).getTime()) / 86_400_000;
    return days > IDLE_DAYS;
  }

  function costLine(service: SubscribedServiceDto): string {
    const idle = isIdle(service);
    const price = service.price;
    const perHour = price
      ? costPerHour(price.amountMinor, service.minutesLast30Days)
      : null;
    return joinMeta(
      service.pileTitles > 0
        ? m.settings_streaming_bilan_pile({ count: service.pileTitles })
        : null,
      idle
        ? m.settings_streaming_bilan_idle()
        : m.settings_streaming_bilan_watched({
            hours: formatHours(service.minutesLast30Days),
          }),
      price && perHour !== null
        ? m.settings_streaming_bilan_per_hour({
            price: formatMoney(perHour, price.currency, locale),
          })
        : null,
      price && perHour === null
        ? m.settings_streaming_bilan_price_for_nothing({
            price: formatMoney(price.amountMinor, price.currency, locale),
          })
        : null,
    );
  }

  function inputId(providerId: number) {
    return `bilan-price-${providerId}`;
  }
</script>

{#if eeLock.locked && auth.isPremiumLocked}
  <p class="inset-card text-dim p-5 text-sm md:p-6">
    {m.settings_streaming_bilan_locked()}
  </p>
{:else if !eeLock.locked}
  <section
    id="streaming-bilan"
    class="inset-card p-5 md:p-6"
    aria-labelledby="streaming-bilan-title">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="streaming-bilan-title" class="font-semibold">
        {m.settings_streaming_bilan_title()}
        {#if isFeatureNew("subscriptions-bilan")}<NewBadge />{/if}
      </h2>
      {#if totals.length > 0 && bilan}
        <p class="timecode text-xs">
          {m.settings_streaming_bilan_total({
            total: totals
              .map((t) => formatMoney(t.amountMinor, t.currency, locale))
              .join(" + "),
            priced: pricedCount,
            count: bilan.services.length,
          })}
        </p>
      {/if}
    </div>
    <p class="text-dim mt-1 max-w-xl text-sm">
      {m.settings_streaming_bilan_body()}
    </p>

    {#if bilanQuery.error}
      <p class="text-danger mt-4 text-sm">{bilanQuery.error}</p>
    {:else if !bilan}
      <p class="timecode mt-4 text-xs">{m.common_loading()}</p>
    {:else}
      {#if bilan.services.length === 0}
        <p class="text-dim mt-4 text-sm">{m.settings_streaming_bilan_none()}</p>
      {:else}
        <ul class="divide-border mt-4 divide-y">
          {#each bilan.services as service (service.providerId)}
            {@const provider = providers.get(service.providerId)}
            {@const idle = isIdle(service)}
            <li class="flex flex-wrap items-center gap-3 py-3">
              <span
                class="bg-surface-2 block h-9 w-9 shrink-0 overflow-hidden rounded-lg">
                {#if provider?.logoUrl}
                  <img
                    src={provider.logoUrl}
                    alt=""
                    loading="lazy"
                    class="h-full w-full object-cover" />
                {/if}
              </span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-semibold">
                  {nameOf(service.providerId)}
                </p>
                <p class="text-xs {idle ? 'text-warning' : 'text-dim'}">
                  {costLine(service)}
                </p>
              </div>
              <div class="flex flex-col items-end gap-1">
                {#if editing === service.providerId}
                  <form
                    class="flex items-center gap-1"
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
                      class="input w-24 py-1 text-right text-sm"
                      inputmode="decimal"
                      autocomplete="off"
                      autofocus
                      aria-invalid={invalid}
                      bind:value={draftAmount}
                      onkeydown={(event) => {
                        if (event.key === "Escape") editing = null;
                      }} />
                    <select
                      class="input py-1 text-sm"
                      aria-label={m.settings_streaming_bilan_currency_label()}
                      bind:value={draftCurrency}>
                      {#each CURRENCIES as currency (currency)}
                        <option value={currency}>{currency}</option>
                      {/each}
                    </select>
                    <button
                      type="submit"
                      class="btn btn-primary px-3 py-1 text-sm"
                      disabled={saveMut.loading}>
                      {m.common_save()}
                    </button>
                  </form>
                  {#if invalid}
                    <p class="text-danger text-xs">
                      {m.settings_streaming_bilan_invalid_price()}
                    </p>
                  {:else if saveMut.error}
                    <p class="text-danger text-xs">{saveMut.error}</p>
                  {/if}
                {:else}
                  <button
                    type="button"
                    class="text-sm font-semibold {service.price
                      ? 'text-fg'
                      : 'text-accent'}"
                    aria-label={m.settings_streaming_bilan_price_label({
                      service: nameOf(service.providerId),
                    })}
                    onclick={() => startEditing(service)}>
                    {service.price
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
                {#if service.lastWatchedAt}
                  <span class="timecode text-micro">
                    {m.settings_streaming_bilan_last_watched({
                      when: formatRelative(service.lastWatchedAt, locale),
                    })}
                  </span>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      {/if}

      {#if bilan.others.length > 0}
        <p class="text-dim border-border mt-3 border-t pt-3 text-sm">
          {m.settings_streaming_bilan_others({
            services: bilan.others
              .map((other) =>
                m.settings_streaming_bilan_other({
                  service: nameOf(other.providerId),
                  count: other.pileTitles,
                }),
              )
              .join(", "),
          })}
        </p>
      {/if}

      {#if bilan.pendingTitles > 0}
        <p class="text-dim mt-3 text-xs">
          {m.settings_streaming_bilan_pending({ count: bilan.pendingTitles })}
        </p>
      {/if}

      <p class="timecode text-dim text-micro mt-4">
        {m.settings_streaming_bilan_footnote({
          region: formatRegion(bilan.region),
        })}
      </p>
    {/if}
  </section>
{/if}
